import { db } from '@xo/db';
import { NextResponse } from 'next/server';

export interface PlayerIdentity {
  username: string;
  mc_name: string | null;
  mc_uuid: string | null;
  discord_id: string | null;
  discord_tag: string | null;
}

export async function lookupPlayerIdentity(value: string) {
  const identities = await db()<PlayerIdentity[]>`
    select username, mc_name, mc_uuid, discord_id, discord_tag
    from site_accounts
    where lower(username) = lower(${value}) or lower(mc_name) = lower(${value})
    limit 2
  `;
  return { identity: identities.length === 1 ? identities[0] : null, ambiguous: identities.length > 1 };
}

export async function resolveMinecraftPseudo(value: unknown): Promise<string | NextResponse> {
  const input = typeof value === 'string' ? value.trim() : '';
  if (!input || input.length > 64) {
    return NextResponse.json({ error: 'Pseudo Minecraft ou EmeriaMC requis.' }, { status: 400 });
  }
  const { identity, ambiguous } = await lookupPlayerIdentity(input);
  if (ambiguous) {
    return NextResponse.json({ error: 'Ce pseudo correspond à plusieurs comptes. Essaie leur autre pseudo.' }, { status: 409 });
  }
  if (identity?.mc_name) return identity.mc_name;
  if (identity) {
    return NextResponse.json({ error: 'Ce compte EmeriaMC n’a pas de Minecraft lié.' }, { status: 400 });
  }
  if (/^[A-Za-z0-9_]{1,16}$/.test(input)) return input;
  return NextResponse.json({ error: 'Pseudo Minecraft invalide ou Compte EmeriaMC introuvable.' }, { status: 400 });
}
