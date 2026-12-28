'use client';

import { useMemo, useState } from 'react';
import { getGrade } from '@xo/shared';
import {
  CATEGORY_FOLDERS,
  viewLevelFor,
  type Folder,
  type Fiche,
} from '@/lib/foldersData';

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
        d="M4 8a4 4 0 0 1 4-4h11l5 5h16a4 4 0 0 1 4 4v23a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"
        fill={color}
        opacity="0.18"
      />
      <path d="M4 14h40v19a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z" fill={color} opacity="0.9" />
    </svg>
  );
}

function LinkGlyph({ color }: { color: string }) {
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

/** La feuille A4 ouverte en grand. */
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

/** Aperçu miniature d'une feuille, dans la case de la formation. */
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

export default function LiensSection({ myGrade }: { myGrade: string }) {
  const myLevel = getGrade(myGrade).level; // vrai niveau : chaque grade voit le sien et en dessous.

  const [grade, setGrade] = useState<string | null>(null);
  const [path, setPath] = useState<Folder[]>([]);
  const [fiche, setFiche] = useState<Fiche | null>(null);

  // Cases de premier niveau visibles (règle de niveau + overrides par catégorie).
  const gradeCards = useMemo(
    () => GRADE_ORDER.filter((k) => myLevel >= viewLevelFor(k)),
    [myLevel],
  );

  const gradeLabel = grade ? getGrade(grade).label : '';
  const currentFolders: Folder[] = grade
    ? path.length
      ? path[path.length - 1].folders ?? []
      : CATEGORY_FOLDERS[grade] ?? []
    : [];
  const currentFiches: Fiche[] = path.length ? path[path.length - 1].fiches ?? [] : [];
  const currentLinks = path.length ? path[path.length - 1].links ?? [] : [];

  const crumbs: Crumb[] = [{ name: 'Dossiers' }];
  if (grade) crumbs.push({ name: gradeLabel });
  path.forEach((f) => crumbs.push({ name: f.name }));

  function openGrade(gk: string) {
    setGrade(gk);
    setPath([]);
    setFiche(null);
  }
  function openFolder(f: Folder) {
    setPath((p) => [...p, f]);
    setFiche(null);
  }
  function goCrumb(i: number) {
    setFiche(null);
    if (i === 0) {
      setGrade(null);
      setPath([]);
    } else {
      setPath((p) => p.slice(0, i - 1));
    }
  }

  // Vue feuille ouverte.
  if (fiche && grade) {
    const folderName = path.length ? path[path.length - 1].name : '';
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
          {currentFolders.length > 0 && (
            <div className="fold-grid">
              {currentFolders.map((f) => (
                <button key={f.id} className="fold-tile" onClick={() => openFolder(f)}>
                  <FolderGlyph color={`#${getGrade(grade).color}`} />
                  <span className="fold-label">{f.name}</span>
                </button>
              ))}
            </div>
          )}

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
                  <LinkGlyph color={`#${getGrade(grade).color}`} />
                  <span className="fold-label">{l.title}</span>
                </a>
              ))}
            </div>
          )}

          {currentFolders.length === 0 && currentFiches.length === 0 && currentLinks.length === 0 && (
            <p className="site-sub">Dossier vide pour le moment.</p>
          )}
        </>
      )}
    </div>
  );
}
