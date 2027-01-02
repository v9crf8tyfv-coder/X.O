import { db } from '@xo/db';
import { NextResponse } from 'next/server';
import { requirePanelSection } from '@/lib/guard';
import { deleteRecord } from '@/lib/staff';
import { canManageStaffRecords, canViewStaffRecord } from '@/lib/panelPermissions';
import { igSurveil } from '@/lib/igSurveil';

export const runtime = 'nodejs';

/** Supprimer un warn/blame/note — admin+ */
export async function DELETE(_req: Request, { params }: { params: { recordId: string } }) {
  const g = await requirePanelSection('staff');
  if (g instanceof NextResponse) return g;
  if (!canManageStaffRecords(g.account.site_grade)) return NextResponse.json({ error: 'Accès refusé.' }, { status: 403 });
  const [staff] = await db()<{ grades: string[] }[]>`
    select s.grades from staff_records r join staff s on s.id = r.staff_id
    where r.id::text = ${params.recordId} and s.active = true
  `;
  if (!staff) return NextResponse.json({ error: 'Note introuvable.' }, { status: 404 });
  if (!canViewStaffRecord(g.account.site_grade, staff.grades)) return NextResponse.json({ error: 'Dossier protégé.' }, { status: 403 });
  await deleteRecord(params.recordId);
  await igSurveil(g.account.minecraft_pseudo ?? g.account.username, 'Panel : note de dossier staff supprimée', 'note #' + params.recordId);
  return NextResponse.json({ ok: true });
}
