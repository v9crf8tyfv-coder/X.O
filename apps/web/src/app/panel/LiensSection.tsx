'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getGrade, GRADES } from '@xo/shared';

type Kind = 'folder' | 'link' | 'text' | 'image';

interface Node {
  id: string;
  parent_id: string | null;
  grade: string;
  kind: Kind;
  name: string;
  url: string | null;
  body: string | null;
  created_at: string;
}

// Ordre des cases de premier niveau (grades), du plus haut au plus bas.
const GRADE_ORDER = [
  'fondateur',
  'cofondateur',
  'responsable',
  'admin',
  'supermodo',
  'dev',
  'buildeur',
  'com',
  'modo',
  'modo_x',
  'modo_test',
  'betatesteur',
  'joueur',
];

function FolderGlyph({ color }: { color: string }) {
  return (
    <svg className="fold-glyph" viewBox="0 0 48 40" aria-hidden="true">
      <path
        d="M4 8a4 4 0 0 1 4-4h11l5 5h16a4 4 0 0 1 4 4v23a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8Z"
        fill={color}
        opacity="0.18"
      />
      <path
        d="M4 14h40v19a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V14Z"
        fill={color}
        opacity="0.9"
      />
    </svg>
  );
}

type Crumb = { id: string | null; grade: string; name: string };

