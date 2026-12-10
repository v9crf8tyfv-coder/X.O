import {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ActionRowBuilder,
  MessageFlags,
  type MessageCreateOptions,
} from 'discord.js';
import { ENTRY_SOURCES } from '@xo/shared';

export const ENTRY_SELECT_ID = 'entry:source';

/**
 * Panneau d'entrée (Components V2) : présentation FR + séparateur + présentation EN, puis le
 * menu déroulant "Comment as-tu connu EmeriaMC ?" — le tout DANS le cadre (comme l'effectif).
 */
export function buildEntreeMessage() {
  const message =
    '# **Salut !** <:Pikachu_salut:1521595480554082425>\n' +
    'Indique comment connais-tu **EmeriaMC**.\n' +
    'Une fois cela fait, **tu accéderas au reste du serveur !**';

  const menu = new StringSelectMenuBuilder()
    .setCustomId(ENTRY_SELECT_ID)
    .setPlaceholder('Comment as-tu connu EmeriaMC ? / How did you find us?')
    .addOptions(
      ENTRY_SOURCES.map((s) =>
        new StringSelectMenuOptionBuilder().setLabel(s.label).setValue(s.value).setEmoji(s.emoji),
      ),
    );
  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu);

  const container = new ContainerBuilder()
    .setAccentColor(0x2b2d31) // gris Discord (même que l'embed Launcher EmeriaMC)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(message))
    .addSeparatorComponents(new SeparatorBuilder())
    .addActionRowComponents(row);

  return { components: [container], flags: MessageFlags.IsComponentsV2 } satisfies MessageCreateOptions;
}
