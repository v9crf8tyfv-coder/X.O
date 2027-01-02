import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    { error: 'Les grades se modifient dans Gestion Staff.' },
    { status: 410 },
  );
}
