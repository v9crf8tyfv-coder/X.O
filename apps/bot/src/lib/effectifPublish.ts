import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, MessageFlags,
  type Client, type Guild, type TextChannel, type Message,
} from 'discord.js';
import { CHANNELS } from '@xo/shared';
import { db, hasDatabase } from '@xo/db';
import { EFFECTIF_SECTIONS, sectionForGrades, type EffectifRow } from './effectif.js';
import { headEmoji } from './headEmojis.js';

const EMERIA_EMOJI = 'EmeriaMC';

/** URL de l'image d'un emoji du serveur, résolu par son nom. */
function emojiUrl(guild: Guild | null, name: string): string | undefined {
  const e = guild?.emojis.cache.find((em) => em.name === name);
  return e ? e.imageURL({ size: 128 }) : undefined;
}

/** Markup d'un emoji du serveur (ex "<:LogoResp:123>"), utilisable dans un texte. */
function emojiTag(guild: Guild | null, name: string): string {
  const e = guild?.emojis.cache.find((em) => em.name === name);
  return e ? e.toString() : '';
}

/** Extrait tout le texte d'un message (contenu + composants V2 imbriqués) pour le nettoyage. */
function effMsgText(m: Message): string {
  let t = m.content || '';
  const walk = (comps: unknown[]): void => {
    for (const c of comps || []) {
      const node = c as { content?: unknown; data?: { content?: unknown; components?: unknown }; components?: unknown };
      const content = node?.content ?? node?.data?.content;
      if (typeof content === 'string') t += '\n' + content;
      const kids = (node?.components ?? node?.data?.components) as unknown[] | undefined;
      if (Array.isArray(kids)) walk(kids);
    }
  };
  walk((m.components as unknown[]) || []);
  return t;
}

