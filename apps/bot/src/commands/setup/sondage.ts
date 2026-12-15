import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} from 'discord.js';
import type { SlashCommand } from '../../types.js';
import { GRADES } from '@xo/shared';
import { hasDatabase } from '@xo/db';
import { parseDuration } from '../../lib/duration.js';
import { errorEmbed } from '../../lib/embeds.js';

const MIN_MS = 60_000; // 1 min
const MAX_MS = 30 * 86_400_000; // 30 jours

/**
 * /sondage : crée un sondage (embed + boutons de vote) sur le serveur où la commande
 * est lancée (staff OU communauté). Réservé Super-Modérateur et +.
 * Les options (durée OBLIGATOIRE, choix multiple, anonyme) sont choisies ici ;
 * la question et les réponses sont saisies dans un modal.
 */
export const sondage: SlashCommand = {
  minLevel: GRADES.supermodo.level,
  data: new SlashCommandBuilder()
    .setName('sondage')
    .setDescription('Créer un sondage (vote par boutons, clôture automatique)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((o) =>
      o
        .setName('duree')
        .setDescription('Durée du sondage avant clôture auto (ex : 30m, 2h, 7d)')
        .setRequired(true),
    )
    .addBooleanOption((o) =>
      o
        .setName('multiple')
        .setDescription('Autoriser plusieurs réponses par membre ? (défaut : non)'),
    )
    .addBooleanOption((o) =>
      o
        .setName('anonyme')
        .setDescription('Cacher qui a voté ? (défaut : oui)'),
    ),

  async execute(interaction) {
    if (!hasDatabase()) {
      await interaction.reply({
        embeds: [errorEmbed('Base requise', 'Les sondages ont besoin de la base de données.')],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const dureeStr = interaction.options.getString('duree', true);
    const ms = parseDuration(dureeStr);
    if (ms === null || ms < MIN_MS || ms > MAX_MS) {
      await interaction.reply({
        embeds: [
          errorEmbed(
            'Durée invalide',
            'Utilise un format comme `30m`, `2h` ou `7d` (entre 1 minute et 30 jours).',
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const multiple = interaction.options.getBoolean('multiple') ?? false;
    const anonyme = interaction.options.getBoolean('anonyme') ?? true;

    // Les choix (multiple/anonyme/durée) voyagent dans le customId du modal.
    const modal = new ModalBuilder()
      .setCustomId(`sondage:create:${multiple ? 1 : 0}:${anonyme ? 1 : 0}:${ms}`)
      .setTitle('Nouveau sondage');

    const question = new TextInputBuilder()
      .setCustomId('question')
      .setLabel('Question')
      .setPlaceholder('Quelle est ta question ?')
      .setStyle(TextInputStyle.Short)
      .setMaxLength(256)
      .setRequired(true);

    const reponses = new TextInputBuilder()
      .setCustomId('reponses')
      .setLabel('Réponses (une par ligne, 2 à 10)')
      .setPlaceholder('Réponse A\nRéponse B\nRéponse C')
      .setStyle(TextInputStyle.Paragraph)
      .setMaxLength(1500)
      .setRequired(true);

    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(question),
      new ActionRowBuilder<TextInputBuilder>().addComponents(reponses),
    );

    await interaction.showModal(modal);
  },
};
