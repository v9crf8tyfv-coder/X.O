import { NextResponse } from 'next/server';
import { getGrade, ALL_GRADES, panelLevel } from '@xo/shared';
import { requireLevel, FOUNDER_LEVEL, ADMIN_LEVEL } from '@/lib/guard';
import { listLinks, addLink, removeLink } from '@/lib/links';
import { igSurveil } from '@/lib/igSurveil';

export const runtime = 'nodejs';

/** Liste les liens visibles : ceux destinés à SON grade ou EN DESSOUS (admin+) */
export async function GET() {
  const g = await requireLevel(ADMIN_LEVEL); // admin et au-dessus
  if (g instanceof NextResponse) return g;
  const myLevel = panelLevel(g.account.site_grade); // Super-Modo = Admin sur le panel
  const links = await listLinks();
  return NextResponse.json(links.filter((l) => getGrade(l.grade).level <= myLevel));
}

/** Ajouter un lien — admin et au-dessus (la suppression, elle, reste aux fondateurs). */
export async function POST(req: Request) {
  const g = await requireLevel(ADMIN_LEVEL);
  if (g instanceof NextResponse) return g;
  const myLevel = panelLevel(g.account.site_grade); // Super-Modo = Admin sur le panel
  const { title, url, grade } = await req.json().catch(() => ({}));
  if (!title || !url || !grade) {
    return NextResponse.json({ error: 'Titre, lien et grade requis.' }, { status: 400 });
  }
  if (grade !== 'joueur' && !ALL_GRADES[grade]) {
    return NextResponse.json({ error: 'Grade invalide.' }, { status: 400 });
  }
  // On ne peut destiner un lien qu'à un grade <= son propre niveau (sinon lien invisible pour soi).
  if (getGrade(grade).level > myLevel) {
    return NextResponse.json({ error: 'Tu ne peux pas cibler un grade au-dessus du tien.' }, { status: 403 });
  }
  await addLink(String(title), String(url), String(grade), g.account.username);
  await igSurveil(g.account.minecraft_pseudo ?? g.account.username, 'Panel : ajout de lien utile', String(title), 'grade cible ' + String(grade));
  return NextResponse.json({ ok: true });
}

/** Supprimer un lien — fondateurs uniquement */
export async function DELETE(req: Request) {
  const g = await requireLevel(FOUNDER_LEVEL);
  if (g instanceof NextResponse) return g;
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id requis.' }, { status: 400 });
  await removeLink(id);
  return NextResponse.json({ ok: true });
}
