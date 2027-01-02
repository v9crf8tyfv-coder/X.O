'use client';

import { resolvePlayerInput } from '@/lib/resolvePlayerInput';
import { uiAlert } from '@/lib/uiDialog';
import XoColorPicker from '@/components/XoColorPicker';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Download } from 'lucide-react';

/**
 * DA Emeria — reproduction éditable de toute la planche (Design.pdf).
 * - On clique sur les textes pour les modifier (contentEditable).
 * - Le sélecteur de couleur recolore tout l'accent (variable CSS, n'efface pas les textes).
 * - Chaque élément a son bouton de téléchargement (PNG transparent) au survol ;
 *   un bouton télécharge toute la planche.
 * Correctif Safari : export via Blob (les data: URL ne se téléchargeaient pas, ouvraient un onglet).
 */

const ACC = '#7c5cff';
const DARK = '#100c1c';
const CARD_DARK = '#15101f';
const PAGE = '#f2f0f7';
const INK = '#15131c';
const MUT = '#8a8397';
const FONT = "'Sora', system-ui, sans-serif";

/** Export d'un nœud en PNG via Blob (téléchargement fiable, y compris Safari). */
async function exportNode(node: HTMLElement, name: string, opaque: string | null, pixelRatio = 2) {
  try { await (document as unknown as { fonts?: { ready?: Promise<unknown> } }).fonts?.ready; } catch { /* ok */ }
  const { toBlob } = await import('html-to-image');
  const opts = {
    pixelRatio,
    cacheBust: false, // le buste est déjà embarqué en data URL
    backgroundColor: opaque ?? undefined, // null => transparent
    style: { margin: '0', transform: 'none' },
    filter: (n: HTMLElement) => !(n instanceof HTMLElement && n.dataset && n.dataset.noexport === '1'),
  };
  // Les images (buste) doivent être DÉCODÉES avant l'export : sinon html-to-image les rate au
  // 1er passage (d'où le « il faut télécharger 2 fois »). On les décode + un rendu d'échauffement.
  const imgs = Array.from(node.querySelectorAll('img')) as HTMLImageElement[];
  if (imgs.length) {
    await Promise.all(imgs.map((im) => (im.complete && im.naturalWidth ? Promise.resolve() : im.decode().catch(() => {}))));
    try { await toBlob(node, opts); } catch { /* échauffement : on ignore */ }
  }
  const blob = await toBlob(node, opts);
  if (!blob) throw new Error('rendu vide');
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = `emeria-${name}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}

/** Texte éditable au clic (contenu initial constant → React n'écrase jamais tes modifs). */
function Edit({ init, style, block }: { init: string; style?: CSSProperties; block?: boolean }) {
  const Tag = block ? 'div' : 'span';
  return (
    <Tag className="da-edit" contentEditable suppressContentEditableWarning spellCheck={false} style={style}>
      {init}
    </Tag>
  );
}

/** Cellule exportable : contenu + légende (hors export élément) + bouton télécharger au survol. */
function Item({ name, opaque = null, pr = 2, caption, children, cellStyle, full }:
  { name: string; opaque?: string | null; pr?: number; caption?: string; children: ReactNode; cellStyle?: CSSProperties; full?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div className="da-item" style={cellStyle}>
      <button className="da-dl" data-noexport="1" title="Télécharger en PNG"
        onClick={() => ref.current && exportNode(ref.current, name, opaque, pr).catch((e) => void uiAlert('Export impossible : ' + (e as Error).message))}>
        <Download size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
        PNG
      </button>
      <div ref={ref} style={full ? { display: 'block', width: '100%' } : { display: 'inline-block' }}>{children}</div>
      {caption && <div className="da-cap">{caption}</div>}
    </div>
  );
}

function SecTitle({ n, children }: { n: string; children: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '30px 0 16px' }}>
      <span style={{ color: 'var(--acc)', fontSize: 11, fontWeight: 700, letterSpacing: 3, textTransform: 'uppercase', whiteSpace: 'nowrap' }}>{n} — {children}</span>
      <span style={{ flex: 1, height: 1, background: 'color-mix(in srgb, var(--acc) 30%, transparent)' }} />
      <span style={{ width: 6, height: 6, transform: 'rotate(45deg)', background: 'var(--acc)' }} />
    </div>
  );
}

/* ---- briques de marque ---- */
// brand=true → garde le violet de marque (ignore la couleur d'accent choisie).
function Mark({ s = 40, variant = 'full', brand = false }: { s?: number; variant?: 'full' | 'outline' | 'faint'; brand?: boolean }) {
  const a = brand ? ACC : 'var(--acc)';
  const bg = variant === 'full' ? a : 'transparent';
  const bd = variant === 'outline' ? `${Math.max(2, s * 0.05)}px solid ${a}` : 'none';
  const col = variant === 'full' ? '#fff' : variant === 'faint' ? `color-mix(in srgb, ${a} 35%, #cfc8dd)` : a;
  return <div style={{ width: s, height: s, borderRadius: s * 0.28, display: 'grid', placeItems: 'center', background: bg, border: bd, color: col, fontWeight: 800, fontFamily: FONT, fontSize: s * 0.5 }}>E</div>;
}
function Lockup({ dark = false, s = 30, brand = false }: { dark?: boolean; s?: number; brand?: boolean }) {
  return <div style={{ display: 'inline-flex', alignItems: 'center', gap: s * 0.4 }}><Mark s={s} brand={brand} /><span style={{ fontSize: s * 0.62, fontWeight: 800, letterSpacing: s * 0.12, color: dark ? '#fff' : INK }}>EMERIA</span></div>;
}

/* Bouton « cubique » de la nouvelle DA (relief biseauté façon Minecraft, comme le site). */
function CubBtn({ variant, label }: { variant: 'plein' | 'transparent' | 'sombre' | 'contour'; label: string }) {
  const base: CSSProperties = { padding: '13px 26px', borderRadius: 5, fontWeight: 800, fontSize: 16, letterSpacing: 1, display: 'inline-flex', alignItems: 'center', gap: 8, fontFamily: FONT };
  const sh = (l: string, d: string) => `inset 2px 2px 0 ${l}, inset -2px -2px 0 ${d}, 0 4px 0 rgba(0,0,0,.3)`;
  if (variant === 'transparent') return <div style={{ ...base, background: 'transparent', color: 'var(--acc)', border: '1px solid var(--acc)', boxShadow: sh('rgba(124,92,255,.20)', 'rgba(0,0,0,.26)') }}><Edit init={label} /></div>;
  if (variant === 'sombre') return <div style={{ ...base, background: CARD_DARK, color: '#fff', boxShadow: sh('rgba(255,255,255,.12)', 'rgba(0,0,0,.4)') }}><span style={{ color: 'var(--acc)' }}>+</span><Edit init={label} /></div>;
  if (variant === 'contour') return <div style={{ ...base, background: 'transparent', color: 'var(--acc)', border: '2px solid var(--acc)', boxShadow: sh('rgba(124,92,255,.14)', 'rgba(0,0,0,.22)') }}><Edit init={label} /></div>;
  return <div style={{ ...base, background: 'var(--acc)', color: '#fff', boxShadow: sh('rgba(255,255,255,.28)', 'rgba(0,0,0,.32)') }}><Edit init={label} /></div>;
}

// Glyphes réseaux (une seule couleur, currentColor).
const SOCIAL_PATHS: Record<string, string> = {
  youtube: 'M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15.5v-7l6 3.5-6 3.5z',
  twitch: 'M4 3 3 6v12h4v3h3l3-3h3l4-4V3H4zm14 8-2.5 2.5H12L9.5 16v-2.5H6V5h12v6zM14.5 7.5H13v4h1.5v-4zm-4 0H9v4h1.5v-4z',
  tiktok: 'M15.8 3c.35 2.1 1.6 3.75 3.9 4v2.65c-1.35 0-2.7-.45-3.9-1.2v5.85a5.35 5.35 0 1 1-5.35-5.35c.3 0 .6 0 .9.08v2.72a2.75 2.75 0 1 0 1.95 2.63V3h2.5z',
  instagram: 'M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zm0 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3H7zm5 3a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm5.5-.9a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2z',
};
function SGlyph({ net, s = 22, color = '#fff' }: { net: string; s?: number; color?: string }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" style={{ color }} aria-hidden="true">
      <path d={SOCIAL_PATHS[net]} fill="currentColor" fillRule="evenodd" clipRule="evenodd" />
    </svg>
  );
}

