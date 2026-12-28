import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { createTridenteServiceClient } from '@/lib/supabase/tridente';
import { syncTridenteSharedSettings } from '@/lib/supabase/sync-tridente-settings';

const ORDER_STATUSES = ['PENDING_VERIFICATION', 'PAID', 'SHIPPED', 'CANCELLED'];
const DELIVERY_METHODS = ['pilot', 'pickup', 'branch', 'home'];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  return normalized.length > 0 && normalized.length <= maxLength ? normalized : null;
}

function validPrice(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function validOptionalText(value: unknown, maxLength: number): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.length <= maxLength);
}

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

async function readBody(request: Request): Promise<JsonRecord | null> {
  try {
    const body: unknown = await request.json();
    return isRecord(body) ? body : null;
  } catch {
    return null;
  }
}

function databaseError(message: string, error: { code?: string; message?: string }) {
  if (error.message?.toLowerCase().includes('legacy api keys are disabled')) {
    return errorResponse(
      'Supabase rechazó la clave antigua. Configurá TRIDENTE_SUPABASE_SECRET_KEY con una clave sb_secret_ del proyecto Tridente.',
      503,
    );
  }
  if (error.code === 'PGRST205' || error.code === '42P01') {
    return errorResponse(
      'No se encontró el esquema de Tridente. Aplicá la migración de la tienda al proyecto Supabase conectado.',
      503,
    );
  }
  console.error(`${message} (Supabase ${error.code || 'unknown error'})`);
  return errorResponse(message, 500);
}