/** Neutralise le markdown dans un pseudo (ex "_Roi_tortue_" ne devient pas italique). */
function escMd(s: string): string {
  return s.replace(/([\\_*~`|])/g, '\\$1');
}

/** Retrouve l'ID Discord d'un membre par son nom d'utilisateur (pour les mentions fondateur). */
async function memberIdByUsername(guild: Guild | null, username: string): Promise<string | null> {
  if (!guild) return null;
  const uname = username.toLowerCase();
  const cached = guild.members.cache.find((m) => m.user.username.toLowerCase() === uname);
  if (cached) return cached.id;
  try {
    const found = await guild.members.fetch({ query: username, limit: 5 });
    const m = found.find((x) => x.user.username.toLowerCase() === uname);
    return m ? m.id : null;
  } catch {
    return null;
  }
}

/**
 * Publie l'effectif dans le salon accueil : UN seul embed (liens utiles + hiérarchie).
 * Édite le message existant.
 */
// Anti-spam : une seule publication à la fois, et l'ID du message est gardé en RAM
// (survit même si la DB échoue) → on ÉDITE toujours le même message d'effectif.
let _pubBusy = false;
let _cachedEffId: string | null = null;

export async function publishEffectif(client: Client): Promise<void> {
  if (!hasDatabase() || _pubBusy) return;
  _pubBusy = true;
  try {
  const rows = await db()<EffectifRow[]>`
    select pseudo, grades, discord_id, is_absent from staff where active = true
  `;

  // Absences actives couvrant aujourd'hui (par pseudo) — sert aussi aux FONDATEURS,
  // qui ne sont pas des cartes staff (donc pas de colonne is_absent pour eux).
  const absentSet = new Set<string>();
  try {
    const abs = await db()<{ tag: string }[]>`
      select lower(discord_tag) as tag from absences
      where status = 'active' and discord_tag is not null
        and start_date <= (now() at time zone 'Europe/Paris')::date
        and end_date   >= (now() at time zone 'Europe/Paris')::date
    `;
    for (const a of abs) absentSet.add(a.tag);
  } catch { /* pas grave : on continue sans les absences fonda */ }
  const fmtFounder = (head: string, pseudo: string, mention: string): string => {
    const name = absentSet.has(pseudo.toLowerCase())
      ? `⏰ **Absent** : ${pseudo}`
      : `**${pseudo}**`;
    return `> ${head ? head + ' ' : ''}${name} — ${mention}`;
  };

  const channel = await client.channels.fetch(CHANNELS.accueil).catch(() => null);
  if (!channel?.isTextBased()) return;
  const text = channel as TextChannel;
  const guild = text.guild;

  // Un seul embed, propre et aéré : liens utiles en haut, puis la hiérarchie en liste.
  const sections = await Promise.all(
    EFFECTIF_SECTIONS.map(async (sec) => {
      const members = rows.filter((r) => sectionForGrades(r.grades) === sec.key);
      const tag = emojiTag(guild, sec.emoji);
      const header = `${tag ? tag + ' ' : ''}**${sec.label}** — ${members.length}`;

      // Présents d'abord, puis le regroupement des absents (n'apparaît que s'il y en a).
      const present = members.filter((m) => !m.is_absent);
      const absent = members.filter((m) => m.is_absent);

      const presentLines = await Promise.all(
        present.map(async (m) => {
          const dc = m.discord_id ? ` — <@${m.discord_id}>` : '';
          const th = await headEmoji(client, m.pseudo);
          return `> ${th ? th + ' ' : ''}**${escMd(m.pseudo)}**${dc}`;
        }),
      );
      const absentLines = await Promise.all(
        absent.map(async (m) => {
          const dc = m.discord_id ? ` — <@${m.discord_id}>` : '';
          const th = await headEmoji(client, m.pseudo);
          return `> ${th ? th + ' ' : ''}⏰ **Absent** : ${escMd(m.pseudo)}${dc}`;
        }),
      );

      const parts = [...presentLines, ...absentLines];
      if (parts.length === 0) return null; // catégorie vide -> on la CACHE complètement
      return `${header}\n${parts.join('\n')}`;
    }),
  );

  // Fondateurs (pas des cartes staff en base) — affichés en tête de la hiérarchie.
  const fondaTag = emojiTag(guild, 'LogoFondateur');
  const xtazzId = await memberIdByUsername(guild, 'ilian0800');
  const orionId = await memberIdByUsername(guild, 'orionyx84');
  const xtazzMention = xtazzId ? `<@${xtazzId}>` : 'ilian0800';
  const orionMention = orionId ? `<@${orionId}>` : 'orionyx84';
  const xtazzHead = await headEmoji(client, 'Xtazzking');
  const orionHead = await headEmoji(client, 'Orionyx84');
  const fondateurBlock =
    `${fondaTag ? fondaTag + ' ' : ''}**Fondateur** — 2\n` +
    fmtFounder(xtazzHead, 'Xtazzking', xtazzMention) + '\n' +
    fmtFounder(orionHead, 'Orionyx84', orionMention);

  const description =
    '__**Liens utiles**__\n' +
    '> [Site officiel](https://emeria-site.com)\n' +
    '> [Discord Communauté](https://discord.gg/mhmKc8dasx)\n' +
    '> [Discord Communication](https://discord.gg/DUa3QDyDB)\n\n' +
    '__**Réseaux**__\n' +
    '> [YouTube](https://youtube.com/@emeriamc)\n' +
    '> [Twitch](https://www.twitch.tv/emeriamc)\n' +
    '> [TikTok](https://www.tiktok.com/@emeriamc)\n' +
    '> [Instagram](https://www.instagram.com/emeriamc)\n\n' +
    '__**Vote**__\n' +
    '> [Serveur Minecraft Vote](https://serveur-minecraft-vote.fr/serveur/2803/voter)\n' +
    '> [Liste Serveurs Minecraft](https://www.liste-serveurs-minecraft.org/serveur-minecraft/emeriamc/)\n' +
    '> [Serveur Privé](https://serveur-prive.net/minecraft/emeriamc/vote)\n' +
    '> [Top Serveurs](https://top-serveurs.net/minecraft/vote/emeriamc/success)\n\n' +
    '__**Hiérarchie du staff**__\n\n' +
    fondateurBlock + '\n\n' +
    sections.filter((s): s is string => !!s).join('\n\n');

  // Boutons de recrutement (liens forum + logos de grade), placés À L'INTÉRIEUR du container V2.
  const FORUM = 'https://emeria-site.com/forum';
  // Discord ne permet pas de fixer la largeur d'un bouton : on complète les libellés courts
  // avec des ESPACES CHIFFRE (U+2007, non rognés par Discord), centrés, pour que tous les
  // boutons (effectif + rôles) aient la même largeur homogène. Largeur cible = 25.
  const padLabel = (s: string, target = 25): string => {
    const n = Math.max(0, target - [...s].length);
    const left = n >> 1;
    return ' '.repeat(left) + s + ' '.repeat(n - left);
  };
  const recruitBtn = (label: string, emojiName: string, frag: string): ButtonBuilder => {
    const b = new ButtonBuilder().setLabel(padLabel(label)).setStyle(ButtonStyle.Link).setURL(FORUM + '#' + frag);
    const e = guild?.emojis.cache.find((em) => em.name === emojiName);
    if (e) b.setEmoji({ id: e.id, name: e.name ?? undefined });
    return b;
  };
  // Un bouton par ligne (chacun dans sa propre ActionRow) pour les empiler verticalement,
  // dans l'ordre : Communication, Buildeur, Modérateur.
  const recruitRowCom = new ActionRowBuilder<ButtonBuilder>().addComponents(
    recruitBtn('Recrutement Communication', 'LogoCom', 'sub=5'),
  );
  const recruitRowBuild = new ActionRowBuilder<ButtonBuilder>().addComponents(
    recruitBtn('Recrutement Buildeur', 'LogoBuildeur', 'sub=4'),
  );
  const recruitRowModo = new ActionRowBuilder<ButtonBuilder>().addComponents(
    recruitBtn('Recrutement Modérateur', 'LogoModo', 'sub=2'),
  );

  // Container Components V2 : rend comme un embed (barre d'accent) mais contient les BOUTONS
  // DEDANS (façon NationsGlory), contrairement à un embed classique où ils sont en dessous.
  const header = `${emojiTag(guild, EMERIA_EMOJI)} **Effectif du Staff — EmeriaMC**`;
  const container = new ContainerBuilder()
    .setAccentColor(0x2b2d31)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(header))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(description))
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("__**Envie de rejoindre l'équipe ?**__\nLes candidatures se font sur le forum :"))
    .addActionRowComponents(recruitRowCom, recruitRowBuild, recruitRowModo);

  // allowedMentions parse:[] -> les mentions s'affichent mais ne PINGENT personne.
  const payload = { components: [container], flags: MessageFlags.IsComponentsV2 as const, allowedMentions: { parse: [] } };
  const saveId = async (mid: string): Promise<void> => {
    _cachedEffId = mid;
    try {
      await db()`insert into bot_state (key, value) values ('effectif_message_id', ${mid}) on conflict (key) do update set value = ${mid}, updated_at = now()`;
    } catch { /* pas grave : le cache RAM empêche le spam */ }
  };

  // Chemin rapide : on édite le message déjà connu, sans scanner le salon.
  if (_cachedEffId) {
    const msg = await text.messages.fetch(_cachedEffId).catch(() => null);
    if (msg) {
      try { await msg.edit(payload); return; }
      catch { /* édition impossible → on bascule sur le nettoyage complet ci-dessous */ }
    }
  }

  // Cache absente (démarrage) ou édition échouée → NETTOYAGE ROBUSTE : on scanne le salon,
  // on supprime TOUS les messages d'effectif du bot en trop (orphelins de redémarrage = ce qui
  // faisait "3 effectifs") et on n'en garde qu'UN, qu'on édite. Les autres messages du bot
  // (panneau des rôles, etc.) ne sont jamais touchés (filtre sur "Effectif du Staff").
  const recent = await text.messages.fetch({ limit: 40 }).catch(() => null);
  let keep: Message | null = null;
  if (recent) {
    const mine = [...recent.values()].filter(
      (mm) => mm.author.id === client.user?.id && effMsgText(mm).includes('Effectif du Staff'),
    );
    keep = mine[0] ?? null; // le plus récent (fetch renvoie du + récent au + ancien)
    for (const extra of mine.slice(1)) await extra.delete().catch(() => {}); // supprime les doublons
  }
  if (keep) {
    try { await keep.edit(payload); await saveId(keep.id); return; }
    catch { await keep.delete().catch(() => {}); } // vieux format (V1) -> on le remplace
  }

  // Plus aucun message d'effectif → on en poste UN seul et on le mémorise.
  const posted = await text.send(payload);
  await saveId(posted.id);
  } catch (e) {
    console.error('[effectif] publish', e instanceof Error ? e.message : e);
  } finally {
    _pubBusy = false;
  }
}
