'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  Coins,
  Crown,
  Download,
  Eye,
  Flag,
  Landmark,
  RefreshCw,
  Scale,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';

interface TopPlayer {
  name: string;
  balance: number;
}

interface TopNation {
  key: string;
  name: string;
  leader: string;
  bank: number;
  members: number;
}

interface SupplyPoint {
  day: string;
  total: number;
  playersTotal: number;
  serverBank: number;
  nationsTotal: number;
  eventBanksTotal: number;
  totalDebt: number;
  playerCount: number;
  avgBalance: number;
  medianBalance: number;
  gini: number;
  flows: Record<string, number>;
}

interface LatestSnapshot extends SupplyPoint {
  updatedAt: string;
  topPlayers: TopPlayer[];
  topNations: TopNation[];
}

interface EconEvent {
  id: number;
  occurredAt: string;
  type: string;
  actor: string;
  target: string;
  amount: number;
  detail: string;
  severity: 'info' | 'warn' | 'alert';
}

interface EconAlert {
  severity: 'warn' | 'alert';
  title: string;
  detail: string;
}

interface EconomyResponse {
  points: SupplyPoint[];
  latest: LatestSnapshot | null;
  events: EconEvent[];
  alerts: EconAlert[];
}

type SubTab = 'overview' | 'flows' | 'rankings' | 'audit';
type ChartMode = 'supply' | 'delta_day' | 'delta_month';
type PeriodRange = 7 | 30 | 90 | 0;
type AuditFilter = 'all' | 'alert' | 'admin' | 'trade' | 'nation';

const GREEN = '#3fb950';
const RED = '#e05252';
const AMBER = '#e09b3d';
const ACCENT = '#7c5cff';
const BLUE = '#4c8dff';
const TEAL = '#2bb6a3';

function fmt(n: number): string {
  return Math.round(n).toLocaleString('fr-FR') + ' $';
}

function fmtSigned(n: number): string {
  const s = n > 0 ? '+' : '';
  return s + Math.round(n).toLocaleString('fr-FR') + ' $';
}

function fmtShort(n: number): string {
  const a = Math.abs(n);
  if (a >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1).replace('.', ',') + 'Md';
  if (a >= 1_000_000) return (n / 1_000_000).toFixed(1).replace('.', ',') + 'M';
  if (a >= 1_000) return (n / 1_000).toFixed(1).replace('.', ',') + 'k';
  return String(Math.round(n));
}

