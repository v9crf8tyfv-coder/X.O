'use client';

import { resolvePlayerInput } from '@/lib/resolvePlayerInput';
import XoSelect from '@/components/XoSelect';
import { uiAlert } from '@/lib/uiDialog';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

/**
 * Récap Assemblée — plaque éditable (DA Emeria), version panel.
 * - « + Rank » / « + Dérank » ouvrent une fenêtre (pseudo + grade + section) ;
 *   le membre est ajouté et trié automatiquement selon la hiérarchie (RP en dernier).
 * - Clique une ligne pour la modifier ou la supprimer (même fenêtre).
 * - Titres, date et nouveautés s'éditent au clic (contentEditable).
 * - Les logos de grades sont les vrais badges du chat IG (servis depuis /logos/parlement).
 * - Les têtes viennent de mc-heads et sont converties en data URL -> export PNG fiable.
 * - Export via html-to-image (déjà utilisé par la DA), fond blanc, ratio 2.
 */

type GradeKey =
  | 'fonda' | 'cofonda' | 'respo' | 'dev' | 'admin' | 'supermodo'
  | 'modo_x' | 'modo' | 'buildeur' | 'modo_test' | 'com' | 'beta' | 'joueur' | 'rp';

// Ordre = hiérarchie. RP volontairement en dernier.
const GRADE_ORDER: [GradeKey, string][] = [
  ['fonda', 'Fonda'], ['cofonda', 'Co-Fonda'], ['respo', 'Respo'], ['dev', 'Dev'],
  ['admin', 'Admin'], ['supermodo', 'S.Modo'], ['modo_x', 'Modo X'], ['modo', 'Modo'], ['buildeur', 'Buildeur'], ['modo_test', 'Modo Test'],
  ['com', 'Com'], ['beta', 'Béta'], ['joueur', 'Joueur'], ['rp', 'RP'],
];
const PRIORITY: Record<string, number> = {};
GRADE_ORDER.forEach(([k], i) => { PRIORITY[k] = i; });
const prio = (g: string) => (g in PRIORITY ? PRIORITY[g] : 99);

const LOGO = '/logos/parlement';
const badgeSrc = (g: GradeKey) => `${LOGO}/${g === 'modo_x' || g === 'modo_test' ? 'modo' : g}.png`;

type Section = 'ranks' | 'deranks';
interface Member { id: number; pseudo: string; grade: GradeKey; }

let _uid = 1;
const uid = () => _uid++;

/** Blob -> data URL. */
function blobToDataURL(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result as string);
    fr.onerror = rej;
    fr.readAsDataURL(b);
  });
}

/** Export d'un nœud en PNG via Blob (fiable, Safari compris). */
async function exportNode(node: HTMLElement, name: string, bg: string | null, pixelRatio = 2) {
  try { await (document as unknown as { fonts?: { ready?: Promise<unknown> } }).fonts?.ready; } catch { /* ok */ }
  const { toBlob } = await import('html-to-image');
  const opts = {
    pixelRatio,
    cacheBust: false,
    backgroundColor: bg ?? undefined,
    style: { margin: '0', transform: 'none' },
    filter: (n: HTMLElement) => !(n instanceof HTMLElement && n.dataset && n.dataset.noexport === '1'),
  };
  const imgs = Array.from(node.querySelectorAll('img')) as HTMLImageElement[];
  if (imgs.length) {
    await Promise.all(imgs.map((im) => (im.complete && im.naturalWidth ? Promise.resolve() : im.decode().catch(() => {}))));
    try { await toBlob(node, opts); } catch { /* échauffement */ }
  }
  const blob = await toBlob(node, opts);
  if (!blob) throw new Error('rendu vide');
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href; a.download = `emeria-${name}.png`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}

