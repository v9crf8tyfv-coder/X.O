export async function resolvePlayerInput(input: string): Promise<string> {
  const params = new URLSearchParams({ pseudo: input.trim() });
  const response = await fetch(`/api/player-identity?${params}`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.pseudo !== 'string') {
    throw new Error(data.error ?? 'Impossible de vérifier le pseudo.');
  }
  return data.pseudo;
}
