import { NextResponse } from 'next/server';
import { db } from '@xo/db';
import { getGrade, isFounderTier, GRADES } from '@xo/shared';
import { requireLevel, ADMIN_LEVEL, simViewerGrade } from '@/lib/guard';

export const runtime = 'nodejs';

/** Niveau du grade le plus haut d'un staff. */
function topLevel(grades: string[]): number {
  return Math.max(0, ...grades.map((g) => getGrade(g).level));
}

/** Un viewer (grade) peut-il voir ce staff ? (resp: < cofonda ; admin: < resp ; super-modo: < super-modo ; fonda: tout) */
function canSee(viewerGrade: string, staffGrades: string[]): boolean {
  if (isFounderTier(viewerGrade)) return true;
  const vlvl = getGrade(viewerGrade).level;
  const slvl = topLevel(staffGrades);
  if (vlvl >= GRADES.responsable.level) return slvl < GRADES.responsable.level; // resp: pas fonda/cofonda
  if (vlvl >= GRADES.admin.level) return slvl <= GRADES.admin.level; // admin: pas resp+
  // Super-Modo : voit les staffs strictement INFÉRIEURS à lui (son propre suivi est ajouté à part dans le GET).
  if (vlvl >= GRADES.supermodo.level) return slvl < GRADES.supermodo.level;
  return false;
}

/** Lundi (YYYY-MM-DD) de la semaine contenant `d` (ou aujourd'hui). */
function mondayOf(d?: string): string {
  const base = d ? new Date(d + 'T12:00:00') : new Date();
  const day = (base.getDay() + 6) % 7; // 0 = lundi
  base.setDate(base.getDate() - day);
  return base.toISOString().slice(0, 10);
}
function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Temps de jeu des staffs visibles, pour une semaine. Admin+ */
export async function GET(req: Request) {
  const g = await requireLevel(ADMIN_LEVEL);
  if (g instanceof NextResponse) return g;

  const url = new URL(req.url);
  const monday = mondayOf(url.searchParams.get('week') ?? undefined);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const sunday = days[6]!;

  const staff = await db()<
    { id: string; pseudo: string; discord_id: string | null; grades: string[] }[]
  >`select id, pseudo, discord_id, grades from staff where active = true`;

  // Les fondateurs ne sont pas dans "staff" -> on les ajoute depuis "accounts"
  // (ils ne seront visibles que par les fonda, via canSee).
  const founders = await db()<{ id: string; pseudo: string; grade: string }[]>`
    select id::text as id, minecraft_pseudo as pseudo, site_grade as grade
    from accounts
    where site_grade in ('fondateur', 'cofondateur') and minecraft_pseudo is not null
  `;
  const seen = new Set(staff.map((s) => s.pseudo.toLowerCase()));
  const foundersAsStaff = founders
    .filter((f) => !seen.has(f.pseudo.toLowerCase()))
    .map((f) => ({
      id: `acc-${f.id}`,
      pseudo: f.pseudo,
      discord_id: null as string | null,
      grades: [f.grade],
    }));

  // Grade « vu » : réel, ou simulé si un fondateur chef prévisualise (?sim=<grade>).
  const viewer = simViewerGrade(g.account, req);
  const simulating = Boolean(url.searchParams.get('sim')) && isFounderTier(g.account.site_grade);
  const selfPseudo = (g.account.minecraft_pseudo ?? '').toLowerCase();
  // On voit TOUJOURS son propre suivi — SAUF en simulation, où « soi » = le fonda (pas le grade
  // prévisualisé) : on s'en tient alors à ce que le grade simulé verrait via canSee. Plus tous les
  // staffs visibles selon le grade (Super-Modo = strictement inférieurs, Admin = sous Responsable…).
  const visible = [...staff, ...foundersAsStaff].filter((s) => {
    const isSelf = selfPseudo !== '' && s.pseudo.toLowerCase() === selfPseudo;
    if (isSelf && !simulating) return true;
    return canSee(viewer, s.grades);
  });
  const pseudos = visible.map((s) => s.pseudo);

  // Minutes par (pseudo, jour)
  const pt = pseudos.length
    ? await db()<{ pseudo: string; day: string; minutes: number }[]>`
        select pseudo, to_char(day,'YYYY-MM-DD') as day, minutes from playtime
        where day between ${monday} and ${sunday} and pseudo = any(${pseudos})
      `
    : [];

  // Absences chevauchant la semaine — matchées par PSEUDO (comme le reste du système),
  // pas par discord_id : sinon les fonda (discord_id null) et les absences posées par
  // quelqu'un d'autre ne s'affichaient jamais dans le temps de jeu.
  const absPseudos = pseudos.map((p) => p.toLowerCase());
  const abs = absPseudos.length
    ? await db()<{ tag: string; start_date: string; end_date: string }[]>`
        select lower(discord_tag) as tag,
               to_char(start_date,'YYYY-MM-DD') as start_date,
               to_char(end_date,'YYYY-MM-DD') as end_date
        from absences
        where lower(discord_tag) = any(${absPseudos})
          -- SEULEMENT les absences ACTIVES : une absence finie/supprimée (status != active)
          -- ne doit plus marquer le staff « absent » (sinon orange en boucle pour toujours).
          and status = 'active'
          -- une absence DOIT avoir de vraies dates : sinon (dates nulles) elle marquait
          -- le staff « absent » de l'an 1 à l'an 9999, donc absent toutes les semaines.
          and start_date is not null and end_date is not null
          and start_date <= ${sunday}
          and end_date >= ${monday}
      `.catch(() => [])
    : [];

  const rows = visible
    .map((s) => {
      const perDay: Record<string, number> = {};
      for (const d of days) perDay[d] = 0;
      for (const r of pt) if (r.pseudo === s.pseudo) perDay[r.day] = r.minutes;
      const pseudoLower = s.pseudo.toLowerCase();
      const absentDays = days.filter((d) =>
        abs.some((a) => a.tag === pseudoLower && a.start_date <= d && a.end_date >= d),
      );
      const total = Object.values(perDay).reduce((a, b) => a + b, 0);
      return { id: s.id, pseudo: s.pseudo, grades: s.grades, perDay, absentDays, total };
    })
    .sort((a, b) => topLevel(b.grades) - topLevel(a.grades) || b.total - a.total);

  return NextResponse.json({ monday, days, staff: rows });
}
