import { NextResponse } from 'next/server';
import {
  findOrProvisionFromEmeria,
  MinecraftLinkRequired,
  publicAccount,
} from '@/lib/accounts';
import { setSession } from '@/lib/session';
import { isSiteBlocked } from '@/lib/siteLock';
import { db } from '@xo/db';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (await isSiteBlocked()) {
    return NextResponse.json({ error: 'Site verrouillé. Réessaie plus tard.' }, { status: 503 });
  }
  const { username, password } = await req.json().catch(() => ({}));
  if (!username || !password) {
    return NextResponse.json({ error: 'Identifiant et mot de passe requis.' }, { status: 400 });
  }

  // 1. Authentification principale : Compte EmeriaMC (pseudo ou email)
  let emeriaAccount;
  try {
    emeriaAccount = await findOrProvisionFromEmeria(username, password);
  } catch (error) {
    if (error instanceof MinecraftLinkRequired) return NextResponse.json({ error: error.message }, { status: 403 });
    throw error;
  }
  if (emeriaAccount) {
    if (!emeriaAccount.emeria_mc_uuid || !emeriaAccount.emeria_account_id) {
      return NextResponse.json({ error: 'Lie ton compte Microsoft depuis ton Compte EmeriaMC.' }, { status: 403 });
    }
    setSession(emeriaAccount.id);
    await db()`update accounts set last_login_at = now() where id = ${emeriaAccount.id}`.catch(
      () => {},
    );
    return NextResponse.json(publicAccount(emeriaAccount));
  }

  return NextResponse.json({ error: 'Identifiant ou mot de passe incorrect.' }, { status: 401 });
}