export async function GET(
  request: Request,
  context: { params: { resource: string } },
) {
  if (!isAdminAuthenticated()) return errorResponse('No autorizado', 401);

  const supabase = createTridenteServiceClient();
  if (!supabase) return errorResponse('Falta configurar la conexión privada con Tridente.', 503);

  const resource = context.params.resource;
  if (resource === 'products') {
    const [products, variants] = await Promise.all([
      supabase.from('products').select('*').order('created_at', { ascending: false }),
      supabase.from('product_variants').select('*').order('created_at', { ascending: true }),
    ]);
    const failed = products.error || variants.error;
    if (failed) return databaseError('No se pudieron cargar los productos de Tridente.', failed);
    const variantsByProduct = new Map<string, typeof variants.data>();
    for (const variant of variants.data || []) {
      const current = variantsByProduct.get(variant.product_id) || [];
      current.push(variant);
      variantsByProduct.set(variant.product_id, current);
    }
    return NextResponse.json({
      products: (products.data || []).map((product) => ({
        ...product,
        product_variants: variantsByProduct.get(product.id) || [],
      })),
    });
  }

  if (resource === 'orders') {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    let query = supabase.from('orders').select('*').order('created_at', { ascending: false });
    if (status && status !== 'ALL') {
      if (!ORDER_STATUSES.includes(status)) return errorResponse('Estado de pedido no válido.');
      query = query.eq('status', status);
    }
    const { data, error } = await query;
    if (error) return databaseError('No se pudieron cargar los pedidos de Tridente.', error);
    return NextResponse.json({ orders: data || [] });
  }

  if (resource === 'settings') {
    try {
      await syncTridenteSharedSettings();
    } catch (syncError) {
      const message = syncError instanceof Error
        ? syncError.message
        : 'No se pudo sincronizar la configuración compartida con Tridente.';
      return errorResponse(message, 503);
    }

    const [settings, zones, options] = await Promise.all([
      supabase.from('store_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('shipping_zones').select('*').order('name'),
      supabase
        .from('shipping_options')
        .select('*, shipping_zones(name)')
        .order('label'),
    ]);
    const failed = settings.error || zones.error || options.error;
    if (failed) return databaseError('No se pudo cargar la configuración de Tridente.', failed);
    let storeSettings = settings.data;
    if (!storeSettings) {
      const { data, error } = await supabase
        .from('store_settings')
        .insert({ id: 1, store_name: 'Tridente Shop', payment_methods: [] })
        .select()
        .single();
      if (error) return databaseError('No se pudo inicializar la configuración de Tridente.', error);
      storeSettings = data;
    }
    return NextResponse.json({
      settings: storeSettings,
      zones: zones.data || [],
      shippingOptions: options.data || [],
    });
  }

  return errorResponse('Recurso no válido.', 404);
}

export async function POST(
  request: Request,
  context: { params: { resource: string } },
) {
  if (!isAdminAuthenticated()) return errorResponse('No autorizado', 401);
  if (context.params.resource === 'settings') {
    return errorResponse('Envíos y pagos se comparten con Arabian Parfums; editá la configuración general allí.', 409);
  }

  const body = await readBody(request);
  if (!body) return errorResponse('El contenido enviado no es válido.');

  const supabase = createTridenteServiceClient();
  if (!supabase) return errorResponse('Falta configurar la conexión privada con Tridente.', 503);

  if (context.params.resource === 'products') {
    if (body.type === 'variant') {
      const productId = text(body.product_id, 64);
      const label = text(body.label, 120);
      if (!productId || !UUID_PATTERN.test(productId) || !label || !validPrice(body.price)
        || !Number.isSafeInteger(body.stock) || Number(body.stock) < 0) {
        return errorResponse('Revisá la presentación, el precio y el stock de la variante.');
      }
      const { data, error } = await supabase
        .from('product_variants')
        .insert({
          product_id: productId,
          label,
          price: body.price,
          stock: body.stock,
          active: true,
        })
        .select()
        .single();
      if (error) return databaseError('No se pudo crear la variante.', error);
      return NextResponse.json({ variant: data }, { status: 201 });
    }

    const name = text(body.name, 180);
    const variants = Array.isArray(body.variants) ? body.variants : null;
    if (!name || !validOptionalText(body.brand, 180)
      || !validOptionalText(body.description, 4000)
      || !validOptionalText(body.category, 120)
      || !validOptionalText(body.image_url, 2000)
      || !variants || variants.length === 0 || variants.length > 30) {
      return errorResponse('Completá los datos del producto y al menos una variante con precio y stock.');
    }
    const variantPayload: { label: string; price: number; stock: number; active: boolean }[] = [];
    const variantLabels = new Set<string>();
    for (const variant of variants) {
      if (!isRecord(variant)) return errorResponse('Hay una variante con datos no válidos.');
      const label = text(variant.label, 120);
      const price = variant.price;
      const stock = variant.stock;
      const normalizedLabel = label?.toLocaleLowerCase('es-AR');
      if (!label || !normalizedLabel || variantLabels.has(normalizedLabel)
        || !validPrice(price)
        || typeof stock !== 'number' || !Number.isSafeInteger(stock) || stock < 0) {
        return errorResponse('Revisá las presentaciones, precios enteros y cantidades de stock.');
      }
      variantLabels.add(normalizedLabel);
      variantPayload.push({
        label,
        price,
        stock,
        active: true,
      });
    }
    const { data, error } = await supabase
      .from('products')
      .insert({
        name,
        brand: body.brand || null,
        description: body.description || null,
        category: body.category || null,
        image_url: body.image_url || null,
        active: true,
      })
      .select()
      .single();
    if (error) return databaseError('No se pudo crear el producto.', error);
    const { data: createdVariants, error: variantError } = await supabase
      .from('product_variants')
      .insert(variantPayload.map((variant) => ({ ...variant, product_id: data.id })))
      .select();
    if (variantError) {
      const { error: rollbackError } = await supabase.from('products').delete().eq('id', data.id);
      if (rollbackError) {
        console.error(`Product rollback failed (Supabase ${rollbackError.code || 'unknown error'})`);
        return errorResponse(
          'El producto se creó, pero no se pudieron guardar sus variantes ni revertir el alta. Revisá el catálogo antes de reintentar.',
          500,
        );
      }
      return databaseError('No se guardaron las variantes; el producto se revirtió.', variantError);
    }
    return NextResponse.json({
      product: { ...data, product_variants: createdVariants || [] },
    }, { status: 201 });
  }

  if (context.params.resource === 'settings') {
    if (body.type === 'zone') {
      const name = text(body.name, 160);
      if (!name) return errorResponse('Ingresá un nombre de zona válido.');
      const { data, error } = await supabase
        .from('shipping_zones')
        .insert({ name, enabled: body.enabled === true })
        .select()
        .single();
      if (error) return databaseError('No se pudo crear la zona de envío.', error);
      return NextResponse.json({ zone: data }, { status: 201 });
    }

    if (body.type === 'option') {
      const label = text(body.label, 120);
      const method = typeof body.method === 'string' ? body.method : '';
      const zoneId = body.zone_id === '' || body.zone_id === null ? null : body.zone_id;
      if (!label || !DELIVERY_METHODS.includes(method) || !validPrice(body.price)
        || (zoneId !== null && (typeof zoneId !== 'string' || !UUID_PATTERN.test(zoneId)))
        || (method === 'pickup' ? zoneId !== null : zoneId === null)
        || !validOptionalText(body.instructions, 2000)) {
        return errorResponse('Revisá la modalidad, zona, precio e instrucciones de entrega.');
      }
      const { data, error } = await supabase
        .from('shipping_options')
        .insert({
          label,
          method,
          zone_id: zoneId,
          price: body.price,
          instructions: body.instructions || null,
          enabled: body.enabled === true,
        })
        .select()
        .single();
      if (error) return databaseError('No se pudo crear la opción de entrega.', error);
      return NextResponse.json({ shippingOption: data }, { status: 201 });
    }

    return errorResponse('Tipo de configuración no válido.');
  }

  return errorResponse('Recurso no válido.', 404);
}

export async function PATCH(
  request: Request,
  context: { params: { resource: string } },
) {
  if (!isAdminAuthenticated()) return errorResponse('No autorizado', 401);
  if (context.params.resource === 'settings') {
    return errorResponse('Envíos y pagos se comparten con Arabian Parfums; editá la configuración general allí.', 409);
  }

  const body = await readBody(request);
  if (!body) return errorResponse('El contenido enviado no es válido.');

  const supabase = createTridenteServiceClient();
  if (!supabase) return errorResponse('Falta configurar la conexión privada con Tridente.', 503);

  const id = text(body.id, 64);
  if (context.params.resource === 'orders') {
    if (!id || !UUID_PATTERN.test(id) || typeof body.status !== 'string'
      || !ORDER_STATUSES.includes(body.status)) {
      return errorResponse('El pedido o el estado no son válidos.');
    }
    if (!validOptionalText(body.tracking_code, 100)) {
      return errorResponse('El código de seguimiento no es válido.');
    }
    const update: JsonRecord = { status: body.status };
    if (body.tracking_code !== undefined) update.tracking_code = body.tracking_code;
    const { data, error } = await supabase
      .from('orders')
      .update(update)
      .eq('id', id)
      .select()
      .single();
    if (error) return databaseError('No se pudo actualizar el pedido.', error);
    return NextResponse.json({ order: data });
  }

  if (context.params.resource === 'products') {
    if (!id || !UUID_PATTERN.test(id)) return errorResponse('Falta un identificador válido.');
    if (body.type === 'variant') {
      const changes: JsonRecord = {};
      if (body.label !== undefined) {
        const label = text(body.label, 120);
        if (!label) return errorResponse('La presentación no es válida.');
        changes.label = label;
      }
      if (body.price !== undefined) {
        if (!validPrice(body.price)) return errorResponse('El precio no es válido.');
        changes.price = body.price;
      }
      if (body.stock !== undefined) {
        if (!Number.isSafeInteger(body.stock) || Number(body.stock) < 0) {
          return errorResponse('El stock no es válido.');
        }
        changes.stock = body.stock;
      }
      if (body.active !== undefined) {
        if (typeof body.active !== 'boolean') return errorResponse('El estado de la variante no es válido.');
        changes.active = body.active;
      }
      if (Object.keys(changes).length === 0) return errorResponse('No hay cambios para guardar.');
      const { data, error } = await supabase
        .from('product_variants')
        .update(changes)
        .eq('id', id)
        .select()
        .single();
      if (error) return databaseError('No se pudo actualizar la variante.', error);
      return NextResponse.json({ variant: data });
    }

    const changes: JsonRecord = {};
    for (const field of ['name', 'brand', 'description', 'category', 'image_url'] as const) {
      if (body[field] === undefined) continue;
      if (field === 'name') {
        const name = text(body.name, 180);
        if (!name) return errorResponse('El nombre del producto no es válido.');
        changes.name = name;
        continue;
      }
      const maxLength = field === 'description' ? 4000 : field === 'image_url' ? 2000 : 180;
      if (!validOptionalText(body[field], maxLength)) return errorResponse('Los datos del producto no son válidos.');
      changes[field] = typeof body[field] === 'string' && body[field] !== ''
        ? body[field]
        : null;
    }
    if (body.active !== undefined) {
      if (typeof body.active !== 'boolean') return errorResponse('El estado del producto no es válido.');
      changes.active = body.active;
    }
    if (Object.keys(changes).length === 0) return errorResponse('No hay cambios para guardar.');
    if (body.active === true) {
      const { error: variantsError } = await supabase
        .from('product_variants')
        .update({ active: true })
        .eq('product_id', id);
      if (variantsError) {
        return databaseError('No se pudieron activar las variantes del producto.', variantsError);
      }
    }
    const { data, error } = await supabase
      .from('products')
      .update(changes)
      .eq('id', id)
      .select()
      .single();
    if (error) return databaseError('No se pudo actualizar el producto.', error);
    return NextResponse.json({ product: data });
  }

  if (context.params.resource === 'settings') {
    if (body.type === 'store') {
      const storeName = text(body.store_name, 180);
      if (!storeName || !validOptionalText(body.support_contact, 240)
        || !Array.isArray(body.payment_methods) || body.payment_methods.length > 30) {
        return errorResponse('Revisá el nombre, contacto y medios de pago.');
      }
      const paymentMethods: JsonRecord[] = [];
      const paymentIds = new Set<string>();
      for (const method of body.payment_methods) {
        if (!isRecord(method)) return errorResponse('Hay un medio de pago no válido.');
        const methodId = text(method.id, 80);
        const label = text(method.label, 120);
        if (!methodId || !label || paymentIds.has(methodId)
          || !validOptionalText(method.instructions, 2000)
          || typeof method.active !== 'boolean') {
          return errorResponse('Revisá los identificadores, nombres e instrucciones de pago.');
        }
        paymentIds.add(methodId);
        paymentMethods.push({
          id: methodId,
          label,
          instructions: method.instructions || null,
          active: method.active,
        });
      }
      const { data, error } = await supabase
        .from('store_settings')
        .update({
          store_name: storeName,
          support_contact: body.support_contact || null,
          payment_methods: paymentMethods,
          updated_at: new Date().toISOString(),
        })
        .eq('id', 1)
        .select()
        .single();
      if (error) return databaseError('No se pudo guardar la configuración de la tienda.', error);
      return NextResponse.json({ settings: data });
    }

    if (!id || !UUID_PATTERN.test(id)) return errorResponse('Falta un identificador válido.');
    if (body.type === 'zone') {
      const changes: JsonRecord = {};
      if (body.name !== undefined) {
        const name = text(body.name, 160);
        if (!name) return errorResponse('El nombre de zona no es válido.');
        changes.name = name;
      }
      if (body.enabled !== undefined) {
        if (typeof body.enabled !== 'boolean') return errorResponse('El estado de la zona no es válido.');
        changes.enabled = body.enabled;
      }
      if (Object.keys(changes).length === 0) return errorResponse('No hay cambios para guardar.');
      const { data, error } = await supabase
        .from('shipping_zones')
        .update(changes)
        .eq('id', id)
        .select()
        .single();
      if (error) return databaseError('No se pudo actualizar la zona de envío.', error);
      return NextResponse.json({ zone: data });
    }

    if (body.type === 'option') {
      const changes: JsonRecord = {};
      if (body.label !== undefined) {
        const label = text(body.label, 120);
        if (!label) return errorResponse('La etiqueta de entrega no es válida.');
        changes.label = label;
      }
      if (body.method !== undefined) {
        if (typeof body.method !== 'string' || !DELIVERY_METHODS.includes(body.method)) {
          return errorResponse('La modalidad de entrega no es válida.');
        }
        changes.method = body.method;
      }
      if (body.zone_id !== undefined) {
        if (body.zone_id !== null && (typeof body.zone_id !== 'string' || !UUID_PATTERN.test(body.zone_id))) {
          return errorResponse('La zona de entrega no es válida.');
        }
        changes.zone_id = body.zone_id;
      }
      if (body.price !== undefined) {
        if (!validPrice(body.price)) return errorResponse('El precio de entrega no es válido.');
        changes.price = body.price;
      }
      if (body.instructions !== undefined) {
        if (!validOptionalText(body.instructions, 2000)) return errorResponse('Las instrucciones no son válidas.');
        changes.instructions = body.instructions || null;
      }
      if (body.enabled !== undefined) {
        if (typeof body.enabled !== 'boolean') return errorResponse('El estado de entrega no es válido.');
        changes.enabled = body.enabled;
      }
      if (Object.keys(changes).length === 0) return errorResponse('No hay cambios para guardar.');
      if (changes.method !== undefined || changes.zone_id !== undefined) {
        const { data: current, error: currentError } = await supabase
          .from('shipping_options')
          .select('method, zone_id')
          .eq('id', id)
          .maybeSingle();
        if (currentError) return databaseError('No se pudo validar la opción de entrega.', currentError);
        if (!current) return errorResponse('No se encontró la opción de entrega.', 404);
        const method = changes.method ?? current.method;
        const zoneId = changes.zone_id !== undefined ? changes.zone_id : current.zone_id;
        if ((method === 'pickup' && zoneId !== null) || (method !== 'pickup' && zoneId === null)) {
          return errorResponse('El retiro en local no lleva zona; las demás modalidades requieren una zona.');
        }
      }
      const { data, error } = await supabase
        .from('shipping_options')
        .update(changes)
        .eq('id', id)
        .select()
        .single();
      if (error) return databaseError('No se pudo actualizar la opción de entrega.', error);
      return NextResponse.json({ shippingOption: data });
    }

    return errorResponse('Tipo de configuración no válido.');
  }

  return errorResponse('Recurso no válido.', 404);
}

export async function DELETE(
  request: Request,
  context: { params: { resource: string } },
) {
  if (!isAdminAuthenticated()) return errorResponse('No autorizado', 401);
  if (context.params.resource === 'settings') {
    return errorResponse('Envíos y pagos se comparten con Arabian Parfums; editá la configuración general allí.', 409);
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  const type = searchParams.get('type');
  if (!id || !UUID_PATTERN.test(id)) return errorResponse('Falta un identificador válido.');

  const supabase = createTridenteServiceClient();
  if (!supabase) return errorResponse('Falta configurar la conexión privada con Tridente.', 503);

  if (context.params.resource === 'products') {
    const table = type === 'variant' ? 'product_variants' : 'products';
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) return databaseError('No se pudo eliminar el elemento.', error);
    return NextResponse.json({ ok: true });
  }

  if (context.params.resource === 'settings') {
    if (type !== 'zone' && type !== 'option') return errorResponse('Tipo de configuración no válido.');
    const table = type === 'zone' ? 'shipping_zones' : 'shipping_options';
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) return databaseError('No se pudo eliminar la configuración. Revisá si tiene opciones vinculadas.', error);
    return NextResponse.json({ ok: true });
  }

  return errorResponse('Recurso no válido.', 404);
}
