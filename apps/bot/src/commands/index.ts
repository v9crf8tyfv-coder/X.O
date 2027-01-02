import type { SlashCommand } from '../types.js';
import { ban } from './moderation/ban.js';
import { kick } from './moderation/kick.js';
import { mute } from './moderation/mute.js';
import { unmute } from './moderation/unmute.js';
import { warn } from './moderation/warn.js';
import { unban } from './moderation/unban.js';
import { removemess } from './moderation/removemess.js';
import { removeall } from './moderation/removeall.js';
import { panel } from './setup/panel.js';
import { setupAbsence } from './setup/setup-absence.js';
import { setupTicket } from './setup/setup-ticket.js';
import { dmdfinish } from './setup/dmdfinish.js';
import { setupEntree } from './setup/setup-entree.js';
import { effectif } from './setup/effectif.js';
import { setupLancerJeu } from './setup/setup-lancer-jeu.js';
import { blockfull, unblockfull } from './setup/blockfull.js';
import { annonceStart, annonceStop } from './setup/annonce.js';
import { statut } from './setup/statut.js';
import { maintenance } from './setup/maintenance.js';
import { playerlist } from './setup/playerlist.js';
import { setupVoice } from './setup/setup-voice.js';
import { setupRoles } from './setup/setup-roles.js';
import { setupBoutique } from './setup/setup-boutique.js';
import { ticketAdd, ticketRemove } from './setup/ticket-members.js';
import { setupTrain } from './setup/setup-train.js';
import { setupVote } from './setup/setup-vote.js';
import { setupSpoilers } from './setup/setup-spoilers.js';
import { resetEnd } from './setup/reset-end.js';
import { resetMonde } from './setup/reset-monde.js';
import { luckDidi, unluckDidi } from './setup/luck-didi.js';
import { track } from './setup/track.js';
import { createTicket } from './setup/createticket.js';
import { removeTicket } from './setup/removeticket.js';
import { historique } from './setup/historique.js';
import { sondage } from './setup/sondage.js';
import { lier } from './setup/lier.js';

export const commands: SlashCommand[] = [
  ban,
  kick,
  mute,
  unmute,
  unban,
  warn,
  removemess,
  removeall,
  panel,
  setupAbsence,
  setupTicket,
  dmdfinish,
  setupEntree,
  effectif,
  setupLancerJeu,
  blockfull,
  unblockfull,
  annonceStart,
  annonceStop,
  statut,
  maintenance,
  playerlist,
  setupVoice,
  setupRoles,
  setupBoutique,
  ticketAdd,
  ticketRemove,
  setupTrain,
  setupVote,
  setupSpoilers,
  resetEnd,
  resetMonde,
  luckDidi,
  unluckDidi,
  track,
  createTicket,
  removeTicket,
  historique,
  sondage,
  lier,
];
