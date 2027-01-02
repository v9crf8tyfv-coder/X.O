import { NextResponse } from 'next/server';
import { db, hasDatabase } from '@xo/db';
import { requireLevel, RESP_LEVEL } from '@/lib/guard';

export const runtime = 'nodejs';

export interface TopPlayer {
  name: string;
  balance: number;
}

export interface TopNation {
  key: string;
  name: string;
  leader: string;
  bank: number;
  members: number;
}

export interface EconomyEventIn {
  ts?: number;
  type?: string;
  actor?: string;
  target?: string;
  amount?: number;
  detail?: string;
}

interface SupplyPayload {
  total?: number;
  playersTotal?: number;
  serverBank?: number;
  nationsTotal?: number;
  eventBanksTotal?: number;
  totalDebt?: number;
  playerCount?: number;
  avgBalance?: number;
  medianBalance?: number;
  gini?: number;
  topPlayers?: TopPlayer[];
  topNations?: TopNation[];
  flows?: Record<string, number>;
  events?: EconomyEventIn[];
}

let schemaReady = false;

async function ensureSchema(): Promise<void> {
  if (schemaReady) return;
  const sql = db();
  await sql`
    create table if not exists money_supply (
      day date primary key,
      total bigint not null,
      updated_at timestamptz not null default now()
    )
  `.catch(() => {});

  const alters = [
    `alter table money_supply add column if not exists players_total bigint not null default 0`,
    `alter table money_supply add column if not exists server_bank bigint not null default 0`,
    `alter table money_supply add column if not exists nations_total bigint not null default 0`,
    `alter table money_supply add column if not exists event_banks_total bigint not null default 0`,
    `alter table money_supply add column if not exists total_debt bigint not null default 0`,
    `alter table money_supply add column if not exists player_count integer not null default 0`,
    `alter table money_supply add column if not exists avg_balance bigint not null default 0`,
    `alter table money_supply add column if not exists median_balance bigint not null default 0`,
    `alter table money_supply add column if not exists gini double precision not null default 0`,
    `alter table money_supply add column if not exists flows jsonb not null default '{}'::jsonb`,
    `alter table money_supply add column if not exists top_players jsonb not null default '[]'::jsonb`,
    `alter table money_supply add column if not exists top_nations jsonb not null default '[]'::jsonb`,
  ];
  for (const q of alters) {
    await sql.unsafe(q).catch(() => {});
  }

  await sql`
    create table if not exists economy_events (
      id bigserial primary key,
      occurred_at timestamptz not null default now(),
      event_type text not null,
      actor text not null default '',
      target text not null default '',
      amount bigint not null default 0,
      detail text not null default '',
      severity text not null default 'info'
    )
  `.catch(() => {});
  await sql`
    create index if not exists idx_economy_events_occurred on economy_events (occurred_at desc)
  `.catch(() => {});

  schemaReady = true;
}

function classifySeverity(type: string, amount: number): 'info' | 'warn' | 'alert' {
  const abs = Math.abs(amount);
  const isAdminCreate = type === 'admin_give' || type === 'admin_set' || type === 'admin_nation_give';
  if (isAdminCreate && abs >= 100_000) return 'alert';
  if (abs >= 250_000) return 'alert';
  if (type.startsWith('admin_') || abs >= 50_000) return 'warn';
  return 'info';
}

function safeNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function sanitizeFlows(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = Math.round(safeNum(v, 0));
    if (k.length <= 40 && n > 0) out[k] = n;
  }
  return out;
}

function sanitizeTopPlayers(raw: unknown): TopPlayer[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 20).map((r) => ({
    name: String((r as TopPlayer)?.name ?? '').slice(0, 32),
    balance: Math.round(safeNum((r as TopPlayer)?.balance, 0)),
  })).filter((r) => r.name.length > 0);
}

