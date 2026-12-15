import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  type Client,
} from 'discord.js';
import { db, hasDatabase } from '@xo/db';
import { baseEmbed } from './embeds.js';
import { logToDiscord, fmtError } from './logWebhook.js';

/**
 * Sondages (/sondage) : un embed avec un bouton par réponse, votes en direct,
 * durée OBLIGATOIRE (clôture automatique), choix unique ou multiple et votes
 * anonymes ou publics — selon ce que le créateur (Super-Modérateur+) configure.
 *
 * Tout est stocké en base (tables `polls` + `poll_votes`) pour survivre à un
 * redémarrage du bot et pour que la clôture programmée reste fiable.
 */

export interface PollRow {
  id: string; // bigserial renvoyé en texte (évite les soucis de précision bigint)
  guild_id: string;
  channel_id: string;
  message_id: string | null;
  author_id: string;
  question: string;
  options: string[];
  multiple: boolean;
  anonymous: boolean;
  close_at: Date;
  closed: boolean;
}

/** Nombre max de réponses (2 lignes de 5 boutons + 1 ligne de contrôle). */
export const MAX_OPTIONS = 10;
export const MIN_OPTIONS = 2;

let tablesReady = false;

/** Crée les tables si besoin (idempotent). */
export async function ensureSondageTables(): Promise<void> {
  if (tablesReady || !hasDatabase()) return;
  const sql = db();
  await sql`
    create table if not exists polls (
      id          bigserial primary key,
      guild_id    text        not null,
      channel_id  text        not null,
      message_id  text,
      author_id   text        not null,
      question    text        not null,
      options     jsonb       not null,
      multiple    boolean     not null default false,
      anonymous   boolean     not null default true,
      close_at    timestamptz not null,
      closed      boolean     not null default false,
      created_at  timestamptz not null default now()
    )`;
  await sql`
    create table if not exists poll_votes (
      poll_id    bigint      not null references polls(id) on delete cascade,
      user_id    text        not null,
      option_idx int         not null,
      voted_at   timestamptz not null default now(),
      primary key (poll_id, user_id, option_idx)
    )`;
  await sql`create index if not exists poll_votes_poll_idx on poll_votes (poll_id)`;
  tablesReady = true;
}

/** Crée le sondage en base + renvoie la ligne. */
export async function createPoll(input: {
  guildId: string;
  channelId: string;
  authorId: string;
  question: string;
  options: string[];
  multiple: boolean;
  anonymous: boolean;
  closeAt: Date;
}): Promise<PollRow> {
  await ensureSondageTables();
  const sql = db();
  const [row] = await sql<PollRow[]>`
    insert into polls (guild_id, channel_id, author_id, question, options, multiple, anonymous, close_at)
    values (${input.guildId}, ${input.channelId}, ${input.authorId}, ${input.question},
            ${sql.json(input.options)}, ${input.multiple}, ${input.anonymous}, ${input.closeAt})
    returning id::text, guild_id, channel_id, message_id, author_id, question, options,
              multiple, anonymous, close_at, closed`;
  return row!;
}

export async function setPollMessage(pollId: string, messageId: string): Promise<void> {
  await db()`update polls set message_id = ${messageId} where id = ${pollId}`;
}

export async function getPoll(pollId: string): Promise<PollRow | null> {
  await ensureSondageTables();
  const [row] = await db()<PollRow[]>`
    select id::text, guild_id, channel_id, message_id, author_id, question, options,
           multiple, anonymous, close_at, closed
    from polls where id = ${pollId}`;
  return row ?? null;
}

/** Compte des votes par réponse (index -> nombre). */
export async function getCounts(pollId: string): Promise<number[]> {
  const rows = await db()<{ option_idx: number; n: number }[]>`
    select option_idx, count(*)::int as n from poll_votes where poll_id = ${pollId} group by option_idx`;
  const map = new Map(rows.map((r) => [r.option_idx, r.n]));
  const poll = await getPoll(pollId);
  const len = poll?.options.length ?? 0;
  return Array.from({ length: len }, (_, i) => map.get(i) ?? 0);
}

/**
 * Enregistre un vote. Renvoie true si l'action a modifié quelque chose.
 * - unique : remplace le vote existant ; re-cliquer la même réponse = retirer son vote.
 * - multiple : coche/décoche la réponse cliquée.
 */
export async function recordVote(
  pollId: string,
  userId: string,
  optionIdx: number,
  multiple: boolean,
): Promise<void> {
  const sql = db();
  const existing = await sql<{ option_idx: number }[]>`
    select option_idx from poll_votes where poll_id = ${pollId} and user_id = ${userId}`;
  const had = existing.some((r) => r.option_idx === optionIdx);
  if (multiple) {
    if (had) {
      await sql`delete from poll_votes where poll_id = ${pollId} and user_id = ${userId} and option_idx = ${optionIdx}`;
    } else {
      await sql`insert into poll_votes (poll_id, user_id, option_idx) values (${pollId}, ${userId}, ${optionIdx})`;
    }
  } else {
    await sql`delete from poll_votes where poll_id = ${pollId} and user_id = ${userId}`;
    if (!had) {
      await sql`insert into poll_votes (poll_id, user_id, option_idx) values (${pollId}, ${userId}, ${optionIdx})`;
    }
  }
}

