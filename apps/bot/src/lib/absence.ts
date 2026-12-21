import {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type Client,
  type TextChannel,
} from 'discord.js';
import { CHANNELS, BRAND_COLOR } from '@xo/shared';
import { formatFrDate, daysRemaining } from './dates.js';
import { repostPanelAtBottom } from './panelMessage.js';

/** Clé du panneau "Poser une absence" dans bot_state (même message réutilisé). */
export const ABSENCE_PANEL_KEY = 'panel_absence';

export interface AbsenceRecord {
  id: string;
  discord_id: string;
  discord_tag: string | null;
  reason: string | null;
  start_date: string | null; // "YYYY-MM-DD"
  end_date: string | null;
  status: 'active' | 'finished';
  message_id: string | null;
  archive_message_id: string | null;
}

const COLOR_FUTURE = 0xe67e22; // orange — à venir
const COLOR_ACTIVE = 0x2ecc71; // vert — en cours
const COLOR_FINISHED = 0xe74c3c; // rouge — terminée

/** État d'une absence selon les dates (heure fr approx via UTC) */
export function absenceState(
  a: AbsenceRecord,
  archived = false,
): 'future' | 'active' | 'finished' {
  if (archived || a.status === 'finished') return 'finished';
  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  if (a.start_date && a.start_date > today) return 'future';
  if (a.end_date && a.end_date < today) return 'finished';
  return 'active';
}

/** Construit l'embed "Nouvelle absence" (3 états : à venir / en cours / terminée) */
export function buildAbsenceEmbed(a: AbsenceRecord, archived = false): EmbedBuilder {
  const state = absenceState(a, archived);
  const jours = state === 'finished' ? 0 : daysRemaining(a.end_date);
  const pseudo = a.discord_tag ?? `<@${a.discord_id}>`;

  const statusText =
    state === 'future' ? '🕓 À venir' : state === 'active' ? '⏳ En cours...' : '❌ Terminé';
  const color =
    state === 'future' ? COLOR_FUTURE : state === 'active' ? COLOR_ACTIVE : COLOR_FINISHED;

  const lines = [
    `👤 **Pseudo :** ${pseudo} (${jours}j)`,
    `📅 **Début :** ${formatFrDate(a.start_date)}`,
    `📅 **Fin :** ${formatFrDate(a.end_date)}`,
    `📊 **Statut :** ${statusText}`,
    `📝 **Raison :** ${a.reason ?? '—'}`,
  ];
  if (archived) lines.push('📦 **Archivée**');

  return new EmbedBuilder()
    .setColor(color)
    .setTitle('📅 Nouvelle absence')
    .setDescription(lines.join('\n'))
    .setTimestamp();
}

/** Panneau "Poser une absence" (l'embed + le bouton d'ouverture du modal).
 *  Utilisé par /setup-absence ET reposté automatiquement tout en bas du salon. */
export function buildAbsencePanel(): {
  embeds: EmbedBuilder[];
  components: ActionRowBuilder<ButtonBuilder>[];
} {
  const embed = new EmbedBuilder()
    .setColor(BRAND_COLOR)
    .setTitle('📅 Absences')
    .setDescription(
      'Tu vas être absent ? Clique sur le bouton ci-dessous pour **poser une absence**.\n' +
        'Elle sera visible ici et tu passeras "en absence" dans l\'effectif du staff.',
    )
    .setFooter({ text: 'X.O • Absences' });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId('absence:new')
      .setLabel('Poser une absence')
      .setEmoji('📝')
      .setStyle(ButtonStyle.Primary),
  );

  return { embeds: [embed], components: [row] };
}

/** Repose le panneau "Poser une absence" tout en bas du salon des absences :
 *  comme ça il est TOUJOURS le dernier message (accès immédiat, plus besoin de remonter).
 *  Appelé après chaque nouvelle absence et une fois au démarrage du bot. */
export async function repositionAbsencePanel(client: Client): Promise<void> {
  const channel = await client.channels.fetch(CHANNELS.absences).catch(() => null);
  if (!channel?.isTextBased()) return;
  await repostPanelAtBottom(channel as TextChannel, ABSENCE_PANEL_KEY, buildAbsencePanel());
}

/** Boutons d'une absence active (Archiver / Supprimer / Modifier) */
export function buildAbsenceButtons(id: string): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`absence:archive:${id}`)
      .setLabel('Archiver')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`absence:delete:${id}`)
      .setLabel('Supprimer')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId(`absence:edit:${id}`)
      .setLabel('Modifier')
      .setStyle(ButtonStyle.Primary),
  );
}
