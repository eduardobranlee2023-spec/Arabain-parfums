import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { createServiceClient } from '@/lib/supabase/server';
import { syncTridenteSharedSettings } from '@/lib/supabase/sync-tridente-settings';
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

  try {
    await syncTridenteSharedSettings(data);
  } catch (syncError) {
    console.error(
      'Arabian settings saved but Tridente sync failed:',
      syncError instanceof Error ? syncError.message : 'unknown error',
    );
    return NextResponse.json(
      { error: 'Configuración guardada en Arabian, pero no se pudo sincronizar con Tridente. Reintentá guardar o abrí Tridente desde el panel admin.' },
      { status: 503 },
    );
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
    const latitude = zone?.latitude === '' || zone?.latitude === null || zone?.latitude === undefined
      ? null
      : Number(zone.latitude);
    const longitude = zone?.longitude === '' || zone?.longitude === null || zone?.longitude === undefined
      ? null
      : Number(zone.longitude);
    const invalidCoordinates =
      (latitude === null) !== (longitude === null) ||
      (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
      (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180));
    if (
      !id ||
      !name ||
      zoneIds.has(id) ||
      (price !== null && (!Number.isFinite(price) || price < 0)) ||
      invalidCoordinates
    ) {
      return NextResponse.json({ error: 'Revisá los nombres y precios de las zonas de envío.' }, { status: 400 });
    }
    zoneIds.add(id);
    const municipality = typeof zone?.municipality === 'string' && zone.municipality.trim()
      ? zone.municipality.trim()
      : null;
    shippingZones.push({ id, name, price, municipality, latitude, longitude });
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

