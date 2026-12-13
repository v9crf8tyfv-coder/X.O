import { NextResponse } from 'next/server';
import { requireRealLevel, ADMIN_LEVEL } from '@/lib/guard';
import { addRecord } from '@/lib/staff';
import { igSurveil } from '@/lib/igSurveil';

export const runtime = 'nodejs';

/** Ajouter un warn / blame / note à un staff — admin+ (pas besoin d'être resp) */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const g = await requireRealLevel(ADMIN_LEVEL);
  if (g instanceof NextResponse) return g;

  const { type, reason } = await req.json().catch(() => ({}));
  if (!['warn', 'blame', 'note'].includes(type)) {
    return NextResponse.json({ error: 'Type invalide.' }, { status: 400 });
  }
  if (!reason || !reason.trim()) {
    return NextResponse.json({ error: 'Motif requis.' }, { status: 400 });
  }

  await addRecord({
    staffId: params.id,
    type,
    reason: reason.trim(),
    issuedBy: g.account.username,
  });
  await igSurveil(g.account.minecraft_pseudo ?? g.account.username, 'Panel : ' + type + ' ajouté au dossier staff', 'staff #' + params.id, reason.trim());
  return NextResponse.json({ ok: true });
}