export default function RecapParlementSection() {
  const [ranks, setRanks] = useState<Member[]>([{ id: uid(), pseudo: 'Pseudo', grade: 'modo' }]);
  const [deranks, setDeranks] = useState<Member[]>([{ id: uid(), pseudo: 'Pseudo', grade: 'joueur' }]);
  const [news, setNews] = useState<{ id: number; init: string }[]>([
    { id: uid(), init: 'Première nouveauté : décris ici ce qui a changé sur le serveur.' },
    { id: uid(), init: 'Deuxième nouveauté : nouvelle feature, événement, correctif…' },
    { id: uid(), init: 'Troisième nouveauté.' },
  ]);
  // Têtes mc-heads -> data URL (cache par pseudo), pour un export sans image externe.
  const [heads, setHeads] = useState<Record<string, string>>({});
  const headReq = useRef<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  // Modal
  const [modal, setModal] = useState<{ open: boolean; editing: Member | null; section: Section }>(
    { open: false, editing: null, section: 'ranks' },
  );
  const [mPseudo, setMPseudo] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [mGrade, setMGrade] = useState<GradeKey>('modo');
  const pseudoRef = useRef<HTMLInputElement>(null);

  const sheetRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const sortedRanks = useMemo(() => [...ranks].sort((a, b) => prio(a.grade) - prio(b.grade)), [ranks]);
  const sortedDeranks = useMemo(() => [...deranks].sort((a, b) => prio(a.grade) - prio(b.grade)), [deranks]);

  // Résout la tête d'un pseudo en data URL (une seule requête par pseudo).
  function ensureHead(pseudo: string) {
    const key = (pseudo || 'Steve').trim() || 'Steve';
    if (heads[key] !== undefined || headReq.current.has(key)) return;
    headReq.current.add(key);
    (async () => {
      try {
        const r = await fetch(`https://mc-heads.net/avatar/${encodeURIComponent(key)}/96`, { mode: 'cors', cache: 'force-cache' });
        if (r.ok) {
          const b = await r.blob();
          if (b.type.startsWith('image/') && b.size > 100) {
            const d = await blobToDataURL(b);
            setHeads((h) => ({ ...h, [key]: d }));
            return;
          }
        }
      } catch { /* repli ci-dessous */ }
      setHeads((h) => ({ ...h, [key]: '' }));
    })();
  }

  useEffect(() => {
    [...ranks, ...deranks].forEach((m) => ensureHead(m.pseudo));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ranks, deranks]);

  // Police Sora + styles scopés (une fois).
  useEffect(() => {
    if (!document.getElementById('sora-font')) {
      const l = document.createElement('link'); l.id = 'sora-font'; l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&display=swap';
      document.head.appendChild(l);
    }
    if (!document.getElementById('rp-style')) {
      const s = document.createElement('style'); s.id = 'rp-style';
      s.textContent = RP_CSS;
      document.head.appendChild(s);
    }
  }, []);

  // Mise à l'échelle responsive de la plaque (1600x900).
  useEffect(() => {
    function fit() {
      const w = wrapRef.current?.clientWidth ?? 1600;
      const sc = Math.min(1, w / 1600);
      if (sheetRef.current) { sheetRef.current.style.transformOrigin = 'top left'; sheetRef.current.style.transform = `scale(${sc})`; }
      if (stageRef.current) { stageRef.current.style.width = `${1600 * sc}px`; stageRef.current.style.height = `${900 * sc}px`; }
    }
    fit();
    const ro = new ResizeObserver(fit);
    if (wrapRef.current) ro.observe(wrapRef.current);
    window.addEventListener('resize', fit);
    return () => { ro.disconnect(); window.removeEventListener('resize', fit); };
  }, []);

  // ---- modal ----
  function openModal(editing: Member | null, section: Section) {
    setLookupError('');
    setModal({ open: true, editing, section });
    setMPseudo(editing ? editing.pseudo : '');
    setMGrade(editing ? editing.grade : 'modo');
    setTimeout(() => pseudoRef.current?.focus(), 30);
  }
  function closeModal() { setModal((m) => ({ ...m, open: false, editing: null })); }

  async function saveModal() {
    setLookupError('');
    let pseudo: string;
    try {
      pseudo = await resolvePlayerInput(mPseudo);
    } catch (error) {
      setLookupError((error as Error).message);
      return;
    }
    const grade = mGrade;
    const section = modal.section;
    const editing = modal.editing;
    ensureHead(pseudo);
    const removeFrom = (arr: Member[]) => (editing ? arr.filter((x) => x.id !== editing.id) : arr);
    setRanks((r) => (section === 'ranks' ? [...removeFrom(r), { id: editing?.id ?? uid(), pseudo, grade }] : removeFrom(r)));
    setDeranks((d) => (section === 'deranks' ? [...removeFrom(d), { id: editing?.id ?? uid(), pseudo, grade }] : removeFrom(d)));
    closeModal();
  }
  function deleteRow() {
    const editing = modal.editing;
    if (editing) {
      setRanks((r) => r.filter((x) => x.id !== editing.id));
      setDeranks((d) => d.filter((x) => x.id !== editing.id));
    }
    closeModal();
  }

  function addNews() {
    setNews((n) => [...n, { id: uid(), init: 'Nouvelle ligne.' }]);
  }

  async function download() {
    if (!sheetRef.current) return;
    setBusy(true);
    try { await exportNode(sheetRef.current, 'recap-assemblee', '#ffffff', 2); }
    catch (e) { void uiAlert('Export impossible : ' + (e as Error).message); }
    finally { setBusy(false); }
  }

  const headFor = (pseudo: string) => heads[(pseudo || 'Steve').trim() || 'Steve'];

  function Rows({ list, section }: { list: Member[]; section: Section }) {
    return (
      <div className="rp-rows">
        {list.map((m) => {
          const h = headFor(m.pseudo);
          return (
            <div key={m.id} className="rp-row" onClick={() => openModal(m, section)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {h ? <img className="rp-head" src={h} alt="" /> : <span className="rp-head" />}
              <div className="rp-pseudo">{m.pseudo}</div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="rp-badge" src={badgeSrc(m.grade)} alt={m.grade} crossOrigin="anonymous" />
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1680 }}>
      <h2 className="section-title">DA · Récap Assemblée</h2>
      <p className="section-sub">
        Plaque éditable du récapitulatif de l’Assemblée. « + Rank » / « + Dérank » ouvrent une fenêtre (pseudo + grade) ;
        le classement se fait automatiquement. Clique une ligne pour la modifier. Titres, date et nouveautés s&apos;éditent au clic.
      </p>

      {/* barre d'outils */}
      <div className="rp-toolbar">
        <button className="rp-btn" onClick={addNews}>+ Nouveauté</button>
        <button className="rp-btn" onClick={() => openModal(null, 'ranks')}>+ Rank</button>
        <button className="rp-btn" onClick={() => openModal(null, 'deranks')}>+ Dérank</button>
        <button className="rp-btn dl" disabled={busy} onClick={download}>{busy ? '…' : 'Télécharger PNG'}</button>
      </div>

      <div className="rp-root" ref={wrapRef}>
        <div className="rp-stage" ref={stageRef}>
          <div className="rp-sheet" ref={sheetRef}>
            <div className="rp-pad">
              <div className="rp-head-bar">
                <div className="rp-brand">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`${LOGO}/emeria-logo.png`} alt="Emeria" />
                  <b>Emeria</b>
                </div>
                <div className="rp-mid">
                  <h1 className="rp-title" contentEditable suppressContentEditableWarning spellCheck={false}>Récapitulatif de l’Assemblée</h1>
                </div>
                <div className="rp-date" contentEditable suppressContentEditableWarning spellCheck={false}>Jour XX mois</div>
              </div>

              <div className="rp-body">
                <div className="rp-panel">
                  <h2 contentEditable suppressContentEditableWarning spellCheck={false}>Nouveautés du serveur</h2>
                  <ul className="rp-news">
                    {news.map((n) => (
                      <li
                        key={n.id}
                        contentEditable
                        suppressContentEditableWarning
                        spellCheck={false}
                        onKeyDown={(e) => {
                          const t = e.currentTarget;
                          if ((e.key === 'Backspace' || e.key === 'Delete') && t.textContent?.trim() === '') {
                            e.preventDefault();
                            setNews((arr) => arr.filter((x) => x.id !== n.id));
                          }
                        }}
                      >{n.init}</li>
                    ))}
                  </ul>
                </div>
                <div className="rp-col-mid">
                  <div className="rp-panel">
                    <h2 contentEditable suppressContentEditableWarning spellCheck={false}>Ranks</h2>
                    <Rows list={sortedRanks} section="ranks" />
                  </div>
                  <div className="rp-panel">
                    <h2 contentEditable suppressContentEditableWarning spellCheck={false}>Déranks</h2>
                    <Rows list={sortedDeranks} section="deranks" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* fenêtre ajouter / modifier */}
      {modal.open && (
        <div className="rp-modal" onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
          <div className="rp-modal-card">
            <h3>{modal.editing ? 'Modifier le membre' : 'Ajouter un membre'}</h3>
            <label>Pseudo Minecraft ou EmeriaMC</label>
            <input
              ref={pseudoRef}
              type="text"
              placeholder="Ex : Xtazzking"
              autoComplete="off"
              value={mPseudo}
              onChange={(e) => setMPseudo(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') saveModal(); }}
            />
            {lookupError && <p className="form-error">{lookupError}</p>}
            <label>Grade</label>
            <XoSelect value={mGrade} onChange={(e) => setMGrade(e.target.value as GradeKey)}>
              {GRADE_ORDER.map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
            </XoSelect>
            <label>Section</label>
            <div className="rp-seg">
              <button type="button" className={modal.section === 'ranks' ? 'on' : ''} onClick={() => setModal((m) => ({ ...m, section: 'ranks' }))}>Rank</button>
              <button type="button" className={modal.section === 'deranks' ? 'on' : ''} onClick={() => setModal((m) => ({ ...m, section: 'deranks' }))}>Dérank</button>
            </div>
            <div className="rp-modal-actions">
              {modal.editing && <button className="rp-mbtn del" onClick={deleteRow}>Supprimer</button>}
              <div className="rp-spacer" />
              <button className="rp-mbtn cancel" onClick={closeModal}>Annuler</button>
              <button className="rp-mbtn save" onClick={saveModal}>Enregistrer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* Styles scopés à .rp-root / .rp-modal (plaque blanche, fenêtre Minecraft carrée). */
const RP_CSS = `
.rp-toolbar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:14px 0 16px;}
.rp-btn{font-family:'Sora';font-weight:700;font-size:14px;color:#fff;cursor:pointer;border:1px solid rgba(0,0,0,.3);border-radius:4px;padding:11px 16px;
  background:linear-gradient(180deg,#5a5f6b,#3c4049);
  box-shadow:inset 2px 2px 0 rgba(255,255,255,.22),inset -2px -2px 0 rgba(0,0,0,.4),0 3px 0 rgba(0,0,0,.45);}
.rp-btn:active{transform:translateY(2px);box-shadow:inset 2px 2px 0 rgba(255,255,255,.18),inset -2px -2px 0 rgba(0,0,0,.35),0 1px 0 rgba(0,0,0,.4);}
.rp-btn:disabled{opacity:.6;cursor:default;}
.rp-btn.dl{background:linear-gradient(180deg,#39c06a,#1f8f49);box-shadow:inset 2px 2px 0 rgba(255,255,255,.3),inset -2px -2px 0 rgba(0,0,0,.3),0 3px 0 rgba(10,70,30,.8);}

.rp-root{width:100%;font-family:'Sora',system-ui,sans-serif;}
.rp-stage{position:relative;}
.rp-sheet{position:relative;width:1600px;height:900px;overflow:hidden;border-radius:14px;background:#ffffff;color:#141720;
  box-shadow:0 24px 60px rgba(0,0,0,.28);border:1px solid rgba(0,0,0,.06);}
.rp-pad{position:absolute;inset:0;padding:46px 50px;display:flex;flex-direction:column;}

.rp-head-bar{display:flex;align-items:center;gap:26px;margin-bottom:30px;}
.rp-brand{display:flex;align-items:center;gap:14px;flex:none;}
.rp-brand img{width:56px;height:56px;border-radius:13px;display:block;}
.rp-brand b{font-size:32px;font-weight:800;color:#15181f;letter-spacing:.2px;}
.rp-mid{flex:1;min-width:0;}
.rp-title{font-size:56px;font-weight:800;letter-spacing:-1px;line-height:1.02;color:#15181f;}
.rp-date{font-size:22px;font-weight:600;color:#5d6170;white-space:nowrap;}

.rp-body{flex:1;display:grid;grid-template-columns:1fr 1.55fr;gap:24px;min-height:0;}
.rp-panel{border-radius:12px;border:1px solid rgba(0,0,0,.09);background:#eceef3;
  box-shadow:inset 1px 1px 0 rgba(255,255,255,.6),0 2px 4px rgba(0,0,0,.06);padding:26px 28px;overflow:hidden;}
.rp-panel h2{font-size:30px;font-weight:800;color:#363b48;margin-bottom:18px;}
.rp-col-mid{display:flex;flex-direction:column;gap:24px;min-height:0;}
.rp-col-mid .rp-panel{flex:1;}

.rp-news{list-style:none;display:flex;flex-direction:column;gap:16px;}
.rp-news li{position:relative;padding-left:26px;color:#3b4150;font-size:19px;line-height:1.5;}
.rp-news li::before{content:"";position:absolute;left:4px;top:10px;width:9px;height:9px;border-radius:50%;background:#9aa0ad;}
.rp-root [contenteditable]:focus{outline:2px solid rgba(80,90,120,.5);outline-offset:3px;border-radius:4px;}

.rp-rows{column-width:330px;column-gap:34px;}
.rp-row{display:flex;align-items:center;gap:16px;cursor:pointer;border-radius:8px;padding:5px 6px;margin:0 0 14px;transition:background .1s;
  break-inside:avoid;-webkit-column-break-inside:avoid;}
.rp-row:hover{background:rgba(0,0,0,.04);}
.rp-head{width:42px;height:42px;border-radius:6px;flex:none;background:#d7dae2;image-rendering:pixelated;border:1px solid rgba(0,0,0,.18);display:block;}
.rp-pseudo{flex:1;min-width:0;font-size:21px;font-weight:600;color:#1b1e27;}
.rp-badge{height:42px;width:auto;image-rendering:pixelated;flex:none;display:block;filter:drop-shadow(0 2px 3px rgba(0,0,0,.25));}

.rp-modal{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:120;background:rgba(6,5,10,.72);}
.rp-modal-card{width:440px;max-width:92vw;color:#e8e8ec;border:1px solid rgba(255,255,255,.08);border-radius:4px;padding:26px;font-family:'Sora';
  background:#16161c;box-shadow:0 6px 26px rgba(0,0,0,.45);}
.rp-modal-card h3{font-size:19px;font-weight:800;margin-bottom:16px;color:#fff;padding-left:12px;border-left:4px solid #7c5cff;}
.rp-modal-card label{display:block;font-size:12px;letter-spacing:.3px;text-transform:uppercase;color:#8a8a94;margin:15px 0 7px;font-weight:700;}
.rp-modal-card input,.rp-modal-card select{width:100%;background:#0e0e12;color:#fff;border:1px solid rgba(255,255,255,.08);border-radius:4px;padding:12px 13px;font-size:15px;font-family:'Sora';outline:none;
  box-shadow:inset 2px 2px 0 rgba(0,0,0,.28);}
.rp-modal-card input:focus,.rp-modal-card select:focus{border-color:#7c5cff;}
.rp-seg{display:flex;gap:10px;}
.rp-seg button{flex:1;background:#1d1d25;color:#cfcdd6;border:1px solid rgba(255,255,255,.08);border-radius:4px;padding:11px;font-weight:700;cursor:pointer;font-family:'Sora';
  box-shadow:inset 2px 2px 0 rgba(255,255,255,.10),inset -2px -2px 0 rgba(0,0,0,.30),0 4px 0 rgba(0,0,0,.30);}
.rp-seg button:active{transform:translateY(3px);box-shadow:inset 2px 2px 0 rgba(255,255,255,.08),inset -2px -2px 0 rgba(0,0,0,.28),0 1px 0 rgba(0,0,0,.30);}
.rp-seg button.on{background:#7c5cff;color:#fff;border-color:rgba(0,0,0,.25);}
.rp-modal-actions{display:flex;gap:10px;margin-top:24px;align-items:center;}
.rp-spacer{flex:1;}
.rp-mbtn{border:1px solid rgba(0,0,0,.28);border-radius:4px;padding:12px 17px;font-weight:800;cursor:pointer;color:#fff;font-family:'Sora';
  box-shadow:inset 2px 2px 0 rgba(255,255,255,.22),inset -2px -2px 0 rgba(0,0,0,.30),0 4px 0 rgba(0,0,0,.30);}
.rp-mbtn:active{transform:translateY(3px);box-shadow:inset 2px 2px 0 rgba(255,255,255,.18),inset -2px -2px 0 rgba(0,0,0,.28),0 1px 0 rgba(0,0,0,.30);}
.rp-mbtn.save{background:#7c5cff;}
.rp-mbtn.cancel{background:#23232b;}
.rp-mbtn.del{background:#d14848;}
`;
