import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { sendPushToAllSubscribers } from '@/lib/push';
import { formatARS } from '@/lib/format';

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const {
      customer_name,
      customer_dni,
      customer_phone,
      customer_email,
      address_street,
      address_number,
      address_floor_apt,
      city,
      province,
      postal_code,
      shipping_type,
      shipping_cost,
      subtotal,
      total_amount,
      items,
      receipt_url,
    } = body;

    if (
      !customer_name ||
      !customer_dni ||
      !customer_phone ||
      !customer_email ||
      !address_street ||
      !address_number ||
      !city ||
      !province ||
      !postal_code ||
      !shipping_type ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return NextResponse.json(
        { error: 'Faltan datos obligatorios para crear el pedido.' },
        { status: 400 }
      );
    }

    const supabase = createServiceClient();
    const { data: order, error } = await supabase
      .from('orders')
      .insert({
        customer_name,
        customer_dni,
        customer_phone,
        customer_email,
        address_street,
        address_number,
        address_floor_apt: address_floor_apt || '',
        city,
        province,
        postal_code,
        shipping_type,
        shipping_cost: Number(shipping_cost || 0),
        subtotal: Number(subtotal || 0),
        total_amount: Number(total_amount || 0),
        items,
        receipt_url: receipt_url || null,
        status: 'PENDING_VERIFICATION',
      })
      .select()
      .single();

    if (error || !order) {
      console.error('Error creando pedido:', error);
      return NextResponse.json(
        { error: 'No se pudo registrar el pedido.' },
        { status: 500 }
      );
    }

    // Disparar notificación Push al dueño en tiempo real
    await sendPushToAllSubscribers({
      title: `🛍️ Nuevo pedido #${order.order_number}`,
      body: `${order.customer_name} - ${formatARS(Number(order.total_amount))} (Pendiente de verificar)`,
      url: '/admin',
    });

    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    console.error('Error en /api/orders:', err);
    return NextResponse.json({ error: 'Error interno al crear el pedido.' }, { status: 500 });
  }
}

