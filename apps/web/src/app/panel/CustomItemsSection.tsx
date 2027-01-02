'use client';

import { resolvePlayerInput } from '@/lib/resolvePlayerInput';
import XoSelect from '@/components/XoSelect';
import XoColorPicker from '@/components/XoColorPicker';
import { useEffect, useRef, useState, type ReactNode } from 'react';

const MC_COLORS: Record<string, string> = {
  '0': '#000000', '1': '#0000AA', '2': '#00AA00', '3': '#00AAAA', '4': '#AA0000',
  '5': '#AA00AA', '6': '#FFAA00', '7': '#AAAAAA', '8': '#555555', '9': '#5555FF',
  a: '#55FF55', b: '#55FFFF', c: '#FF5555', d: '#FF55FF', e: '#FFFF55', f: '#FFFFFF',
};
const short = (id: unknown) => { const s = String(id ?? ''); return (s.split(':').pop() || s).replace(/_/g, ' '); };

// Traduction FR -> EN pour chercher en français (les IDs Minecraft sont en anglais).
const FR_EN: Record<string, string> = {
  diamant: 'diamond', or: 'gold', dore: 'gold', doree: 'gold', fer: 'iron', bois: 'wood',
  pierre: 'stone', epee: 'sword', pioche: 'pickaxe', hache: 'axe', pelle: 'shovel', houe: 'hoe',
  arc: 'bow', arbalete: 'crossbow', fleche: 'arrow', casque: 'helmet', plastron: 'chestplate',
  jambieres: 'leggings', bottes: 'boots', bouclier: 'shield', pomme: 'apple', pain: 'bread',
  emeraude: 'emerald', charbon: 'coal', lingot: 'ingot', bloc: 'block', tete: 'head', oeuf: 'egg',
  seau: 'bucket', cuir: 'leather', livre: 'book', four: 'furnace', coffre: 'chest', tonneau: 'barrel',
  torche: 'torch', echelle: 'ladder', porte: 'door', lit: 'bed', laine: 'wool', verre: 'glass',
  sable: 'sand', gravier: 'gravel', terre: 'dirt', herbe: 'grass', eau: 'water', lave: 'lava',
  glace: 'ice', neige: 'snow', os: 'bone', perle: 'pearl', baton: 'stick', totem: 'totem',
  elytres: 'elytra', netherite: 'netherite', obsidienne: 'obsidian', ame: 'soul', braise: 'ember',
  // enchantements
  efficacite: 'efficiency', solidite: 'unbreaking', raccommodage: 'mending', fortune: 'fortune',
  tranchant: 'sharpness', protection: 'protection', soie: 'silk', pouvoir: 'power', infinite: 'infinity',
  flamme: 'flame', butin: 'looting', chute: 'feather', respiration: 'respiration', aqua: 'aqua',
};
function tokens(q: string): string[] {
  return q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/)
    .filter(Boolean).map((w) => FR_EN[w] || w);
}

// --- D\u00e9grad\u00e9 : recolore chaque lettre entre deux couleurs (via &#RRGGBB) ---
function stripCodes(s: string): string {
  return s.replace(/&#[0-9a-fA-F]{6}/g, '').replace(/&[0-9a-fk-orA-FK-OR]/g, '');
}
function hexToRgb(h: string): number[] { const x = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)); }
function rgbToHex(r: number[]): string { return r.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase(); }
function gradient(text: string, c1: string, c2: string): string {
  const chars = [...stripCodes(text)]; const a = hexToRgb(c1), b = hexToRgb(c2);
  const n = chars.filter((c) => c !== ' ').length; let idx = 0; let out = '';
  for (const ch of chars) {
    if (ch === ' ') { out += ch; continue; }
    const t = n <= 1 ? 0 : idx / (n - 1); idx++;
    out += '&#' + rgbToHex(a.map((v, i) => v + (b[i] - v) * t)) + ch;
  }
  return out;
}