function sanitizeTopNations(raw: unknown): TopNation[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 20).map((r) => ({
    key: String((r as TopNation)?.key ?? '').slice(0, 40),
    name: String((r as TopNation)?.name ?? '').slice(0, 60),
    leader: String((r as TopNation)?.leader ?? '').slice(0, 32),
    bank: Math.round(safeNum((r as TopNation)?.bank, 0)),
    members: Math.max(0, Math.round(safeNum((r as TopNation)?.members, 0))),
  })).filter((r) => r.name.length > 0);
}

export async function POST(req: Request) {
  const secret = req.headers.get('x-ig-secret');
  if (!process.env.IG_ACTION_SECRET || secret !== process.env.IG_ACTION_SECRET) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!hasDatabase()) return NextResponse.json({ error: 'no database' }, { status: 500 });

  let body: SupplyPayload;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 });
  }
  const total = Number(body.total);
  if (!Number.isFinite(total)) {
    return NextResponse.json({ error: 'total invalide' }, { status: 400 });
  }

  await ensureSchema();
  const sql = db();

  const hasExtended =
    body.playersTotal !== undefined ||
    body.serverBank !== undefined ||
    body.nationsTotal !== undefined ||
    body.topPlayers !== undefined;

  const playersTotal = Math.round(safeNum(body.playersTotal, 0));
  const serverBank = Math.round(safeNum(body.serverBank, 0));
  const nationsTotal = Math.round(safeNum(body.nationsTotal, 0));
  const eventBanksTotal = Math.round(safeNum(body.eventBanksTotal, 0));
  const totalDebt = Math.round(safeNum(body.totalDebt, 0));
  const playerCount = Math.max(0, Math.round(safeNum(body.playerCount, 0)));
  const avgBalance = Math.round(safeNum(body.avgBalance, 0));
  const medianBalance = Math.round(safeNum(body.medianBalance, 0));
  const gini = Math.max(0, Math.min(1, safeNum(body.gini, 0)));
  const flows = sanitizeFlows(body.flows);
  const topPlayers = sanitizeTopPlayers(body.topPlayers);
  const topNations = sanitizeTopNations(body.topNations);

  if (hasExtended) {
    await sql`
      insert into money_supply (
        day, total, players_total, server_bank, nations_total, event_banks_total,
        total_debt, player_count, avg_balance, median_balance, gini,
        flows, top_players, top_nations, updated_at
      )
      values (
        (now() at time zone 'Europe/Paris')::date,
        ${Math.round(total)},
        ${playersTotal},
        ${serverBank},
        ${nationsTotal},
        ${eventBanksTotal},
        ${totalDebt},
        ${playerCount},
        ${avgBalance},
        ${medianBalance},
        ${gini},
        ${JSON.stringify(flows)}::jsonb,
        ${JSON.stringify(topPlayers)}::jsonb,
        ${JSON.stringify(topNations)}::jsonb,
        now()
      )
      on conflict (day) do update set
        total = excluded.total,
        players_total = excluded.players_total,
        server_bank = excluded.server_bank,
        nations_total = excluded.nations_total,
        event_banks_total = excluded.event_banks_total,
        total_debt = excluded.total_debt,
        player_count = excluded.player_count,
        avg_balance = excluded.avg_balance,
        median_balance = excluded.median_balance,
        gini = excluded.gini,
        flows = excluded.flows,
        top_players = excluded.top_players,
        top_nations = excluded.top_nations,
        updated_at = now()
    `.catch(() => {});
  } else {
    // Rétrocompatibilité avec ancien EmeriaCore ({ total } uniquement).
    await sql`
      insert into money_supply (day, total)
      values ((now() at time zone 'Europe/Paris')::date, ${Math.round(total)})
      on conflict (day) do update set total = excluded.total, updated_at = now()
    `.catch(() => {});
  }

  // Enregistrement des transactions notables / alertes anti-dupe
  if (Array.isArray(body.events) && body.events.length > 0) {
    for (const ev of body.events.slice(0, 60)) {
      const evType = String(ev?.type ?? 'tx').slice(0, 40);
      const actor = String(ev?.actor ?? 'Serveur').slice(0, 48);
      const target = String(ev?.target ?? '').slice(0, 80);
      const amount = Math.round(safeNum(ev?.amount, 0));
      const detail = String(ev?.detail ?? '').slice(0, 160);
      const severity = classifySeverity(evType, amount);
      const occurredAt = ev?.ts && Number.isFinite(Number(ev.ts))
        ? new Date(Number(ev.ts)).toISOString()
        : new Date().toISOString();

      await sql`
        insert into economy_events (occurred_at, event_type, actor, target, amount, detail, severity)
        values (${occurredAt}::timestamptz, ${evType}, ${actor}, ${target}, ${amount}, ${detail}, ${severity})
      `.catch(() => {});
    }
    // Nettoyage > 90 jours
    await sql`
      delete from economy_events where occurred_at < now() - interval '90 days'
    `.catch(() => {});
  }

  return NextResponse.json({ ok: true });
}

