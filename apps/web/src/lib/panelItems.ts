import { db } from '@xo/db';

export type PanelItemKind = 'folder' | 'link' | 'image' | 'text';

export interface PanelItem {
  id: number;
  grade: string;
  parent_id: number | null;
  kind: PanelItemKind;
  title: string;
  url: string | null;
  body: string | null;
}

export async function ensurePanelItemsTable(): Promise<void> {
  await db()`create table if not exists panel_items (
    id bigserial primary key,
    grade text not null,
    parent_id bigint,
    kind text not null,
    title text not null,
    url text,
    body text,
    created_by text,
    created_at timestamptz not null default now()
  )`.catch(() => {});
}

export async function listPanelItems(): Promise<PanelItem[]> {
  await ensurePanelItemsTable();
  return db()<PanelItem[]>`
    select id, grade, parent_id, kind, title, url, body
    from panel_items
    order by created_at asc
  `;
}

export async function createPanelItem(input: {
  grade: string;
  parentId: number | null;
  kind: PanelItemKind;
  title: string;
  url?: string | null;
  body?: string | null;
  createdBy: string;
}): Promise<number> {
  await ensurePanelItemsTable();
  const rows = await db()<{ id: number }[]>`
    insert into panel_items (grade, parent_id, kind, title, url, body, created_by)
    values (${input.grade}, ${input.parentId}, ${input.kind}, ${input.title},
            ${input.url ?? null}, ${input.body ?? null}, ${input.createdBy})
    returning id
  `;
  return rows[0].id;
}

export async function updatePanelItem(
  id: number,
  patch: { title: string; url?: string | null; body?: string | null },
): Promise<void> {
  await ensurePanelItemsTable();
  await db()`
    update panel_items set
      title = ${patch.title},
      url = ${patch.url ?? null},
      body = ${patch.body ?? null}
    where id = ${id}
  `;
}

/** Supprime l'élément et, si c'est un dossier, tout ce qu'il contient (récursif). */
export async function removePanelItem(id: number): Promise<void> {
  await ensurePanelItemsTable();
  await db()`
    with recursive sub as (
      select id from panel_items where id = ${id}
      union all
      select p.id from panel_items p join sub on p.parent_id = sub.id
    )
    delete from panel_items where id in (select id from sub)
  `;
}
