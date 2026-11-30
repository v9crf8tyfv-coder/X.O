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

function CmdRow({ c, cat }: { c: CommandDef; cat?: string }) {
  return (
    <div className="cmds-row">
      <div className="cmds-row-head">
        <span className="cmds-name">/{c.cmd}</span>
        {c.op && <span className="cmds-badge">OP</span>}
        {cat && <span className="cmds-cat">{cat}</span>}
      </div>
      <div className="cmds-desc">{c.desc}</div>
      {c.old && <div className="cmds-old">ancien nom : /{c.old}</div>}
    </div>
  );
}

export default function CommandsSection() {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const results = useMemo(() => {
    if (!query.trim()) return [];
    return ALL_COMMANDS
      .map((c) => ({ c, s: scoreCmd(c, query) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 12)
      .map((x) => x.c);
  }, [query]);

  function submit() { setQuery(input); }

  return (
    <div className="cmds">
      <style>{cssText}</style>

      <div className="cmds-top">
        <h2>Commandes</h2>
        <p>Décris une commande (« retirer de l&apos;argent ») ou tape son nom (avec ou sans /), puis Rechercher. Sans recherche, la liste complète est en bas.</p>
      </div>

      <div className="cmds-searchbar">
        <input
          className="cmds-search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
          placeholder="Rechercher une commande…"
        />
        <button className="cmds-btn" type="button" onClick={submit}>Rechercher</button>
        {query && (
          <button className="cmds-btn ghost" type="button" onClick={() => { setInput(''); setQuery(''); }}>
            Effacer
          </button>
        )}
      </div>

      {query ? (
        <div className="cmds-results">
          <div className="cmds-results-h">{results.length} résultat{results.length > 1 ? 's' : ''} pour « {query} »</div>
          {results.length === 0 ? (
            <div className="cmds-empty">Aucune commande trouvée. Essaie un autre mot, ou regarde la liste complète (bouton Effacer).</div>
          ) : (
            results.map((c) => <CmdRow key={c.cmd + c.category} c={c} cat={c.category} />)
          )}
        </div>
      ) : (
        <div className="cmds-list">
          <div className="cmds-count">{ALL_COMMANDS.length} commandes · {COMMAND_CATEGORIES.length} catégories</div>
          {COMMAND_CATEGORIES.map((cat) => {
            const isOpen = open[cat.id] !== false; // ouvert par défaut
            return (
              <div className={`cmds-cat-block ${isOpen ? '' : 'closed'}`} key={cat.id}>
                <button className="cmds-cat-head" type="button" onClick={() => setOpen((o) => ({ ...o, [cat.id]: !isOpen }))}>
                  <span className="chev">▾</span>
                  <span>{cat.label}</span>
                  <span className="cmds-cat-count">{cat.commands.length}</span>
                </button>
                {isOpen && (
                  <div className="cmds-cat-body">
                    {cat.commands.map((c) => <CmdRow key={c.cmd} c={c} />)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const cssText = `
.cmds { max-width: 980px; }
.cmds-top h2 { font-size: 24px; font-weight: 800; margin: 0 0 6px; color: var(--text); }
.cmds-top p { color: var(--muted); font-size: 14px; margin: 0 0 18px; max-width: 640px; line-height: 1.6; }
.cmds-searchbar { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 20px; }
.cmds-search { flex: 1; min-width: 220px; background: var(--card); border: 1px solid var(--border); border-radius: 10px; color: var(--text); padding: 12px 15px; font: inherit; font-size: 15px; outline: none; }
.cmds-search:focus { border-color: var(--accent); }
.cmds-btn { background: var(--accent); color: #fff; border: 0; border-radius: 10px; padding: 12px 20px; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; }
.cmds-btn:hover { filter: brightness(1.08); }
.cmds-btn.ghost { background: transparent; color: var(--text); border: 1px solid var(--border); }
.cmds-btn.ghost:hover { border-color: var(--accent); filter: none; }

.cmds-results-h, .cmds-count { color: var(--muted); font-size: 13px; margin-bottom: 12px; font-weight: 600; }
.cmds-empty { color: var(--muted); background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 20px; }

.cmds-row { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 13px 15px; margin-bottom: 10px; }
.cmds-row-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.cmds-name { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 15px; font-weight: 700; color: var(--accent); }
.cmds-badge { font-size: 10.5px; font-weight: 800; letter-spacing: .5px; color: #fff; background: #d08b2e; border-radius: 5px; padding: 2px 7px; }
.cmds-cat { margin-left: auto; font-size: 11.5px; color: var(--muted); }
.cmds-desc { color: var(--text); font-size: 14px; line-height: 1.55; margin-top: 6px; }
.cmds-old { color: var(--muted); font-size: 12px; margin-top: 5px; font-style: italic; }

.cmds-cat-block { margin-bottom: 12px; }
.cmds-cat-head { width: 100%; display: flex; align-items: center; gap: 10px; background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 12px 15px; cursor: pointer; color: var(--text); font: inherit; font-size: 15px; font-weight: 700; }
.cmds-cat-head .chev { color: var(--muted); transition: transform .15s; }
.cmds-cat-block.closed .cmds-cat-head .chev { transform: rotate(-90deg); }
.cmds-cat-count { margin-left: auto; font-size: 12px; font-weight: 700; color: #fff; background: var(--accent); border-radius: 999px; padding: 2px 9px; }
.cmds-cat-body { padding: 10px 0 2px; }
`;
