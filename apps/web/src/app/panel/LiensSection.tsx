'use client';

import { canViewDossier } from '@/lib/panelPermissions';
import { uiConfirm } from '@/lib/uiDialog';
import { useEffect, useMemo, useState } from 'react';
import { getGrade } from '@xo/shared';
import {
  CATEGORY_FOLDERS,
  type Folder,
  type Fiche,
  type ContentItem,
} from '@/lib/foldersData';

// Ordre des cases de premier niveau (grades), du plus haut au plus bas (aligné sur GRADE_HIERARCHY).
const GRADE_ORDER = [
  'fondateur',
  'cofondateur',
  'responsable',
  'dev',
  'admin',
  'supermodo',
  'modo_x',
  'modo',
  'buildeur',
  'modo_test',
  'com',
  'betatesteur',
  'joueur',
];

const SUPERMODO_LEVEL = getGrade('supermodo').level;
const ADMIN_LEVEL = getGrade('admin').level;

type Row = {
  id: number;
  grade: string;
  parent_id: number | null;
  kind: 'folder' | 'link' | 'image' | 'text';
  title: string;
  url: string | null;
  body: string | null;
};

/** Transforme les lignes base en dossiers par grade (arbre). */
function buildDbTree(rows: Row[]): Record<string, Folder[]> {
  const byParent = new Map<number, Row[]>();
  const tops: Row[] = [];
  for (const r of rows) {
    if (r.parent_id == null) {
      if (r.kind === 'folder') tops.push(r);
    } else {
      const a = byParent.get(r.parent_id) ?? [];
      a.push(r);
      byParent.set(r.parent_id, a);
    }
  }
  const toFolder = (it: Row): Folder => {
    const kids = byParent.get(it.id) ?? [];
    return {
      id: 'db-' + it.id,
      name: it.title,
      dbId: it.id,
      folders: kids.filter((k) => k.kind === 'folder').map(toFolder),
      items: kids
        .filter((k) => k.kind !== 'folder')
        .map((k) => ({
          id: k.id,
          kind: k.kind as ContentItem['kind'],
          title: k.title,
          url: k.url ?? undefined,
          body: k.body ?? undefined,
        })),
    };
  };
  const out: Record<string, Folder[]> = {};
  for (const t of tops) (out[t.grade] ??= []).push(toFolder(t));
  return out;
}

function resolveChain(roots: Folder[], ids: string[]): Folder[] {
  const chain: Folder[] = [];
  let level = roots;
  for (const id of ids) {
    const f = level.find((x) => x.id === id);
    if (!f) break;
    chain.push(f);
    level = f.folders ?? [];
  }
  return chain;
}

function FolderGlyph({ color }: { color: string }) {
  return (
    <svg className="fold-glyph" viewBox="0 0 48 40" aria-hidden="true">
      <path
        d="M4 8a4 4 0 0 1 4-4h11l5 5h16a4 4 0 0 1 4 4v23a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"
        fill={color}
        opacity="0.18"
      />
      <path d="M4 14h40v19a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z" fill={color} opacity="0.9" />
    </svg>
  );
}

function DocGlyph({ color }: { color: string }) {
  return (
    <svg className="fold-glyph" viewBox="0 0 48 40" aria-hidden="true">
      <rect x="12" y="4" width="24" height="32" rx="3" fill={color} opacity="0.18" />
      <rect x="12" y="4" width="24" height="7" rx="3" fill={color} opacity="0.9" />
      <rect x="17" y="17" width="14" height="2.5" rx="1.25" fill={color} opacity="0.75" />
      <rect x="17" y="23" width="14" height="2.5" rx="1.25" fill={color} opacity="0.75" />
      <rect x="17" y="29" width="9" height="2.5" rx="1.25" fill={color} opacity="0.75" />
    </svg>
  );
}

function LinkIconGlyph({ color }: { color: string }) {
  return (
    <svg className="fold-glyph" viewBox="0 0 48 40" aria-hidden="true">
      <rect x="6" y="15" width="24" height="10" rx="5" fill={color} opacity="0.2" />
      <rect
        x="18"
        y="15"
        width="24"
        height="10"
        rx="5"
        fill="none"
        stroke={color}
        strokeWidth="3"
        opacity="0.9"
      />
      <rect x="18" y="18.5" width="12" height="3" rx="1.5" fill={color} opacity="0.9" />
    </svg>
  );
}

