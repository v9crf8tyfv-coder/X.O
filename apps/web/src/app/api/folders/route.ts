import { NextResponse } from 'next/server';
import { getGrade, ALL_GRADES, GRADES } from '@xo/shared';
import { requireRealLevel, ADMIN_LEVEL, simViewerGrade } from '@/lib/guard';
import {
  ensureFolderTable,
  backfillFromLinks,
  listAllNodes,
  createNode,
  getNode,
  removeNode,
  type FolderKind,
} from '@/lib/folders';
import { igSurveil } from '@/lib/igSurveil';

export const runtime = 'nodejs';

// Accès à la section : tout le staff (chacun voit son dossier et en dessous).
const VIEW_LEVEL = GRADES.betatesteur.level;
const KINDS: FolderKind[] = ['folder', 'link', 'text', 'image'];

/** Liste les nœuds visibles : grade du nœud <= vrai niveau du spectateur. */
export async function GET(req: Request) {
  const g = await requireRealLevel(VIEW_LEVEL);
  if (g instanceof NextResponse) return g;
  await ensureFolderTable();
  await backfillFromLinks();
  const viewerGrade = simViewerGrade(g.account, req);
  const myLevel = getGrade(viewerGrade).level;
  const nodes = (await listAllNodes()).filter((n) => getGrade(n.grade).level <= myLevel);
  return NextResponse.json(nodes);
}

/** Créer un dossier ou un contenu — admin et au-dessus (vrai niveau), décision à affiner. */
export async function POST(req: Request) {
  const g = await requireRealLevel(ADMIN_LEVEL);
  if (g instanceof NextResponse) return g;
  const myLevel = getGrade(g.account.site_grade).level;

  const b = (await req.json().catch(() => ({}))) as {
    parentId?: string | null;
    grade?: string;
    kind?: string;
    name?: string;
    url?: string;
    body?: string;
  };

  const kind = String(b.kind ?? '') as FolderKind;
  const name = String(b.name ?? '').trim();
  if (!KINDS.includes(kind)) return NextResponse.json({ error: 'Type invalide.' }, { status: 400 });
  if (!name) return NextResponse.json({ error: 'Nom requis.' }, { status: 400 });

  const url = b.url ? String(b.url).trim() : null;
  const body = b.body ? String(b.body) : null;
  if ((kind === 'link' || kind === 'image') && !url) {
    return NextResponse.json({ error: kind === 'image' ? 'Image requise.' : 'Lien requis.' }, { status: 400 });
  }
  if (kind === 'text' && !body) return NextResponse.json({ error: 'Texte requis.' }, { status: 400 });

  // Grade du nœud : hérité du parent, sinon fourni (création au premier niveau d'un grade).
  let grade: string;
  const parentId = b.parentId ? String(b.parentId) : null;
  if (parentId) {
    const parent = await getNode(parentId);
    if (!parent || parent.kind !== 'folder') {
      return NextResponse.json({ error: 'Dossier parent introuvable.' }, { status: 400 });
    }
    grade = parent.grade;
  } else {
    grade = String(b.grade ?? '');
    if (grade !== 'joueur' && !ALL_GRADES[grade]) {
      return NextResponse.json({ error: 'Grade invalide.' }, { status: 400 });
    }
  }
  // On ne gère que son dossier et ceux en dessous (jamais au-dessus de soi).
  if (getGrade(grade).level > myLevel) {
    return NextResponse.json({ error: 'Tu ne peux pas gérer un grade au-dessus du tien.' }, { status: 403 });
  }

  await createNode({ parentId, grade, kind, name, url, body, createdBy: g.account.username });
  await igSurveil(
    g.account.minecraft_pseudo ?? g.account.username,
    'Panel : ajout dossier/contenu',
    `${kind} « ${name} »`,
    `grade ${grade}`,
  );
  return NextResponse.json({ ok: true });
}

/** Supprimer un nœud et sa descendance — admin et au-dessus, dans son périmètre de grade. */
export async function DELETE(req: Request) {
  const g = await requireRealLevel(ADMIN_LEVEL);
  if (g instanceof NextResponse) return g;
  const myLevel = getGrade(g.account.site_grade).level;
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id requis.' }, { status: 400 });
  const node = await getNode(id);
  if (!node) return NextResponse.json({ ok: true });
  if (getGrade(node.grade).level > myLevel) {
    return NextResponse.json({ error: 'Hors de ton périmètre.' }, { status: 403 });
  }
  await removeNode(id);
  await igSurveil(
    g.account.minecraft_pseudo ?? g.account.username,
    'Panel : suppression dossier/contenu',
    `${node.kind} « ${node.name} »`,
    `grade ${node.grade}`,
  );
  return NextResponse.json({ ok: true });
}
