import type { Message } from 'discord.js';

/** Salon des suggestions : chaque nouveau post reçoit un vote pour/contre. */
const SUGGESTION_CHANNEL = '1554142755507277945';

/**
 * Ajoute les réactions :Good: et :Refus: sur un post du salon suggestions, pour que les gens
 * votent. On ne réagit QUE sur les 2 PREMIERS messages du post (la suggestion elle-même + le
 * 1er échange), pas sur les commentaires suivants : inutile de pouvoir voter sur chaque réponse.
 * Léger : aucune donnée gardée en mémoire, juste 2 réactions.
 * Retourne true si le message était bien un post de suggestion (traité).
 */
export async function reactSuggestion(message: Message): Promise<boolean> {
  const ch = message.channel;
  const inSuggestion =
    message.channelId === SUGGESTION_CHANNEL ||
    ('parentId' in ch && ch.parentId === SUGGESTION_CHANNEL); // forum : post = thread enfant
  if (!inSuggestion) return false;

  // Position du message dans le post : on compte ceux qui existent AVANT lui.
  // 0 avant -> 1er message, 1 avant -> 2e message : on réagit. 2+ avant -> 3e+ : on ignore.
  // (before: message.id = fiable, indépendant de l'ordre de fetch et des races.)
  try {
    const before = await ch.messages.fetch({ before: message.id, limit: 2 });
    if (before.size >= 2) return true; // 3e message ou plus -> pas de réactions de vote
  } catch {
    /* fetch impossible -> on ne bloque pas, on tente quand même (comportement d'avant) */
  }

  const guild = message.guild;
  if (!guild) return true;
  const find = (name: string) =>
    guild.emojis.cache.find((e) => e.name?.toLowerCase() === name.toLowerCase());

  const good = find('Good');
  const refus = find('Refus');
  // React en séquence (Good puis Refus) pour garder l'ordre d'affichage.
  if (good) await message.react(good).catch(() => {});
  if (refus) await message.react(refus).catch(() => {});
  return true;
}