/** La feuille A4 ouverte en grand (fiche de formation). */
function FicheSheet({ fiche, category, folder }: { fiche: Fiche; category: string; folder: string }) {
  const empty = !fiche.sections || fiche.sections.length === 0;
  return (
    <div className="fiche-stage">
      <div className="fiche-sheet">
        <div className="fiche-top">
          <span className="fiche-cat">{category}, {folder}</span>
          <span className="fiche-nb">Formation numéro {fiche.num}</span>
        </div>
        <h1 className="fiche-title">{fiche.title}</h1>
        {fiche.subtitle && <p className="fiche-sub">{fiche.subtitle}</p>}
        {empty ? (
          <p className="fiche-empty">Contenu à venir.</p>
        ) : (
          fiche.sections!.map((s, i) => (
            <div key={i}>
              {s.heading && <div className="fiche-h">{s.heading}</div>}
              {s.paragraphs?.map((p, j) => (
                <p className="fiche-p" key={j}>
                  {p}
                </p>
              ))}
              {s.bullets?.map((b, j) => (
                <p className="fiche-li" key={j}>
                  {b}
                </p>
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/** Feuille blanche pour un contenu texte ajouté depuis le panel. */
function TextSheet({ item, category }: { item: ContentItem; category: string }) {
  const paras = (item.body ?? '').split(/\n{2,}/).filter((p) => p.trim().length > 0);
  return (
    <div className="fiche-stage">
      <div className="fiche-sheet">
        <div className="fiche-top">
          <span className="fiche-cat">{category}</span>
        </div>
        <h1 className="fiche-title">{item.title}</h1>
        {paras.length === 0 ? (
          <p className="fiche-empty">Contenu vide.</p>
        ) : (
          paras.map((p, i) => (
            <p className="fiche-p" key={i}>
              {p}
            </p>
          ))
        )}
      </div>
    </div>
  );
}

function FichePreview({ fiche }: { fiche: Fiche }) {
  return (
    <div className="fiche-prev" aria-hidden="true">
      <span className="fiche-prev-bar" />
      <span className="fiche-prev-title">{fiche.title}</span>
      <span className="fiche-prev-line" />
      <span className="fiche-prev-line short" />
      <span className="fiche-prev-line" />
    </div>
  );
}

type Crumb = { name: string };
type FormState = {
  mode: 'add' | 'edit';
  kind: 'folder' | 'link' | 'image' | 'text';
  parentId: number | null;
  id?: number;
  title: string;
  url: string;
  body: string;
};

export default function LiensSection({ myGrade }: { myGrade: string }) {
  const myLevel = getGrade(myGrade).level; // vrai niveau : chaque grade voit le sien et en dessous.
  const canAdd = myLevel >= SUPERMODO_LEVEL;
  const canDelete = myLevel >= ADMIN_LEVEL;

  const [grade, setGrade] = useState<string | null>(null);
  const [pathIds, setPathIds] = useState<string[]>([]);
  const [fiche, setFiche] = useState<Fiche | null>(null);
  const [textView, setTextView] = useState<ContentItem | null>(null);

  const [rows, setRows] = useState<Row[]>([]);
  const [form, setForm] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [loadErr, setLoadErr] = useState('');

  async function reload() {
    try {
      const r = await fetch('/api/panel-items', { cache: 'no-store' });
      if (r.ok) {
        setRows(await r.json());
        setLoadErr('');
      } else {
        const j = await r.json().catch(() => ({}));
        setLoadErr(j.error || 'Chargement du contenu impossible, code ' + r.status + '.');
      }
    } catch {
      setLoadErr('Chargement du contenu impossible, vérifie ta connexion.');
    }
  }
  useEffect(() => {
    reload();
  }, []);

  const dbByGrade = useMemo(() => buildDbTree(rows), [rows]);

  const gradeCards = useMemo(
    () => GRADE_ORDER.filter((k) => canViewDossier(myGrade, k)),
    [myGrade],
  );

  const gradeLabel = grade ? getGrade(grade).label : '';
  const rootFolders: Folder[] = grade
    ? [...(CATEGORY_FOLDERS[grade] ?? []), ...(dbByGrade[grade] ?? [])]
    : [];
  const chain = resolveChain(rootFolders, pathIds);
  const currentFolder = chain.length ? chain[chain.length - 1] : null;

  const currentFolders: Folder[] = currentFolder ? currentFolder.folders ?? [] : rootFolders;
  const currentFiches: Fiche[] = currentFolder?.fiches ?? [];
  const currentLinks = currentFolder?.links ?? [];
  const currentItems = currentFolder?.items ?? [];
  const canEditHere = canAdd && (currentFolder == null || !!currentFolder.dbId);
  const parentForAdd = currentFolder?.dbId ?? null;

  const crumbs: Crumb[] = [{ name: 'Dossiers' }];
  if (grade) crumbs.push({ name: gradeLabel });
  chain.forEach((f) => crumbs.push({ name: f.name }));

  function openGrade(gk: string) {
    setGrade(gk);
    setPathIds([]);
    setFiche(null);
    setTextView(null);
    setForm(null);
  }
  function openFolder(f: Folder) {
    setPathIds((p) => [...p, f.id]);
    setFiche(null);
    setTextView(null);
    setForm(null);
  }
  function goCrumb(i: number) {
    setFiche(null);
    setTextView(null);
    setForm(null);
    if (i === 0) {
      setGrade(null);
      setPathIds([]);
    } else {
      setPathIds((p) => p.slice(0, i - 1));
    }
  }

  function openAdd(kind: FormState['kind']) {
    setErr('');
    setForm({ mode: 'add', kind, parentId: parentForAdd, title: '', url: '', body: '' });
  }
  function openEditFolder(f: Folder) {
    if (!f.dbId) return;
    setErr('');
    setForm({ mode: 'edit', kind: 'folder', parentId: null, id: f.dbId, title: f.name, url: '', body: '' });
  }
  function openEditItem(it: ContentItem) {
    if (!it.id) return;
    setErr('');
    setForm({
      mode: 'edit',
      kind: it.kind,
      parentId: null,
      id: it.id,
      title: it.title,
      url: it.url ?? '',
      body: it.body ?? '',
    });
  }

  async function uploadImage(file: File) {
    setErr('');
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const r = await fetch('/api/upload', { method: 'POST', body: fd });
      const j = await r.json();
      if (r.ok) setForm((f) => (f ? { ...f, url: j.url } : f));
      else setErr(j.error || 'Upload impossible.');
    } catch {
      setErr('Upload impossible.');
    } finally {
      setBusy(false);
    }
  }

  async function submitForm() {
    if (!form || !grade) return;
    if (!form.title.trim()) {
      setErr('Titre requis.');
      return;
    }
    if ((form.kind === 'link' || form.kind === 'image') && !form.url.trim()) {
      setErr(form.kind === 'image' ? 'Image requise.' : 'Lien requis.');
      return;
    }
    if (form.kind === 'text' && !form.body.trim()) {
      setErr('Texte requis.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      let r: Response;
      if (form.mode === 'add') {
        r = await fetch('/api/panel-items', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            grade,
            parentId: form.parentId,
            kind: form.kind,
            title: form.title.trim(),
            url: form.url.trim() || undefined,
            body: form.body.trim() || undefined,
          }),
        });
      } else {
        r = await fetch('/api/panel-items', {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            id: form.id,
            title: form.title.trim(),
            url: form.kind === 'link' || form.kind === 'image' ? form.url.trim() : undefined,
            body: form.kind === 'text' ? form.body.trim() : undefined,
          }),
        });
      }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErr(j.error || 'Erreur.');
        return;
      }
      setForm(null);
      await reload();
    } finally {
      setBusy(false);
    }
  }

  async function del(id: number) {
    if (!await uiConfirm('Supprimer définitivement ? Le contenu à l\u2019intérieur sera supprimé aussi.')) return;
    setBusy(true);
    try {
      await fetch('/api/panel-items?id=' + id, { method: 'DELETE' });
      setPathIds((p) => p.filter((x) => x !== 'db-' + id));
      await reload();
    } finally {
      setBusy(false);
    }
  }

  // Vue feuille de formation ouverte.
  if (fiche && grade) {
    const folderName = currentFolder ? currentFolder.name : '';
    return (
      <div className="site-section">
        <div className="fold-crumbs">
          {crumbs.map((c, i) => (
            <span key={i}>
              {i > 0 && <span className="fold-sep">/</span>}
              <button className="fold-crumb" onClick={() => goCrumb(i)}>
                {c.name}
              </button>
            </span>
          ))}
          <span className="fold-sep">/</span>
          <span className="fold-here">Formation {fiche.num}</span>
        </div>
        <FicheSheet fiche={fiche} category={gradeLabel} folder={folderName} />
      </div>
    );
  }

  // Vue texte ouverte.
  if (textView && grade) {
    return (
      <div className="site-section">
        <div className="fold-crumbs">
          {crumbs.map((c, i) => (
            <span key={i}>
              {i > 0 && <span className="fold-sep">/</span>}
              <button className="fold-crumb" onClick={() => goCrumb(i)}>
                {c.name}
              </button>
            </span>
          ))}
          <span className="fold-sep">/</span>
          <span className="fold-here">{textView.title}</span>
        </div>
        <TextSheet item={textView} category={gradeLabel} />
      </div>
    );
  }

  return (
    <div className="site-section">
      <div className="site-head">
        <div>
          <h2>Dossiers</h2>
          <p className="site-sub">Ton dossier de grade et tous ceux en dessous.</p>
        </div>
      </div>

      {grade && (
        <div className="fold-crumbs">
          {crumbs.map((c, i) => (
            <span key={i}>
              {i > 0 && <span className="fold-sep">/</span>}
              {i === crumbs.length - 1 ? (
                <span className="fold-here">{c.name}</span>
              ) : (
                <button className="fold-crumb" onClick={() => goCrumb(i)}>
                  {c.name}
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {/* Premier niveau : cases par grade */}
      {!grade && (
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
      {grade && (
        <>
          {loadErr && <p className="fold-err" style={{ marginBottom: 12 }}>{loadErr}</p>}

          {/* Barre d'ajout (Super-Modo et +) */}
          {canEditHere && !form && (
            <div className="fold-tools">
              {currentFolder == null ? (
                <button className="fold-addbtn" onClick={() => openAdd('folder')}>
                  + Catégorie
                </button>
              ) : (
                <>
                  <button className="fold-addbtn" onClick={() => openAdd('folder')}>
                    + Sous-dossier
                  </button>
                  <button className="fold-addbtn" onClick={() => openAdd('link')}>
                    + Lien
                  </button>
                  <button className="fold-addbtn" onClick={() => openAdd('text')}>
                    + Texte
                  </button>
                  <button className="fold-addbtn" onClick={() => openAdd('image')}>
                    + Image
                  </button>
                </>
              )}
            </div>
          )}

          {/* Formulaire d'ajout / édition */}
          {form && (
            <div className="fold-form">
              <div className="fold-form-title">
                {form.mode === 'add' ? 'Ajouter' : 'Modifier'}{' '}
                {form.kind === 'folder'
                  ? currentFolder == null && form.mode === 'add'
                    ? 'une catégorie'
                    : 'un dossier'
                  : form.kind === 'link'
                    ? 'un lien'
                    : form.kind === 'image'
                      ? 'une image'
                      : 'un texte'}
              </div>
              <input
                className="fold-input"
                placeholder="Titre"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
              {(form.kind === 'link' || form.kind === 'image') && (
                <input
                  className="fold-input"
                  placeholder={
                    form.kind === 'image'
                      ? 'Lien de l\u2019image, ou upload ci-dessous'
                      : 'Lien, https://...'
                  }
                  value={form.url}
                  onChange={(e) => setForm({ ...form, url: e.target.value })}
                />
              )}
              {form.kind === 'image' && (
                <input
                  className="fold-file"
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadImage(f);
                  }}
                />
              )}
              {form.kind === 'image' && form.url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="fold-form-prev" src={form.url} alt="" />
              )}
              {form.kind === 'text' && (
                <textarea
                  className="fold-textarea"
                  placeholder="Texte. Saute deux lignes pour un nouveau paragraphe."
                  value={form.body}
                  onChange={(e) => setForm({ ...form, body: e.target.value })}
                />
              )}
              {err && <div className="fold-err">{err}</div>}
              <div className="fold-form-actions">
                <button className="fold-addbtn" disabled={busy} onClick={submitForm}>
                  {busy ? '...' : 'Enregistrer'}
                </button>
                <button
                  className="fold-cancelbtn"
                  disabled={busy}
                  onClick={() => {
                    setForm(null);
                    setErr('');
                  }}
                >
                  Annuler
                </button>
              </div>
            </div>
          )}

          {/* Dossiers */}
          {currentFolders.length > 0 && (
            <div className="fold-grid">
              {currentFolders.map((f) =>
                f.dbId ? (
                  <div key={f.id} className="fold-tile-wrap">
                    <button className="fold-tile" onClick={() => openFolder(f)}>
                      <FolderGlyph color={`#${getGrade(grade).color}`} />
                      <span className="fold-label">{f.name}</span>
                    </button>
                    {canAdd && (
                      <button
                        className="fold-edit"
                        title="Modifier"
                        onClick={() => openEditFolder(f)}
                      >
                        Modifier
                      </button>
                    )}
                    {canDelete && (
                      <button className="fold-del" title="Supprimer" onClick={() => del(f.dbId!)}>
                        Supprimer
                      </button>
                    )}
                  </div>
                ) : (
                  <button key={f.id} className="fold-tile" onClick={() => openFolder(f)}>
                    <FolderGlyph color={`#${getGrade(grade).color}`} />
                    <span className="fold-label">{f.name}</span>
                  </button>
                ),
              )}
            </div>
          )}

          {/* Fiches de formation (code) */}
          {currentFiches.length > 0 && (
            <div className="fold-grid">
              {currentFiches.map((fi) => (
                <button key={fi.num} className="fiche-tile" onClick={() => setFiche(fi)}>
                  <span className="fiche-badge">{fi.num}</span>
                  <FichePreview fiche={fi} />
                  <span className="fold-label">{fi.title}</span>
                </button>
              ))}
            </div>
          )}

          {/* Liens codés (lecture seule) */}
          {currentLinks.length > 0 && (
            <div className="fold-grid">
              {currentLinks.map((l, i) => (
                <a
                  key={i}
                  className="fold-tile"
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ textDecoration: 'none' }}
                >
                  <LinkIconGlyph color={`#${getGrade(grade).color}`} />
                  <span className="fold-label">{l.title}</span>
                </a>
              ))}
            </div>
          )}

          {/* Contenus ajoutés (base) */}
          {currentItems.length > 0 && (
            <div className="fold-grid">
              {currentItems.map((it) => (
                <div key={it.id} className="fold-tile-wrap">
                  {it.kind === 'link' && (
                    <a
                      className="fold-tile"
                      href={it.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ textDecoration: 'none' }}
                    >
                      <LinkIconGlyph color={`#${getGrade(grade).color}`} />
                      <span className="fold-label">{it.title}</span>
                    </a>
                  )}
                  {it.kind === 'image' && (
                    <a
                      className="fold-tile"
                      href={it.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ textDecoration: 'none' }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img className="fold-thumb" src={it.url} alt="" />
                      <span className="fold-label">{it.title}</span>
                    </a>
                  )}
                  {it.kind === 'text' && (
                    <button className="fold-tile" onClick={() => setTextView(it)}>
                      <DocGlyph color={`#${getGrade(grade).color}`} />
                      <span className="fold-label">{it.title}</span>
                    </button>
                  )}
                  {canAdd && (
                    <button className="fold-edit" title="Modifier" onClick={() => openEditItem(it)}>
                      Modifier
                    </button>
                  )}
                  {canDelete && it.id && (
                    <button className="fold-del" title="Supprimer" onClick={() => del(it.id!)}>
                      Supprimer
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {currentFolders.length === 0 &&
            currentFiches.length === 0 &&
            currentLinks.length === 0 &&
            currentItems.length === 0 &&
            !form && <p className="site-sub">Dossier vide pour le moment.</p>}
        </>
      )}
    </div>
  );
}
