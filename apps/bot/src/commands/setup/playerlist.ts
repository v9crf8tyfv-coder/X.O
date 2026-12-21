import {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags,
  type GuildMember,
} from 'discord.js';
import { queryFull } from 'minecraft-server-util';
import type { SlashCommand } from '../../types.js';
import { GRADES, getGrade, BRAND_COLOR } from '@xo/shared';
import { db, hasDatabase } from '@xo/db';
import { errorEmbed } from '../../lib/embeds.js';
import { highestGrade } from '../../lib/permissions.js';

const HOST = 'emeriamc.mine.gg';
const PORT = 10006;

/** Nom de l'emoji Discord (logo) pour un grade. '' si aucun — l'emoji est résolu au runtime. */
function gradeEmojiName(gk: string): string {
  if (gk.startsWith('modo')) return 'LogoModo';
  if (gk === 'responsable' || gk.startsWith('resp_')) return 'LogoResp';
  switch (gk) {
    case 'fondateur': return 'LogoFondateur';
    case 'cofondateur': return 'LogoCF';
    case 'admin': return 'LogoAdmin';
    case 'supermodo': return 'logo_super_modo';
    case 'buildeur': return 'LogoBuildeur';
    case 'com': return 'LogoCom';
    case 'betatesteur': return 'LogoBetaTest';
    case 'dev': return 'LogoDev';
    default: return '';
  }
}

export const playerlist: SlashCommand = {
  minLevel: GRADES.supermodo.level,
  data: new SlashCommandBuilder()
    .setName('playerlist')
    .setDescription('Voir les joueurs en ligne (staff en haut, joueurs en bas)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    let online: string[] = [];
    try {
      const res = await queryFull(HOST, PORT, { timeout: 5000 });
      online = res.players?.list ?? [];
    } catch {
      await interaction.editReply({
        embeds: [errorEmbed('Serveur injoignable', 'Impossible de récupérer la liste (serveur hors ligne ?).')],
      });
      return;
    }

    // Grades AUTOMATIQUES depuis la liste du staff (table `staff`, membres actifs).
    // Dès qu'un membre est ajouté au staff (Gestion Staff), il apparaît ici en staff
    // sans aucune saisie manuelle. On borne l'accès base à 4 s : si la base traîne/est
    // injoignable, on affiche quand même la liste (sans les grades) au lieu de bloquer.
    let entries: { pseudo: string; grade: string }[] = [];
    if (hasDatabase()) {
      try {
        const withTimeout = <T>(p: Promise<T>, ms: number) =>
          Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error('db timeout')), ms))]);
        entries = await withTimeout(db()<{ pseudo: string; grade: string }[]>`
          select pseudo, primary_grade as grade from staff where active = true
        ` as unknown as Promise<{ pseudo: string; grade: string }[]>, 4000);
        // Fonda / co-fonda : PAS de carte staff -> absents de `staff`. On les prend depuis
        // leur compte panel (accounts), par pseudo Minecraft. Ils ne sont affichés qu'aux fonda
        // plus bas (masquage déjà en place). Même logique que le suivi du temps de jeu.
        const founders = await withTimeout(db()<{ pseudo: string; grade: string }[]>`
          select minecraft_pseudo as pseudo, site_grade as grade from accounts
          where site_grade in ('fondateur', 'cofondateur') and minecraft_pseudo is not null
        ` as unknown as Promise<{ pseudo: string; grade: string }[]>, 4000);
        const seen = new Set(entries.map((e) => e.pseudo.toLowerCase()));
        for (const f of founders) {
          if (f.pseudo && !seen.has(f.pseudo.toLowerCase())) entries.push(f);
        }
      } catch (e) {
        console.error('[playerlist] base injoignable/lente, grades ignorés:', e instanceof Error ? e.message : e);
      }
    }
    const gradeOf = (name: string): string | null =>
      entries.find((e) => e.pseudo?.toLowerCase() === name.toLowerCase())?.grade ?? null;

    // Grade de celui qui lance : les non-fonda ne voient PAS les cofonda/fonda
    const member = interaction.member as GuildMember | null;
    const runnerLevel = member ? highestGrade(member)?.level ?? 0 : 0;
    const isFonda = runnerLevel >= GRADES.fondateur.level;

    const staff: { name: string; grade: string }[] = [];
    const joueurs: string[] = [];
    for (const name of online) {
      const g = gradeOf(name);
      if (g) {
        // Masque cofonda + fonda si celui qui lance n'est pas fonda
        if (!isFonda && getGrade(g).level >= GRADES.cofondateur.level) continue;
        staff.push({ name, grade: g });
      } else {
        joueurs.push(name);
      }
    }
    staff.sort((a, b) => getGrade(b.grade).level - getGrade(a.grade).level);

    // Logo du grade (emoji custom du serveur) devant chaque ligne ; vide si l'emoji n'existe pas.
    const gradeEmoji = (gk: string): string => {
      const name = gradeEmojiName(gk);
      if (!name) return '';
      const e = interaction.guild?.emojis.cache.find((em) => em.name === name);
      return e ? `${e.toString()} ` : '';
    };

    const staffTxt = staff.length
      ? staff.map((s) => `${gradeEmoji(s.grade)}**${getGrade(s.grade).label}** · ${s.name}`).join('\n')
      : '—';
    const joueurTxt = joueurs.length ? joueurs.join('\n') : '—';

    const embed = new EmbedBuilder()
      .setColor(BRAND_COLOR)
      .setTitle(`👥 En ligne — ${online.length}`)
      .addFields(
        { name: '⭐ Staff', value: staffTxt.slice(0, 1024) },
        { name: '━━━━━━━━━━', value: '​' },
        { name: '🎮 Joueurs', value: joueurTxt.slice(0, 1024) },
      );
    await interaction.editReply({ embeds: [embed] });
  },
};
