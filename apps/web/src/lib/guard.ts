import { NextResponse } from 'next/server';
import { getGrade, GRADES, ALL_GRADES, OPRESP_RP_KEY, panelLevel } from '@xo/shared';
import { getCurrentAccount } from './auth';
import { isSiteBlocked } from './siteLock';
import type { Account } from './accounts';

export const ADMIN_LEVEL = GRADES.admin.level;
export const SUPERMODO_LEVEL = GRADES.supermodo.level;
export const RESP_LEVEL = GRADES.responsable.level;
export const FOUNDER_LEVEL = GRADES.cofondateur.level;

/** Peut accéder à la gestion RP : responsable et + OU porteur du grade OPResp.RP. */
export function canManageRp(account: Account): boolean {
  const level = getGrade(account.site_grade).level;
  return level >= RESP_LEVEL || (account.site_grades ?? []).includes(OPRESP_RP_KEY);
}

/** Garde API pour la section RP (resp+ ou OPResp.RP). */
export async function requireRp(): Promise<{ account: Account } | NextResponse> {
  if (await isSiteBlocked()) return NextResponse.json({ error: 'Site verrouillé.' }, { status: 503 });
  const account = await getCurrentAccount();
  if (!account) return NextResponse.json({ error: 'Non connecté.' }, { status: 401 });
  if (!canManageRp(account)) return NextResponse.json({ error: 'Accès refusé.' }, { status: 403 });
  return { account };
}

/**
 * Un manager (de niveau `managerLevel`) peut-il attribuer/retirer le grade `g`
 * dans la Gestion Staff ? Règle : strictement en dessous de son niveau, jamais
 * fonda/co-fonda. (=> responsable réservé aux fondateurs, resp ne touche pas resp.)
 */
export function canAssignGrade(g: string, managerLevel: number): boolean {
  if (g === 'fondateur' || g === 'cofondateur') return false;
  if (!ALL_GRADES[g]) return false;
  return getGrade(g).level < managerLevel;
}

/**
 * Garde pour les routes API : vérifie la connexion + le niveau de grade.
 * Retourne { account } si OK, ou une NextResponse d'erreur sinon.
 */
export async function requireLevel(
  minLevel: number,
): Promise<{ account: Account } | NextResponse> {
  if (await isSiteBlocked()) {
    return NextResponse.json({ error: 'Site verrouillé.' }, { status: 503 });
  }
  const account = await getCurrentAccount();
  if (!account) {
    return NextResponse.json({ error: 'Non connecté.' }, { status: 401 });
  }
  // Accès panel : le Super-Modo compte comme Admin (panelLevel).
  const level = panelLevel(account.site_grade);
  if (level < minLevel) {
    return NextResponse.json({ error: 'Accès refusé.' }, { status: 403 });
  }
  return { account };
}

/**
 * Comme requireLevel mais avec le niveau RÉEL du grade (le Super-Modo n'est PAS remonté à
 * Admin). À utiliser pour les "cartes staff" (Gestion Staff / dossiers), seul endroit où le
 * Super-Modo ne doit PAS avoir les accès d'un Admin.
 */
export async function requireRealLevel(
  minLevel: number,
): Promise<{ account: Account } | NextResponse> {
  if (await isSiteBlocked()) {
    return NextResponse.json({ error: 'Site verrouillé.' }, { status: 503 });
  }
  const account = await getCurrentAccount();
  if (!account) {
    return NextResponse.json({ error: 'Non connecté.' }, { status: 401 });
  }
  if (getGrade(account.site_grade).level < minLevel) {
    return NextResponse.json({ error: 'Accès refusé.' }, { status: 403 });
  }
  return { account };
}

/**
 * Mode simulation : un fondateur chef (Xtazzking / Orionyx84) peut prévisualiser une
 * section « comme » un grade donné via ?sim=<grade>. On renvoie ce grade simulé UNIQUEMENT
 * s'il provient d'un fondateur chef et correspond à un grade connu ; sinon le grade réel.
 * Ne change jamais l'autorisation d'accès (la garde l'a déjà vérifiée) — sert seulement à
 * filtrer la visibilité des données comme le ferait ce grade.
 */
export function simViewerGrade(account: Account, req: Request): string {
  try {
    const sim = new URL(req.url).searchParams.get('sim');
    if (sim && account.is_founder_chief && ALL_GRADES[sim]) return sim;
  } catch {
    /* URL invalide : grade réel */
  }
  return account.site_grade;
}
