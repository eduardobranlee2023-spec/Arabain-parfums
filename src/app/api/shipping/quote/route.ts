import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getShippingZoneLabel, mergeShippingZones } from '@/lib/shipping-zones';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const zoneId = String(body.zoneId || '').trim();
    if (!zoneId) {
      return NextResponse.json({ error: 'Elegí una zona de entrega.' }, { status: 400 });
    }
    const supabase = createServiceClient();
    const { data: settings, error } = await supabase
      .from('store_settings')
      .select('shipping_zones')
      .eq('id', 1)
      .single();
    if (error) {
      console.error('Error leyendo zonas de envío:', error);
      return NextResponse.json({ error: 'No se pudieron leer las tarifas de envío.' }, { status: 500 });
    }
    const zones = mergeShippingZones(settings?.shipping_zones || []);
    const zone = zones.find((item: { id: string }) => item.id === zoneId);
    if (!zone) {
      return NextResponse.json({ error: 'La zona seleccionada no está disponible.' }, { status: 400 });
    }

    return NextResponse.json({
      zone: { id: zone.id, name: zone.name, municipality: zone.municipality, label: getShippingZoneLabel(zone) },
      quotes: [
        ...(typeof zone.price === 'number' && Number.isFinite(zone.price) && zone.price >= 0
          ? [{ type: 'pilot', price: zone.price }]
          : []),
        { type: 'pickup', price: 0 },
      ],
    });
  } catch (err) {
    console.error('Error en /api/shipping/quote:', err);
    return NextResponse.json(
      { error: 'Error al cotizar el envío' },
      { status: 500 }
    );
  }
}

