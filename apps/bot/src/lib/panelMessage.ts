import { db } from '@xo/db';
import type { TextChannel, MessageCreateOptions, MessageEditOptions } from 'discord.js';

/**
 * Comme publishOrUpdatePanel, mais REPOSTE le panneau tout en bas du salon : il supprime
 * l'ancien message suivi (s'il existe) et en envoie un neuf, pour que le panneau soit
 * toujours le DERNIER message du salon (accès immédiat, plus besoin de remonter).
 * Si le panneau est DÉJÀ le dernier message, on ne fait rien (zéro spam).
 */
export async function repostPanelAtBottom(
  channel: TextChannel,
  key: string,
  payload: MessageCreateOptions,
): Promise<void> {
  let id: string | null = null;
  try {
    const rows = await db()<{ value: string }[]>`select value from bot_state where key = ${key}`;
    id = rows[0]?.value ?? null;
  } catch {
    /* DB indispo -> on poste simplement un message */
  }

  // Déjà tout en bas ? Rien à faire (évite de reposter à chaque démarrage/absence inutilement).
  if (id) {
    try {
      const last = await channel.messages.fetch({ limit: 1 });
      if (last.first()?.id === id) return;
    } catch {
      /* on continue : au pire on reposte proprement */
    }
  }

  // On poste le NEUF d'abord, on supprime l'ancien ensuite -> jamais de "trou" sans panneau.
  const posted = await channel.send(payload);
  try {
    await db()`insert into bot_state (key, value) values (${key}, ${posted.id})
      on conflict (key) do update set value = ${posted.id}, updated_at = now()`;
  } catch {
    /* pas bloquant */
  }

  if (id && id !== posted.id) {
    const old = await channel.messages.fetch(id).catch(() => null);
    await old?.delete().catch(() => {});
  }
}

/**
 * Poste OU met à jour UN message persistant (comme l'effectif) : son ID est stocké dans
 * bot_state[key]. À chaque re-setup, on ÉDITE le message existant au lieu d'en reposter un
 * nouveau — les réactions/boutons et l'emplacement sont conservés, plus besoin de supprimer
 * l'ancien à la main. Gratuité OK : juste une ligne (key, messageId) dans la DB partagée.
 */
export async function publishOrUpdatePanel(
  channel: TextChannel,
  key: string,
  payload: MessageCreateOptions & MessageEditOptions,
): Promise<void> {
  let id: string | null = null;
  try {
    const rows = await db()<{ value: string }[]>`select value from bot_state where key = ${key}`;
    id = rows[0]?.value ?? null;
  } catch {
    /* DB indispo -> on poste simplement un message */
  }

  if (id) {
    const msg = await channel.messages.fetch(id).catch(() => null);
    if (msg) {
      // En édition avec des fichiers (image/bannière), on remplace les pièces jointes.
      const editPayload: MessageEditOptions = { ...(payload as MessageEditOptions) };
      if (payload.files && payload.files.length) editPayload.attachments = [];
      try {
        await msg.edit(editPayload);
        return;
      } catch {
        // Ex : passage d'un embed classique à Components V2 -> l'édition est refusée.
        // On supprime l'ancien et on reposte (une seule fois, à la transition).
        await msg.delete().catch(() => {});
      }
    }
  }

  const posted = await channel.send(payload as MessageCreateOptions);
  try {
    await db()`insert into bot_state (key, value) values (${key}, ${posted.id})
      on conflict (key) do update set value = ${posted.id}, updated_at = now()`;
  } catch {
    /* pas bloquant : au pire on reposte au prochain setup */
  }
}
