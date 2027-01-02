import { NextResponse } from 'next/server';
import { getGrade, gradeRank } from '@xo/shared';
import { requireLevel, requirePanelSection, RESP_LEVEL } from '@/lib/guard';
import { setStaffGrades, setOwnFounderAccess, getStaff, removeStaff, syncSiteAccess, canManageStaffIdentity, queueAction, updateStaffInfo, isProtected, findActiveStaff } from '@/lib/staff';
import { canEditCardGrade } from '@/lib/panelPermissions';
import { isOwnFounderCard } from '@/lib/staffGradePolicy';
import { lookupPlayerIdentity, resolveMinecraftPseudo } from '@/lib/playerIdentity';
import { ensureFormationFor } from '@/lib/formations';
import { igSurveil } from '@/lib/igSurveil';

export const runtime = 'nodejs';

/** Changer les grades d'un staff (rank/derank) — responsable+ */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  // Admin et + : un admin ne peut toucher QUE les grades internes (vérifié plus bas),
  // un responsable+ peut tout modifier. Niveau RÉEL : le Super-Modo n'accède pas aux
  // cartes staff (il n'est donc pas remonté à Admin ici).
  const g = await requirePanelSection('staff');
  if (g instanceof NextResponse) return g;

  const { grades } = await req.json().catch(() => ({}));
  if (!Array.isArray(grades) || grades.length === 0 || !grades.every((x) => typeof x === 'string')) {
    return NextResponse.json({ error: 'Choisis au moins un grade.' }, { status: 400 });
  }

  const staff = await getStaff(params.id);
  if (!staff) return NextResponse.json({ error: 'Staff introuvable.' }, { status: 404 });

  const myLevel = getGrade(g.account.site_grade).level;
  const ownFounderCard = isOwnFounderCard(
    g.account.is_founder_chief,
    g.account.emeria_username ?? g.account.username,
    g.account.minecraft_pseudo,
    staff,
  );
  if (ownFounderCard && !grades.includes('fondateur')) {
    return NextResponse.json({ error: 'Le grade Fondateur principal doit rester sur ta fiche.' }, { status: 403 });
  }
  const protectedRank = staff.grades.some((grade) =>
    (grade === 'fondateur' || grade === 'cofondateur')
    && !canEditCardGrade(g.account.site_grade, grade, g.account.is_founder_chief),
  );
  const mxHigherTarget = g.account.site_grade === 'modo_x' && staff.grades.some((grade) => !getGrade(grade).internal && gradeRank(grade) >= gradeRank('modo_x'));
  if (protectedRank || mxHigherTarget || (!ownFounderCard && !(await canManageStaffIdentity(g.account, staff.site_username, staff.pseudo)))) {
    return NextResponse.json({ error: 'Cette fiche staff est protégée.' }, { status: 403 });
  }
  // On ne valide QUE les grades qui changent (ajoutés ou retirés) — les grades
  // inchangés plus hauts que le manager n'empêchent pas de modifier la carte.
  const before = new Set(staff.grades);
  const after = new Set(grades);
  const changed = [...new Set([...grades, ...staff.grades])].filter(
    (k) => before.has(k) !== after.has(k),
  );
  if (!changed.every((grade) => canEditCardGrade(g.account.site_grade, grade, g.account.is_founder_chief))) {
    return NextResponse.json({ error: 'Ce grade dépasse tes droits.' }, { status: 403 });
  }
  if (myLevel >= RESP_LEVEL && !g.account.is_founder_chief && !['fondateur', 'cofondateur'].includes(g.account.site_grade)
      && staff.grades.some((grade) => grade === 'responsable' || grade.startsWith('resp_'))) {
    return NextResponse.json({ error: 'Les fiches Responsable sont réservées aux fondateurs.' }, { status: 403 });
  }

  const { identity, ambiguous } = await lookupPlayerIdentity(staff.site_username || staff.pseudo);
  const resolvedDiscord = !ambiguous && identity
    ? (identity.discord_id || identity.discord_tag || undefined)
    : undefined;
  const link = !ambiguous && identity && (
    (staff.site_username && identity.username.toLowerCase() === staff.site_username.toLowerCase())
    || (identity.mc_uuid && identity.mc_name?.toLowerCase() === staff.pseudo.toLowerCase())
  )
    ? { username: identity.username, discordId: resolvedDiscord }
    : undefined;
  await setStaffGrades(params.id, grades, link);
  await ensureFormationFor(grades, staff.pseudo); // formation auto si Modérateur Test
  if (ownFounderCard) await setOwnFounderAccess(g.account.id, grades);
  else await syncSiteAccess(staff.site_username ?? link?.username ?? null, grades, staff.pseudo, g.account);
  // Félicitations seulement si le grade le plus haut MONTE (promotion)
  const topLevel = (gs: string[]) => Math.max(0, ...gs.map((x) => getGrade(x).level));
  const isPromotion = topLevel(grades) > topLevel(staff.grades);
  await queueAction({
    type: 'staff.apply',
    discordTag: ownFounderCard
      ? (g.account.emeria_discord_id || resolvedDiscord || staff.discord_tag)
      : (resolvedDiscord || staff.discord_tag),
    minecraftPseudo: staff.pseudo,
    grades,
    prevGrades: staff.grades,
    actor: g.account.username,
    actorGrade: g.account.site_grade,
    announce: isPromotion,
  });
  await igSurveil(g.account.minecraft_pseudo ?? g.account.username,
    isPromotion ? 'Carte staff — promotion' : 'Carte staff — modification des grades',
    staff.pseudo, `Avant : ${staff.grades.join(', ') || '—'}\nAprès : ${grades.join(', ')}`);
  return NextResponse.json({ ok: true, siteUsername: staff.site_username ?? link?.username ?? null });
}

