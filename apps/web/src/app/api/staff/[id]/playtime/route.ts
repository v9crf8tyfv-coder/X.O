import { NextResponse } from 'next/server';
import { db } from '@xo/db';
import { requirePanelSection } from '@/lib/guard';
import { getStaff } from '@/lib/staff';

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const g = await requirePanelSection('suivis');
  if (g instanceof NextResponse) return g;
  const staff = await getStaff(params.id);
  if (!staff) return NextResponse.json({ error: 'Fiche introuvable.' }, { status: 404 });
  const [activity] = await db()<{ total: string; recent: string }[]>`
    select coalesce(sum(minutes), 0)::text as total,
           coalesce(sum(minutes) filter (where day >= current_date - 6), 0)::text as recent
    from playtime where lower(pseudo) = lower(${staff.pseudo})
  `;
  return NextResponse.json({ total: Number(activity.total), recent: Number(activity.recent) });
}
