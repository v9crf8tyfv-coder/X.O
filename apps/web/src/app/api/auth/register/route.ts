import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    { error: 'Lie d’abord ton compte Microsoft et crée ton Compte EmeriaMC sur le site.', registrationUrl: 'https://emeria-site.com/compte?inscription=1' },
    { status: 410 },
  );
}