function renderMc(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let color = '#FFFFFF', bold = false, italic = false, buf = '', k = 0;
  const flush = () => {
    if (buf) out.push(<span key={k++} style={{ color, fontWeight: bold ? 700 : 400, fontStyle: italic ? 'italic' : 'normal' }}>{buf}</span>);
    buf = '';
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if ((ch === '&' || ch === '§') && i + 1 < text.length) {
      const n = text[i + 1].toLowerCase();
      if (n === '#' && i + 7 < text.length) {
        flush(); color = '#' + text.slice(i + 2, i + 8); bold = italic = false; i += 7; continue;
      }
      i++;
      if (MC_COLORS[n]) { flush(); color = MC_COLORS[n]; bold = italic = false; }
      else if (n === 'l') { flush(); bold = true; }
      else if (n === 'o') { flush(); italic = true; }
      else if (n === 'r') { flush(); color = '#FFFFFF'; bold = italic = false; }
      continue;
    }
    buf += ch;
  }
  flush();
  return out;
}

function Picker({ value, onChange, options, placeholder }: {
  value: string; onChange: (v: string) => void; options: string[]; placeholder: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const opts = (Array.isArray(options) ? options : []).map((o) => String(o ?? '')).filter(Boolean);
  const toks = tokens(q);
  const matches = toks.length
    ? opts.filter((o) => { const s = o.toLowerCase(); return toks.every((t) => s.includes(t)); })
    : opts;
  const filtered = matches.slice(0, 600);
  const close = () => { setOpen(false); setQ(''); };

  return (
    <div style={{ flex: 1, minWidth: 220 }}>
      <button type="button" className="btn-sec" onClick={() => setOpen(true)}
        style={{ padding: '10px 12px', width: '100%', textAlign: 'left' }}>
        {value ? short(value) : <span style={{ opacity: 0.6 }}>{placeholder}</span>}
        <span style={{ float: 'right', opacity: 0.6 }}>▾</span>
      </button>

      {open && (
        <div onClick={close}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.65)', zIndex: 1000,
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()}
            style={{ width: 'min(1000px, 96vw)', maxHeight: '86vh', display: 'flex', flexDirection: 'column',
              background: '#14141a', border: '2px solid #2c2c38', borderRadius: 3, padding: 16, boxShadow: '0 20px 60px rgba(0,0,0,.6)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <b style={{ fontSize: 16 }}>{placeholder}</b>
              <button type="button" onClick={close} className="btn-sec" style={{ padding: '6px 12px' }}>✕ Fermer</button>
            </div>
            <input autoFocus className="btn-sec" placeholder="Rechercher (FR ou EN)…" value={q} onChange={(e) => setQ(e.target.value)}
              style={{ padding: '10px 12px', width: '100%', marginBottom: 8, fontSize: 15 }} />
            <div style={{ fontSize: 12, color: '#8a8a94', marginBottom: 8 }}>
              {matches.length} résultat(s){matches.length > 600 ? ' — affiche les 600 premiers, affine la recherche' : ''}
            </div>
            <div style={{ overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 6, paddingRight: 4 }}>
              {filtered.map((o) => (
                <button key={o} type="button" onClick={() => { onChange(o); close(); }} title={o}
                  style={{ height: 72, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
                    padding: 6, borderRadius: 2, cursor: 'pointer', lineHeight: 1.15,
                    border: o === value ? '2px solid #7c5cff' : '1px solid #2c2c38',
                    background: o === value ? 'rgba(124,92,255,.22)' : '#1c1c24', color: '#e8e8ee', fontSize: 12 }}>
                  {short(o)}
                </button>
              ))}
              {filtered.length === 0 && <span style={{ color: '#888', fontSize: 13, padding: 10 }}>Aucun résultat</span>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CustomItemsSection() {
  const [items, setItems] = useState<string[]>([]);
  const [enchList, setEnchList] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deliveryStatus, setDeliveryStatus] = useState('');
  const [packMsg, setPackMsg] = useState('');
  const [building, setBuilding] = useState(false);
  const [progress, setProgress] = useState(0);
  // En mode pixel, on ne peut donner l'item qu'APRÈS avoir (re)construit le pack : ainsi le joueur
  // reçoit la texture actuelle, pas l'ancienne. Redevient false dès qu'on redessine.
  const [packReady, setPackReady] = useState(false);

  const [item, setItem] = useState('minecraft:netherite_pickaxe');
  const [name, setName] = useState('&#FFAA00PIOCHE DES MINES');
  const [lore, setLore] = useState('&7Née des entrailles du monde.');
  const [target, setTarget] = useState('');
  const [enchants, setEnchants] = useState<{ id: string; lvl: number }[]>([{ id: 'minecraft:efficiency', lvl: 10 }]);
  const [head, setHead] = useState('');
  const [glint, setGlint] = useState(false);
  const [rarity, setRarity] = useState('');
  const [g1, setG1] = useState('#FFD24B');
  const [g2, setG2] = useState('#FF3B6B');
  const [headTag, setHeadTag] = useState('');
  const focusRef = useRef<'name' | 'lore'>('name');

  // Éditeur pixel (16x16) : l'item devient une carte affichant le dessin.
  const PX_GRID = 16;
  const PX_PALETTE = ['', '#FFFFFF', '#1A1A1A', '#E53935', '#FB8C00', '#FDD835', '#43A047', '#1E88E5', '#8E24AA', '#EC407A', '#6D4C41', '#00ACC1', '#9E9E9E', '#3949AB', '#7CB342', '#5D4037'];
  const [pixelMode, setPixelMode] = useState(false);
  const [pen, setPen] = useState('#E53935');
  const [pixels, setPixels] = useState<string[]>(() => Array(PX_GRID * PX_GRID).fill(''));
  function pixelTextureDataUrl(): string | null {
    if (pixels.every((c) => !c)) return null;
    const c = document.createElement('canvas');
    c.width = PX_GRID; c.height = PX_GRID;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    for (let i = 0; i < pixels.length; i++) {
      if (!pixels[i]) continue;
      ctx.fillStyle = pixels[i];
      ctx.fillRect(i % PX_GRID, Math.floor(i / PX_GRID), 1, 1);
    }
    return c.toDataURL('image/png');
  }

  function applyGradient() {
    if (focusRef.current === 'lore') setLore((s) => gradient(s, g1, g2));
    else setName((s) => gradient(s, g1, g2));
  }

  async function loadRegistry() {
    try { const d = await (await fetch('/api/registry')).json(); setItems(d.items ?? []); setEnchList(d.enchants ?? []); } catch { /* saisie libre */ }
  }
  useEffect(() => { loadRegistry(); }, []);
  // Dès qu'on redessine (ou qu'on (dé)coche le mode pixel), le pack ne reflète plus l'item -> on
  // reverrouille le bouton "Donner" tant qu'on n'a pas reconstruit.
  useEffect(() => { setPackReady(false); }, [pixels, pixelMode]);

  function insertCode(code: string) {
    if (focusRef.current === 'name') setName((s) => s + code); else setLore((s) => s + code);
  }
  function insertHex(hex: string) { insertCode('&#' + hex.replace('#', '').toUpperCase()); }

  async function insertPlayerHead() {
    if (!headTag.trim()) return;
    setError('');
    try {
      const pseudo = await resolvePlayerInput(headTag);
      insertCode(`[*playerhead name="${pseudo}"]`);
    } catch (error) {
      setError((error as Error).message);
    }
  }

  async function give() {
    setSaving(true);
    setError('');
    setDeliveryStatus('');
    const loreLines = lore.split('\n').map((s) => s.trim()).filter(Boolean);
    try {
      const response = await fetch('/api/custom-items', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ item, name, lore: loreLines, enchants: enchants.filter((e) => e.id.trim()), target, head, glint, rarity, texture: pixelMode ? pixelTextureDataUrl() : null }),
      });
      if (response.ok) setDeliveryStatus('Objet placé dans la file de livraison en jeu.');
      else setError((await response.json().catch(() => ({}))).error ?? 'Échec de l’envoi.');
    } catch {
      setError('Impossible de contacter le serveur.');
    } finally {
      setSaving(false);
    }
  }

  /** (Re)construit le resource pack EmeriaItems depuis toutes les textures pixel + le publie au launcher. */
  async function rebuildPack() {
    if (building) return;
    setBuilding(true); setProgress(6); setPackMsg('Construction du pack en cours…'); setError('');
    // Pas de progression réelle (1 seul appel serveur) : on anime jusqu'à ~92 %, puis 100 % à la fin.
    const timer = setInterval(() => setProgress((p) => (p < 92 ? p + Math.max(1, (92 - p) * 0.07) : p)), 300);
    try {
      const r = await fetch('/api/custom-items/pack', { method: 'POST' });
      const j = await r.json().catch(() => ({}));
      clearInterval(timer);
      if (r.ok) {
        setProgress(100); setPackReady(true);
        setPackMsg(`Pack prêt (${j.count} item(s) pixel). Tu peux donner l’item. IMPORTANT : le joueur doit RELANCER le launcher pour recevoir la nouvelle texture (sinon l’item s’affiche avec l’ancienne).`);
      } else { setProgress(0); setPackMsg(''); setError(j.error || 'Échec de la construction du pack.'); }
    } catch {
      clearInterval(timer); setProgress(0); setPackMsg(''); setError('Échec réseau pendant la construction du pack.');
    } finally {
      setTimeout(() => setBuilding(false), 800);
    }
  }

  const muted = 'var(--muted, #8a8a94)';
  const codeBtns = ['l', 'o', 'n', 'm', 'r'];
  // Grades -> badge EmeriaMC (mêmes ids que le mod). Insère [*banner id="..."].
  const GRADES_LIST: { key: string; label: string }[] = [
    { key: 'fondateur', label: 'Fondateur' }, { key: 'cofondateur', label: 'Co-fondateur' },
    { key: 'responsable', label: 'Responsable' }, { key: 'admin', label: 'Admin' },
    { key: 'dev', label: 'Dev' }, { key: 'buildeur', label: 'Buildeur' }, { key: 'com', label: 'Com' },
    { key: 'modo', label: 'Modérateur' }, { key: 'modo_test', label: 'Modo test' }, { key: 'modo_x', label: 'Modo X' },
    { key: 'supermodo', label: 'Super modo' }, { key: 'betatesteur', label: 'Bêta-testeur' }, { key: 'joueur', label: 'Joueur' },
  ];

  return (
    <div className="launcher-sec">
      <h2 style={{ marginBottom: 6 }}>Items custom</h2>
      <p style={{ color: muted, marginBottom: 18 }}>
        Choisis n’importe quel item (recherche dans <b>tous</b> les items du serveur, modés inclus, mis à jour
        automatiquement), ajoute des enchantements à n’importe quel niveau, un nom et une description avec les
        couleurs que tu veux (HEX), puis donne-le. L’item arrive en jeu dès que le joueur est en ligne.
      </p>

      {deliveryStatus && <p className="site-meta" role="status">{deliveryStatus}</p>}
      {error && (
        <div style={{ background: 'rgba(220,60,60,.14)', border: '1px solid rgba(220,60,60,.4)', color: '#ffb4b4', padding: '10px 14px', borderRadius: 3, marginBottom: 16 }}>{error}</div>
      )}

      <div className="custom-items-grid">
        <div className="lchr-card" style={{ marginBottom: 0 }}>
          <h3>Nouvel item</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 700 }}>Item — <span style={{ color: muted, fontWeight: 400 }}>{items.length ? `${items.length} détectés` : 'liste vide (démarre le serveur une fois)'}</span></span>
            <div style={{ display: 'flex', gap: 8 }}>
              <Picker value={item} onChange={setItem} options={items} placeholder="Choisir un item…" />
            </div>
            <span style={{ color: muted, fontSize: 12, fontFamily: 'monospace' }}>{item}</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 700 }}>Enchantements</span>
            {enchants.map((e, idx) => (
              <div key={idx} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <Picker value={e.id} options={enchList} placeholder="Choisir un enchant…"
                  onChange={(v) => setEnchants((cur) => cur.map((x, i) => i === idx ? { ...x, id: v } : x))} />
                <input className="btn-sec" type="number" min={1} value={e.lvl}
                  onChange={(ev) => setEnchants((cur) => cur.map((x, i) => i === idx ? { ...x, lvl: Number(ev.target.value) } : x))}
                  style={{ padding: '8px 10px', width: 100 }} />
                <button type="button" className="btn-sec" style={{ padding: '8px 10px' }}
                  onClick={() => setEnchants((cur) => cur.filter((_, i) => i !== idx))}>Retirer</button>
              </div>
            ))}
            <button type="button" className="btn-sec" style={{ padding: '8px 10px', alignSelf: 'flex-start' }}
              onClick={() => setEnchants((cur) => [...cur, { id: '', lvl: 1 }])}>+ Ajouter un enchant</button>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 700 }}>Nom</span>
            <input className="btn-sec" value={name} onFocusCapture={() => (focusRef.current = 'name')}
              onChange={(e) => setName(e.target.value)} style={{ padding: '10px 12px' }} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 700 }}>Description (une ligne par retour)</span>
            <textarea className="btn-sec" rows={3} value={lore} onFocusCapture={() => (focusRef.current = 'lore')}
              onChange={(e) => setLore(e.target.value)} style={{ padding: '10px 12px', resize: 'vertical' }} />
          </label>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ color: muted, fontSize: 12 }}>Couleur (insère dans le dernier champ cliqué) :</span>
            <XoColorPicker value="#ffaa00" onChange={(hex) => insertHex(hex)} title="Insérer une couleur" />
            {codeBtns.map((c) => (
              <button key={c} type="button" onClick={() => insertCode('&' + c)} title={'&' + c}
                style={{ width: 30, height: 30, borderRadius: 2, cursor: 'pointer', border: '1px solid var(--line)', background: '#2a2a33', color: '#fff', fontWeight: 700, fontSize: 12 }}>
                {c === 'l' ? 'G' : c === 'o' ? 'I' : c === 'n' ? 'S' : c === 'm' ? 'B' : 'R'}
              </button>
            ))}
          </div>

          {/* Insertion rapide : badge de grade + tête de joueur (dans le champ cliqué) */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ color: muted, fontSize: 12 }}>Badge de grade :</span>
            <XoSelect className="btn-sec" value="" title="Insère le badge du grade"
              onChange={(e) => { if (e.target.value) { insertCode(`[*banner id="${e.target.value}"]`); } }}
              style={{ padding: '6px 10px' }}>
              <option value="">+ Badge…</option>
              {GRADES_LIST.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
            </XoSelect>
            <span style={{ color: muted, fontSize: 12, marginLeft: 6 }}>Tête :</span>
            <input className="btn-sec" value={headTag} onChange={(e) => setHeadTag(e.target.value)}
              placeholder="Minecraft ou EmeriaMC" style={{ padding: '6px 10px', width: 130 }} />
            <button type="button" className="btn-sec" style={{ padding: '6px 12px' }}
              onClick={insertPlayerHead}>+ Tête</button>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ color: muted, fontSize: 12 }}>Dégradé (sur le champ cliqué) :</span>
            <XoColorPicker value={g1} onChange={setG1} title="Début du dégradé" />
            <span style={{ color: muted }}>→</span>
            <XoColorPicker value={g2} onChange={setG2} title="Fin du dégradé" />
            <button type="button" className="btn-sec" style={{ padding: '6px 12px' }} onClick={applyGradient}>Appliquer le dégradé</button>
          </div>

          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>Tête de joueur (skin)</span>
              <input className="btn-sec" value={head} onChange={(e) => setHead(e.target.value)}
                placeholder="Pseudo Minecraft ou EmeriaMC (tête)" style={{ padding: '8px 10px' }} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>Rareté</span>
              <XoSelect className="btn-sec" value={rarity} onChange={(e) => setRarity(e.target.value)} style={{ padding: '8px 10px' }}>
                <option value="">Aucune</option>
                <option value="uncommon">Peu commun (jaune)</option>
                <option value="rare">Rare (aqua)</option>
                <option value="epic">Épique (violet)</option>
                <option value="legendary">Légendaire (or)</option>
                <option value="mythic">Mythique (rose)</option>
                <option value="collector">Collector (turquoise)</option>
              </XoSelect>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, height: 38 }}>
              <input type="checkbox" checked={glint} onChange={(e) => setGlint(e.target.checked)} />
              <span style={{ fontSize: 13 }}>Collector (brillant)</span>
            </label>
          </div>

          <div style={{ margin: '4px 0 6px' }}>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, fontWeight: 700 }}>
              <input type="checkbox" checked={pixelMode} onChange={(e) => setPixelMode(e.target.checked)} />
              Créer l&apos;item pixel par pixel (16×16)
            </label>
            {pixelMode && (
              <div style={{ marginTop: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${PX_GRID}, 15px)`, gap: 1, width: 'fit-content', background: '#111', padding: 4, borderRadius: 2 }}
                  onMouseLeave={() => undefined}>
                  {pixels.map((c, i) => (
                    <div key={i}
                      onMouseDown={() => setPixels((p) => { const n = [...p]; n[i] = pen === '' ? '' : (n[i] === pen ? '' : pen); return n; })}
                      onMouseEnter={(e) => { if (e.buttons === 1) setPixels((p) => { const n = [...p]; n[i] = pen; return n; }); }}
                      style={{ width: 15, height: 15, background: c || 'transparent', backgroundImage: c ? undefined : 'linear-gradient(45deg,#2226 25%,transparent 25%,transparent 75%,#2226 75%)', backgroundSize: '8px 8px', cursor: 'pointer', outline: '0.5px solid #0004' }} />
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 4, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  {PX_PALETTE.map((p, idx) => (
                    <button key={idx} type="button" onClick={() => setPen(p)} title={p === '' ? 'Gomme' : p}
                      style={{ width: 24, height: 24, background: p || 'transparent', color: '#fff', border: pen === p ? '2px solid #fff' : '1px solid #0008', borderRadius: 2, cursor: 'pointer', backgroundImage: p ? undefined : 'linear-gradient(45deg,#2226 25%,transparent 25%,transparent 75%,#2226 75%)', backgroundSize: '10px 10px' }}>{p === '' ? '×' : ''}</button>
                  ))}
                  <button type="button" className="btn-sec" style={{ padding: '4px 10px' }} onClick={() => setPixels(Array(PX_GRID * PX_GRID).fill(''))}>Effacer</button>
                </div>
                <p style={{ fontSize: 12, color: muted, marginTop: 6 }}>L&apos;item donné affichera ton dessin (via le resource pack EmeriaItems). Le nom, la description et les enchantements s&apos;appliquent quand même.</p>
              </div>
            )}
          </div>
        </div>
        </div>

        {/* Colonne droite (sticky) : Aperçu Minecraft en direct + Donner l'item + Pack d'items */}
        <div className="custom-items-aside">
          <div className="lchr-card" style={{ marginBottom: 0 }}>
            <h3>Aperçu en jeu</h3>
          {/* Aperçu authentique Minecraft (slot GUI vanilla + texture 1.21.1 + tooltip pixel) */}
          {(() => {
            const RARITY_META: Record<string, { label: string; color: string; borderTop: string; borderBot: string }> = {
              uncommon: { label: 'PEU COMMUN', color: '#FFFF55', borderTop: '#B8B82E', borderBot: '#5C5C14' },
              rare: { label: 'RARE', color: '#55FFFF', borderTop: '#2EB8B8', borderBot: '#145C5C' },
              epic: { label: 'ÉPIQUE', color: '#FF55FF', borderTop: '#A82EB8', borderBot: '#4E145C' },
              legendary: { label: 'LÉGENDAIRE', color: '#FFAA00', borderTop: '#CC8800', borderBot: '#664400' },
              mythic: { label: 'MYTHIQUE', color: '#FF55AA', borderTop: '#CC2E7A', borderBot: '#66143D' },
              collector: { label: 'COLLECTOR', color: '#38E8D2', borderTop: '#25B8A6', borderBot: '#125C53' },
            };
            const rMeta = rarity ? RARITY_META[rarity] : null;
            const roman = (n: number) =>
              ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] || String(n);
            const fmtEnchant = (id: string) =>
              id.replace(/^[^:]+:/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
            const hasGlint = glint || enchants.some((e) => e.id);
            const hasPixels = pixelMode && pixels.some(Boolean);
            const rawId = (item || 'minecraft:diamond_pickaxe').trim();
            const isVanilla = rawId.startsWith('minecraft:') || !rawId.includes(':');
            const shortId = rawId.replace(/^minecraft:/, '');
            const itemTexUrl = isVanilla
              ? `https://raw.githubusercontent.com/InventivetalentDev/minecraft-assets/1.21.1/assets/minecraft/textures/item/${encodeURIComponent(shortId)}.png`
              : null;
            const blockTexUrl = isVanilla
              ? `https://raw.githubusercontent.com/InventivetalentDev/minecraft-assets/1.21.1/assets/minecraft/textures/block/${encodeURIComponent(shortId)}.png`
              : null;

            return (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 16,
                  flexWrap: 'wrap',
                  padding: '16px 18px',
                  borderRadius: 2,
                  background: '#111015',
                  border: '1px solid rgba(255,255,255,.08)',
                }}
              >
                {/* Cadre d'inventaire Minecraft authentique (#C6C6C6 + slot #8B8B8B) */}
                <div
                  style={{
                    padding: 6,
                    background: '#C6C6C6',
                    border: '2px solid #000000',
                    boxShadow: 'inset 2px 2px 0 #FFFFFF, inset -2px -2px 0 #555555',
                    imageRendering: 'pixelated',
                  }}
                >
                  <div
                    style={{
                      position: 'relative',
                      width: 52,
                      height: 52,
                      background: '#8B8B8B',
                      borderTop: '2px solid #373737',
                      borderLeft: '2px solid #373737',
                      borderRight: '2px solid #FFFFFF',
                      borderBottom: '2px solid #FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    {hasPixels ? (
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: `repeat(${PX_GRID}, 3px)`,
                          width: PX_GRID * 3,
                          height: PX_GRID * 3,
                          imageRendering: 'pixelated',
                        }}
                      >
                        {pixels.map((c, i) => (
                          <div key={i} style={{ width: 3, height: 3, background: c || 'transparent' }} />
                        ))}
                      </div>
                    ) : head.trim() ? (
                      <img
                        src={`https://mc-heads.net/avatar/${encodeURIComponent(head.trim())}/40`}
                        alt={head.trim()}
                        width={40}
                        height={40}
                        style={{ imageRendering: 'pixelated' }}
                      />
                    ) : itemTexUrl ? (
                      <img
                        src={itemTexUrl}
                        alt={shortId}
                        width={40}
                        height={40}
                        style={{ imageRendering: 'pixelated' }}
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (blockTexUrl && img.dataset.fallback !== '1') {
                            img.dataset.fallback = '1';
                            img.src = blockTexUrl;
                          } else {
                            img.style.display = 'none';
                          }
                        }}
                      />
                    ) : (
                      <span
                        style={{
                          fontSize: 10,
                          fontFamily: 'var(--font-mc), monospace',
                          color: '#FFFFFF',
                          textShadow: '1px 1px 0 #373737',
                          textAlign: 'center',
                          padding: 2,
                        }}
                      >
                        {shortId.slice(0, 10)}
                      </span>
                    )}

                    {/* Reflet d'enchantement violet Minecraft */}
                    {hasGlint && (
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          background:
                            'linear-gradient(135deg, rgba(168,85,247,0.34) 0%, rgba(192,132,252,0.12) 45%, rgba(124,58,237,0.38) 100%)',
                          mixBlendMode: 'screen',
                          pointerEvents: 'none',
                        }}
                      />
                    )}
                  </div>
                </div>

                {/* Tooltip Minecraft vanilla (pixel-perfect) */}
                <div
                  style={{
                    flex: '1 1 260px',
                    minWidth: 220,
                    maxWidth: 460,
                    padding: 2,
                    background: 'rgba(16, 0, 16, 0.94)',
                    boxShadow: '0 0 0 2px rgba(16, 0, 16, 0.94), 0 8px 22px rgba(0,0,0,0.6)',
                  }}
                >
                  <div
                    style={{
                      padding: '8px 11px',
                      border: '2px solid transparent',
                      borderImage: `linear-gradient(180deg, ${rMeta ? rMeta.borderTop : '#5000FF'} 0%, ${rMeta ? rMeta.borderBot : '#28007F'} 100%) 1`,
                      background: 'rgba(16, 0, 16, 0.94)',
                      fontFamily: 'var(--font-mc), "Courier New", monospace',
                      letterSpacing: '0.03em',
                      lineHeight: 1.35,
                      textShadow: '2px 2px 0 #1c1c1c',
                    }}
                  >
                    <div
                      style={{
                        fontSize: 17,
                        fontWeight: 500,
                        color: rMeta ? rMeta.color : '#FFFFFF',
                        marginBottom: enchants.some((e) => e.id) || lore.trim() || rMeta ? 4 : 0,
                      }}
                    >
                      {renderMc(name || '(sans nom)')}
                    </div>

                    {enchants.filter((e) => e.id).length > 0 && (
                      <div style={{ marginBottom: 4 }}>
                        {enchants
                          .filter((e) => e.id)
                          .map((e, i) => (
                            <div key={i} style={{ fontSize: 15, color: '#AAAAAA' }}>
                              {fmtEnchant(e.id)} {roman(e.lvl)}
                            </div>
                          ))}
                      </div>
                    )}

                    {lore.split('\n').filter(Boolean).length > 0 && (
                      <div style={{ marginBottom: rMeta ? 6 : 2 }}>
                        {lore
                          .split('\n')
                          .filter(Boolean)
                          .map((l, i) => (
                            <div key={i} style={{ fontSize: 15, color: '#AA00AA', fontStyle: 'italic' }}>
                              {renderMc(l)}
                            </div>
                          ))}
                      </div>
                    )}

                    {(rMeta || glint) && (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                        {rMeta && (
                          <span style={{ fontSize: 13, fontWeight: 700, color: rMeta.color }}>
                            {rMeta.label}
                          </span>
                        )}
                        {glint && (
                          <span style={{ fontSize: 13, color: '#C084FC' }}>✦ COLLECTOR</span>
                        )}
                      </div>
                    )}

                    <div style={{ fontSize: 13, color: '#555555', marginTop: 4, textShadow: '1px 1px 0 #151515' }}>
                      {rawId}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

            <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border, rgba(255,255,255,.1))' }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Envoyer l&apos;item en jeu</div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {pixelMode && !packReady ? (
                  <span style={{ fontSize: 12.5, color: muted }}>
                    Clique d&apos;abord sur <b>« Reconstruire le pack d&apos;items »</b> ci-dessous. Une fois à 100 %, le bouton <b>« Donner l&apos;item »</b> apparaîtra.
                  </span>
                ) : (
                  <>
                    <input className="btn-sec" value={target} onChange={(e) => setTarget(e.target.value)}
                      placeholder="Pseudo Minecraft ou EmeriaMC" style={{ padding: '9px 12px', flex: '1 1 160px', minWidth: 0 }} />
                    <button className="btn-accent" onClick={give} disabled={saving}>
                      {saving ? '…' : 'Donner l’item'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="lchr-card" style={{ marginBottom: 0 }}>
            <h3>Pack d&apos;items (EmeriaItems)</h3>
            <p style={{ fontSize: 12, color: muted, margin: '0 0 12px', lineHeight: 1.45 }}>
              {packMsg || 'Republie le resource pack EmeriaItems (dessins pixel + pancartes). À faire après avoir créé/modifié un item pixel.'}
            </p>
            <button type="button" className="btn-accent" onClick={rebuildPack} disabled={building}
              style={{ width: '100%', ...(building ? { opacity: 0.7, cursor: 'wait' } : {}) }}>
              {building ? 'Construction…' : "Reconstruire le pack d'items"}
            </button>
            {(building || progress === 100) && (
              <div style={{ marginTop: 10 }}>
                <div style={{ height: 8, borderRadius: 2, background: 'rgba(255,255,255,.08)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${progress}%`, borderRadius: 2,
                    background: progress === 100 ? '#43A047' : '#FFAA00', transition: 'width .3s ease' }} />
                </div>
                <div style={{ fontSize: 11, color: muted, marginTop: 4 }}>
                  {progress === 100 ? 'Terminé' : `Construction du pack… ${Math.round(progress)}%`}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

    </div>
  );
}
