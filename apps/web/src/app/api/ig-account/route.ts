import { NextResponse } from 'next/server';
import { lookupPlayerIdentity } from '@/lib/playerIdentity';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const headers = { 'Cache-Control': 'no-store' };
  const secret = process.env.IG_ACTION_SECRET;
  if (!secret || req.headers.get('x-ig-secret') !== secret) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers });
  }
  const pseudo = new URL(req.url).searchParams.get('pseudo')?.trim() ?? '';
  if (!pseudo || pseudo.length > 64) {
    return NextResponse.json({ error: 'Pseudo invalide.' }, { status: 400, headers });
  }
  const { identity, ambiguous } = await lookupPlayerIdentity(pseudo);
  if (ambiguous) return NextResponse.json({ error: 'Pseudo ambigu.' }, { status: 409, headers });
  if (!identity) return NextResponse.json({ error: 'Compte introuvable.' }, { status: 404, headers });
  return NextResponse.json({ username: identity.username, minecraftPseudo: identity.mc_name }, { headers });
}
