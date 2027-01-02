import { NextResponse } from 'next/server';
import { getGrade, GRADES, ALL_GRADES, OPRESP_RP_KEY, panelLevel, isFounderTier } from '@xo/shared';
import { getCurrentAccount } from './auth';
import { canOpenPanelSection, hasPanelAccess, panelRoleFor } from './panelPermissions';
import { readPanelAccess } from './panelAccess';
import { isSiteBlocked } from './siteLock';
import type { Account } from './accounts';

export const ADMIN_LEVEL = GRADES.admin.level;
export const SUPERMODO_LEVEL = GRADES.supermodo.level;
export const RESP_LEVEL = GRADES.responsable.level;
export const FOUNDER_LEVEL = GRADES.cofondateur.level;

type PanelGuard = { account: Account } | NextResponse;

async function requirePanelAccount(): Promise<PanelGuard> {
  if (await isSiteBlocked()) return NextResponse.json({ error: 'Site verrouillé.' }, { status: 503 });
  const account = await getCurrentAccount();
  if (!account) return NextResponse.json({ error: 'Non connecté.' }, { status: 401 });
  const panelGrade = panelRoleFor(account.site_grade, account.site_grades);
  if (!account.emeria_account_id || !account.emeria_mc_uuid || !hasPanelAccess(panelGrade)) {
    return NextResponse.json({ error: 'Compte Microsoft lié et grade autorisé requis.' }, { status: 403 });
  }
  return { account: { ...account, site_grade: panelGrade } };
}

export async function requirePanelSection(section: string): Promise<PanelGuard> {
  const g = await requirePanelAccount();
  if (g instanceof NextResponse) return g;
  const access = section === 'fond' ? await readPanelAccess() : {};
  if (!canOpenPanelSection(section, g.account.site_grade, access)
      && !(section === 'rp' && g.account.site_grades.includes(OPRESP_RP_KEY))) {
    return NextResponse.json({ error: 'Accès refusé.' }, { status: 403 });
  }
  return g;
}

export function canManageRp(account: Account): boolean {
  return canOpenPanelSection('rp', account.site_grade) || account.site_grades.includes(OPRESP_RP_KEY);
}

export async function requireRp(): Promise<PanelGuard> {
  return requirePanelSection('rp');
}

export { canAssignGrade } from './staffGradePolicy';

/**
 * Garde pour les routes API : vérifie la connexion + le niveau de grade.
 * Retourne { account } si OK, ou une NextResponse d'erreur sinon.
 */
export async function requireLevel(
  minLevel: number,
): Promise<{ account: Account } | NextResponse> {
  const g = await requirePanelAccount();
  if (g instanceof NextResponse) return g;
  const { account } = g;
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
  const g = await requirePanelAccount();
  if (g instanceof NextResponse) return g;
  const { account } = g;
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
    if (sim && isFounderTier(account.site_grade) && Object.hasOwn(ALL_GRADES, sim)) return sim;
  } catch {
    /* URL invalide : grade réel */
  }
  return account.site_grade;
}
