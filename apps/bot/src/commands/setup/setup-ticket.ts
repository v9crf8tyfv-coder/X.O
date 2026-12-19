import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  ComponentType,
  type TextChannel,
} from 'discord.js';
import type { SlashCommand } from '../../types.js';
import { CHANNELS, GRADES } from '@xo/shared';
import { successEmbed, errorEmbed } from '../../lib/embeds.js';
import { buildCategorySelect, buildTicketPanelEmbed, type TicketSpace } from '../../lib/tickets.js';

export const setupTicket: SlashCommand = {
  minLevel: GRADES.admin.level, // admin et au-dessus (visible à tous, gardé par le grade du bot)
  data: new SlashCommandBuilder()
    .setName('setup-ticket')
    .setDescription('Poster le panneau de tickets')
    .addStringOption((o) =>
      o
        .setName('espace')
        .setDescription('Quel panneau de tickets')
        .setRequired(true)
        .addChoices(
          { name: 'Staff', value: 'staff' },
          { name: 'Joueurs (normal)', value: 'normal' },
        ),
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const space = interaction.options.getString('espace', true) as TicketSpace;
    const channelId = space === 'staff' ? CHANNELS.ticketStaff : CHANNELS.ticketNormal;

    const channel = await interaction.client.channels.fetch(channelId).catch(() => null);
    if (!channel?.isTextBased()) {
      await interaction.editReply({
        embeds: [errorEmbed('Salon introuvable', 'Le salon de tickets est introuvable.')],
      });
      return;
    }

    const textChannel = channel as TextChannel;
    const payload = {
      embeds: [buildTicketPanelEmbed(space)],
      components: [buildCategorySelect(space)],
    };

    // Remplace le panneau EXISTANT (même espace) au lieu d'en empiler un nouveau : on retrouve le
    // dernier message du bot portant le menu `ticket:open:<space>` et on l'ÉDITE sur place -> le
    // message garde son emplacement et ses réactions. Sinon (aucun panneau trouvé) on en poste un.
    const selectId = `ticket:open:${space}`;
    const recent = await textChannel.messages.fetch({ limit: 100 }).catch(() => null);
    const existing = recent?.find(
      (m) =>
        m.author.id === interaction.client.user.id &&
        m.components.some(
          (row) =>
            row.type === ComponentType.ActionRow &&
            row.components.some(
              (c) => c.type === ComponentType.StringSelect && c.customId === selectId,
            ),
        ),
    );

    if (existing) {
      await existing.edit(payload);
      await interaction.editReply({
        embeds: [
          successEmbed(
            'Panneau mis à jour',
            `Panneau tickets **${space}** mis à jour sur place (message et réactions conservés).`,
          ),
        ],
      });
    } else {
      await textChannel.send(payload);
      await interaction.editReply({
        embeds: [successEmbed('Panneau posté', `Panneau tickets **${space}** affiché.`)],
      });
    }
  },
};
