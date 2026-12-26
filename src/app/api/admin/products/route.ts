import { NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/admin-auth';
import { createServiceClient } from '@/lib/supabase/server';

const productCategories = ['Perfume', 'Mini Perfume', 'Decant', 'Gorras'];

export async function GET() {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from('products')
    .select('*, product_variants(*)')
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ products: data || [] });
}

export async function POST(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const body = await req.json();
  const supabase = createServiceClient();

  // Crear variante para un producto existente
  if (body.type === 'variant') {
    const { product_id, label, price, weight_gr, stock } = body;
    const { data, error } = await supabase
      .from('product_variants')
      .insert({
        product_id,
        label,
        price: Number(price),
        weight_gr: Number(weight_gr || 50),
        stock: Number(stock || 0),
        active: true,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ variant: data }, { status: 201 });
  }

  // Crear producto nuevo (opcionalmente con variantes iniciales)
  const { name, brand, description, notes, category, authenticity, image_url, variants } = body;
  if (category !== undefined && !productCategories.includes(category)) {
    return NextResponse.json({ error: 'La categoría del producto no es válida.' }, { status: 400 });
  }
  if (authenticity !== undefined && !['original', 'replica'].includes(authenticity)) {
    return NextResponse.json({ error: 'La autenticidad del producto no es válida.' }, { status: 400 });
  }
  const { data: product, error } = await supabase
    .from('products')
    .insert({
      name,
      brand,
      description: description || '',
      notes: notes || '',
      category: category || 'Perfume',
      authenticity: authenticity === 'replica' ? 'replica' : 'original',
      image_url: image_url || '',
      active: true,
    })
    .select()
    .single();

  if (error || !product) {
    return NextResponse.json({ error: error?.message || 'Error' }, { status: 500 });
  }

  if (Array.isArray(variants) && variants.length > 0) {
    const variantsPayload = variants.map((v: { label: string; price: number; weight_gr: number; stock: number }) => ({
      product_id: product.id,
      label: v.label,
      price: Number(v.price),
      weight_gr: Number(v.weight_gr || 50),
      stock: Number(v.stock || 0),
      active: true,
    }));

    await supabase.from('product_variants').insert(variantsPayload);
  }

  return NextResponse.json({ product }, { status: 201 });
}

export async function PATCH(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const body = await req.json();
  const supabase = createServiceClient();

  if (body.type === 'variant') {
    const { id, price, stock, label, weight_gr, active } = body;
    const { data, error } = await supabase
      .from('product_variants')
      .update({
        ...(label !== undefined && { label }),
        ...(price !== undefined && { price: Number(price) }),
        ...(weight_gr !== undefined && { weight_gr: Number(weight_gr) }),
        ...(stock !== undefined && { stock: Number(stock) }),
        ...(active !== undefined && { active }),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ variant: data });
  }

  const { id, active, name, brand, category, authenticity, image_url } = body;
  if (category !== undefined && !productCategories.includes(category)) {
    return NextResponse.json({ error: 'La categoría del producto no es válida.' }, { status: 400 });
  }
  if (image_url !== undefined && typeof image_url !== 'string') {
    return NextResponse.json({ error: 'Las imágenes del producto no son válidas.' }, { status: 400 });
  }
  if (authenticity !== undefined && !['original', 'replica'].includes(authenticity)) {
    return NextResponse.json({ error: 'La autenticidad del producto no es válida.' }, { status: 400 });
  }
  const { data, error } = await supabase
    .from('products')
    .update({
      ...(active !== undefined && { active }),
      ...(name !== undefined && { name }),
      ...(brand !== undefined && { brand }),
      ...(category !== undefined && { category }),
      ...(image_url !== undefined && { image_url }),
      ...(authenticity !== undefined && {
        authenticity: authenticity === 'replica' ? 'replica' : 'original',
      }),
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ product: data });
}

export async function DELETE(req: Request) {
  if (!isAdminAuthenticated()) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  const type = searchParams.get('type');

  if (!id) {
    return NextResponse.json({ error: 'Falta id' }, { status: 400 });
  }

  const supabase = createServiceClient();
  const table = type === 'variant' ? 'product_variants' : 'products';
  const { error } = await supabase.from(table).delete().eq('id', id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

