import { NextResponse } from 'next/server';
import { requireLevel, requirePanelSection, RESP_LEVEL } from '@/lib/guard';
import {
  listStaff,
  countRemovedStaff,
  createStaff,
  syncSiteAccess,
  canManageStaffIdentity,
  queueAction,
  isProtected,
  findActiveStaff,
  setStaffGrades,
} from '@/lib/staff';
import { canEditCardGrade, canManageStaffRecords, canViewStaffRecord } from '@/lib/panelPermissions';
import { ensureFormationFor } from '@/lib/formations';
import { lookupPlayerIdentity, resolveMinecraftPseudo } from '@/lib/playerIdentity';
import { igSurveil } from '@/lib/igSurveil';

export const runtime = 'nodejs';

/** Liste des staffs — accessible admin+ (lecture + ajout de warns/blames) */
export async function GET(req: Request) {
  const query = new URL(req.url).searchParams;
  const username = query.get('emeriaUsername');
  if (username !== null) {
    const g = await requireLevel(RESP_LEVEL);
    if (g instanceof NextResponse) return g;
    const { identity: account, ambiguous } = await lookupPlayerIdentity(username.trim());
    if (ambiguous) return NextResponse.json({ error: 'Pseudo ambigu. Essaie l’autre pseudo du compte.' }, { status: 409 });
    if (!account) {
      return NextResponse.json({ error: 'Compte EmeriaMC introuvable.' }, { status: 404 });
    }
    return NextResponse.json({
      username: account.username,
      minecraftPseudo: account.mc_name,
      discordTag: account.discord_id ? account.discord_tag || account.discord_id : null,
    });
  }
  const g = await requirePanelSection('staff');
  if (g instanceof NextResponse) return g;
  const cards = await listStaff();
  const staff = cards.map((card) => canManageStaffRecords(g.account.site_grade) && canViewStaffRecord(g.account.site_grade, card.grades)
    ? card : { ...card, records: [] });
  if (query.get('summary') === '1') {
    const removed = await countRemovedStaff();
    return NextResponse.json({ staff, removed });
  }
  return NextResponse.json(staff);
}