/** Votants par réponse (pour les sondages publics). */
export async function getVoters(pollId: string): Promise<Map<number, string[]>> {
  const rows = await db()<{ option_idx: number; user_id: string }[]>`
    select option_idx, user_id from poll_votes where poll_id = ${pollId} order by option_idx`;
  const map = new Map<number, string[]>();
  for (const r of rows) {
    const arr = map.get(r.option_idx) ?? [];
    arr.push(r.user_id);
    map.set(r.option_idx, arr);
  }
  return map;
}

const BAR_LEN = 10;
function bar(pct: number): string {
  const filled = Math.round((pct / 100) * BAR_LEN);
  return '█'.repeat(filled) + '░'.repeat(BAR_LEN - filled);
}

/** Construit l'embed du sondage (sans emoji). */
export function renderPollEmbed(poll: PollRow, counts: number[]): EmbedBuilder {
  const total = counts.reduce((a, b) => a + b, 0);
  const lines = poll.options.map((opt, i) => {
    const n = counts[i] ?? 0;
    const pct = total > 0 ? Math.round((n / total) * 100) : 0;
    return `**${i + 1}. ${opt}**\n${bar(pct)}  ${pct}% — ${n} vote${n > 1 ? 's' : ''}`;
  });

  const embed = baseEmbed()
    .setTitle((poll.closed ? '[Terminé] ' : '') + poll.question)
    .setDescription(lines.join('\n\n'));

  const closeUnix = Math.floor(new Date(poll.close_at).getTime() / 1000);
  const mode = poll.multiple ? 'Choix multiple' : 'Choix unique';
  const vis = poll.anonymous ? 'Votes anonymes' : 'Votes publics';
  if (poll.closed) {
    const max = Math.max(0, ...counts);
    const winners = poll.options.filter((_, i) => (counts[i] ?? 0) === max && max > 0);
    const verdict =
      total === 0
        ? 'Aucun vote.'
        : winners.length === 1
          ? `Réponse gagnante : **${winners[0]}** (${max} vote${max > 1 ? 's' : ''}).`
          : `Égalité : **${winners.join('**, **')}**.`;
    embed.setColor(0x888888).setFooter({ text: `${mode} · ${vis} · ${total} vote(s)` });
    embed.setDescription(`${lines.join('\n\n')}\n\n${verdict}`);
  } else {
    embed.setFooter({ text: `${mode} · ${vis} · ${total} vote(s)` });
    embed.addFields({ name: '​', value: `Se termine <t:${closeUnix}:R>` });
  }
  return embed;
}

/** Boutons : un par réponse (max 5/ligne) + ligne de contrôle (Clôturer, Voir les votants). */
export function buildPollComponents(poll: PollRow): ActionRowBuilder<ButtonBuilder>[] {
  const rows: ActionRowBuilder<ButtonBuilder>[] = [];
  let current = new ActionRowBuilder<ButtonBuilder>();
  poll.options.forEach((opt, i) => {
    if (current.components.length === 5) {
      rows.push(current);
      current = new ActionRowBuilder<ButtonBuilder>();
    }
    const label = opt.length > 76 ? opt.slice(0, 75) + '…' : opt;
    current.addComponents(
      new ButtonBuilder()
        .setCustomId(`sondage:vote:${poll.id}:${i}`)
        .setLabel(`${i + 1}. ${label}`.slice(0, 80))
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(poll.closed),
    );
  });
  if (current.components.length > 0) rows.push(current);

  const control = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`sondage:close:${poll.id}`)
      .setLabel('Clôturer')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(poll.closed),
  );
  if (!poll.anonymous) {
    control.addComponents(
      new ButtonBuilder()
        .setCustomId(`sondage:voters:${poll.id}`)
        .setLabel('Voir les votants')
        .setStyle(ButtonStyle.Secondary),
    );
  }
  rows.push(control);
  return rows;
}

/** Réécrit le message du sondage avec l'état courant. */
export async function refreshPollMessage(client: Client, poll: PollRow): Promise<void> {
  if (!poll.message_id) return;
  try {
    const channel = await client.channels.fetch(poll.channel_id);
    if (!channel || !channel.isTextBased()) return;
    const msg = await channel.messages.fetch(poll.message_id);
    const counts = await getCounts(poll.id);
    await msg.edit({ embeds: [renderPollEmbed(poll, counts)], components: buildPollComponents(poll) });
  } catch {
    /* message supprimé ou salon inaccessible : on ignore */
  }
}

/** Clôture un sondage : fige l'affichage, désactive les boutons, logge. */
export async function closePoll(client: Client, pollId: string): Promise<void> {
  const poll = await getPoll(pollId);
  if (!poll || poll.closed) return;
  await db()`update polls set closed = true where id = ${pollId}`;
  poll.closed = true;
  await refreshPollMessage(client, poll);
  const counts = await getCounts(pollId);
  const total = counts.reduce((a, b) => a + b, 0);
  await logToDiscord(`Sondage #${pollId} clôturé — « ${poll.question} » (${total} vote(s)).`).catch(() => {});
}

/** Clôture tous les sondages dont la durée est écoulée (appelé au démarrage + en boucle). */
export async function sweepDuePolls(client: Client): Promise<void> {
  if (!hasDatabase()) return;
  try {
    await ensureSondageTables();
    const due = await db()<{ id: string }[]>`
      select id::text from polls where closed = false and close_at <= now()`;
    for (const p of due) await closePoll(client, p.id);
  } catch (err) {
    console.error(fmtError('sondage sweep', err));
  }
}
