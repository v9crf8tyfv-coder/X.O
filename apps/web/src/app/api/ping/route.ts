import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Endpoint ULTRA-LEGER pour le keep-alive (ping cron externe, ex cron-job.org).
 * But : reveiller le service Render (free) qui s'endort apres 15 min sans requete,
 * pour que la 1re action IG / connexion bot ne parte plus en cold start (~60 s).
 * Contrairement a /api/health (Postgres + MySQL + RCON + FTP), ici on ne touche a
 * RIEN : pas de base, pas de reseau, juste 200 "ok". A pinger toutes les ~10 min.
 */
export function GET() {
  return NextResponse.json(
    { ok: true, service: 'xo-panel-web', t: Date.now() },
    { headers: { 'cache-control': 'no-store' } },
  );
}
