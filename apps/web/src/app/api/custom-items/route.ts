import { resolveMinecraftPseudo } from '@/lib/playerIdentity';
import { NextResponse } from 'next/server';
import { db } from '@xo/db';
import { requireLevel, ADMIN_LEVEL } from '@/lib/guard';
import { igSurveil } from '@/lib/igSurveil';

export const runtime = 'nodejs';

interface Enchant { id: string; lvl: number }

// Migration exécutée UNE SEULE FOIS par instance (jamais dans les chemins chauds :
// le mod sonde for=game toutes les 12s -> un ALTER à chaque appel bloquait la table).
let migrated = false;
async function ensure(): Promise<void> {
  if (migrated) return;
  migrated = true;
  await db()`create table if not exists custom_items (
    id serial primary key,
    item text not null,
    name text,
    lore jsonb,
    enchants jsonb,
    target text not null,
    status text not null default 'pending',
    created_at timestamptz not null default now()
  )`.catch(() => {});
  await db()`alter table custom_items add column if not exists head text`.catch(() => {});
  await db()`alter table custom_items add column if not exists glint boolean default false`.catch(() => {});
  await db()`alter table custom_items add column if not exists rarity text`.catch(() => {});
  await db()`alter table custom_items add column if not exists texture text`.catch(() => {});
  await db()`alter table custom_items add column if not exists cmd int`.catch(() => {});
  // Bibliothèque PERSISTANTE des textures pixel (non purgée) : cmd stable = custom_model_data.
  await db()`create table if not exists custom_textures (
    cmd serial primary key, texture text not null, label text, created_at timestamptz not null default now()
  )`.catch(() => {});
  // Purge unique : on vide tout l'historique accumulé (items déjà livrés). Ne garde que l'attente réelle.
  await db()`delete from custom_items where status <> 'pending'`.catch(() => {});
}

const idRe = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

// Renvoie un tableau, que la valeur soit déjà un tableau jsonb ou une chaîne JSON.
function asArr<T = unknown>(v: unknown): T[] {
  if (Array.isArray(v)) return v as T[];
  if (typeof v === 'string') { try { const p = JSON.parse(v); return Array.isArray(p) ? p : []; } catch { return []; } }
  return [];
}

// GET ?for=game (mod, public) : items en attente. GET (fonda) : liste récente.
export async function GET(req: Request) {
  await ensure();
  const url = new URL(req.url);
  if (url.searchParams.get('for') === 'game') {
    const rows = await db()<{ id: number; item: string; name: string | null; lore: unknown; enchants: unknown; target: string; head: string | null; glint: boolean | null; rarity: string | null; texture: string | null; cmd: number | null }[]>`
      select id, item, name, lore, enchants, target, head, glint, rarity, texture, cmd from custom_items where status = 'pending' order by id limit 50`;
    const gives = rows.map((r) => ({
      id: r.id,
      item: r.item,
      name: r.name ?? '',
      lore: asArr<string>(r.lore),
      enchants: asArr<{ id: string; lvl: number }>(r.enchants),
      target: r.target,
      head: r.head ?? '',
      glint: !!r.glint,
      rarity: r.rarity ?? '',
      texture: r.texture ?? '',
      cmd: r.cmd ?? 0,
    }));
    const res = NextResponse.json({ gives });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  }
  const g = await requireLevel(ADMIN_LEVEL);
  if (g instanceof NextResponse) return g;
  const rows = await db()<{ id: number; item: string; name: string | null; enchants: unknown; target: string; status: string }[]>`
    select id, item, name, enchants, target, status, created_at
    from custom_items order by created_at desc limit 50`;
  const items = rows.map((r) => ({ ...r, enchants: asArr<{ id: string; lvl: number }>(r.enchants) }));
  return NextResponse.json({ items });
}

