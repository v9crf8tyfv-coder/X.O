import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { isPanelDetail, panelSectionFromSlug } from '@/lib/panelSections';

type Props = { params: { section: string; detail?: string[] } };

export function generateMetadata({ params }: Props): Metadata {
  const section = panelSectionFromSlug(params.section);
  return { title: section ? `${section.label} · X.O Panel` : 'X.O Panel' };
}

export default function PanelSectionPage({ params }: Props) {
  if (params.section === 'formations') redirect('/panel/gestion-staff/formations');
  if (params.section === 'recap-parlement') redirect('/panel/recap-assemblee');
  if (params.section === 'acces-au-panel') redirect('/panel/gestion-staff');
  const section = panelSectionFromSlug(params.section);
  if (!section || !isPanelDetail(section.id, params.detail ?? [])) notFound();
  return null;
}
