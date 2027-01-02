import { db } from '@xo/db';

/** Config d'accès : { sectionId: [grades autorisés] }. Stockée dans app_config (k/v). */
export async function readPanelAccess(): Promise<Record<string, string[]>> {
  try {
    const r = await db()<{ v: string }[]>`select v from app_config where k = 'panel_access' limit 1`;
    return r[0]?.v ? (JSON.parse(r[0].v) as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

