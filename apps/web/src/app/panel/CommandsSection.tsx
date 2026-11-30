'use client';

import { useMemo, useState } from 'react';
import { COMMAND_CATEGORIES, ALL_COMMANDS, type CommandDef } from '@/lib/commandsData';

/** Score une commande face à une recherche (nom, ancien nom, description, catégorie). Pas d'IA. */
function scoreCmd(c: CommandDef & { category: string }, raw: string): number {
  const q = raw.toLowerCase().replace(/^\//, '').trim();
  if (!q) return 0;
  const name = c.cmd.toLowerCase();
  const old = (c.old || '').toLowerCase();
  const desc = c.desc.toLowerCase();
  const cat = c.category.toLowerCase();
  let s = 0;
  if (name === q || old === q) s += 1000;
  if (name.startsWith(q)) s += 300;
  if (name.includes(q) || old.includes(q)) s += 150;
  for (const t of q.split(/\s+/).filter(Boolean)) {
    if (name.includes(t)) s += 50;
    if (old.includes(t)) s += 40;
    if (desc.includes(t)) s += 12;
    if (cat.includes(t)) s += 6;
  }
  return s;
}

function Line({ c, cat }: { c: CommandDef; cat?: string }) {
  return (
    <div className="cmds-line">
      <div className="cmds-left">
        <span className="cmds-name">/{c.cmd}</span>
        {c.op && <span className="cmds-op">op</span>}
      </div>
      <div className="cmds-text">
        {c.desc}
        {c.old && <span className="cmds-old"> (anciennement /{c.old})</span>}
        {cat && <span className="cmds-incat"> — {cat}</span>}
      </div>
    </div>
  );
}

export default function CommandsSection() {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    if (!query.trim()) return [];
    return ALL_COMMANDS
      .map((c) => ({ c, s: scoreCmd(c, query) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 12)
      .map((x) => x.c);
  }, [query]);

  return (
    <div>
      <style>{cssText}</style>

      <h2 className="section-title">Commandes</h2>
      <p className="section-sub">
        Référence des commandes du serveur. Décris une commande (par ex. « retirer de l&apos;argent »)
        ou tape son nom, avec ou sans /, puis Rechercher. Sans recherche, la liste complète est en dessous.
      </p>

      <div className="cmds-search-row">
        <input
          className="cmds-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') setQuery(input); }}
          placeholder="Rechercher une commande…"
        />
        <button className="btn-accent" type="button" onClick={() => setQuery(input)}>Rechercher</button>
        {query && (
          <button className="btn-sec" type="button" onClick={() => { setInput(''); setQuery(''); }}>Effacer</button>
        )}
      </div>

      {query ? (
        <div className="cmds-group">
          <p className="cmds-resh">
            {results.length === 0
              ? 'Aucune commande trouvée. Essaie un autre mot, ou efface pour voir la liste complète.'
              : `${results.length} résultat${results.length > 1 ? 's' : ''}`}
          </p>
          {results.map((c) => <Line key={c.cmd + c.category} c={c} cat={c.category} />)}
        </div>
      ) : (
        <>
          <p className="cmds-total">{ALL_COMMANDS.length} commandes, réparties par catégorie.</p>
          {COMMAND_CATEGORIES.map((cat) => (
            <div className="cmds-group" key={cat.id}>
              <h3 className="cmds-cat">{cat.label}</h3>
              {cat.commands.map((c) => <Line key={c.cmd} c={c} />)}
            </div>
          ))}
        </>
      )}
    </div>
  );
}

const cssText = `
.cmds-search-row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-bottom: 26px; }
.cmds-input { flex: 1; min-width: 220px; padding: 10px 14px; border: 1px solid var(--border);
  border-radius: 9px; background: var(--card); color: var(--text); font: inherit; font-size: 14.5px; outline: none; }
.cmds-input:focus { border-color: var(--accent); }

.cmds-total, .cmds-resh { color: var(--muted); font-size: 0.85rem; margin: 0 0 14px; }

.cmds-group { margin-bottom: 26px; }
.cmds-cat { font-size: 0.78rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;
  color: var(--muted); margin: 0 0 6px; padding-bottom: 7px; border-bottom: 1px solid var(--border); }

.cmds-line { display: grid; grid-template-columns: 190px 1fr; gap: 14px; align-items: baseline;
  padding: 9px 2px; border-bottom: 1px solid var(--border); }
.cmds-line:last-child { border-bottom: 0; }
.cmds-left { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.cmds-name { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13.5px; font-weight: 600; color: var(--text); }
.cmds-op { font-size: 10px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase;
  color: var(--muted); border: 1px solid var(--border); border-radius: 4px; padding: 0 5px; }
.cmds-text { color: var(--text); font-size: 14px; line-height: 1.55; }
.cmds-old { color: var(--muted); font-size: 12.5px; }
.cmds-incat { color: var(--muted); font-size: 12.5px; }

@media (max-width: 620px) {
  .cmds-line { grid-template-columns: 1fr; gap: 3px; }
}
`;
