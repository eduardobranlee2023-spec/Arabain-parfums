import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';

interface AndreaniQuoteItem {
  type: 'branch' | 'home';
  price: number;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const postalCodeDestino = String(body.postalCodeDestino || '').trim();
    const totalCartValue = Number(body.totalCartValue || 0);
    const totalWeightGr = Number(body.totalWeightGr || 0);

    if (!/^\d{4}$/.test(postalCodeDestino)) {
      return NextResponse.json(
        { error: 'Código postal inválido. Debe tener 4 dígitos.' },
        { status: 400 }
      );
    }

    const supabase = createServiceClient();
    const { data: settings } = await supabase
      .from('store_settings')
      .select(
        'origin_postal_code, shipping_buffer_percent, fallback_branch_price, fallback_home_price'
      )
      .eq('id', 1)
      .single();

    const originPostalCode = settings?.origin_postal_code || '1842';
    const bufferPercent = Number(settings?.shipping_buffer_percent || 0);
    const fallbackBranch = Number(settings?.fallback_branch_price || 11500);
    const fallbackHome = Number(settings?.fallback_home_price || 14800);

    const insurance = totalCartValue * 0.01;
    const effectiveWeight = Math.max(200, Math.round(totalWeightGr));

    const applyInsuranceAndBuffer = (basePrice: number) => {
      const withInsurance = basePrice + insurance;
      const withBuffer = withInsurance * (1 + bufferPercent / 100);
      return Math.ceil(withBuffer);
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch('https://andreani.com', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0',
        },
        body: JSON.stringify({
          codigoPostalOrigen: originPostalCode,
          codigoPostalDestino: postalCodeDestino,
          tipoDeEnvioId: '9c16612c-a916-48cf-9fbb-dbad2b097e9e',
          aplicacionId: '2',
          bultos: [
            {
              itemId: 'b1a076ac-5b7b-4b16-aec1-e0b90bae7c6c',
              altoCm: '15',
              anchoCm: '10',
              largoCm: '10',
              peso: String(effectiveWeight),
            },
          ],
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`Andreani HTTP ${response.status}`);
      }

      const data = (await response.json()) as AndreaniQuoteItem[];
      if (!Array.isArray(data) || data.length === 0) {
        throw new Error('Respuesta inesperada de Andreani');
      }

      const branchItem = data.find((d) => d.type === 'branch');
      const homeItem = data.find((d) => d.type === 'home');

      if (!branchItem || !homeItem) {
        throw new Error('Faltan opciones branch/home en respuesta de Andreani');
      }

      return NextResponse.json({
        fallback: false,
        quotes: [
          { type: 'branch', price: applyInsuranceAndBuffer(Number(branchItem.price)) },
          { type: 'home', price: applyInsuranceAndBuffer(Number(homeItem.price)) },
        ],
      });
    } catch {
      clearTimeout(timeoutId);
      // Fallback de seguridad si Andreani falla o tarda > 5s
      return NextResponse.json({
        fallback: true,
        quotes: [
          { type: 'branch', price: Math.ceil(fallbackBranch + insurance) },
          { type: 'home', price: Math.ceil(fallbackHome + insurance) },
        ],
      });
    }
  } catch (err) {
    console.error('Error en /api/shipping/quote:', err);
    return NextResponse.json(
      { error: 'Error al cotizar el envío' },
      { status: 500 }
    );
  }
}