interface SupplyRow {
  day: string;
  total: string;
  players_total: string;
  server_bank: string;
  nations_total: string;
  event_banks_total: string;
  total_debt: string;
  player_count: number;
  avg_balance: string;
  median_balance: string;
  gini: number;
  flows: Record<string, number> | string | null;
  top_players: TopPlayer[] | string | null;
  top_nations: TopNation[] | string | null;
  updated_at: string;
}

interface EventRow {
  id: string;
  occurred_at: string;
  event_type: string;
  actor: string;
  target: string;
  amount: string;
  detail: string;
  severity: string;
}

function parseJsonField<T>(val: T | string | null, fallback: T): T {
  if (val == null) return fallback;
  if (typeof val === 'string') {
    try { return JSON.parse(val) as T; } catch { return fallback; }
  }
  return val;
}

export async function GET() {
  const g = await requireLevel(RESP_LEVEL);
  if (g instanceof NextResponse) return g;
  if (!hasDatabase()) {
    return NextResponse.json({ points: [], latest: null, events: [], alerts: [] });
  }

  await ensureSchema();
  const sql = db();

  const rows = await sql<SupplyRow[]>`
    select
      to_char(day, 'YYYY-MM-DD') as day,
      total::text as total,
      coalesce(players_total, 0)::text as players_total,
      coalesce(server_bank, 0)::text as server_bank,
      coalesce(nations_total, 0)::text as nations_total,
      coalesce(event_banks_total, 0)::text as event_banks_total,
      coalesce(total_debt, 0)::text as total_debt,
      coalesce(player_count, 0) as player_count,
      coalesce(avg_balance, 0)::text as avg_balance,
      coalesce(median_balance, 0)::text as median_balance,
      coalesce(gini, 0) as gini,
      flows,
      top_players,
      top_nations,
      updated_at::text as updated_at
    from money_supply
    order by day asc
  `.catch(() => [] as SupplyRow[]);

  const eventRows = await sql<EventRow[]>`
    select
      id::text as id,
      occurred_at::text as occurred_at,
      event_type,
      actor,
      target,
      amount::text as amount,
      detail,
      severity
    from economy_events
    order by occurred_at desc
    limit 80
  `.catch(() => [] as EventRow[]);

  const points = rows.map((r) => ({
    day: r.day,
    total: Number(r.total),
    playersTotal: Number(r.players_total),
    serverBank: Number(r.server_bank),
    nationsTotal: Number(r.nations_total),
    eventBanksTotal: Number(r.event_banks_total),
    totalDebt: Number(r.total_debt),
    playerCount: Number(r.player_count),
    avgBalance: Number(r.avg_balance),
    medianBalance: Number(r.median_balance),
    gini: Number(r.gini),
    flows: parseJsonField<Record<string, number>>(r.flows, {}),
  }));

  const lastRow = rows.length > 0 ? rows[rows.length - 1]! : null;
  const latest = lastRow
    ? {
        day: lastRow.day,
        updatedAt: lastRow.updated_at,
        total: Number(lastRow.total),
        playersTotal: Number(lastRow.players_total),
        serverBank: Number(lastRow.server_bank),
        nationsTotal: Number(lastRow.nations_total),
        eventBanksTotal: Number(lastRow.event_banks_total),
        totalDebt: Number(lastRow.total_debt),
        playerCount: Number(lastRow.player_count),
        avgBalance: Number(lastRow.avg_balance),
        medianBalance: Number(lastRow.median_balance),
        gini: Number(lastRow.gini),
        flows: parseJsonField<Record<string, number>>(lastRow.flows, {}),
        topPlayers: parseJsonField<TopPlayer[]>(lastRow.top_players, []),
        topNations: parseJsonField<TopNation[]>(lastRow.top_nations, []),
      }
    : null;

  const events = eventRows.map((e) => ({
    id: Number(e.id),
    occurredAt: e.occurred_at,
    type: e.event_type,
    actor: e.actor,
    target: e.target,
    amount: Number(e.amount),
    detail: e.detail,
    severity: (e.severity === 'alert' || e.severity === 'warn' ? e.severity : 'info') as 'info' | 'warn' | 'alert',
  }));

  // Détection automatique d'anomalies économiques
  const alerts: { severity: 'warn' | 'alert'; title: string; detail: string }[] = [];
  if (points.length >= 2) {
    const cur = points[points.length - 1]!;
    const prev = points[points.length - 2]!;
    if (prev.total > 0) {
      const pct = ((cur.total - prev.total) / prev.total) * 100;
      if (pct >= 15) {
        alerts.push({
          severity: 'alert',
          title: `Pic d'inflation détecté (+${pct.toFixed(1)}% en 24h)`,
          detail: `La masse monétaire est passée de ${Math.round(prev.total).toLocaleString('fr-FR')} $ à ${Math.round(cur.total).toLocaleString('fr-FR')} $.`,
        });
      } else if (pct >= 8) {
        alerts.push({
          severity: 'warn',
          title: `Hausse rapide de la masse monétaire (+${pct.toFixed(1)}% en 24h)`,
          detail: `Vérifie les entrées ATM, les récompenses d'events ou les commandes admin récentes.`,
        });
      }
    }
  }
  if (latest) {
    if (latest.gini >= 0.78 && latest.playerCount >= 10) {
      alerts.push({
        severity: 'warn',
        title: `Forte concentration des richesses (Gini ${(latest.gini * 100).toFixed(0)}%)`,
        detail: `Une faible part des joueurs détient la majorité de la masse monétaire en circulation.`,
      });
    }
    if (latest.topPlayers.length >= 5 && latest.playersTotal > 0) {
      const top5Sum = latest.topPlayers.slice(0, 5).reduce((s, p) => s + p.balance, 0);
      const share = (top5Sum / latest.playersTotal) * 100;
      if (share >= 55 && latest.playerCount >= 15) {
        alerts.push({
          severity: 'warn',
          title: `Le Top 5 joueurs détient ${share.toFixed(1)}% de l'argent joueurs`,
          detail: `Surveille les prix du Marché (HDV) et les taxes de Nation pour éviter le blocage des nouveaux.`,
        });
      }
    }
  }
  const recentHighAlerts = events.filter((e) => e.severity === 'alert').length;
  if (recentHighAlerts > 0) {
    alerts.push({
      severity: 'alert',
      title: `${recentHighAlerts} transaction${recentHighAlerts > 1 ? 's' : ''} critique${recentHighAlerts > 1 ? 's' : ''} enregistrée${recentHighAlerts > 1 ? 's' : ''}`,
      detail: `Consulte l'onglet Journal & Anti-dupe pour vérifier les grosses injections ou transferts.`,
    });
  }

  return NextResponse.json({ points, latest, events, alerts });
}
