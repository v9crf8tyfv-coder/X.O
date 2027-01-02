import { ALL_GRADES, getGrade } from '@xo/shared';

export function canAssignGrade(grade: string, managerLevel: number, isChief = false): boolean {
  if (!Object.hasOwn(ALL_GRADES, grade)) return false;
  if (grade === 'fondateur') return isChief && managerLevel >= getGrade('fondateur').level;
  return getGrade(grade).level < managerLevel;
}

export function isOwnFounderCard(
  isChief: boolean,
  username: string | null | undefined,
  minecraftPseudo: string | null | undefined,
  card: { site_username: string | null; pseudo: string },
): boolean {
  return isChief && !!username && !!minecraftPseudo
    && card.site_username?.toLowerCase() === username.toLowerCase()
    && card.pseudo.toLowerCase() === minecraftPseudo.toLowerCase();
}