export default function LiensSection({ myGrade }: { myGrade: string }) {
  const myLevel = getGrade(myGrade).level; // VRAI niveau : le Super-Modo ne voit pas Admin.
  const canManage = myLevel >= GRADES.admin.level; // gestion : admin et au-dessus (à affiner plus tard)

  const [nodes, setNodes] = useState<Node[]>([]);
  const [stack, setStack] = useState<Crumb[]>([]);
  const [error, setError] = useState('');

  // Ajout
  const [addType, setAddType] = useState<Kind | null>(null);
  const [fName, setFName] = useState('');
  const [fUrl, setFUrl] = useState('');
  const [fBody, setFBody] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/folders');
      if (r.ok) setNodes(await r.json());
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const here = stack.length ? stack[stack.length - 1] : null;
  const currentGrade = here?.grade ?? null;
  const currentParentId = here?.id ?? null;

  // Cases de premier niveau : les grades que je peux voir (mon grade et en dessous).
  const gradeCards = useMemo(
    () => GRADE_ORDER.filter((k) => getGrade(k).level <= myLevel),
    [myLevel],
  );

  // Enfants affichés au niveau courant.
  const children = useMemo(() => {
    if (!here) return [];
    return nodes.filter((n) =>
      here.id === null ? n.parent_id === null && n.grade === here.grade : n.parent_id === here.id,
    );
  }, [nodes, here]);

  const folders = children.filter((n) => n.kind === 'folder');
  const contents = children.filter((n) => n.kind !== 'folder');

  function openGrade(gk: string) {
    setStack([{ id: null, grade: gk, name: getGrade(gk).label }]);
    resetAdd();
  }
  function openFolder(n: Node) {
    setStack((s) => [...s, { id: n.id, grade: n.grade, name: n.name }]);
    resetAdd();
  }
  function goTo(i: number) {
    // i = -1 -> racine (cases grades)
    setStack((s) => (i < 0 ? [] : s.slice(0, i + 1)));
    resetAdd();
  }
  function resetAdd() {
    setAddType(null);
    setFName('');
    setFUrl('');
    setFBody('');
    setError('');
    if (fileRef.current) fileRef.current.value = '';
  }

  async function submitAdd() {
    if (!here) return;
    setError('');
    setBusy(true);
    try {
      let url = fUrl.trim();
      if (addType === 'image') {
        const file = fileRef.current?.files?.[0];
        if (!file) {
          setError('Choisis une image.');
          setBusy(false);
          return;
        }
        const fd = new FormData();
        fd.append('file', file);
        const up = await fetch('/api/upload', { method: 'POST', body: fd });
        const uj = await up.json().catch(() => ({}));
        if (!up.ok || !uj.url) {
          setError(uj.error ?? "Échec de l'envoi de l'image.");
          setBusy(false);
          return;
        }
        url = uj.url;
      }
      const res = await fetch('/api/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          parentId: currentParentId,
          grade: currentGrade,
          kind: addType,
          name: fName.trim(),
          url: url || undefined,
          body: fBody || undefined,
        }),
      });
      if (!res.ok) {
        setError((await res.json().catch(() => ({}))).error ?? 'Ajout refusé.');
        setBusy(false);
        return;
      }
      resetAdd();
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function del(id: string) {
    await fetch(`/api/folders?id=${id}`, { method: 'DELETE' });
    load();
  }

  return (
    <div className="site-section">
      <div className="site-head">
        <div>
          <h2>Dossiers</h2>
          <p className="site-sub">Ton dossier de grade et tous ceux en dessous.</p>
        </div>
      </div>

      {/* Fil d'ariane */}
      {here && (
        <div className="fold-crumbs">
          <button className="fold-crumb" onClick={() => goTo(-1)}>
            Dossiers
          </button>
          {stack.map((c, i) => (
            <span key={`${c.id ?? 'root'}-${i}`}>
              <span className="fold-sep">/</span>
              <button className="fold-crumb" onClick={() => goTo(i)}>
                {c.name}
              </button>
            </span>
          ))}
        </div>
      )}

      {error && <div className="form-error">{error}</div>}

      {/* Premier niveau : les cases par grade */}
      {!here && (
        <div className="fold-grid">
          {gradeCards.map((gk) => (
            <button key={gk} className="fold-tile" onClick={() => openGrade(gk)}>
              <FolderGlyph color={`#${getGrade(gk).color}`} />
              <span className="fold-label">{getGrade(gk).label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Dans un grade / un dossier */}
      {here && (
        <>
          <div className="fold-grid">
            {folders.map((n) => (
              <div key={n.id} className="fold-tile-wrap">
                <button className="fold-tile" onClick={() => openFolder(n)}>
                  <FolderGlyph color={`#${getGrade(n.grade).color}`} />
                  <span className="fold-label">{n.name}</span>
                </button>
                {canManage && (
                  <button className="fold-del" title="Supprimer" onClick={() => del(n.id)}>
                    Suppr
                  </button>
                )}
              </div>
            ))}
          </div>

          {contents.length > 0 && (
            <div className="fold-content">
              {contents.map((n) => (
                <div className={`fold-item fold-${n.kind}`} key={n.id}>
                  {n.kind === 'link' && (
                    <a className="fold-item-main" href={n.url ?? '#'} target="_blank" rel="noreferrer">
                      <span className="fold-item-title">{n.name}</span>
                      <span className="fold-item-url">{n.url}</span>
                    </a>
                  )}
                  {n.kind === 'text' && (
                    <div className="fold-item-main">
                      <span className="fold-item-title">{n.name}</span>
                      <p className="fold-note">{n.body}</p>
                    </div>
                  )}
                  {n.kind === 'image' && (
                    <a className="fold-item-main" href={n.url ?? '#'} target="_blank" rel="noreferrer">
                      <span className="fold-item-title">{n.name}</span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className="fold-img" src={n.url ?? ''} alt={n.name} />
                    </a>
                  )}
                  {canManage && (
                    <button className="fold-del" title="Supprimer" onClick={() => del(n.id)}>
                      Suppr
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {folders.length === 0 && contents.length === 0 && (
            <p className="site-sub">Dossier vide.</p>
          )}

          {/* Ajout (admin et au-dessus) */}
          {canManage && (
            <div className="fold-add">
              {!addType ? (
                <div className="fold-add-types">
                  <button className="chip" onClick={() => setAddType('folder')}>
                    + Dossier
                  </button>
                  <button className="chip" onClick={() => setAddType('link')}>
                    + Lien
                  </button>
                  <button className="chip" onClick={() => setAddType('text')}>
                    + Texte
                  </button>
                  <button className="chip" onClick={() => setAddType('image')}>
                    + Image
                  </button>
                </div>
              ) : (
                <div className="add-form">
                  <div className="add-grid">
                    <input
                      placeholder={addType === 'folder' ? 'Nom du dossier' : 'Titre'}
                      value={fName}
                      onChange={(e) => setFName(e.target.value)}
                    />
                    {addType === 'link' && (
                      <input placeholder="https://…" value={fUrl} onChange={(e) => setFUrl(e.target.value)} />
                    )}
                    {addType === 'image' && (
                      <input ref={fileRef} type="file" accept="image/*" />
                    )}
                  </div>
                  {addType === 'text' && (
                    <textarea
                      className="fold-textarea"
                      placeholder="Ton texte…"
                      value={fBody}
                      onChange={(e) => setFBody(e.target.value)}
                    />
                  )}
                  <div className="fold-add-actions">
                    <button className="btn-submit" onClick={submitAdd} disabled={busy}>
                      {busy ? 'Envoi…' : 'Créer'}
                    </button>
                    <button className="chip" onClick={resetAdd} disabled={busy}>
                      Annuler
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