// POST : soit le mod marque des items traités ({done:[ids]}), soit un fonda crée un give.
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  await ensure();

  // Marquage "traité" par le mod (pas d'auth : simple changement de statut).
  if (Array.isArray(b.done)) {
    const ids = b.done.map((n: unknown) => Number(n)).filter((n: number) => Number.isInteger(n) && n > 0);
    for (const id of ids) {
      // On SUPPRIME la ligne une fois l'item livré (plus d'historique qui s'accumule et prend de la place).
      await db()`delete from custom_items where id = ${id}`.catch(() => {});
    }
    return NextResponse.json({ ok: true, done: ids.length });
  }

  // Création (fonda uniquement).
  const guard = await requireLevel(ADMIN_LEVEL);
  if (guard instanceof NextResponse) return guard;

  const item = String(b.item || '').trim().toLowerCase();
  const name = String(b.name || '').trim() || null;
  if (!idRe.test(item)) return NextResponse.json({ error: "ID d'item invalide (ex. minecraft:netherite_pickaxe)." }, { status: 400 });
  const target = await resolveMinecraftPseudo(b.target);
  if (target instanceof NextResponse) return target;

  const lore: string[] = Array.isArray(b.lore)
    ? b.lore.map((s: unknown) => String(s ?? '')).filter((s: string) => s.length > 0).slice(0, 12)
    : [];
  const enchants: Enchant[] = Array.isArray(b.enchants)
    ? b.enchants
        .map((e: { id?: unknown; lvl?: unknown }) => ({ id: String(e?.id ?? '').trim().toLowerCase(), lvl: Math.floor(Number(e?.lvl) || 1) }))
        .filter((e: Enchant) => idRe.test(e.id) && e.lvl > 0)
        .slice(0, 20)
    : [];

  const headInput = typeof b.head === 'string' ? b.head.trim() : '';
  const head = headInput ? await resolveMinecraftPseudo(headInput) : null;
  if (head instanceof NextResponse) return head;
  const glint = !!b.glint;
  const rarities = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'collector'];
  const rarity = rarities.includes(String(b.rarity)) ? String(b.rarity) : null;
  // Texture pixel (data URL PNG) : item donné en carte. Cap de taille (16x16 reste minuscule).
  const rawTex = typeof b.texture === 'string' ? b.texture : '';
  const texture = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(rawTex) && rawTex.length <= 200000 ? rawTex : null;

  // Item PIXEL : on enregistre la texture dans la bibliothèque persistante et on récupère son
  // custom_model_data (cmd) stable. Le mod donne alors un papier + ce cmd, et le resource pack
  // EmeriaItems (reconstruit depuis custom_textures) affiche le dessin.
  let cmd: number | null = null;
  if (texture) {
    const tr = await db()<{ cmd: number }[]>`insert into custom_textures (texture, label) values (${texture}, ${name}) returning cmd`.catch(() => [] as { cmd: number }[]);
    cmd = tr[0]?.cmd ?? null;
  }

  await db()`
    insert into custom_items (item, name, lore, enchants, target, head, glint, rarity, texture, cmd)
    values (${item}, ${name}, ${JSON.stringify(lore)}::jsonb, ${JSON.stringify(enchants)}::jsonb, ${target}, ${head}, ${glint}, ${rarity}, ${texture}, ${cmd})`;
  await igSurveil(guard.account.minecraft_pseudo ?? guard.account.username, 'Panel : item custom donné', target, (name || item));
  // Item PIXEL : on reconstruit + republie EmeriaItems.zip pour que la texture soit dispo
  // immédiatement (sinon le joueur reçoit un papier nu tant que le pack n'est pas à jour).
  if (texture) {
    try { const { buildItemsPack } = await import('@/lib/itemsPack'); await buildItemsPack(); }
    catch (e) { console.error('[items pack]', e instanceof Error ? e.message : e); }
  }
  return NextResponse.json({ ok: true });
}

// DELETE ?id= (fonda) : retire un give de la file.
export async function DELETE(req: Request) {
  const g = await requireLevel(ADMIN_LEVEL);
  if (g instanceof NextResponse) return g;
  const id = Number(new URL(req.url).searchParams.get('id'));
  if (!id) return NextResponse.json({ error: 'id manquant' }, { status: 400 });
  await ensure();
  await db()`delete from custom_items where id = ${id}`;
  await igSurveil(g.account.minecraft_pseudo ?? g.account.username, 'Panel : item custom retiré de la file', String(id));
  return NextResponse.json({ ok: true });
}
