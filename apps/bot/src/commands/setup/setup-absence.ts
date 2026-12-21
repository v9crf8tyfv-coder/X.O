import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  type TextChannel,
} from 'discord.js';
import type { SlashCommand } from '../../types.js';
import { CHANNELS, GRADES } from '@xo/shared';
import { successEmbed, errorEmbed } from '../../lib/embeds.js';
import { publishOrUpdatePanel } from '../../lib/panelMessage.js';
import { buildAbsencePanel, ABSENCE_PANEL_KEY } from '../../lib/absence.js';

export const setupAbsence: SlashCommand = {
  minLevel: GRADES.responsable.level,
  data: new SlashCommandBuilder()
    .setName('setup-absence')
    .setDescription('Poster le panneau des absences dans le salon absences')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const channel = await interaction.client.channels
      .fetch(CHANNELS.absences)
      .catch(() => null);

    if (!channel?.isTextBased()) {
      await interaction.editReply({
        embeds: [errorEmbed('Salon introuvable', 'Le salon des absences est introuvable.')],
      });
      return;
    }

    await publishOrUpdatePanel(channel as TextChannel, ABSENCE_PANEL_KEY, buildAbsencePanel());
    await interaction.editReply({
      embeds: [successEmbed('Panneau posté', 'Le panneau des absences a été affiché.')],
    });
  },
};
