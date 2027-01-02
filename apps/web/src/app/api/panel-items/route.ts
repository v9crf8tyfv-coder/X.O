import { NextResponse } from 'next/server';
import { requirePanelSection } from '@/lib/guard';
import { canViewDossier } from '@/lib/panelPermissions';
import {
  listPanelItems,
  createPanelItem,
  updatePanelItem,
  removePanelItem,
} from '@/lib/panelItems';
import { igSurveil } from '@/lib/igSurveil';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KINDS = new Set(['folder', 'link', 'image', 'text']);

/** Contenu visible : les cases que l'on voit (son grade et en dessous). */
export async function GET() {
  const g = await requirePanelSection('liens');
  if (g instanceof NextResponse) return g;
  const items = await listPanelItems();
  return NextResponse.json(items.filter((it) => canViewDossier(g.account.site_grade, it.grade)));
}

/** Ajout d'un dossier ou d'un contenu — Super-Modo et au-dessus (niveau réel). */
export async function POST(req: Request) {
  const g = await requirePanelSection('liens');
  if (g instanceof NextResponse) return g;
  const b = await req.json().catch(() => ({}));
  const kind = String(b.kind || '');
  if (!KINDS.has(kind)) return NextResponse.json({ error: 'Type invalide.' }, { status: 400 });
  const grade = String(b.grade || '');
  if (!grade) return NextResponse.json({ error: 'Grade requis.' }, { status: 400 });
  if (!canViewDossier(g.account.site_grade, grade)) {
    return NextResponse.json({ error: 'Case non visible.' }, { status: 403 });
  }
  const title = String(b.title || '').trim();
  if (!title) return NextResponse.json({ error: 'Titre requis.' }, { status: 400 });
  const parentId = b.parentId == null ? null : Number(b.parentId);
  if (kind !== 'folder' && !parentId) {
    return NextResponse.json({ error: 'Dossier parent requis.' }, { status: 400 });
  }
  if (parentId !== null) {
    const parent = (await listPanelItems()).find((item) => Number(item.id) === parentId);
    if (!parent || parent.kind !== 'folder' || parent.grade !== grade) {
      return NextResponse.json({ error: 'Dossier parent invalide.' }, { status: 400 });
    }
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
  const g = await requirePanelSection('liens');
  if (g instanceof NextResponse) return g;
  const b = await req.json().catch(() => ({}));
  const id = Number(b.id);
  if (!id) return NextResponse.json({ error: 'id requis.' }, { status: 400 });
  const title = String(b.title || '').trim();
  if (!title) return NextResponse.json({ error: 'Titre requis.' }, { status: 400 });
  const item = (await listPanelItems()).find((entry) => Number(entry.id) === id);
  if (!item || !canViewDossier(g.account.site_grade, item.grade)) return NextResponse.json({ error: 'Dossier introuvable ou protégé.' }, { status: 404 });
  await updatePanelItem(id, {
    title,
    url: b.url != null ? String(b.url) : null,
    body: b.body != null ? String(b.body) : null,
  });
  return NextResponse.json({ ok: true });
}

/** Supprimer un dossier (et son contenu) ou un contenu — Admin et au-dessus. */
export async function DELETE(req: Request) {
  const g = await requirePanelSection('liens');
  if (g instanceof NextResponse) return g;
  const id = Number(new URL(req.url).searchParams.get('id'));
  if (!id) return NextResponse.json({ error: 'id requis.' }, { status: 400 });
  const item = (await listPanelItems()).find((entry) => Number(entry.id) === id);
  if (!item || !canViewDossier(g.account.site_grade, item.grade)) return NextResponse.json({ error: 'Dossier introuvable ou protégé.' }, { status: 404 });
  await removePanelItem(id);
  await igSurveil(
    g.account.minecraft_pseudo ?? g.account.username,
    'Dossiers : suppression',
    'item ' + id,
    '',
  );
  return NextResponse.json({ ok: true });
}