/** Ajouter un staff — responsable+ uniquement (le "+" est bloqué pour les admins) */
export async function POST(req: Request) {
  const g = await requireLevel(RESP_LEVEL);
  if (g instanceof NextResponse) return g;

  const body = await req.json().catch(() => null);
  const { emeriaUsername, grades } = body ?? {};
  let { minecraftPseudo, discordTag, siteUsername } = body ?? {};
  let discordId: string | undefined;

  if (emeriaUsername !== undefined) {
    const { identity: account, ambiguous } = typeof emeriaUsername === 'string' && emeriaUsername.trim()
      ? await lookupPlayerIdentity(emeriaUsername.trim())
      : { identity: null, ambiguous: false };
    if (ambiguous) return NextResponse.json({ error: 'Pseudo ambigu. Essaie l’autre pseudo du compte.' }, { status: 409 });
    if (!account) {
      return NextResponse.json({ error: 'Compte EmeriaMC introuvable.' }, { status: 404 });
    }
    if (!account.mc_name || !account.mc_uuid) {
      return NextResponse.json(
        { error: 'Le membre doit lier Minecraft à son Compte EmeriaMC.' },
        { status: 400 },
      );
    }
    minecraftPseudo = account.mc_name;
    if (account.discord_id) {
      discordTag = account.discord_tag || account.discord_id;
      discordId = account.discord_id;
    } else {
      discordTag = typeof discordTag === 'string' ? discordTag.trim().replace(/^@/, '') : '';
      if (!/^(?:\d{17,20}|[a-z0-9_.]{2,32}|[^\s#@]{2,32}#\d{4})$/i.test(discordTag)) {
        return NextResponse.json({ error: 'Renseigne un ID ou un tag Discord valide.' }, { status: 400 });
      }
      if (/^\d{17,20}$/.test(discordTag)) discordId = discordTag;
    }
    siteUsername = account.username;
  }
  if (emeriaUsername === undefined) {
    const resolved = await resolveMinecraftPseudo(minecraftPseudo);
    if (resolved instanceof NextResponse) return resolved;
    minecraftPseudo = resolved;
  }
  if (typeof minecraftPseudo !== 'string' || !minecraftPseudo.trim()
      || typeof discordTag !== 'string' || !discordTag.trim()
      || (siteUsername != null && typeof siteUsername !== 'string')) {
    return NextResponse.json(
      { error: 'Pseudo Minecraft et tag Discord sont requis.' },
      { status: 400 },
    );
  }
  if (!Array.isArray(grades) || grades.length === 0) {
    return NextResponse.json({ error: 'Choisis au moins un grade.' }, { status: 400 });
  }
  if (isProtected(minecraftPseudo) || isProtected(discordTag) || isProtected(siteUsername)) {
    return NextResponse.json(
      { error: 'Ce compte est protégé et ne peut pas être ajouté au staff.' },
      { status: 403 },
    );
  }

  if (!grades.every((x) => typeof x === 'string' && canEditCardGrade(g.account.site_grade, x, g.account.is_founder_chief))) {
    return NextResponse.json(
      { error: 'Un des grades dépasse tes droits (ou est interdit ici).' },
      { status: 403 },
    );
  }

  if (!(await canManageStaffIdentity(g.account, siteUsername, minecraftPseudo))) {
    return NextResponse.json({ error: 'Cette identité staff est protégée.' }, { status: 403 });
  }

  // Déjà staff ? → on complète la fiche existante au lieu d'en créer une 2ᵉ
  const existing = await findActiveStaff(discordTag, minecraftPseudo);
  if (existing) {
    if (emeriaUsername !== undefined && (
      existing.pseudo.toLowerCase() !== minecraftPseudo.toLowerCase()
      || existing.discord_tag.toLowerCase() !== discordTag.toLowerCase()
      || (existing.site_username && existing.site_username.toLowerCase() !== siteUsername.toLowerCase())
    )) {
      return NextResponse.json(
        { error: 'Une fiche staff utilise déjà une de ces identités. Vérifie la fiche existante.' },
        { status: 409 },
      );
    }
    if (!existing.grades.every((grade) => canEditCardGrade(g.account.site_grade, grade, g.account.is_founder_chief))) {
      return NextResponse.json({ error: 'Les grades de cette fiche dépassent tes droits.' }, { status: 403 });
    }
    if (!(await canManageStaffIdentity(g.account, existing.site_username, existing.pseudo))) {
      return NextResponse.json({ error: 'Cette fiche staff est protégée.' }, { status: 403 });
    }
    const merged = [...new Set([...existing.grades, ...grades])];
    await setStaffGrades(existing.id, merged, emeriaUsername !== undefined ? { username: siteUsername, discordId } : undefined);
    await ensureFormationFor(merged, existing.pseudo); // formation auto si Modérateur Test
    await syncSiteAccess(existing.site_username ?? (siteUsername || null), merged, existing.pseudo, g.account);
    await queueAction({
      type: 'staff.apply',
      discordTag: existing.discord_tag,
      minecraftPseudo: existing.pseudo,
      grades: merged,
      prevGrades: existing.grades,
      actor: g.account.username,
      actorGrade: g.account.site_grade,
      announce: false,
    });
    await igSurveil(g.account.minecraft_pseudo ?? g.account.username,
      'Carte staff — grades ajoutés', existing.pseudo, `Grades : ${merged.join(', ')}`);
    return NextResponse.json({ ...existing, grades: merged });
  }

  const staff = await createStaff({
    minecraftPseudo,
    discordTag,
    discordId,
    siteUsername: siteUsername || null,
    grades,
  });
  await ensureFormationFor(grades, minecraftPseudo); // formation auto si Modérateur Test

  // Sync accès site (par pseudo site) + file d'attente Discord/IG (bot)
  await syncSiteAccess(siteUsername || null, grades, minecraftPseudo, g.account);
  await queueAction({
    type: 'staff.apply',
    discordTag,
    minecraftPseudo,
    grades,
    prevGrades: [],
    actor: g.account.username,
    actorGrade: g.account.site_grade,
    announce: true, // nouveau staff → félicitations
  });
  await igSurveil(g.account.minecraft_pseudo ?? g.account.username,
    'Carte staff — ajout', minecraftPseudo, `Grades : ${grades.join(', ')}`);

  return NextResponse.json(staff);
}
