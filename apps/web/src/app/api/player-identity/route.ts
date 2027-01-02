import { NextResponse } from 'next/server';
import { requireLevel } from '@/lib/guard';
import { resolveMinecraftPseudo } from '@/lib/playerIdentity';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const g = await requireLevel(0);
  if (g instanceof NextResponse) return g;
  const pseudo = await resolveMinecraftPseudo(new URL(req.url).searchParams.get('pseudo'));
  if (pseudo instanceof NextResponse) return pseudo;
  return NextResponse.json({ pseudo }, { headers: { 'Cache-Control': 'no-store' } });
}
