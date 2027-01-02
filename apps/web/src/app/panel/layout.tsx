import Link from 'next/link';
import { Lock, ShieldAlert, ArrowLeft } from 'lucide-react';
import { hasPanelAccess, panelRoleFor } from '@/lib/panelPermissions';
import { getCurrentAccount } from '@/lib/auth';
import { publicAccount } from '@/lib/accounts';
import { readPanelAccess } from '@/lib/panelAccess';
import type { ReactNode } from 'react';
import PanelClient from './PanelClient';

export const dynamic = 'force-dynamic';

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const { isSiteBlocked } = await import('@/lib/siteLock');
  if (await isSiteBlocked()) {
    return (
      <div className="denied">
        <div className="denied-card">
          <div className="denied-icon">
            <Lock size={28} strokeWidth={2} />
          </div>
          <h1>Panel verrouillé</h1>
          <p>Le panel est temporairement verrouillé par le propriétaire.</p>
        </div>
      </div>
    );
  }
  const account = await getCurrentAccount();

  // Accès refusé : pas connecté, ou pas de grade staff valide (joueur = pas d'accès)
  const panelGrade = account ? panelRoleFor(account.site_grade, account.site_grades) : 'joueur';
  const hasAccess = account !== null && hasPanelAccess(panelGrade)
    && !!account.emeria_account_id && !!account.emeria_mc_uuid;

  if (!hasAccess) {
    return (
      <div className="denied">
        <div className="denied-card">
          <div className="denied-icon denied-icon-danger">
            <ShieldAlert size={28} strokeWidth={2} />
          </div>
          <h1>Accès refusé</h1>
          <p>
            {account
              ? !account.emeria_mc_uuid ? 'Lie ton compte Microsoft depuis ton Compte EmeriaMC.' : 'Ton grade ne donne pas accès au panel.'
              : 'Tu dois être connecté avec un compte autorisé.'}
          </p>
          <Link href="/" className="btn-launch">
            <ArrowLeft size={16} />
            Retour à l’accueil
          </Link>
        </div>
      </div>
    );
  }

  return (
    <PanelClient account={publicAccount(account!)} panelGrade={panelGrade} initialAccess={await readPanelAccess()}>
      {children}
    </PanelClient>
  );
}
