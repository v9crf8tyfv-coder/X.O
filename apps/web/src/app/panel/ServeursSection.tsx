'use client';

import Link from 'next/link';
import { panelSectionHref } from '@/lib/panelSections';
import XoSelect from '@/components/XoSelect';
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Drama, Gamepad2, MessageSquare } from 'lucide-react';
import { getGrade } from '@xo/shared';
import { GradeBadge } from './GradeBadge';
import PlaylistSection from './PlaylistSection';

interface AutoRole {
  id: string;
  role_id: string;
  label: string | null;
}
interface DiscordRole {
  id: string;
  name: string;
  color: number;
  position: number;
}
interface Staff {
  id: string;
  pseudo: string;
  discord_tag: string;
  site_username: string | null;
  grades: string[];
}

const EFFECTIF_GRADES = ['responsable', 'admin', 'dev', 'modo', 'buildeur', 'com'];

export default function ServeursSection({ discord, sub }: { discord: boolean; sub?: string }) {
  const serversHref = panelSectionHref('serveurs');
  const discordHref = `${serversHref}/discord`;

  const [autoRoles, setAutoRoles] = useState<AutoRole[]>([]);
  const [discordRoles, setDiscordRoles] = useState<DiscordRole[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [error, setError] = useState('');
  const [pickGrade, setPickGrade] = useState('');
  const load = useCallback(async () => {
    try {
      const [ar, st, dr] = await Promise.all([
        fetch('/api/serveurs/autoroles'),
        fetch('/api/staff'),
        fetch('/api/serveurs/discord-roles'),
      ]);
      if (ar.ok) setAutoRoles(await ar.json());
      if (st.ok) setStaff(await st.json());
      if (dr.ok) setDiscordRoles(await dr.json());
    } catch {
      setError('Impossible de contacter le serveur.');
    }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 90_000); // refresh auto 1min30, STOP si onglet caché
    return () => clearInterval(t);
  }, [load]);

  async function addAutoRole() {
    const role = discordRoles.find((r) => r.id === pickGrade);
    if (!role) return;
    setError('');
    const response = await fetch('/api/serveurs/autoroles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roleId: role.id, label: role.name }),
    });
    if (!response.ok) {
      setError((await response.json().catch(() => ({}))).error ?? 'Impossible d’ajouter le rôle.');
      return;
    }
    setPickGrade('');
    await load();
  }
  async function removeAutoRole(roleId: string) {
    setError('');
    const response = await fetch(`/api/serveurs/autoroles?roleId=${roleId}`, { method: 'DELETE' });
    if (!response.ok) {
      setError((await response.json().catch(() => ({}))).error ?? 'Impossible de retirer le rôle.');
      return;
    }
    setAutoRoles((roles) => roles.filter((role) => role.role_id !== roleId));
  }
  // ---------- Accueil : 2 cartes ----------
  if (!discord) {
    return (
      <div className="site-section">
        <h2>Gestion Serveurs</h2>
        <p className="site-sub">Configure les serveurs liés au panel.</p>
        <div className="list-rows">
          <Link className="pt-row staff-card-link" href={discordHref}>
            <span className="pt-staff">
              <MessageSquare size={16} /> <strong>Discord</strong>
              <span className="pt-grade">Rôles auto + effectif</span>
            </span>
            <span className="pt-rowtotal">›</span>
          </Link>
          <button className="pt-row is-disabled" disabled>
            <span className="pt-staff">
              <Gamepad2 size={16} /> <strong>IG</strong>
              <span className="pt-grade">À venir (serveur Minecraft)</span>
            </span>
            <span className="pt-rowtotal">bientôt</span>
          </button>
        </div>
      </div>
    );
  }

  // ---------- Discord : sous-catégories ----------
  if (!sub) {
    return (
      <div className="site-section">
        <Link className="back-btn" href={serversHref}>← Gestion Serveurs</Link>
        <h2>Discord</h2>
        <div className="list-rows">
          <Link className="pt-row staff-card-link" href={`${discordHref}/roles`}>
            <span className="pt-staff"><Drama size={16} /> <strong>Rôles à l’arrivée</strong></span>
            <span className="pt-rowtotal">›</span>
          </Link>
          <Link className="pt-row staff-card-link" href={`${discordHref}/effectif`}>
            <span className="pt-staff"><MessageSquare size={16} /> <strong>Effectif Discord</strong></span>
            <span className="pt-rowtotal">›</span>
          </Link>
          <Link className="pt-row staff-card-link" href={`${discordHref}/playlist`}>
            <span className="pt-staff"><Gamepad2 size={16} /> <strong>Playerlist Minecraft</strong></span>
            <span className="pt-rowtotal">›</span>
          </Link>
        </div>
      </div>
    );
  }

  // ---------- Playlist (fusionnée ici) ----------
  if (sub === 'playlist') {
    return (
      <div className="site-section">
        <Link className="back-btn" href={discordHref}>← Discord</Link>
        <PlaylistSection />
      </div>
    );
  }

  return (
    <div className="site-section">
      <Link className="back-btn" href={discordHref}>← Discord</Link>
      {error && <div className="form-error">{error}</div>}

      {sub === 'roles' && (
        <>
          <h2>Rôles à l’arrivée</h2>
          <p className="site-sub">
            Ces rôles sont donnés à chaque membre qui rejoint le serveur. La liste se met à jour
            automatiquement avec les rôles créés/supprimés sur Discord.
          </p>
          <div className="record-add">
            <XoSelect value={pickGrade} onChange={(e) => setPickGrade(e.target.value)}>
              <option value="">— Choisir un rôle —</option>
              {discordRoles.filter((r) => !autoRoles.some((a) => a.role_id === r.id)).length === 0 && (
                <option value="" disabled>
                  {discordRoles.length === 0 ? '(rôles Discord indisponibles)' : '(tous déjà ajoutés)'}
                </option>
              )}
              {discordRoles
                .filter((r) => !autoRoles.some((a) => a.role_id === r.id))
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
            </XoSelect>
            <button type="button" className="btn-accent" disabled={!pickGrade} onClick={addAutoRole}>
              Ajouter
            </button>
          </div>
          <div className="record-list">
            {autoRoles.length === 0 && <p className="site-sub">Aucun rôle auto.</p>}
            {autoRoles.map((r) => {
              const live = discordRoles.find((d) => d.id === r.role_id);
              const deleted = discordRoles.length > 0 && !live;
              return (
                <div className="record" key={r.id}>
                  <span className="record-reason" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {live?.name || r.label || r.role_id}
                    {deleted && (
                      <>
                        <AlertTriangle size={13} />
                        <span>supprimé du Discord</span>
                      </>
                    )}
                  </span>
                  <button className="chip locked" onClick={() => removeAutoRole(r.role_id)}>
                    Retirer
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {sub === 'effectif' && (
        <>
          <h2>Effectif Discord</h2>
          <p className="site-sub">Les grades se modifient dans Gestion Staff.</p>
          {EFFECTIF_GRADES.map((gk) => {
            const members = staff.filter(
              (s) =>
                s.grades.includes(gk) &&
                !s.grades.some((x) => getGrade(x).level > getGrade(gk).level),
            );
            return (
              <div className="eff-grade" key={gk}>
                <div className="eff-grade-head">
                  <GradeBadge gk={gk} />
                  <strong style={{ color: `#${getGrade(gk).color}` }}>{getGrade(gk).label}</strong>
                  <span className="site-sub">({members.length})</span>
                </div>
                <div className="eff-members">
                  {members.length === 0 ? (
                    <span className="site-sub">Aucun membre</span>
                  ) : (
                    <div className="list-rows">
                      {members.map((m) => (
                        <div className="list-row" key={m.id}>
                          <span className="pt-staff">
                            <GradeBadge gk={gk} /> <strong>{m.pseudo}</strong>
                          </span>
                          <span className="pt-rowtotal">{m.discord_tag}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