/** Modifier les INFOS d'une carte staff (pseudo IG, tag Discord, compte site) — responsable+ */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const g = await requireLevel(RESP_LEVEL);
  if (g instanceof NextResponse) return g;

  const body = await req.json().catch(() => ({}));
  const discordTag = typeof body.discordTag === 'string' ? body.discordTag.trim().replace(/^@/, '') : '';
  if (!discordTag) return NextResponse.json({ error: 'ID ou tag Discord requis.' }, { status: 400 });

  const staff = await getStaff(params.id);
  if (!staff) return NextResponse.json({ error: 'Staff introuvable.' }, { status: 404 });
  if (!(await canManageStaffIdentity(g.account, staff.site_username, staff.pseudo))
      || !staff.grades.every((grade) => canEditCardGrade(g.account.site_grade, grade, g.account.is_founder_chief))) {
    return NextResponse.json({ error: 'Cette fiche dépasse tes droits.' }, { status: 403 });
  }

  const pseudo = typeof body.pseudo === 'string' && body.pseudo.trim() === staff.pseudo
    ? staff.pseudo : await resolveMinecraftPseudo(body.pseudo);
  if (pseudo instanceof NextResponse) return pseudo;
  const siteInput = typeof body.siteUsername === 'string' ? body.siteUsername.trim() : '';
  let siteUsername = siteInput || null;
  if (siteInput && siteInput !== staff.site_username) {
    const { identity, ambiguous } = await lookupPlayerIdentity(siteInput);
    if (ambiguous || !identity || identity.mc_name?.toLowerCase() !== pseudo.toLowerCase()) {
      return NextResponse.json({ error: 'Le compte indiqué doit correspondre au joueur Minecraft de la fiche.' }, { status: 400 });
    }
    siteUsername = identity.username;
  }
  if (isProtected(pseudo) || isProtected(siteUsername) || isProtected(discordTag)) {
    return NextResponse.json({ error: 'Ce compte est protégé.' }, { status: 403 });
  }

  if ((staff.grades.some((grade) => grade === 'fondateur' || grade === 'cofondateur')
      && (pseudo !== staff.pseudo || siteUsername !== staff.site_username || discordTag !== staff.discord_tag))
      || !(await canManageStaffIdentity(g.account, siteUsername, pseudo))) {
    return NextResponse.json({ error: 'Les identités de cette fiche sont protégées.' }, { status: 403 });
  }

  const duplicate = await findActiveStaff(discordTag, pseudo, params.id);
  if (duplicate) return NextResponse.json({ error: 'Une autre fiche utilise déjà ce pseudo ou ce Discord.' }, { status: 409 });

  await updateStaffInfo(params.id, { pseudo, discordTag, siteUsername });
  if ((siteUsername ?? '').toLowerCase() !== (staff.site_username ?? '').toLowerCase()) {
    await syncSiteAccess(staff.site_username, [], undefined, g.account);
    await syncSiteAccess(siteUsername, staff.grades, undefined, g.account);
  }
  await igSurveil(
    g.account.minecraft_pseudo ?? g.account.username,
    'Carte staff — modification des infos',
    staff.pseudo,
    `IG : ${staff.pseudo} → ${pseudo}\nDiscord : ${staff.discord_tag} → ${discordTag}\n` +
      `Site : ${staff.site_username ?? '—'} → ${siteUsername ?? '—'}`,
  );
  return NextResponse.json({ ok: true });
}

/** Retirer du staff → repasse joueur partout — responsable+ */
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const g = await requireLevel(RESP_LEVEL);
  if (g instanceof NextResponse) return g;

  const target = await getStaff(params.id);
  if (!target) return NextResponse.json({ error: 'Staff introuvable.' }, { status: 404 });
  if (!target.grades.every((grade) => canEditCardGrade(g.account.site_grade, grade, g.account.is_founder_chief))
      || !(await canManageStaffIdentity(g.account, target.site_username, target.pseudo))) {
    return NextResponse.json({ error: 'Cette fiche staff est protégée.' }, { status: 403 });
  }

  const removed = await removeStaff(params.id);
  if (!removed) return NextResponse.json({ error: 'Staff introuvable.' }, { status: 404 });

  await syncSiteAccess(removed.site_username, [], removed.pseudo, g.account); // accès site -> joueur
  await queueAction({
    type: 'staff.remove',
    discordTag: removed.discord_tag,
    minecraftPseudo: removed.pseudo,
    grades: [],
    prevGrades: removed.grades,
    actor: g.account.username,
    actorGrade: g.account.site_grade,
  });
  await igSurveil(g.account.minecraft_pseudo ?? g.account.username,
    'Carte staff — retrait du staff', removed.pseudo, `Grades retirés : ${removed.grades.join(', ') || '—'}`);
  return NextResponse.json({ ok: true });
}
