import { db, hasDatabase } from '@xo/db';

/**
 * Dossiers du panel (ex « Liens utiles »).
 *
 * Arborescence libre : chaque nœud est soit un DOSSIER, soit un contenu
 * (lien, note texte ou image). Les cases de premier niveau sont les GRADES
 * (supermodo, admin, responsable…) : un nœud de premier niveau a parent_id null
 * et porte le grade auquel il appartient. Les enfants héritent du grade de leur
 * racine (dénormalisé dans la colonne `grade`) pour que le filtre de visibilité
 * reste trivial.
 *
 * Visibilité : un grade voit son dossier et TOUS ceux en dessous, jamais au-dessus
 * (vrai niveau du grade, le Super-Modo n'est PAS remonté Admin ici).
 *
 * Les images ne sont PAS stockées en base : elles passent par /api/upload
 * (hébergées sur une release GitHub) et on ne garde que l'URL publique.
 */

export type FolderKind = 'folder' | 'link' | 'text' | 'image';

export interface FolderNode {
  id: string;
  parent_id: string | null;
  grade: string;
  kind: FolderKind;
  name: string;
  url: string | null;
  body: string | null;
  created_by: string | null;
  created_at: string;
}

export async function ensureFolderTable(): Promise<void> {
  await db()`create table if not exists panel_folders (
    id bigserial primary key,
    parent_id bigint references panel_folders(id) on delete cascade,
    grade text not null,
    kind text not null,
    name text not null,
    url text,
    body text,
    created_by text,
    created_at timestamptz not null default now()
  )`.catch(() => {});
  await db()`create index if not exists panel_folders_parent_idx on panel_folders (parent_id)`.catch(() => {});
  await db()`create index if not exists panel_folders_grade_idx on panel_folders (grade)`.catch(() => {});
  await db()`create table if not exists app_config (k text primary key, v text)`.catch(() => {});
}

/**
 * Reprend une seule fois les anciens « liens utiles » : chaque lien devient un
 * contenu de type lien au premier niveau du dossier de son grade. L'ancienne
 * table useful_links n'est PAS supprimée (on garde tout l'existant).
 */
export async function backfillFromLinks(): Promise<void> {
  const flag = await db()<{ v: string }[]>`select v from app_config where k = 'folders_backfilled' limit 1`.catch(() => []);
  if (flag[0]?.v) return;
  const old = await db()<{ title: string; url: string; grade: string; created_by: string | null }[]>`
    select title, url, grade, created_by from useful_links
  `.catch(() => [] as { title: string; url: string; grade: string; created_by: string | null }[]);
  for (const l of old) {
    await db()`
      insert into panel_folders (parent_id, grade, kind, name, url, created_by)
      values (null, ${l.grade}, 'link', ${l.title}, ${l.url}, ${l.created_by ?? null})
    `.catch(() => {});
  }
  await db()`
    insert into app_config (k, v) values ('folders_backfilled', '1')
    on conflict (k) do update set v = excluded.v
  `.catch(() => {});
}

/** Tous les nœuds (petite échelle : filtrage de visibilité fait côté appelant). */
export async function listAllNodes(): Promise<FolderNode[]> {
  if (!hasDatabase()) return [];
  return db()<FolderNode[]>`
    select id::text, parent_id::text, grade, kind, name, url, body, created_by,
           to_char(created_at, 'DD/MM/YYYY') as created_at
    from panel_folders
    order by (kind = 'folder') desc, name asc
  `.catch(() => [] as FolderNode[]);
}

export async function createNode(n: {
  parentId: string | null;
  grade: string;
  kind: FolderKind;
  name: string;
  url?: string | null;
  body?: string | null;
  createdBy: string;
}): Promise<void> {
  await db()`
    insert into panel_folders (parent_id, grade, kind, name, url, body, created_by)
    values (${n.parentId}, ${n.grade}, ${n.kind}, ${n.name}, ${n.url ?? null}, ${n.body ?? null}, ${n.createdBy})
  `;
}

/** Renvoie un nœud (pour vérifier le grade/parent avant création ou suppression). */
export async function getNode(id: string): Promise<FolderNode | null> {
  const r = await db()<FolderNode[]>`
    select id::text, parent_id::text, grade, kind, name, url, body, created_by,
           to_char(created_at, 'DD/MM/YYYY') as created_at
    from panel_folders where id = ${id} limit 1
  `.catch(() => [] as FolderNode[]);
  return r[0] ?? null;
}

/** Supprime un nœud et toute sa descendance (ON DELETE CASCADE). */
export async function removeNode(id: string): Promise<void> {
  await db()`delete from panel_folders where id = ${id}`;
}
