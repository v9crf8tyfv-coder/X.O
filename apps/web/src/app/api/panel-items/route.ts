import { NextResponse } from 'next/server';
import { getGrade } from '@xo/shared';
import { requireRealLevel, SUPERMODO_LEVEL, ADMIN_LEVEL } from '@/lib/guard';
import {
  listPanelItems,
  createPanelItem,
  updatePanelItem,
  removePanelItem,
} from '@/lib/panelItems';
import { viewLevelFor } from '@/lib/foldersData';
import { igSurveil } from '@/lib/igSurveil';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KINDS = new Set(['folder', 'link', 'image', 'text']);

/** Contenu visible : les cases que l'on voit (son grade et en dessous). */
export async function GET() {
  const g = await requireRealLevel(0);
  if (g instanceof NextResponse) return g;
  const myLevel = getGrade(g.account.site_grade).level;
  const items = await listPanelItems();
  return NextResponse.json(items.filter((it) => myLevel >= viewLevelFor(it.grade)));
}

/** Ajout d'un dossier ou d'un contenu — Super-Modo et au-dessus (niveau réel). */
export async function POST(req: Request) {
  const g = await requireRealLevel(SUPERMODO_LEVEL);
  if (g instanceof NextResponse) return g;
  const myLevel = getGrade(g.account.site_grade).level;
  const b = await req.json().catch(() => ({}));
  const kind = String(b.kind || '');
  if (!KINDS.has(kind)) return NextResponse.json({ error: 'Type invalide.' }, { status: 400 });
  const grade = String(b.grade || '');
  if (!grade) return NextResponse.json({ error: 'Grade requis.' }, { status: 400 });
  if (myLevel < viewLevelFor(grade)) {
    return NextResponse.json({ error: 'Case non visible.' }, { status: 403 });
  }
  const title = String(b.title || '').trim();
  if (!title) return NextResponse.json({ error: 'Titre requis.' }, { status: 400 });
  const parentId = b.parentId == null ? null : Number(b.parentId);
  if (kind !== 'folder' && !parentId) {
    return NextResponse.json({ error: 'Dossier parent requis.' }, { status: 400 });
  }
  let url: string | null = null;
  let body: string | null = null;
  if (kind === 'link' || kind === 'image') {
    url = String(b.url || '').trim();
    if (!url) return NextResponse.json({ error: 'Lien requis.' }, { status: 400 });
  }
  if (kind === 'text') {
    body = String(b.body || '').trim();
    if (!body) return NextResponse.json({ error: 'Texte requis.' }, { status: 400 });
  }
  const id = await createPanelItem({
    grade,
    parentId,
    kind: kind as 'folder' | 'link' | 'image' | 'text',
    title,
    url,
    body,
    createdBy: g.account.username,
  });
  await igSurveil(
    g.account.minecraft_pseudo ?? g.account.username,
    'Dossiers : ajout',
    kind + ' ' + title,
    'case ' + grade,
  );
  return NextResponse.json({ ok: true, id });
}

/** Modifier un dossier ou un contenu — Super-Modo et au-dessus. */
export async function PATCH(req: Request) {
  const g = await requireRealLevel(SUPERMODO_LEVEL);
  if (g instanceof NextResponse) return g;
  const b = await req.json().catch(() => ({}));
  const id = Number(b.id);
  if (!id) return NextResponse.json({ error: 'id requis.' }, { status: 400 });
  const title = String(b.title || '').trim();
  if (!title) return NextResponse.json({ error: 'Titre requis.' }, { status: 400 });
  await updatePanelItem(id, {
    title,
    url: b.url != null ? String(b.url) : null,
    body: b.body != null ? String(b.body) : null,
  });
  return NextResponse.json({ ok: true });
}

/** Supprimer un dossier (et son contenu) ou un contenu — Admin et au-dessus. */
export async function DELETE(req: Request) {
  const g = await requireRealLevel(ADMIN_LEVEL);
  if (g instanceof NextResponse) return g;
  const id = Number(new URL(req.url).searchParams.get('id'));
  if (!id) return NextResponse.json({ error: 'id requis.' }, { status: 400 });
  await removePanelItem(id);
  await igSurveil(
    g.account.minecraft_pseudo ?? g.account.username,
    'Dossiers : suppression',
    'item ' + id,
    '',
  );
  return NextResponse.json({ ok: true });
}