export default function DaSection() {
  const [accent, setAccent] = useState(ACC);
  const [pseudo, setPseudo] = useState('');
  const [appliedPseudo, setAppliedPseudo] = useState(''); // skin chargé seulement quand on clique "Appliquer"
  const [showSkin, setShowSkin] = useState(true);
  const [bustData, setBustData] = useState(''); // buste en data URL (embarqué → présent dans l'export)
  const [skinStatus, setSkinStatus] = useState<'idle' | 'loading' | 'ok' | 'notfound'>('idle');
  const pageRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);

  const [lookupError, setLookupError] = useState('');
  async function applyPseudo() {
    setLookupError('');
    try {
      setAppliedPseudo(await resolvePlayerInput(pseudo));
    } catch (error) {
      setLookupError((error as Error).message);
    }
  }

  // Récupère le buste du joueur et le convertit en data URL (débounce). Ainsi html-to-image
  // n'a rien à télécharger au moment de l'export : l'image est déjà dans la page.
  // NMSR (buste transparent) échoue en 400 sur un pseudo non résolu (compte non-premium, faute
  // de frappe, ou coup de mou temporaire). On réessaie une fois, puis on retombe sur mc-heads
  // (qui renvoie toujours une image) pour qu'il y ait toujours un skin, et sinon on le DIT.
  useEffect(() => {
    const p = appliedPseudo.trim();
    setBustData('');
    if (p.length < 2) { setSkinStatus('idle'); return; }
    let cancel = false;
    setSkinStatus('loading');
    const name = encodeURIComponent(p);
    const sources = [
      `https://nmsr.nickac.dev/bust/${name}?width=800`,       // 1) buste NMSR (rendu propre, transparent)
      `https://nmsr.nickac.dev/bust/${name}?width=800`,       // 2) retry NMSR (429/5xx transitoires)
      `https://mc-heads.net/body/${name}/800`,                // 3) repli : mc-heads (toujours une image)
    ];
    const t = setTimeout(async () => {
      for (let i = 0; i < sources.length; i++) {
        if (cancel) return;
        if (i > 0) await new Promise((r) => setTimeout(r, 400)); // petit répit entre deux essais
        try {
          const r = await fetch(sources[i], { mode: 'cors', cache: 'no-store' });
          if (!r.ok) continue;
          const b = await r.blob();
          if (!b.type.startsWith('image/') || b.size < 200) continue; // pas une vraie image -> essai suivant
          const d = await new Promise<string>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result as string); fr.onerror = rej; fr.readAsDataURL(b); });
          if (!cancel) { setBustData(d); setSkinStatus('ok'); }
          return;
        } catch { /* source suivante */ }
      }
      if (!cancel) setSkinStatus('notfound');
    }, 50);
    return () => { cancel = true; clearTimeout(t); };
  }, [appliedPseudo]);

  useEffect(() => {
    if (!document.getElementById('sora-font')) {
      const l = document.createElement('link'); l.id = 'sora-font'; l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Sora:wght@300;400;600;700;800&family=Playfair+Display:ital@1&display=swap';
      document.head.appendChild(l);
    }
    if (!document.getElementById('da-style')) {
      const s = document.createElement('style'); s.id = 'da-style';
      s.textContent = `
        .da-edit{outline:none;cursor:text;border-radius:3px;transition:box-shadow .1s}
        .da-edit:hover{box-shadow:0 0 0 2px rgba(124,92,255,.4)}
        .da-edit:focus{box-shadow:0 0 0 2px var(--acc)}
        .da-item{position:relative}
        .da-cap{font-size:10px;color:${MUT};margin-top:7px;font-family:${FONT}}
        .da-dl{position:absolute;top:4px;right:4px;z-index:6;opacity:0;transition:opacity .12s;
          font:600 10px ${FONT};padding:3px 7px;border-radius:6px;border:1px solid var(--acc);
          background:var(--acc);color:#fff;cursor:pointer}
        .da-item:hover>.da-dl{opacity:1}
        .da-swatch{width:26px;height:26px;border-radius:7px}
      `;
      document.head.appendChild(s);
    }
  }, []);

  const rootVars = { ['--acc' as string]: accent } as CSSProperties;

  const card: CSSProperties = { borderRadius: 14, padding: 18, position: 'relative', overflow: 'hidden' };
  const lightCard: CSSProperties = { ...card, background: '#fff', border: `1px solid #e6e2ef` };

  async function downloadAll() {
    if (!pageRef.current) return;
    setBusy(true);
    try { await exportNode(pageRef.current, 'planche-DA', PAGE, 2); }
    catch (e) { void uiAlert('Export impossible : ' + (e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div style={{ maxWidth: 1040 }}>
      <h2 className="section-title">DA · Planche Emeria</h2>
      <p className="section-sub">Toute la charte, éditable : clique sur un texte pour le modifier, change la couleur, survole un élément pour le télécharger en PNG transparent.</p>

      {/* barre d'outils */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', margin: '14px 0 18px' }}>
        <button className="btn-accent" disabled={busy} onClick={downloadAll} style={{ padding: '10px 18px', borderRadius: 3 }}>{busy ? '…' : 'Télécharger toute la planche'}</button>
        <span style={{ fontSize: 13, fontWeight: 700 }}>Couleur</span>
        <XoColorPicker value={accent} onChange={setAccent} showHex title="Couleur principale de la planche" />
        <input value={pseudo} onChange={(e) => setPseudo(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') applyPseudo(); }} placeholder="Pseudo Minecraft ou EmeriaMC" style={{ padding: '8px 12px', borderRadius: 3, border: '1px solid var(--line)', background: 'transparent', color: 'var(--txt)', font: 'inherit' }} />
        <button className="btn-accent" onClick={() => applyPseudo()} disabled={pseudo.trim().length < 2 || skinStatus === 'loading'} style={{ padding: '8px 14px', borderRadius: 3, opacity: pseudo.trim().length < 2 ? 0.5 : 1 }}>{skinStatus === 'loading' ? 'Chargement…' : 'Appliquer le skin'}</button>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}><input type="checkbox" checked={showSkin} onChange={(e) => setShowSkin(e.target.checked)} /> Skin</label>
      </div>

      {lookupError && <p className="form-error">{lookupError}</p>}

      {/* ===================== LA PLANCHE ===================== */}
      <div ref={pageRef} style={{ ...rootVars, background: PAGE, borderRadius: 16, padding: 26, fontFamily: FONT, color: INK }}>

        {/* header */}
        <div style={{ ...card, background: DARK, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <Mark s={40} />
            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ fontSize: 24, fontWeight: 800, letterSpacing: 4, color: '#fff' }}>EMERIA</span>
                <span style={{ fontSize: 10, letterSpacing: 3, color: MUT }}>MC</span>
              </div>
              <Edit init="Direction artistique & kit d'affiches — v1" style={{ display: 'block', fontSize: 12, fontStyle: 'italic', color: '#b9b2c9', marginTop: 3 }} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {['var(--acc)', 'color-mix(in srgb, var(--acc) 65%, #fff)', '#2a2140', '#3a3450', '#fff'].map((c, i) => (
              <div key={i} className="da-swatch" style={{ background: c, border: c === '#fff' ? '1px solid #6b6478' : 'none' }} />
            ))}
          </div>
        </div>

        {/* 01 LOGOTYPES */}
        <SecTitle n="01">LOGOTYPES</SecTitle>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 14 }}>
          <Item name="lockup-clair" cellStyle={lightCard} caption="lockup horizontal — usage principal"><div style={{ padding: '20px 8px' }}><Lockup s={30} /></div></Item>
          <Item name="lockup-centre" cellStyle={{ ...card, background: CARD_DARK }} caption="lockup centré — affiches / intro">
            <div style={{ display: 'grid', placeItems: 'center', gap: 8, padding: '14px 30px' }}><Mark s={40} /><span style={{ fontSize: 20, fontWeight: 800, letterSpacing: 6, color: '#fff' }}>EMERIA</span><span style={{ width: 5, height: 5, transform: 'rotate(45deg)', background: 'var(--acc)' }} /></div>
          </Item>
          <Item name="lockup-mono" cellStyle={{ ...card, background: 'var(--acc)' }} caption="version monochrome — fond violet">
            <div style={{ padding: '20px 8px' }}><div style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}><div style={{ width: 34, height: 34, borderRadius: 10, background: '#fff', display: 'grid', placeItems: 'center', color: 'var(--acc)', fontWeight: 800, fontSize: 18 }}>E</div><span style={{ fontSize: 19, fontWeight: 800, letterSpacing: 4, color: '#fff' }}>EMERIA</span></div></div>
          </Item>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14, marginTop: 14 }}>
          <Item name="icone-source" cellStyle={lightCard} caption="logo icône — source"><div style={{ padding: 18 }}><Mark s={46} /></div></Item>
          <Item name="icone-pleine" cellStyle={lightCard} caption="version pleine"><div style={{ padding: 18 }}><Mark s={46} variant="full" /></div></Item>
          <Item name="icone-contour" cellStyle={{ ...card, background: CARD_DARK }} caption="version contour"><div style={{ padding: 18 }}><Mark s={46} variant="outline" /></div></Item>
          <Item name="icone-transparente" cellStyle={lightCard} caption="version transparente"><div style={{ padding: 18 }}><Mark s={46} variant="faint" /></div></Item>
        </div>

        {/* 02 BADGES & GRADES */}
        <SecTitle n="02">BADGES SERVEUR & GRADES</SecTitle>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <Item name="badge-sombre" cellStyle={{}}><div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 10, background: CARD_DARK }}><Mark s={22} /><span style={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>Emeria</span></div></Item>
          <Item name="badge-tint" cellStyle={{}}><div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 10, background: 'color-mix(in srgb, var(--acc) 18%, #fff)', border: '1px solid var(--acc)' }}><Mark s={22} /><span style={{ color: 'var(--acc)', fontWeight: 700, fontSize: 15 }}>Emeria</span></div></Item>
          <Item name="badge-clair" cellStyle={{}}><div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 10, background: '#fff', border: '1px solid #e6e2ef' }}><Mark s={22} /><span style={{ color: INK, fontWeight: 700, fontSize: 15 }}>Emeria</span></div></Item>
          <Item name="badge-plein" cellStyle={{}}><div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 10, background: 'var(--acc)' }}><div style={{ width: 22, height: 22, borderRadius: 7, background: '#fff', display: 'grid', placeItems: 'center', color: 'var(--acc)', fontWeight: 800, fontSize: 12 }}>E</div><span style={{ color: '#fff', fontWeight: 800, fontSize: 15, letterSpacing: 1 }}>EMERIA</span></div></Item>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
          {['JOUEUR', 'MODÉRATEUR', 'ADMINISTRATEUR', 'FONDATEUR'].map((g) => (
            <Item key={g} name={`grade-${g.toLowerCase()}`} cellStyle={{}}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 16px', borderRadius: 999, background: CARD_DARK }}>
                <span style={{ color: 'var(--acc)', fontWeight: 800 }}>+</span><Edit init={g} style={{ color: '#fff', fontWeight: 700, fontSize: 13, letterSpacing: 1 }} />
              </div>
            </Item>
          ))}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
          {['Autonome', 'Mature', 'Passionné'].map((p) => (
            <Item key={p} name={`profil-${p.toLowerCase()}`} cellStyle={{}}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 18px', borderRadius: 999, background: 'color-mix(in srgb, var(--acc) 14%, #fff)', color: '#3a2f52', fontWeight: 700, fontSize: 15 }}>
                <span style={{ color: 'var(--acc)', fontWeight: 800 }}>+</span><Edit init={p} />
              </div>
            </Item>
          ))}
        </div>

        {/* 03 LIGNES, FILETS & CADRES */}
        <SecTitle n="03">LIGNES, FILETS & CADRES</SecTitle>
        <div style={{ ...lightCard, padding: 26 }}>
          <div style={{ display: 'grid', gap: 22 }}>
            <Item name="filet-double" cellStyle={{}} caption="filet double — sous les titres">
              <div style={{ width: 340 }}><div style={{ height: 2, background: 'var(--acc)' }} /><div style={{ height: 1, background: 'color-mix(in srgb, var(--acc) 40%, transparent)', marginTop: 3 }} /></div>
            </Item>
            <Item name="filet-losange" cellStyle={{}} caption="filet à losange central — séparateur">
              <div style={{ width: 340, display: 'flex', alignItems: 'center', gap: 8 }}><div style={{ flex: 1, height: 1, background: 'var(--acc)' }} /><span style={{ width: 7, height: 7, transform: 'rotate(45deg)', background: 'var(--acc)' }} /><div style={{ flex: 1, height: 1, background: 'var(--acc)' }} /></div>
            </Item>
            <Item name="filet-fonction" cellStyle={{}} caption="filet à fonction — bas d'affiche">
              <div style={{ width: 340, display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--acc)' }} /><div style={{ flex: 1, height: 1, background: 'var(--acc)' }} /><span style={{ width: 7, height: 7, transform: 'rotate(45deg)', background: 'var(--acc)' }} /><div style={{ flex: 1, height: 1, background: 'var(--acc)' }} /><span style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--acc)' }} /></div>
            </Item>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 18, marginTop: 26 }}>
            <Item name="cadre-double-losange" full cellStyle={{}} caption="cadre 4 — double filet + losange">
              <div style={{ position: 'relative', width: '100%', height: 120, background: 'color-mix(in srgb, var(--acc) 6%, transparent)', border: '1px solid var(--acc)', outline: '1px solid var(--acc)', outlineOffset: 3 }}>
                {[{ top: -4, left: -4 }, { top: -4, right: -4 }, { bottom: -4, left: -4 }, { bottom: -4, right: -4 }].map((p, i) => <span key={i} style={{ position: 'absolute', width: 7, height: 7, transform: 'rotate(45deg)', background: 'var(--acc)', ...p }} />)}
              </div>
            </Item>
            <Item name="cadre-equerres" full cellStyle={{}} caption="cadre 2 — équerres d'angle">
              <div style={{ position: 'relative', width: '100%', height: 120, background: 'color-mix(in srgb, var(--acc) 4%, transparent)' }}>
                {[['top', 'left'], ['top', 'right'], ['bottom', 'left'], ['bottom', 'right']].map(([v, h], i) => (
                  <span key={i} style={{ position: 'absolute', width: 22, height: 22, [v]: 0, [h]: 0, borderTop: v === 'top' ? '2px solid var(--acc)' : 'none', borderBottom: v === 'bottom' ? '2px solid var(--acc)' : 'none', borderLeft: h === 'left' ? '2px solid var(--acc)' : 'none', borderRight: h === 'right' ? '2px solid var(--acc)' : 'none' } as CSSProperties} />
                ))}
                <span style={{ position: 'absolute', top: '50%', left: '50%', width: 6, height: 6, transform: 'translate(-50%,-50%) rotate(45deg)', background: 'var(--acc)' }} />
              </div>
            </Item>
            <Item name="cadre-simple" full cellStyle={{}} caption="cadre 1 — filet ligne simple">
              <div style={{ width: '100%', height: 120, border: '1px solid var(--acc)' }} />
            </Item>
          </div>
        </div>

        {/* 04 MOTIFS DE FOND */}
        <SecTitle n="04">MOTIFS DE FOND</SecTitle>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 14 }}>
          <Item name="fond-clair" full cellStyle={{}} caption="treillis facettes — fond clair">
            <div style={{ width: '100%', height: 110, borderRadius: 12, background: `repeating-linear-gradient(45deg, rgba(124,92,255,.06) 0 1px, transparent 1px 22px), repeating-linear-gradient(-45deg, rgba(124,92,255,.06) 0 1px, transparent 1px 22px), #fbfaff`, border: '1px solid #e6e2ef' }} />
          </Item>
          <Item name="fond-sombre" full cellStyle={{}} caption="treillis facettes — fond sombre">
            <div style={{ width: '100%', height: 110, borderRadius: 12, background: `repeating-linear-gradient(45deg, rgba(255,255,255,.03) 0 1px, transparent 1px 24px), ${CARD_DARK}` }} />
          </Item>
          <Item name="fond-points" full cellStyle={{}} caption="trame de points — discrète">
            <div style={{ width: '100%', height: 110, borderRadius: 12, background: `radial-gradient(rgba(124,92,255,.5) 1.4px, transparent 1.6px) 0 0 / 30px 30px, ${CARD_DARK}` }} />
          </Item>
        </div>

        {/* 05 BOUTONS, CARTOUCHES & TYPO */}
        <SecTitle n="05">BOUTONS, CARTOUCHES & TYPO</SecTitle>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
          <Item name="bouton-plein" cellStyle={{}}><div style={{ padding: '13px 24px', borderRadius: 12, background: 'var(--acc)', color: '#fff', fontWeight: 700, fontSize: 16 }}><Edit init="Postulez sur le forum" /></div></Item>
          <Item name="bouton-contour" cellStyle={{}}><div style={{ padding: '13px 24px', borderRadius: 12, border: '2px solid var(--acc)', color: 'var(--acc)', fontWeight: 700, fontSize: 16 }}><Edit init="Rejoindre Emeria" /></div></Item>
          <Item name="bouton-sombre" cellStyle={{}}><div style={{ padding: '13px 24px', borderRadius: 12, background: CARD_DARK, color: '#fff', fontWeight: 700, fontSize: 16, display: 'inline-flex', gap: 8 }}><span style={{ color: 'var(--acc)' }}>+</span><Edit init="Voir le règlement" /></div></Item>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginTop: 14 }}>
          <Item name="cartouche" full cellStyle={{}} caption="cartouche d'information">
            <div style={{ ...lightCard, width: '100%', padding: 18 }}>
              <div style={{ display: 'flex', gap: 12 }}>
                <div style={{ width: 4, borderRadius: 3, background: 'var(--acc)' }} />
                <div>
                  <Edit init="OUVERTURE" style={{ display: 'block', fontSize: 11, fontWeight: 800, letterSpacing: 2, color: 'var(--acc)' }} />
                  <Edit init="Samedi 20h00 — serveur Emeria" style={{ display: 'block', fontSize: 16, fontWeight: 600, marginTop: 4 }} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                <span style={{ padding: '5px 12px', borderRadius: 999, background: 'color-mix(in srgb, var(--acc) 14%, #fff)', color: 'var(--acc)', fontSize: 12, fontWeight: 700 }}><Edit init="#emeria" /></span>
                <span style={{ padding: '5px 12px', borderRadius: 999, background: 'color-mix(in srgb, var(--acc) 14%, #fff)', color: 'var(--acc)', fontSize: 12, fontWeight: 700 }}><Edit init="play.emeria.fr" /></span>
              </div>
            </div>
          </Item>
          <Item name="typo" full cellStyle={{}} caption="hiérarchie typographique — police officielle : Sora">
            <div style={{ ...card, width: '100%', background: CARD_DARK, padding: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 2, color: 'var(--acc)', marginBottom: 12 }}>POLICE EMERIA · SORA</div>
              <Edit init="Titre" style={{ display: 'block', fontSize: 34, fontWeight: 800, color: '#fff', lineHeight: 1 }} />
              <Edit init="SOUS-TITRE CAPS" style={{ display: 'block', fontSize: 15, fontWeight: 700, letterSpacing: 3, color: 'var(--acc)', marginTop: 10 }} />
              <Edit init="Accroche en serif italique" style={{ display: 'block', fontFamily: "'Playfair Display', serif", fontStyle: 'italic', fontSize: 16, color: '#d9d3e6', marginTop: 8 }} />
              <Edit init="Texte courant Sora 300 — 24px minimum sur affiche 1920×1080." style={{ display: 'block', fontWeight: 300, fontSize: 13, color: '#b9b2c9', marginTop: 8 }} />
            </div>
          </Item>
        </div>

        {/* 06 AFFICHES */}
        <SecTitle n="06">MODÈLES D'AFFICHES 1920×1080</SecTitle>
        <div style={{ display: 'grid', gap: 16 }}>
          {/* staff */}
          <Item name="affiche-staff" opaque={DARK} pr={2.5} cellStyle={{}}>
            <div style={{ width: 768, height: 432, position: 'relative', overflow: 'hidden', background: `repeating-linear-gradient(45deg, rgba(255,255,255,.02) 0 1px, transparent 1px 26px), ${DARK}`, color: '#fff' }}>
              <div style={{ position: 'absolute', inset: 18, border: '1px solid color-mix(in srgb, var(--acc) 40%, transparent)' }} />
              {[{ top: 12, left: 12 }, { top: 12, right: 12 }, { bottom: 12, left: 12 }, { bottom: 12, right: 12 }].map((p, i) => <span key={i} style={{ position: 'absolute', width: 9, height: 9, transform: 'rotate(45deg)', background: 'var(--acc)', ...p }} />)}
              <div style={{ position: 'absolute', left: 34, top: '50%', transform: 'translateY(-50%)', width: 420, height: 420, display: 'grid', placeItems: 'center' }}>
                {showSkin && bustData
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={bustData} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', filter: 'drop-shadow(0 18px 30px rgba(0,0,0,.7))' }} />
                  : <span style={{ fontSize: 9, color: skinStatus === 'notfound' ? '#e88' : MUT }}>{!showSkin ? 'render du buste (PNG transparent)' : skinStatus === 'idle' ? 'entre un pseudo puis clique « Appliquer le skin »' : skinStatus === 'notfound' ? 'pseudo introuvable — skin indisponible' : 'chargement du buste…'}</span>}
              </div>
              <div style={{ position: 'absolute', right: 48, top: '50%', transform: 'translateY(-50%)', textAlign: 'right', maxWidth: 380 }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, background: '#ffffff10', border: `1px solid color-mix(in srgb, ${ACC} 50%, transparent)`, borderRadius: 8, padding: '5px 10px', marginBottom: 14 }}><Mark s={18} brand /><Edit init="Emeria" style={{ fontSize: 13, fontWeight: 700 }} /></div>
                <Edit init="Xtazzking" block style={{ fontSize: 58, fontWeight: 800, lineHeight: 1, letterSpacing: -1 }} />
                <Edit init="Responsable Administrateur" block style={{ fontSize: 18, fontWeight: 700, letterSpacing: 5, textTransform: 'uppercase', color: 'var(--acc)', marginTop: 12 }} />
              </div>
            </div>
          </Item>
          {/* recrutement */}
          <Item name="affiche-recrutement" opaque="#f7f5fc" pr={2.5} cellStyle={{}}>
            <div style={{ width: 768, height: 432, position: 'relative', overflow: 'hidden', background: `repeating-linear-gradient(45deg, rgba(124,92,255,.05) 0 1px, transparent 1px 26px), #f7f5fc`, color: INK }}>
              <div style={{ position: 'absolute', inset: 20, border: '2px solid var(--acc)' }} />
              <div style={{ position: 'absolute', inset: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 36 }}>
                <div style={{ marginBottom: 16 }}><Lockup s={26} brand /></div>
                <Edit init="Nous recrutons des builders" block style={{ fontSize: 40, fontWeight: 800, lineHeight: 1.05, letterSpacing: -1 }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '14px 0' }}><div style={{ width: 40, height: 1, background: 'var(--acc)' }} /><span style={{ width: 6, height: 6, transform: 'rotate(45deg)', background: 'var(--acc)' }} /><div style={{ width: 40, height: 1, background: 'var(--acc)' }} /></div>
                <Edit init="Les profils recherchés :" style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }} />
                <div style={{ display: 'flex', gap: 10 }}>
                  {['Autonome', 'Mature', 'Passionné'].map((p) => <span key={p} style={{ display: 'inline-flex', gap: 5, padding: '7px 15px', borderRadius: 999, background: 'color-mix(in srgb, var(--acc) 14%, transparent)', color: '#3a2f52', fontSize: 14, fontWeight: 700 }}><span style={{ color: 'var(--acc)' }}>+</span><Edit init={p} /></span>)}
                </div>
                <Edit init="Des visions de grandeur ? Donnez-leur forme sur Emeria." style={{ fontFamily: "'Playfair Display', serif", fontStyle: 'italic', fontSize: 15, color: '#6b6478', margin: '16px 0' }} />
                <span style={{ background: 'var(--acc)', color: '#fff', padding: '11px 26px', borderRadius: 12, fontSize: 16, fontWeight: 800 }}><Edit init="Postulez sur le forum" /></span>
              </div>
            </div>
          </Item>
        </div>

        {/* 07 PSEUDOS & BANDEAU (réseaux) */}
        <SecTitle n="07">PSEUDOS & BANDEAU</SecTitle>
        {/* pastilles rondes (blanc + glyphe violet) */}
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 14 }}>
          {['youtube', 'twitch', 'tiktok', 'instagram'].map((net) => (
            <Item key={net} name={`social-${net}`} cellStyle={{}}>
              <div style={{ width: 52, height: 52, borderRadius: '50%', background: '#fff', display: 'grid', placeItems: 'center' }}><SGlyph net={net} s={26} color="var(--acc)" /></div>
            </Item>
          ))}
        </div>
        {/* cartes réseau : tuile + libellé + pseudo éditable */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          {[['youtube', 'YOUTUBE', '@EmeriaMC'], ['twitch', 'TWITCH', 'twitch.tv/emeriamc'], ['tiktok', 'TIKTOK', '@emeriamc'], ['instagram', 'INSTAGRAM', '@emeria.mc']].map(([net, label, handle]) => (
            <Item key={net} name={`reseau-${net}`} full cellStyle={{}}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 14, borderRadius: 14, background: CARD_DARK, border: '1px solid rgba(124,92,255,.25)' }}>
                <div style={{ width: 46, height: 46, borderRadius: 12, background: 'var(--acc)', display: 'grid', placeItems: 'center', flexShrink: 0 }}><SGlyph net={net} s={24} color="#fff" /></div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 2, color: 'var(--acc)' }}>{label}</div>
                  <Edit init={handle} style={{ display: 'block', fontSize: 20, fontWeight: 700, color: '#fff', marginTop: 2 }} />
                </div>
              </div>
            </Item>
          ))}
        </div>
        {/* bandeau : logo + tous les réseaux en ligne */}
        <div style={{ marginTop: 14 }}>
          <Item name="bandeau-reseaux" full cellStyle={{}} caption="bandeau (bas de vidéo / affiche)">
            <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap', justifyContent: 'center', padding: '18px 22px', borderRadius: 14, background: CARD_DARK, border: '1px solid rgba(124,92,255,.25)' }}>
              <Lockup s={30} dark />
              <span style={{ width: 6, height: 6, transform: 'rotate(45deg)', background: 'var(--acc)' }} />
              {[['youtube', '@EmeriaMC'], ['twitch', 'twitch.tv/emeriamc'], ['tiktok', '@emeriamc'], ['instagram', '@emeria.mc']].map(([net, handle]) => (
                <span key={net} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#fff', fontSize: 15, fontWeight: 600 }}>
                  <SGlyph net={net} s={20} color="var(--acc)" /><Edit init={handle} />
                </span>
              ))}
            </div>
          </Item>
        </div>

        {/* 08 NOUVEAUX BOUTONS — DA cubique (relief biseauté façon Minecraft) */}
        <SecTitle n="08">NOUVEAUX BOUTONS</SecTitle>
        <Item name="boutons-pack" full cellStyle={{}} caption="pack complet — survole pour télécharger en PNG transparent">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, padding: 20 }}>
            <CubBtn variant="plein" label="Jouer" />
            <CubBtn variant="transparent" label="Emeria" />
            <CubBtn variant="sombre" label="Voir le règlement" />
            <CubBtn variant="contour" label="Rejoindre" />
          </div>
        </Item>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 14 }}>
          <Item name="bouton-cubique-plein" cellStyle={{}} caption="plein"><CubBtn variant="plein" label="Jouer" /></Item>
          <Item name="bouton-cubique-transparent" cellStyle={{}} caption="transparent"><CubBtn variant="transparent" label="Emeria" /></Item>
          <Item name="bouton-cubique-sombre" cellStyle={{}} caption="sombre"><CubBtn variant="sombre" label="Voir le règlement" /></Item>
          <Item name="bouton-cubique-contour" cellStyle={{}} caption="contour"><CubBtn variant="contour" label="Rejoindre" /></Item>
        </div>
      </div>
    </div>
  );
}
