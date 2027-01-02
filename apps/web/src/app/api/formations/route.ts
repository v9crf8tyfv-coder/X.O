import { resolveMinecraftPseudo } from '@/lib/playerIdentity';
import { NextResponse } from 'next/server';
import { getGrade } from '@xo/shared';
import { db, hasDatabase } from '@xo/db';
import { requirePanelSection } from '@/lib/guard';
import { ensureFormationTables, getFormationTemplate } from '@/lib/formations';

export const runtime = 'nodejs';

function canEditTemplate(grade: string): boolean {
  return getGrade(grade).level >= getGrade('responsable').level;
}

export async function GET(req: Request) {
  if (!hasDatabase()) return NextResponse.json({ error: 'db' }, { status: 503 });
  const g = await requirePanelSection('formation');
  if (g instanceof NextResponse) return g;
  const account = g.account;
  const pseudo = new URL(req.url).searchParams.get('pseudo');
  await ensureFormationTables();
  const active = await db()`select * from formations where archived = false and (${pseudo}::text is null or lower(pseudo) = lower(${pseudo})) order by started_at desc`;
  const archived = await db()`select * from formations where archived = true and (${pseudo}::text is null or lower(pseudo) = lower(${pseudo})) order by ended_at desc nulls last limit 50`;
  return NextResponse.json({
    active, archived, template: await getFormationTemplate(),
    canEditTemplate: canEditTemplate(account.site_grade),
  });
}

export async function POST(req: Request) {
  if (!hasDatabase()) return NextResponse.json({ error: 'db' }, { status: 503 });
  const g = await requirePanelSection('formation');
  if (g instanceof NextResponse) return g;
  const account = g.account;
  await ensureFormationTables();
  const body = await req.json().catch(() => ({}));
  const action = body.action as string;
  if (!['toggle', 'validate'].includes(action) && !canEditTemplate(account.site_grade)) {
    return NextResponse.json({ error: 'Réservé aux Responsables et +.' }, { status: 403 });
  }
  if (['toggle', 'validate', 'archive', 'deleteArchive'].includes(action) && (!Number.isSafeInteger(Number(body.id)) || Number(body.id) < 1)) {
    return NextResponse.json({ error: 'Formation invalide.' }, { status: 400 });
  }

  if (action === 'toggle') {
    const id = Number(body.id);
    const key = String(body.item);
    const done = !!body.done;
    const template = await getFormationTemplate();
    if (!template.items.some((item) => item.id === key && !item.section)) return NextResponse.json({ error: 'Étape invalide.' }, { status: 400 });
    // Chemin jsonb = tableau texte avec la SEULE clé (ex ['1.1']) ; valeur = booléen réel.
    await db()`update formations set checks = jsonb_set(checks, ${[key]}, to_jsonb(${done}::boolean), true),
                         validated = validated and ${done}::boolean where id = ${id} and archived = false`;
    return NextResponse.json({ ok: true });
  }
  if (action === 'archive') {
    await db()`update formations set archived = true, ended_at = now() where id = ${Number(body.id)} and archived = false`;
    return NextResponse.json({ ok: true });
  }
  if (action === 'deleteArchive') {
    // Suppression définitive d'une archive : Responsables et + uniquement.
    if (!canEditTemplate(account.site_grade)) return NextResponse.json({ error: 'Réservé aux Responsables et +.' }, { status: 403 });
    await db()`delete from formations where id = ${Number(body.id)} and archived = true`;
    return NextResponse.json({ ok: true });
  }
  if (action === 'validate') {
    const validate = body.validated === true;
    const template = await getFormationTemplate();
    const required = Object.fromEntries(template.items.filter((item) => !item.section).map((item) => [item.id, true]));
    const sql = db();
    const updated = await sql`
      update formations set validated = ${validate} where id = ${Number(body.id)} and archived = false
        and (not ${validate}::boolean or checks @> ${sql.json(required)})
      returning id
    `;
    if (!updated.length) return NextResponse.json({ error: 'Coche toutes les étapes avant de valider la formation.' }, { status: 409 });
    return NextResponse.json({ ok: true });
  }
  if (action === 'create') {
    const pseudo = await resolveMinecraftPseudo(body.pseudo);
    if (pseudo instanceof NextResponse) return pseudo;
    if (pseudo.length < 2) return NextResponse.json({ error: 'Pseudo requis.' }, { status: 400 });
    const existing = await db()`select id from formations where lower(pseudo) = lower(${pseudo}) and archived = false limit 1`;
    if (existing.length) return NextResponse.json({ ok: true, already: true });
    await db()`insert into formations (pseudo) values (${pseudo})`;
    return NextResponse.json({ ok: true });
  }
  if (action === 'template') {
    if (!canEditTemplate(account.site_grade)) return NextResponse.json({ error: 'Réservé aux Responsables et +.' }, { status: 403 });
    const tpl = body.template;
    if (!tpl || !Array.isArray(tpl.items)) return NextResponse.json({ error: 'Modèle invalide.' }, { status: 400 });
    const json = JSON.stringify(tpl);
    await db()`insert into app_config (k, v) values ('formation_modo_test', ${json})
      on conflict (k) do update set v = ${json}`;
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'action' }, { status: 400 });
}
