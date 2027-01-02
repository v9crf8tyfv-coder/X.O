import { SlashCommandBuilder, MessageFlags, EmbedBuilder } from 'discord.js';
import type { SlashCommand } from '../../types.js';
import { db, hasDatabase } from '@xo/db';
import { errorEmbed, successEmbed } from '../../lib/embeds.js';

/**
 * /lier [code] [delier]
 * Relie un compte Discord à un Compte EmeriaMC (site, X.O Panel, Launcher).
 * - Sans option : affiche le statut de liaison actuel.
 * - Avec `code` : valide le code généré sur emeria-site.com/compte (valide 10 min).
 * - Avec `delier: true` : supprime la liaison Discord <-> Compte EmeriaMC.
 */
export const lier: SlashCommand = {
  minLevel: 0,
  data: new SlashCommandBuilder()
    .setName('lier')
    .setDescription('Relier ton compte Discord à ton Compte EmeriaMC')
    .addStringOption((o) =>
      o
        .setName('code')
        .setDescription('Code de liaison généré sur emeria-site.com/compte (ex: EM-8K4P2Q)')
        .setRequired(false),
    )
    .addBooleanOption((o) =>
      o
        .setName('delier')
        .setDescription('Délier ton compte Discord de ton Compte EmeriaMC')
        .setRequired(false),
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    if (!hasDatabase()) {
      await interaction.editReply({
        embeds: [errorEmbed('Base indisponible', 'La base de données EmeriaMC est momentanément indisponible.')],
      });
      return;
    }

    const sql = db();
    const discordId = interaction.user.id;
    const discordTag = interaction.user.username;
    const rawCode = interaction.options.getString('code')?.trim().toUpperCase() || '';
    const unlink = interaction.options.getBoolean('delier') === true;

    // 1. Déliaison
    if (unlink) {
      const updated = await sql<{ id: string; username: string }[]>`
        update site_accounts
        set discord_id = null, discord_tag = null, discord_linked_at = null, updated_at = now()
        where discord_id = ${discordId}
        returning id, username
      `;
      if (!updated.length) {
        await interaction.editReply({
          embeds: [errorEmbed('Aucun compte lié', 'Ton compte Discord n’est relié à aucun Compte EmeriaMC.')],
        });
        return;
      }
      await interaction.editReply({
        embeds: [
          successEmbed(
            'Compte Discord délié',
            `Ton compte Discord a été délié du Compte EmeriaMC **${updated[0]!.username}**.`,
          ),
        ],
      });
      return;
    }

    // 2. Liaison par code
    if (rawCode) {
      const codeRows = await sql<{ code: string; account_id: string }[]>`
        select code, account_id
        from discord_link_codes
        where upper(code) = ${rawCode} and expires_at > now()
        limit 1
      `;
      if (!codeRows.length) {
        await interaction.editReply({
          embeds: [
            errorEmbed(
              'Code invalide ou expiré',
              'Vérifie ton code ou génère-en un nouveau sur **emeria-site.com/compte** (validité : 10 minutes).',
            ),
          ],
        });
        return;
      }

      const accId = Number(codeRows[0]!.account_id);

      // Libère ce discord_id d'un éventuel ancien compte
      await sql`
        update site_accounts
        set discord_id = null, discord_tag = null, discord_linked_at = null
        where discord_id = ${discordId} and id <> ${accId}
      `.catch(() => {});

      const linked = await sql<{ id: string; username: string; mc_name: string | null }[]>`
        update site_accounts
        set discord_id = ${discordId},
            discord_tag = ${discordTag},
            discord_linked_at = now(),
            updated_at = now()
        where id = ${accId}
        returning id, username, mc_name
      `;

      // Consomme le code utilisé
      await sql`delete from discord_link_codes where code = ${codeRows[0]!.code}`.catch(() => {});

      const acc = linked[0];
      if (!acc) {
        await interaction.editReply({
          embeds: [errorEmbed('Compte introuvable', 'Le Compte EmeriaMC associé n’existe plus.')],
        });
        return;
      }

      // Synchronise discord_id dans la table `staff` si ce joueur est dans l'équipe
      const mcOrUser = acc.mc_name || acc.username;
      await sql`
        update staff
        set discord_id = ${discordId}
        where active = true
          and (lower(pseudo) = lower(${mcOrUser}) or lower(pseudo) = lower(${acc.username}))
      `.catch(() => {});

      await interaction.editReply({
        embeds: [
          successEmbed(
            'Compte EmeriaMC relié',
            [
              `Ton compte Discord (**@${discordTag}**) est maintenant relié au Compte EmeriaMC **${acc.username}**.`,
              acc.mc_name ? `Compte Minecraft associé : **${acc.mc_name}**` : null,
              'Synchronisé avec le Site, le X.O Panel et le Launcher.',
            ]
              .filter(Boolean)
              .join('\n'),
          ),
        ],
      });
      return;
    }

    // 3. Consultation du statut actuel
    const existing = await sql<{
      username: string;
      email: string;
      mc_name: string | null;
      discord_linked_at: string | null;
    }[]>`
      select username, email, mc_name, discord_linked_at
      from site_accounts
      where discord_id = ${discordId}
      limit 1
    `;

    if (!existing.length) {
      const emb = new EmbedBuilder()
        .setColor(0x7c5cff)
        .setTitle('Compte EmeriaMC non relié')
        .setDescription(
          [
            'Ton compte Discord n’est pas encore relié à un Compte EmeriaMC.',
            '',
            '1. Connecte-toi sur **emeria-site.com/compte**',
            '2. Clique sur **Générer un code de liaison** dans la section Discord',
            '3. Reviens ici et tape `/lier code:EM-XXXXXX`',
          ].join('\n'),
        );
      await interaction.editReply({ embeds: [emb] });
      return;
    }

    const row = existing[0]!;
    const emb = new EmbedBuilder()
      .setColor(0x30a46c)
      .setTitle('Compte EmeriaMC relié')
      .addFields(
        { name: 'Compte Emeria', value: row.username, inline: true },
        { name: 'Minecraft', value: row.mc_name || 'Non lié', inline: true },
        { name: 'Discord', value: `@${discordTag}`, inline: true },
      )
      .setFooter({ text: 'Utilise /lier delier:True pour délier ton compte.' });
    await interaction.editReply({ embeds: [emb] });
  },
};
