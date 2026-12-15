import {
  MessageFlags,
  type ButtonInteraction,
  type ModalSubmitInteraction,
  type GuildMember,
} from 'discord.js';
import type { ComponentHandler } from '../types.js';
import { GRADES } from '@xo/shared';
import { errorEmbed } from '../lib/embeds.js';
import { highestGrade } from '../lib/permissions.js';
import { logToDiscord } from '../lib/logWebhook.js';
import {
  createPoll,
  setPollMessage,
  getPoll,
  getCounts,
  getVoters,
  recordVote,
  renderPollEmbed,
  buildPollComponents,
  refreshPollMessage,
  closePoll,
  MIN_OPTIONS,
  MAX_OPTIONS,
} from '../lib/sondage.js';

/** Modal de création : customId = sondage:create:<mult>:<anon>:<ms> */
export const sondageCreate: ComponentHandler<ModalSubmitInteraction> = {
  prefix: 'sondage:create:',
  async execute(interaction) {
    const parts = interaction.customId.split(':');
    const multiple = parts[2] === '1';
    const anonymous = parts[3] === '1';
    const ms = Number(parts[4] ?? 0);
    if (!interaction.guildId || !interaction.channelId || !Number.isFinite(ms) || ms <= 0) {
      await interaction.reply({
        embeds: [errorEmbed('Erreur', 'Sondage impossible ici.')],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const question = interaction.fields.getTextInputValue('question').trim();
    const raw = interaction.fields.getTextInputValue('reponses');

    // Réponses : une par ligne, nettoyées et dédoublonnées (sans tenir compte de la casse).
    const seen = new Set<string>();
    const options: string[] = [];
    for (const line of raw.split('\n')) {
      const t = line.trim();
      if (!t) continue;
      const key = t.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      options.push(t.length > 100 ? t.slice(0, 100) : t);
      if (options.length >= MAX_OPTIONS) break;
    }

    if (options.length < MIN_OPTIONS) {
      await interaction.reply({
        embeds: [
          errorEmbed(
            'Pas assez de réponses',
            `Mets au moins ${MIN_OPTIONS} réponses (une par ligne), jusqu'à ${MAX_OPTIONS}.`,
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const poll = await createPoll({
      guildId: interaction.guildId,
      channelId: interaction.channelId,
      authorId: interaction.user.id,
      question,
      options,
      multiple,
      anonymous,
      closeAt: new Date(Date.now() + ms),
    });

    const counts = new Array(options.length).fill(0) as number[];
    await interaction.reply({
      embeds: [renderPollEmbed(poll, counts)],
      components: buildPollComponents(poll),
    });
    const msg = await interaction.fetchReply();
    await setPollMessage(poll.id, msg.id);
    await logToDiscord(
      `Sondage #${poll.id} créé par ${interaction.user.tag} — « ${question} » (${options.length} réponses, ${multiple ? 'multiple' : 'unique'}, ${anonymous ? 'anonyme' : 'public'}).`,
    ).catch(() => {});
  },
};

/** Vote : customId = sondage:vote:<pollId>:<idx> */
export const sondageVote: ComponentHandler<ButtonInteraction> = {
  prefix: 'sondage:vote:',
  async execute(interaction) {
    const parts = interaction.customId.split(':');
    const pollId = parts[2]!;
    const idx = Number(parts[3]);
    const poll = await getPoll(pollId);
    if (!poll) {
      await interaction.reply({ content: 'Sondage introuvable.', flags: MessageFlags.Ephemeral });
      return;
    }
    if (poll.closed) {
      await interaction.reply({ content: 'Ce sondage est terminé.', flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.deferUpdate();
    await recordVote(pollId, interaction.user.id, idx, poll.multiple);
    await refreshPollMessage(interaction.client, poll);
  },
};

/** Clôture manuelle : customId = sondage:close:<pollId> (créateur ou Admin+). */
export const sondageClose: ComponentHandler<ButtonInteraction> = {
  prefix: 'sondage:close:',
  async execute(interaction) {
    const parts = interaction.customId.split(':');
    const pollId = parts[2]!;
    const poll = await getPoll(pollId);
    if (!poll) {
      await interaction.reply({ content: 'Sondage introuvable.', flags: MessageFlags.Ephemeral });
      return;
    }
    if (poll.closed) {
      await interaction.reply({ content: 'Déjà clôturé.', flags: MessageFlags.Ephemeral });
      return;
    }
    const member = interaction.member as GuildMember | null;
    const level = member ? highestGrade(member)?.level ?? 0 : 0;
    const isAuthor = interaction.user.id === poll.author_id;
    if (!isAuthor && level < GRADES.admin.level) {
      await interaction.reply({
        embeds: [errorEmbed('Accès refusé', 'Seul le créateur du sondage ou un Admin peut le clôturer.')],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    await interaction.deferUpdate();
    await closePoll(interaction.client, pollId);
  },
};

/** Voir les votants (sondages publics) : customId = sondage:voters:<pollId> */
export const sondageVoters: ComponentHandler<ButtonInteraction> = {
  prefix: 'sondage:voters:',
  async execute(interaction) {
    const parts = interaction.customId.split(':');
    const pollId = parts[2]!;
    const poll = await getPoll(pollId);
    if (!poll) {
      await interaction.reply({ content: 'Sondage introuvable.', flags: MessageFlags.Ephemeral });
      return;
    }
    if (poll.anonymous) {
      await interaction.reply({ content: 'Ce sondage est anonyme.', flags: MessageFlags.Ephemeral });
      return;
    }
    const voters = await getVoters(pollId);
    const counts = await getCounts(pollId);
    const blocks = poll.options.map((opt, i) => {
      const ids = voters.get(i) ?? [];
      const names = ids.length ? ids.map((id) => `<@${id}>`).join(', ') : '—';
      return `**${i + 1}. ${opt}** (${counts[i] ?? 0})\n${names}`;
    });
    let text = blocks.join('\n\n');
    if (text.length > 1900) text = text.slice(0, 1900) + '\n…';
    await interaction.reply({ content: text, flags: MessageFlags.Ephemeral });
  },
};
