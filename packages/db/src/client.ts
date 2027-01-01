import postgres from 'postgres';

/**
 * Client Postgres partagé (bot + site).
 * Connexion paresseuse : le bot peut démarrer SANS DATABASE_URL
 * (les fonctionnalités 100% Discord marchent, la DB est optionnelle
 * tant que Supabase n'est pas configuré).
 */

let _sql: ReturnType<typeof postgres> | null = null;
let _warned = false;

/**
 * Normalise l'URL de connexion Supabase.
 * La connexion DIRECTE `db.<ref>.supabase.co:5432` est passée en IPv6 seulement :
 * beaucoup d'hébergeurs (conteneurs, plans gratuits) ne savent pas la joindre et
 * la requête part en timeout. Le POOLER `aws-0-<region>.pooler.supabase.com:6543`
 * est en IPv4 et marche partout. Si on détecte une URL directe, on la reconstruit
 * en pooler (même identifiant, port 6543, utilisateur `postgres.<ref>`). Si l'URL
 * est déjà un pooler ou n'est pas du Supabase, on ne touche à rien.
 */
export function normalizeDbUrl(raw: string): string {
  try {
    const u = new URL(raw);
    const direct = u.hostname.match(/^db\.([a-z0-9]+)\.supabase\.co$/i);
    if (!direct) return raw; // déjà pooler, ou pas Supabase -> on ne touche à rien
    const ref = direct[1];
    const region = process.env.SUPABASE_REGION || 'eu-central-1';
    u.hostname = `aws-0-${region}.pooler.supabase.com`;
    u.port = '6543';
    if (u.username === 'postgres') u.username = `postgres.${ref}`;
    if (!_warned) {
      _warned = true;
      console.warn(`[db] connexion directe detectee -> bascule sur le pooler (${u.hostname}:6543)`);
    }
    return u.toString();
  } catch {
    return raw; // URL imparsable -> on laisse tel quel, on ne casse jamais le demarrage
  }
}

export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function db(): ReturnType<typeof postgres> {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL non défini. Configure Supabase dans .env avant d\'utiliser la base.',
    );
  }
  if (!_sql) {
    _sql = postgres(normalizeDbUrl(process.env.DATABASE_URL), {
      ssl: 'require',
      max: 8, // assez de connexions pour que le pool ne s'épuise jamais (workers + commandes)
      idle_timeout: 20, // libère les connexions inactives
      max_lifetime: 60 * 5, // recycle chaque connexion toutes les 5 min -> tue les connexions "zombies" du pooler
      connect_timeout: 10,
      prepare: false, // requis pour le pooler "transaction" (port 6543)
      onnotice: () => {}, // supprime le spam "relation already exists"
      // Toute valeur `undefined` devient NULL au lieu de faire planter la requête.
      transform: { undefined: null },
    });
  }
  return _sql;
}

export async function closeDb(): Promise<void> {
  if (_sql) {
    await _sql.end();
    _sql = null;
  }
}
