import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { sendPushToAllSubscribers } from '@/lib/push';
import { formatARS } from '@/lib/format';
import { getShippingZoneLabel, mergeShippingZones } from '@/lib/shipping-zones';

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
      shipping_zone_id,
      shipping_cost,
      subtotal,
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
      !shipping_zone_id ||
      !['pilot', 'pickup'].includes(shipping_type) ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return NextResponse.json(
        { error: 'Faltan datos obligatorios para crear el pedido.' },
        { status: 400 }
      );
    }

    const supabase = createServiceClient();
    const { data: settings, error: settingsError } = await supabase
      .from('store_settings')
      .select('shipping_zones')
      .eq('id', 1)
      .single();
    if (settingsError) {
      console.error('Error leyendo zonas de envío al crear pedido:', settingsError);
      return NextResponse.json({ error: 'No se pudieron validar las tarifas de envío.' }, { status: 500 });
    }

    const zones = mergeShippingZones(settings?.shipping_zones || []);
    const zone = zones.find((item: { id: string }) => item.id === shipping_zone_id);
    if (!zone) {
      return NextResponse.json({ error: 'La zona seleccionada ya no está disponible.' }, { status: 400 });
    }
    if (shipping_type === 'pilot' && (typeof zone.price !== 'number' || !Number.isFinite(zone.price) || zone.price < 0)) {
      return NextResponse.json({ error: 'El envío a esa zona todavía no tiene una tarifa configurada.' }, { status: 400 });
    }
    const safeSubtotal = Number(subtotal);
    if (!Number.isFinite(safeSubtotal) || safeSubtotal < 0) {
      return NextResponse.json({ error: 'El subtotal del pedido no es válido.' }, { status: 400 });
    }
    const shippingCost = shipping_type === 'pickup' ? 0 : Number(zone.price);
    if (!Number.isFinite(Number(shipping_cost)) || Number(shipping_cost) !== shippingCost) {
      return NextResponse.json(
        { error: 'La tarifa de entrega cambió. Volvé al checkout para confirmar el precio actualizado.' },
        { status: 409 }
      );
    }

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
        city: zone.name,
        province: zone.municipality === 'CABA' || zone.name === 'CABA'
          ? 'Ciudad Autónoma de Buenos Aires'
          : 'Buenos Aires',
        postal_code: postal_code || '',
        shipping_type,
        shipping_zone_id: zone.id,
        shipping_zone_name: getShippingZoneLabel(zone),
        shipping_cost: shippingCost,
        subtotal: safeSubtotal,
        total_amount: safeSubtotal + shippingCost,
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