function dayLabel(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

function monthLabel(iso: string): string {
  const [y, m] = iso.split('-');
  const names = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'];
  return `${names[Number(m) - 1] ?? m} ${y.slice(2)}`;
}

function fmtDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

const FLOW_LABELS: Record<string, { label: string; group: 'faucet' | 'sink' | 'volume' }> = {
  faucet_atm: { label: 'ATM (/atm)', group: 'faucet' },
  faucet_admin: { label: 'Création Admin (/OPgive, /OPset)', group: 'faucet' },
  faucet_welcome: { label: 'Bonus bienvenue', group: 'faucet' },
  sink_catalogue: { label: 'Achats Catalogue', group: 'sink' },
  sink_amende: { label: 'Amendes (/setamende)', group: 'sink' },
  sink_admin: { label: 'Retraits Admin (/OPremove)', group: 'sink' },
  sink_mary: { label: 'Dons Mariage (/mary)', group: 'sink' },
  vol_market: { label: 'Marché / HDV', group: 'volume' },
  vol_pay: { label: 'Transferts (/pay)', group: 'volume' },
  vol_trade: { label: 'Échanges (/troc)', group: 'volume' },
  vol_nation: { label: 'Banques Nations', group: 'volume' },
  vol_event: { label: 'Cagnottes Events', group: 'volume' },
};

const EVENT_TYPE_LABELS: Record<string, string> = {
  admin_give: 'Give Admin',
  admin_remove: 'Retrait Admin',
  admin_set: 'SetMoney Admin',
  admin_pay: 'Transfert OP',
  admin_nation_give: 'Banque Nation (OP+)',
  admin_nation_remove: 'Banque Nation (OP-)',
  pay: 'Transfert /pay',
  pay_bank: 'Vers Banque',
  market: 'Achat HDV',
  trade: 'Troc /troc',
  catalogue: 'Catalogue',
  amende: 'Amende',
  nation_deposit: 'Dépôt Nation',
  nation_withdraw: 'Retrait Nation',
  event_payout: 'Gain Event',
};

/** Données de démonstration locales si la DB de test n'a pas encore reçu de snapshots EmeriaCore. */
function buildDemoData(): EconomyResponse {
  const now = new Date();
  const points: SupplyPoint[] = [];
  let players = 4_200_000;
  let bank = 1_150_000;
  let nations = 1_450_000;
  let events = 180_000;

  for (let i = 29; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const wave = Math.sin(i * 0.45) * 85_000;
    const pDelta = Math.round(45_000 + wave + (i === 3 ? 260_000 : 0));
    const bDelta = Math.round(12_000 - wave * 0.25);
    const nDelta = Math.round(18_000 + Math.cos(i * 0.3) * 35_000);
    players = Math.max(500_000, players + pDelta);
    bank = Math.max(200_000, bank + bDelta);
    nations = Math.max(200_000, nations + nDelta);
    events = Math.max(50_000, events + Math.round(Math.sin(i) * 12_000));
    const total = players + bank + nations + events;
    const playerCount = 138 + Math.round((29 - i) * 0.6);
    points.push({
      day: iso,
      total,
      playersTotal: players,
      serverBank: bank,
      nationsTotal: nations,
      eventBanksTotal: events,
      totalDebt: 42_500 + (i % 5) * 3_200,
      playerCount,
      avgBalance: Math.round(players / playerCount),
      medianBalance: Math.round((players / playerCount) * 0.34),
      gini: 0.61 + (i % 4) * 0.015,
      flows: {
        faucet_atm: 95_000 + (i % 6) * 14_000,
        faucet_admin: i === 3 ? 250_000 : i % 9 === 0 ? 35_000 : 0,
        faucet_welcome: 4_500 + (i % 4) * 1_500,
        sink_catalogue: 68_000 + (i % 5) * 11_000,
        sink_amende: 8_500 + (i % 3) * 4_000,
        sink_admin: i % 10 === 0 ? 20_000 : 0,
        sink_mary: 1_200,
        vol_market: 310_000 + (i % 7) * 42_000,
        vol_pay: 185_000 + (i % 5) * 28_000,
        vol_trade: 74_000 + (i % 4) * 15_000,
        vol_nation: 120_000 + (i % 6) * 19_000,
        vol_event: 30_000,
      },
    });
  }

  const last = points[points.length - 1]!;
  const latest: LatestSnapshot = {
    ...last,
    updatedAt: now.toISOString(),
    topPlayers: [
      { name: 'Xtazzking', balance: 685_000 },
      { name: 'Orionyx84', balance: 540_000 },
      { name: '_Azirexx__', balance: 492_000 },
      { name: 'Kaelis_', balance: 318_400 },
      { name: 'NoxValkyr', balance: 274_900 },
      { name: 'LuminaMC', balance: 215_000 },
      { name: 'Drakkar88', balance: 188_200 },
      { name: 'Vexoria', balance: 164_500 },
      { name: 'Soren_FR', balance: 141_000 },
      { name: 'Maelstrom', balance: 118_700 },
    ],
    topNations: [
      { key: 'france', name: 'France', leader: 'Xtazzking', bank: 612_000, members: 14 },
      { key: 'japon', name: 'Japon', leader: 'Orionyx84', bank: 438_500, members: 11 },
      { key: 'italie', name: 'Italie', leader: 'Kaelis_', bank: 295_000, members: 9 },
      { key: 'norvege', name: 'Norvège', leader: 'Drakkar88', bank: 224_000, members: 7 },
      { key: 'grece', name: 'Grèce', leader: 'Vexoria', bank: 171_500, members: 6 },
    ],
  };

  const demoEvents: EconEvent[] = [
    {
      id: 1,
      occurredAt: new Date(now.getTime() - 25 * 60_000).toISOString(),
      type: 'admin_give',
      actor: '_Azirexx__',
      target: 'Banque serveur',
      amount: 150_000,
      detail: '/OPgivemoney serveur',
      severity: 'alert',
    },
    {
      id: 2,
      occurredAt: new Date(now.getTime() - 90 * 60_000).toISOString(),
      type: 'market',
      actor: 'Kaelis_',
      target: 'NoxValkyr',
      amount: 64_000,
      detail: 'HDV: Épée en Netherite',
      severity: 'warn',
    },
    {
      id: 3,
      occurredAt: new Date(now.getTime() - 3 * 3600_000).toISOString(),
      type: 'nation_deposit',
      actor: 'Xtazzking',
      target: 'France',
      amount: 45_000,
      detail: 'Dépôt Nation',
      severity: 'info',
    },
    {
      id: 4,
      occurredAt: new Date(now.getTime() - 6 * 3600_000).toISOString(),
      type: 'amende',
      actor: 'Orionyx84',
      target: 'Soren_FR',
      amount: 25_000,
      detail: 'Amende: grief_spawn',
      severity: 'info',
    },
  ];

  return {
    points,
    latest,
    events: demoEvents,
    alerts: [
      {
        severity: 'alert',
        title: '1 transaction critique enregistrée (aperçu démo)',
        detail: 'Une injection admin de 150 000 $ a été détectée dans le journal.',
      },
    ],
  };
}

function toDeltas(points: SupplyPoint[]): { label: string; delta: number; total: number }[] {
  const out: { label: string; delta: number; total: number }[] = [];
  for (let i = 1; i < points.length; i++) {
    out.push({
      label: points[i]!.day,
      delta: points[i]!.total - points[i - 1]!.total,
      total: points[i]!.total,
    });
  }
  return out;
}

function byMonth(deltas: { label: string; delta: number; total: number }[]): { label: string; delta: number; total: number }[] {
  const map = new Map<string, { delta: number; total: number }>();
  for (const d of deltas) {
    const m = d.label.slice(0, 7);
    const cur = map.get(m);
    map.set(m, { delta: (cur?.delta ?? 0) + d.delta, total: d.total });
  }
  return [...map.entries()].map(([label, v]) => ({ label, delta: v.delta, total: v.total }));
}

export default function EconomieSection() {
  const [raw, setRaw] = useState<EconomyResponse | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [demoMode, setDemoMode] = useState(false);

  const [tab, setTab] = useState<SubTab>('overview');
  const [chartMode, setChartMode] = useState<ChartMode>('supply');
  const [period, setPeriod] = useState<PeriodRange>(30);
  const [flowRange, setFlowRange] = useState<1 | 7 | 30 | 0>(7);
  const [auditFilter, setAuditFilter] = useState<AuditFilter>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await fetch('/api/money-supply');
      if (!r.ok) throw new Error('Accès refusé ou erreur de chargement.');
      const d = (await r.json()) as EconomyResponse;
      setRaw(d);
    } catch (e) {
      setError((e as Error).message || 'Erreur de chargement.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const demoData = useMemo(() => buildDemoData(), []);
  const data = demoMode ? demoData : raw;

  const filteredPoints = useMemo(() => {
    if (!data?.points) return [];
    if (period === 0) return data.points;
    return data.points.slice(-period);
  }, [data, period]);

  const deltaSeries = useMemo(() => {
    const base = toDeltas(filteredPoints);
    return chartMode === 'delta_month' ? byMonth(base) : base.slice(-60);
  }, [filteredPoints, chartMode]);

  const latest = data?.latest ?? null;

  // Variations 24h et 7j
  const metrics = useMemo(() => {
    const pts = data?.points ?? [];
    const cur = pts.length ? pts[pts.length - 1]! : null;
    const prev1 = pts.length >= 2 ? pts[pts.length - 2]! : null;
    const prev7 = pts.length >= 8 ? pts[pts.length - 8]! : pts.length >= 2 ? pts[0]! : null;

    const delta24 = cur && prev1 ? cur.total - prev1.total : null;
    const pct24 = cur && prev1 && prev1.total > 0 ? ((cur.total - prev1.total) / prev1.total) * 100 : null;
    const delta7 = cur && prev7 ? cur.total - prev7.total : null;
    const pct7 = cur && prev7 && prev7.total > 0 ? ((cur.total - prev7.total) / prev7.total) * 100 : null;

    const created = deltaSeries.reduce((s, p) => s + (p.delta > 0 ? p.delta : 0), 0);
    const destroyed = deltaSeries.reduce((s, p) => s + (p.delta < 0 ? -p.delta : 0), 0);

    return { delta24, pct24, delta7, pct7, created, destroyed, net: created - destroyed };
  }, [data, deltaSeries]);

  // Agrégation des flux sur flowRange
  const aggregatedFlows = useMemo(() => {
    const pts = data?.points ?? [];
    const slice = flowRange === 0 ? pts : pts.slice(-flowRange);
    const totals: Record<string, number> = {};
    for (const p of slice) {
      if (!p.flows) continue;
      for (const [k, v] of Object.entries(p.flows)) {
        totals[k] = (totals[k] ?? 0) + (Number(v) || 0);
      }
    }
    const faucets: { key: string; label: string; value: number }[] = [];
    const sinks: { key: string; label: string; value: number }[] = [];
    const volumes: { key: string; label: string; value: number }[] = [];

    for (const [key, meta] of Object.entries(FLOW_LABELS)) {
      const value = totals[key] ?? 0;
      const item = { key, label: meta.label, value };
      if (meta.group === 'faucet') faucets.push(item);
      else if (meta.group === 'sink') sinks.push(item);
      else volumes.push(item);
    }
    faucets.sort((a, b) => b.value - a.value);
    sinks.sort((a, b) => b.value - a.value);
    volumes.sort((a, b) => b.value - a.value);

    const faucetTotal = faucets.reduce((s, x) => s + x.value, 0);
    const sinkTotal = sinks.reduce((s, x) => s + x.value, 0);
    const volumeTotal = volumes.reduce((s, x) => s + x.value, 0);

    return { faucets, sinks, volumes, faucetTotal, sinkTotal, volumeTotal };
  }, [data, flowRange]);

  const filteredEvents = useMemo(() => {
    const list = data?.events ?? [];
    if (auditFilter === 'all') return list;
    if (auditFilter === 'alert') return list.filter((e) => e.severity === 'alert' || e.severity === 'warn');
    if (auditFilter === 'admin') return list.filter((e) => e.type.startsWith('admin_'));
    if (auditFilter === 'trade') return list.filter((e) => ['pay', 'pay_bank', 'market', 'trade', 'catalogue', 'amende'].includes(e.type));
    if (auditFilter === 'nation') return list.filter((e) => e.type.startsWith('nation_') || e.type.startsWith('event_'));
    return list;
  }, [data, auditFilter]);

  function exportCsv() {
    if (!data?.points.length) return;
    const headers = [
      'date', 'total', 'joueurs', 'banque_serveur', 'nations', 'events',
      'dettes', 'comptes_actifs', 'moyenne', 'mediane', 'gini',
    ];
    const rows = data.points.map((p) => [
      p.day, p.total, p.playersTotal, p.serverBank, p.nationsTotal, p.eventBanksTotal,
      p.totalDebt, p.playerCount, p.avgBalance, p.medianBalance, p.gini.toFixed(4),
    ].join(';'));
    const blob = new Blob([[headers.join(';'), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `emeria-economie-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const giniLabel = (g: number) => {
    if (g <= 0) return 'Indisponible';
    if (g < 0.45) return 'Équilibrée';
    if (g < 0.68) return 'Modérée';
    return 'Élevée';
  };

  const giniColor = (g: number) => {
    if (g <= 0) return 'var(--muted)';
    if (g < 0.45) return GREEN;
    if (g < 0.68) return AMBER;
    return RED;
  };

  const hasRealData = (raw?.points.length ?? 0) > 0;

  return (
    <div className="site-section">
      {/* En-tête */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
            <Coins size={20} style={{ color: ACCENT }} />
            Statistiques économiques
          </h2>
          <p className="site-sub" style={{ marginTop: 4 }}>
            Suivi complet de la masse monétaire EmeriaCore : joueurs, banque serveur, nations, flux et détection anti-dupe.
            {latest?.updatedAt && !demoMode && (
              <span style={{ marginLeft: 8, opacity: 0.75 }}>
                Dernière synchro : {fmtDateTime(latest.updatedAt)}
              </span>
            )}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className={demoMode ? 'btn-accent' : 'btn-sec'}
            onClick={() => setDemoMode((v) => !v)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', fontSize: 13 }}
          >
            <Eye size={14} />
            {demoMode ? 'Quitter aperçu' : 'Aperçu démo'}
          </button>
          <button
            type="button"
            className="btn-sec"
            onClick={exportCsv}
            disabled={!data?.points.length}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', fontSize: 13 }}
          >
            <Download size={14} />
            Export CSV
          </button>
          <button
            type="button"
            className="btn-sec"
            onClick={load}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', fontSize: 13 }}
          >
            <RefreshCw size={14} className={loading ? 'spin' : undefined} />
            Actualiser
          </button>
        </div>
      </div>

      {demoMode && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '10px 14px',
            marginBottom: 14,
            borderRadius: 3,
            background: 'rgba(124, 92, 255, 0.12)',
            border: '1px solid rgba(124, 92, 255, 0.45)',
            fontSize: 13,
          }}
        >
          <span>
            <strong>Mode aperçu actif</strong> : données fictives affichées pour visualiser le tableau de bord complet avant la connexion du serveur EmeriaCore.
          </span>
          <button type="button" className="btn-sec" onClick={() => setDemoMode(false)} style={{ padding: '4px 10px', fontSize: 12 }}>
            Données réelles
          </button>
        </div>
      )}

      {/* Sous-navigation */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 18, borderBottom: '1px solid var(--line, rgba(255,255,255,.1))', paddingBottom: 10 }}>
        <SubTabBtn active={tab === 'overview'} onClick={() => setTab('overview')} icon={<Activity size={14} />}>
          Vue globale
        </SubTabBtn>
        <SubTabBtn active={tab === 'flows'} onClick={() => setTab('flows')} icon={<ArrowLeftRight size={14} />}>
          Flux (Entrées / Sorties)
        </SubTabBtn>
        <SubTabBtn active={tab === 'rankings'} onClick={() => setTab('rankings')} icon={<Crown size={14} />}>
          Classements
        </SubTabBtn>
        <SubTabBtn
          active={tab === 'audit'}
          onClick={() => setTab('audit')}
          icon={<ShieldAlert size={14} />}
          badge={(data?.events.filter((e) => e.severity === 'alert').length ?? 0) || undefined}
        >
          Journal & Anti-dupe
        </SubTabBtn>
      </div>

      {error && !demoMode ? (
        <div style={{ padding: 14, borderRadius: 3, border: `1px solid ${RED}`, background: 'rgba(224,82,82,.1)', color: RED }}>
          {error}
        </div>
      ) : loading && !demoMode ? (
        <p className="site-sub">Chargement des données économiques...</p>
      ) : !demoMode && !hasRealData ? (
        <div
          style={{
            padding: 20,
            borderRadius: 3,
            border: '1px solid var(--line, rgba(255,255,255,.12))',
            background: 'var(--surface, #17171d)',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>
            En attente du premier instantané EmeriaCore
          </div>
          <p className="site-sub" style={{ marginBottom: 14 }}>
            Dès qu&apos;au moins un joueur est connecté sur le serveur Minecraft, EmeriaCore envoie automatiquement un
            bilan économique complet toutes les 15 minutes (masse totale, joueurs, banque serveur, nations, flux et
            alertes anti-dupe).
          </p>
          <button
            type="button"
            className="btn-accent"
            onClick={() => setDemoMode(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', fontSize: 13 }}
          >
            <Eye size={14} />
            Afficher l&apos;aperçu démo
          </button>
        </div>
      ) : (
        <>
          {/* Alertes automatiques */}
          {data && data.alerts.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
              {data.alerts.map((al, idx) => {
                const isCrit = al.severity === 'alert';
                const col = isCrit ? RED : AMBER;
                return (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 10,
                      padding: '10px 14px',
                      borderRadius: 3,
                      border: `1px solid ${col}66`,
                      background: isCrit ? 'rgba(224,82,82,.09)' : 'rgba(224,155,61,.09)',
                    }}
                  >
                    <AlertTriangle size={16} style={{ color: col, flexShrink: 0, marginTop: 2 }} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13, color: col }}>{al.title}</div>
                      <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>{al.detail}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ==================== ONGLET 1 : VUE GLOBALE ==================== */}
          {tab === 'overview' && (
            <>
              {/* Cartes KPI */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                  gap: 10,
                  marginBottom: 16,
                }}
              >
                <KpiCard
                  icon={<Coins size={16} style={{ color: ACCENT }} />}
                  label="Masse monétaire totale"
                  value={latest ? fmt(latest.total) : '0 $'}
                  sub={
                    metrics.pct24 !== null
                      ? `24h : ${metrics.pct24 >= 0 ? '+' : ''}${metrics.pct24.toFixed(1)}% (${fmtSigned(metrics.delta24 ?? 0)})`
                      : 'En attente d’historique'
                  }
                  subColor={metrics.delta24 === null ? undefined : metrics.delta24 >= 0 ? GREEN : RED}
                />
                <KpiCard
                  icon={
                    (metrics.delta7 ?? 0) >= 0 ? (
                      <TrendingUp size={16} style={{ color: GREEN }} />
                    ) : (
                      <TrendingDown size={16} style={{ color: RED }} />
                    )
                  }
                  label="Variation 7 jours"
                  value={metrics.delta7 !== null ? fmtSigned(metrics.delta7) : '0 $'}
                  valueColor={metrics.delta7 === null ? undefined : metrics.delta7 >= 0 ? GREEN : RED}
                  sub={
                    metrics.pct7 !== null
                      ? `${metrics.pct7 >= 0 ? '+' : ''}${metrics.pct7.toFixed(2)}% sur la semaine`
                      : 'Moins de 2 jours enregistrés'
                  }
                />
                <KpiCard
                  icon={<Users size={16} style={{ color: BLUE }} />}
                  label="Comptes joueurs"
                  value={latest ? fmt(latest.playersTotal) : '0 $'}
                  sub={latest ? `${latest.playerCount.toLocaleString('fr-FR')} comptes actifs` : ''}
                />
                <KpiCard
                  icon={<Landmark size={16} style={{ color: TEAL }} />}
                  label="Banque serveur & Nations"
                  value={latest ? fmt(latest.serverBank + latest.nationsTotal) : '0 $'}
                  sub={
                    latest
                      ? `Serveur : ${fmtShort(latest.serverBank)} $ | Nations : ${fmtShort(latest.nationsTotal)} $`
                      : ''
                  }
                />
                <KpiCard
                  icon={<Scale size={16} style={{ color: AMBER }} />}
                  label="Moyenne / Médiane"
                  value={latest && latest.playerCount > 0 ? fmt(latest.avgBalance) : '0 $'}
                  sub={
                    latest && latest.playerCount > 0
                      ? `Médiane : ${fmt(latest.medianBalance)} | Gini : ${(latest.gini * 100).toFixed(0)}% (${giniLabel(latest.gini)})`
                      : 'Aucun compte positif'
                  }
                  subColor={latest ? giniColor(latest.gini) : undefined}
                />
                <KpiCard
                  icon={<AlertTriangle size={16} style={{ color: RED }} />}
                  label="Dettes & Amendes"
                  value={latest ? fmt(latest.totalDebt) : '0 $'}
                  valueColor={latest && latest.totalDebt > 0 ? RED : undefined}
                  sub={
                    latest && latest.eventBanksTotal > 0
                      ? `Cagnottes Events : ${fmt(latest.eventBanksTotal)}`
                      : 'Soldes négatifs cumulés'
                  }
                />
              </div>

              {/* Barre de répartition de la masse monétaire */}
              {latest && latest.total > 0 && (
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 3,
                    border: '1px solid var(--line, rgba(255,255,255,.1))',
                    background: 'var(--surface, #17171d)',
                    marginBottom: 16,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                    <span style={{ fontSize: 13, fontWeight: 700 }}>Répartition de la masse monétaire</span>
                    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12 }}>
                      <LegendDot color={ACCENT} label={`Joueurs (${((Math.max(0, latest.playersTotal) / latest.total) * 100).toFixed(1)}%)`} />
                      <LegendDot color={TEAL} label={`Banque serveur (${((Math.max(0, latest.serverBank) / latest.total) * 100).toFixed(1)}%)`} />
                      <LegendDot color={BLUE} label={`Nations (${((Math.max(0, latest.nationsTotal) / latest.total) * 100).toFixed(1)}%)`} />
                      {latest.eventBanksTotal > 0 && (
                        <LegendDot color={AMBER} label={`Events (${((latest.eventBanksTotal / latest.total) * 100).toFixed(1)}%)`} />
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', height: 10, borderRadius: 2, overflow: 'hidden', background: 'rgba(255,255,255,.06)' }}>
                    <div style={{ width: `${Math.max(0, (latest.playersTotal / latest.total) * 100)}%`, background: ACCENT }} />
                    <div style={{ width: `${Math.max(0, (latest.serverBank / latest.total) * 100)}%`, background: TEAL }} />
                    <div style={{ width: `${Math.max(0, (latest.nationsTotal / latest.total) * 100)}%`, background: BLUE }} />
                    <div style={{ width: `${Math.max(0, (latest.eventBanksTotal / latest.total) * 100)}%`, background: AMBER }} />
                  </div>
                </div>
              )}

              {/* Graphique principal */}
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 3,
                  border: '1px solid var(--line, rgba(255,255,255,.1))',
                  background: 'var(--surface, #17171d)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <ModeBtn active={chartMode === 'supply'} onClick={() => setChartMode('supply')}>
                      Évolution totale
                    </ModeBtn>
                    <ModeBtn active={chartMode === 'delta_day'} onClick={() => setChartMode('delta_day')}>
                      Créé / Détruit (jour)
                    </ModeBtn>
                    <ModeBtn active={chartMode === 'delta_month'} onClick={() => setChartMode('delta_month')}>
                      Créé / Détruit (mois)
                    </ModeBtn>
                  </div>

                  <div style={{ display: 'flex', gap: 4 }}>
                    {([7, 30, 90, 0] as PeriodRange[]).map((p) => (
                      <ModeBtn key={p} active={period === p} onClick={() => setPeriod(p)}>
                        {p === 0 ? 'Tout' : `${p}j`}
                      </ModeBtn>
                    ))}
                  </div>
                </div>

                {chartMode !== 'supply' && deltaSeries.length > 0 && (
                  <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: 12, fontSize: 13 }}>
                    <span>
                      Créé : <strong style={{ color: GREEN }}>+{fmt(metrics.created)}</strong>
                    </span>
                    <span>
                      Détruit : <strong style={{ color: RED }}>-{fmt(metrics.destroyed)}</strong>
                    </span>
                    <span>
                      Bilan net :{' '}
                      <strong style={{ color: metrics.net >= 0 ? GREEN : RED }}>{fmtSigned(metrics.net)}</strong>
                    </span>
                  </div>
                )}

                {filteredPoints.length < 2 ? (
                  <p className="site-sub">
                    Il faut au moins deux jours enregistrés pour tracer la courbe. Masse actuelle :{' '}
                    <strong>{latest ? fmt(latest.total) : '0 $'}</strong>.
                  </p>
                ) : chartMode === 'supply' ? (
                  <SupplyLineChart points={filteredPoints} />
                ) : (
                  <DeltaBarChart series={deltaSeries} monthly={chartMode === 'delta_month'} />
                )}
              </div>
            </>
          )}

          {/* ==================== ONGLET 2 : FLUX ==================== */}
          {tab === 'flows' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
                <div style={{ fontSize: 13, opacity: 0.8 }}>
                  Origine des entrées (création), sorties (destruction) et volumes échangés en jeu.
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  {([1, 7, 30, 0] as (1 | 7 | 30 | 0)[]).map((r) => (
                    <ModeBtn key={r} active={flowRange === r} onClick={() => setFlowRange(r)}>
                      {r === 1 ? "Aujourd'hui" : r === 0 ? 'Tout' : `${r}j`}
                    </ModeBtn>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 10,
                  marginBottom: 16,
                }}
              >
                <KpiCard
                  icon={<ArrowUpRight size={16} style={{ color: GREEN }} />}
                  label="Entrées (Création)"
                  value={'+' + fmt(aggregatedFlows.faucetTotal)}
                  valueColor={GREEN}
                  sub="ATM, Admin Give, Bienvenue"
                />
                <KpiCard
                  icon={<ArrowDownRight size={16} style={{ color: RED }} />}
                  label="Sorties (Destruction / Banque)"
                  value={'-' + fmt(aggregatedFlows.sinkTotal)}
                  valueColor={RED}
                  sub="Catalogue, Amendes, Retraits Admin"
                />
                <KpiCard
                  icon={<ArrowLeftRight size={16} style={{ color: BLUE }} />}
                  label="Volume en circulation"
                  value={fmt(aggregatedFlows.volumeTotal)}
                  sub="HDV, /pay, /troc, Nations, Events"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
                <FlowBlock title="Sources de création (Faucets)" color={GREEN} items={aggregatedFlows.faucets} total={aggregatedFlows.faucetTotal} />
                <FlowBlock title="Sources de retrait (Sinks)" color={RED} items={aggregatedFlows.sinks} total={aggregatedFlows.sinkTotal} />
                <FlowBlock title="Volumes d'échanges internes" color={BLUE} items={aggregatedFlows.volumes} total={aggregatedFlows.volumeTotal} />
              </div>
            </div>
          )}

          {/* ==================== ONGLET 3 : CLASSEMENTS ==================== */}
          {tab === 'rankings' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
              {/* Top Joueurs */}
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 3,
                  border: '1px solid var(--line, rgba(255,255,255,.1))',
                  background: 'var(--surface, #17171d)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14 }}>
                    <Crown size={16} style={{ color: AMBER }} />
                    Top joueurs les plus riches
                  </div>
                  <span style={{ fontSize: 12, opacity: 0.65 }}>
                    {latest?.topPlayers.length ?? 0} affichés
                  </span>
                </div>

                {!latest?.topPlayers.length ? (
                  <p className="site-sub">Aucun classement joueur disponible pour le moment.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {latest.topPlayers.map((p, i) => {
                      const pct = latest.playersTotal > 0 ? (p.balance / latest.playersTotal) * 100 : 0;
                      const maxBal = latest.topPlayers[0]?.balance || 1;
                      return (
                        <div key={p.name} style={{ padding: '7px 10px', borderRadius: 2, background: 'var(--surface-2, rgba(128,128,140,.06))', border: '1px solid var(--line, rgba(255,255,255,.06))' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 5 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                              <span style={{ width: 22, fontSize: 12, fontWeight: 800, color: i < 3 ? AMBER : 'var(--muted)' }}>
                                #{i + 1}
                              </span>
                              <img
                                src={`https://mc-heads.net/avatar/${encodeURIComponent(p.name)}/22`}
                                alt={p.name}
                                width={20}
                                height={20}
                                style={{ borderRadius: 2, flexShrink: 0 }}
                              />
                              <span style={{ fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {p.name}
                              </span>
                            </div>
                            <div style={{ textAlign: 'right', flexShrink: 0 }}>
                              <span style={{ fontWeight: 700, fontSize: 13 }}>{fmt(p.balance)}</span>
                              <span style={{ fontSize: 11, opacity: 0.6, marginLeft: 6 }}>{pct.toFixed(1)}%</span>
                            </div>
                          </div>
                          <div style={{ height: 4, borderRadius: 1, background: 'rgba(255,255,255,.06)', overflow: 'hidden' }}>
                            <div style={{ width: `${Math.min(100, (p.balance / maxBal) * 100)}%`, height: '100%', background: i === 0 ? AMBER : ACCENT }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Top Nations */}
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 3,
                  border: '1px solid var(--line, rgba(255,255,255,.1))',
                  background: 'var(--surface, #17171d)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14 }}>
                    <Flag size={16} style={{ color: BLUE }} />
                    Top Nations (banques)
                  </div>
                  <span style={{ fontSize: 12, opacity: 0.65 }}>
                    {latest?.topNations.length ?? 0} affichées
                  </span>
                </div>

                {!latest?.topNations.length ? (
                  <p className="site-sub">Aucune banque de Nation enregistrée pour le moment.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {latest.topNations.map((n, i) => {
                      const pct = latest.nationsTotal > 0 ? (n.bank / latest.nationsTotal) * 100 : 0;
                      const maxBank = latest.topNations[0]?.bank || 1;
                      return (
                        <div key={n.key || n.name} style={{ padding: '7px 10px', borderRadius: 2, background: 'var(--surface-2, rgba(128,128,140,.06))', border: '1px solid var(--line, rgba(255,255,255,.06))' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 5 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                              <span style={{ width: 22, fontSize: 12, fontWeight: 800, color: i < 3 ? BLUE : 'var(--muted)' }}>
                                #{i + 1}
                              </span>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 600, fontSize: 13 }}>{n.name}</div>
                                <div style={{ fontSize: 11, opacity: 0.65 }}>
                                  Souverain : {n.leader || 'Inconnu'} | {n.members} membre{n.members > 1 ? 's' : ''}
                                </div>
                              </div>
                            </div>
                            <div style={{ textAlign: 'right', flexShrink: 0 }}>
                              <span style={{ fontWeight: 700, fontSize: 13 }}>{fmt(n.bank)}</span>
                              <span style={{ fontSize: 11, opacity: 0.6, marginLeft: 6 }}>{pct.toFixed(1)}%</span>
                            </div>
                          </div>
                          <div style={{ height: 4, borderRadius: 1, background: 'rgba(255,255,255,.06)', overflow: 'hidden' }}>
                            <div style={{ width: `${Math.min(100, (n.bank / maxBank) * 100)}%`, height: '100%', background: BLUE }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== ONGLET 4 : JOURNAL & ANTI-DUPE ==================== */}
          {tab === 'audit' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <ModeBtn active={auditFilter === 'all'} onClick={() => setAuditFilter('all')}>Tout</ModeBtn>
                  <ModeBtn active={auditFilter === 'alert'} onClick={() => setAuditFilter('alert')}>Alertes & Attention</ModeBtn>
                  <ModeBtn active={auditFilter === 'admin'} onClick={() => setAuditFilter('admin')}>Actions Admin</ModeBtn>
                  <ModeBtn active={auditFilter === 'trade'} onClick={() => setAuditFilter('trade')}>Transferts / HDV</ModeBtn>
                  <ModeBtn active={auditFilter === 'nation'} onClick={() => setAuditFilter('nation')}>Nations / Events</ModeBtn>
                </div>
                <span style={{ fontSize: 12, opacity: 0.65 }}>
                  Seuil de journalisation : actions admin (tout) + transferts &ge; 25 000 $
                </span>
              </div>

              {filteredEvents.length === 0 ? (
                <div
                  style={{
                    padding: 18,
                    borderRadius: 3,
                    border: '1px solid var(--line, rgba(255,255,255,.1))',
                    background: 'var(--surface, #17171d)',
                    fontSize: 13,
                    opacity: 0.75,
                  }}
                >
                  Aucune transaction notable correspondant à ce filtre.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {filteredEvents.map((ev) => {
                    const sevCol = ev.severity === 'alert' ? RED : ev.severity === 'warn' ? AMBER : 'var(--muted, #9a9aa6)';
                    const sevTxt = ev.severity === 'alert' ? 'Critique' : ev.severity === 'warn' ? 'Attention' : 'Info';
                    return (
                      <div
                        key={ev.id}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '105px 88px 135px 1fr auto',
                          alignItems: 'center',
                          gap: 10,
                          padding: '9px 12px',
                          borderRadius: 3,
                          background: 'var(--surface, #17171d)',
                          border: `1px solid ${ev.severity === 'alert' ? RED + '55' : 'var(--line, rgba(255,255,255,.08))'}`,
                          fontSize: 13,
                        }}
                      >
                        <span style={{ fontSize: 11, opacity: 0.65 }}>{fmtDateTime(ev.occurredAt)}</span>
                        <span
                          style={{
                            display: 'inline-block',
                            textAlign: 'center',
                            padding: '2px 7px',
                            borderRadius: 2,
                            fontSize: 11,
                            fontWeight: 700,
                            color: sevCol,
                            border: `1px solid ${sevCol}55`,
                            background: `${sevCol}15`,
                          }}
                        >
                          {sevTxt}
                        </span>
                        <span style={{ fontWeight: 600, fontSize: 12 }}>
                          {EVENT_TYPE_LABELS[ev.type] ?? ev.type}
                        </span>
                        <div style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <strong>{ev.actor}</strong>
                          {ev.target ? (
                            <>
                              <span style={{ opacity: 0.5, margin: '0 6px' }}>&rarr;</span>
                              <strong>{ev.target}</strong>
                            </>
                          ) : null}
                          {ev.detail ? (
                            <span style={{ opacity: 0.65, marginLeft: 8, fontSize: 12 }}>({ev.detail})</span>
                          ) : null}
                        </div>
                        <span style={{ fontWeight: 800, color: ev.type.includes('remove') || ev.type === 'amende' ? RED : GREEN }}>
                          {fmt(ev.amount)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ==================== COMPOSANTS INTERNES ==================== */

function SubTabBtn({
  active,
  onClick,
  icon,
  badge,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  badge?: number;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={active ? 'btn-accent' : 'btn-sec'}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '7px 13px',
        fontSize: 13,
        fontWeight: 700,
      }}
    >
      {icon}
      {children}
      {badge ? (
        <span
          style={{
            marginLeft: 2,
            padding: '1px 5px',
            borderRadius: 2,
            fontSize: 11,
            background: RED,
            color: '#fff',
          }}
        >
          {badge}
        </span>
      ) : null}
    </button>
  );
}

function ModeBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        padding: '5px 11px',
        borderRadius: 3,
        cursor: 'pointer',
        fontSize: 12,
        fontWeight: 700,
        border: active ? `1px solid ${ACCENT}` : '1px solid var(--line, rgba(255,255,255,.14))',
        background: active ? 'rgba(124,92,255,.22)' : 'transparent',
        color: active ? '#fff' : 'var(--txt, #e7e7ea)',
      }}
    >
      {children}
    </button>
  );
}

function KpiCard({
  icon,
  label,
  value,
  valueColor,
  sub,
  subColor,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  valueColor?: string;
  sub?: string;
  subColor?: string;
}) {
  return (
    <div
      style={{
        padding: '12px 14px',
        borderRadius: 3,
        border: '1px solid var(--line, rgba(255,255,255,.1))',
        background: 'var(--surface, #17171d)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 12, opacity: 0.72, fontWeight: 600 }}>{label}</span>
        {icon}
      </div>
      <div style={{ fontSize: 20, fontWeight: 800, color: valueColor ?? 'var(--txt, #e7e7ea)' }}>{value}</div>
      {sub && (
        <div style={{ fontSize: 11, marginTop: 4, color: subColor ?? 'var(--muted, rgba(255,255,255,.6))' }}>
          {sub}
        </div>
      )}
    </div>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      <span style={{ width: 9, height: 9, borderRadius: 1, background: color, display: 'inline-block' }} />
      {label}
    </span>
  );
}

function FlowBlock({
  title,
  color,
  items,
  total,
}: {
  title: string;
  color: string;
  items: { key: string; label: string; value: number }[];
  total: number;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div
      style={{
        padding: '14px 16px',
        borderRadius: 3,
        border: '1px solid var(--line, rgba(255,255,255,.1))',
        background: 'var(--surface, #17171d)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <span style={{ fontWeight: 700, fontSize: 13 }}>{title}</span>
        <span style={{ fontWeight: 800, fontSize: 13, color }}>{fmt(total)}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        {items.map((it) => {
          const pct = total > 0 ? (it.value / total) * 100 : 0;
          return (
            <div key={it.key}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                <span>{it.label}</span>
                <span style={{ fontWeight: 700 }}>
                  {fmt(it.value)} <span style={{ opacity: 0.55, fontWeight: 500 }}>({pct.toFixed(0)}%)</span>
                </span>
              </div>
              <div style={{ height: 5, borderRadius: 1, background: 'rgba(255,255,255,.06)', overflow: 'hidden' }}>
                <div style={{ width: `${it.value > 0 ? Math.max(2, (it.value / max) * 100) : 0}%`, height: '100%', background: color }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Graphique courbe + aire de l'évolution de la masse monétaire avec infobulle au survol. */
function SupplyLineChart({ points }: { points: SupplyPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const W = 920;
  const H = 310;
  const padL = 62;
  const padR = 16;
  const padT = 18;
  const padB = 40;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const vals = points.map((p) => p.total);
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);
  const spread = Math.max(1, maxVal - minVal);
  const yMin = Math.max(0, minVal - spread * 0.12);
  const yMax = maxVal + spread * 0.1;

  const xOf = (i: number) => padL + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const yOf = (v: number) => padT + innerH - ((v - yMin) / Math.max(1, yMax - yMin)) * innerH;

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.total).toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${xOf(points.length - 1).toFixed(1)} ${(padT + innerH).toFixed(1)} L ${xOf(0).toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

  const yTicks = [yMax, yMin + (yMax - yMin) * 0.66, yMin + (yMax - yMin) * 0.33, yMin];
  const step = Math.max(1, Math.ceil(points.length / 10));
  const active = hoverIdx !== null ? points[hoverIdx] : null;
  const activePrev = hoverIdx !== null && hoverIdx > 0 ? points[hoverIdx - 1] : null;

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      {active && (
        <div
          style={{
            display: 'flex',
            gap: 14,
            flexWrap: 'wrap',
            padding: '7px 10px',
            marginBottom: 8,
            borderRadius: 2,
            background: 'rgba(124,92,255,.12)',
            border: '1px solid rgba(124,92,255,.35)',
            fontSize: 12,
          }}
        >
          <strong>{active.day}</strong>
          <span>Total : <strong>{fmt(active.total)}</strong></span>
          {activePrev && (
            <span style={{ color: active.total - activePrev.total >= 0 ? GREEN : RED }}>
              Delta : <strong>{fmtSigned(active.total - activePrev.total)}</strong>
            </span>
          )}
          {active.playersTotal > 0 && <span>Joueurs : {fmt(active.playersTotal)}</span>}
          {active.serverBank > 0 && <span>Banque : {fmt(active.serverBank)}</span>}
          {active.nationsTotal > 0 && <span>Nations : {fmt(active.nationsTotal)}</span>}
        </div>
      )}

      <div style={{ width: '100%', overflowX: 'auto' }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Évolution de la masse monétaire">
          <defs>
            <linearGradient id="ecoAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ACCENT} stopOpacity="0.32" />
              <stop offset="100%" stopColor={ACCENT} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {yTicks.map((v, i) => {
            const y = yOf(v);
            return (
              <g key={i}>
                <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="currentColor" strokeOpacity={0.1} strokeWidth={1} />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize={11} fill="currentColor" fillOpacity={0.6}>
                  {fmtShort(v)}
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill="url(#ecoAreaGrad)" />
          <path d={linePath} fill="none" stroke={ACCENT} strokeWidth={2.2} />

          {points.map((p, i) => {
            const cx = xOf(i);
            const cy = yOf(p.total);
            const isHover = hoverIdx === i;
            return (
              <g key={p.day}>
                {isHover && (
                  <line x1={cx} x2={cx} y1={padT} y2={padT + innerH} stroke="currentColor" strokeOpacity={0.3} strokeDasharray="3 3" />
                )}
                <circle cx={cx} cy={cy} r={isHover ? 5 : 2.5} fill={isHover ? '#fff' : ACCENT} stroke={ACCENT} strokeWidth={1.5} />
                <rect
                  x={cx - innerW / Math.max(1, points.length) / 2}
                  y={padT}
                  width={innerW / Math.max(1, points.length)}
                  height={innerH}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                />
                {i % step === 0 && (
                  <text x={cx} y={H - padB + 18} textAnchor="middle" fontSize={11} fill="currentColor" fillOpacity={0.6}>
                    {dayLabel(p.day)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/** Histogramme SVG créé / détruit avec infobulle au survol. */
function DeltaBarChart({ series, monthly }: { series: { label: string; delta: number; total: number }[]; monthly: boolean }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const W = 920;
  const H = 310;
  const padL = 62;
  const padR = 16;
  const padT = 18;
  const padB = 42;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const maxAbs = Math.max(1, ...series.map((p) => Math.abs(p.delta)));
  const zeroY = padT + innerH / 2;
  const scale = innerH / 2 / maxAbs;
  const n = series.length;
  const slot = innerW / Math.max(1, n);
  const barW = Math.max(3, Math.min(28, slot * 0.62));
  const step = Math.max(1, Math.ceil(n / 12));
  const fmtX = monthly ? monthLabel : dayLabel;
  const yTicks = [maxAbs, maxAbs / 2, 0, -maxAbs / 2, -maxAbs];
  const active = hoverIdx !== null ? series[hoverIdx] : null;

  return (
    <div style={{ width: '100%' }}>
      {active && (
        <div
          style={{
            display: 'flex',
            gap: 14,
            flexWrap: 'wrap',
            padding: '7px 10px',
            marginBottom: 8,
            borderRadius: 2,
            background: active.delta >= 0 ? 'rgba(63,185,80,.12)' : 'rgba(224,82,82,.12)',
            border: `1px solid ${active.delta >= 0 ? GREEN : RED}55`,
            fontSize: 12,
          }}
        >
          <strong>{active.label}</strong>
          <span style={{ color: active.delta >= 0 ? GREEN : RED }}>
            Variation nette : <strong>{fmtSigned(active.delta)}</strong>
          </span>
          <span>Masse fin de période : <strong>{fmt(active.total)}</strong></span>
        </div>
      )}

      <div style={{ width: '100%', overflowX: 'auto' }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Variation nette de la masse monétaire">
          {yTicks.map((v, i) => {
            const y = zeroY - v * scale;
            return (
              <g key={i}>
                <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="currentColor" strokeOpacity={0.1} strokeWidth={1} />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize={11} fill="currentColor" fillOpacity={0.6}>
                  {fmtShort(v)}
                </text>
              </g>
            );
          })}
          <line x1={padL} x2={W - padR} y1={zeroY} y2={zeroY} stroke="currentColor" strokeOpacity={0.3} strokeWidth={1.5} />

          {series.map((p, i) => {
            const cx = padL + slot * i + slot / 2;
            const h = Math.abs(p.delta) * scale;
            const up = p.delta >= 0;
            const y = up ? zeroY - h : zeroY;
            const isHover = hoverIdx === i;
            return (
              <g key={p.label}>
                <rect
                  x={cx - barW / 2}
                  y={y}
                  width={barW}
                  height={Math.max(1, h)}
                  rx={1.5}
                  fill={up ? GREEN : RED}
                  opacity={hoverIdx === null || isHover ? 1 : 0.45}
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                />
                {i % step === 0 && (
                  <text x={cx} y={H - padB + 18} textAnchor="middle" fontSize={11} fill="currentColor" fillOpacity={0.6}>
                    {fmtX(p.label)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
