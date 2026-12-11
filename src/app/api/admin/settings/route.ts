import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { createServiceClient } from '@/lib/supabase/server';
import type { ShippingZone } from '@/types';

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from('store_settings')
    .select('*')
    .eq('id', 1)
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ settings: data });
}

export async function PATCH(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const body = await req.json();
  if (!Array.isArray(body.shipping_zones)) {
    return NextResponse.json({ error: 'La lista de zonas de envío no es válida.' }, { status: 400 });
  }
  const zoneIds = new Set<string>();
  const shippingZones: ShippingZone[] = [];
  for (const zone of body.shipping_zones) {
    const id = typeof zone?.id === 'string' ? zone.id.trim() : '';
    const name = typeof zone?.name === 'string' ? zone.name.trim() : '';
    const price = zone?.price === '' || zone?.price === null ? null : Number(zone?.price);
    if (!id || !name || zoneIds.has(id) || (price !== null && (!Number.isFinite(price) || price < 0))) {
      return NextResponse.json({ error: 'Revisá los nombres y precios de las zonas de envío.' }, { status: 400 });
    }
    zoneIds.add(id);
    shippingZones.push({ id, name, price });
  }

  const supabase = createServiceClient();

  const { data, error } = await supabase
    .from('store_settings')
    .update({
      store_name: body.store_name,
      alias_mp: body.alias_mp,
      cbu_cvu: body.cbu_cvu,
      account_holder: body.account_holder,
      shipping_zones: shippingZones,
    })
    .eq('id', 1)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ settings: data });
}

