import { NextResponse } from 'next/server';
import { requirePanelSection } from '@/lib/guard';
import { addRecord, getStaff } from '@/lib/staff';
import { canManageStaffRecords, canViewStaffRecord } from '@/lib/panelPermissions';
import { igSurveil } from '@/lib/igSurveil';

export const runtime = 'nodejs';

/** Ajouter un warn / blame / note à un staff — admin+ (pas besoin d'être resp) */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const g = await requirePanelSection('staff');
  if (g instanceof NextResponse) return g;
  if (!canManageStaffRecords(g.account.site_grade)) return NextResponse.json({ error: 'Accès refusé.' }, { status: 403 });

  const staff = await getStaff(params.id);
  if (!staff) return NextResponse.json({ error: 'Fiche introuvable.' }, { status: 404 });
  if (!canViewStaffRecord(g.account.site_grade, staff.grades)) return NextResponse.json({ error: 'Dossier protégé.' }, { status: 403 });

  const { type, reason } = await req.json().catch(() => ({}));
  if (!['warn', 'blame', 'note'].includes(type)) {
    return NextResponse.json({ error: 'Type invalide.' }, { status: 400 });
  }
  if (typeof reason !== 'string' || !reason.trim()) {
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
