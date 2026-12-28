import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { formatARS } from '@/lib/format';
import { sendPushToAllSubscribers } from '@/lib/push';

export const dynamic = 'force-dynamic';

function isAuthorized(request: Request) {
  const expectedSecret = process.env.TRIDENTE_ORDER_WEBHOOK_SECRET;
  const authorization = request.headers.get('authorization') || '';
  const suppliedSecret = authorization.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : '';
  if (!expectedSecret || !suppliedSecret) return false;
  const expected = Buffer.from(expectedSecret);
  const supplied = Buffer.from(suppliedSecret);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

export async function POST(request: Request) {
  if (!process.env.TRIDENTE_ORDER_WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'La notificación interna no está configurada.' }, { status: 503 });
  }
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'El contenido enviado no es JSON válido.' }, { status: 400 });
  }
  if (
    typeof body !== 'object'
    || body === null
    || !('id' in body)
    || typeof body.id !== 'string'
    || !('orderNumber' in body)
    || typeof body.orderNumber !== 'string'
    || !('customerName' in body)
    || typeof body.customerName !== 'string'
    || !('total' in body)
    || typeof body.total !== 'number'
    || !Number.isSafeInteger(body.total)
    || body.total < 0
  ) {
    return NextResponse.json({ error: 'Los datos del pedido no son válidos.' }, { status: 400 });
  }

  await sendPushToAllSubscribers({
    title: `🛍️ Nuevo pedido Tridente #${body.orderNumber}`,
    body: `${body.customerName} - ${formatARS(body.total)} (Pendiente de verificar)`,
    url: '/admin',
  });
  return NextResponse.json({ ok: true });
}
