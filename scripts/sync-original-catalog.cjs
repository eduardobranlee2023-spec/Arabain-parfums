const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const envPath = path.join(process.cwd(), '.env.local');
const envLines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
const env = Object.fromEntries(
  envLines.flatMap((line) => {
    const match = line.match(/^\s*([^#=]+)=(.*)$/);
    if (!match) return [];
    return [[match[1].trim(), match[2].trim().replace(/^['"]|['"]$/g, '')]];
  })
);

if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('Faltan las variables de Supabase requeridas en .env.local');
}

const catalog = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'supabase', 'original-catalog.json'), 'utf8')
);
const genericImages = [
  'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1587017539504-67cfbddac569?auto=format&fit=crop&w=800&q=80',
];

const normalize = (value) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function ensureVariant(productId, label, price, weightGr, stock, variants) {
  const matches = variants.filter((variant) => normalize(variant.label) === normalize(label));
  const existing = matches.find((variant) => variant.active) || matches[0];

  if (existing) {
    const { error } = await supabase
      .from('product_variants')
      .update({ label, price, weight_gr: weightGr, stock, active: true })
      .eq('id', existing.id);
    if (error) throw new Error(`No se pudo actualizar ${label}: ${error.message}`);

    for (const duplicate of matches.filter((variant) => variant.id !== existing.id)) {
      const { error: duplicateError } = await supabase
        .from('product_variants')
        .update({ active: false, stock: 0 })
        .eq('id', duplicate.id);
      if (duplicateError) {
        throw new Error(`No se pudo desactivar variante duplicada: ${duplicateError.message}`);
      }
    }
    return;
  }

  const { error } = await supabase.from('product_variants').insert({
    product_id: productId,
    label,
    price,
    weight_gr: weightGr,
    stock,
    active: true,
  });
  if (error) throw new Error(`No se pudo crear ${label}: ${error.message}`);
}

async function sync() {
  const { data: existingProducts, error: productsError } = await supabase
    .from('products')
    .select('id,name,brand,authenticity,image_url,active,product_variants(id,label,active)')
    .order('created_at', { ascending: true });

  if (productsError) throw new Error(`No se pudo leer el catalogo: ${productsError.message}`);

  const originalProducts = existingProducts.filter(
    (product) => product.authenticity === 'original' && product.active
  );
  const matchedIds = new Set();
  const syncedNames = [];
  let inserted = 0;
  let updated = 0;

  for (let index = 0; index < catalog.length; index += 1) {
    const item = catalog[index];
    const possibleNames = new Set([item.name, ...(item.aliases || [])].map(normalize));
    const candidates = originalProducts.filter((product) => {
      const sameName = possibleNames.has(normalize(product.name));
      const sameBrand = normalize(product.brand) === normalize(item.brand);
      const explicitAlias = (item.aliases || []).some(
        (alias) => normalize(alias) === normalize(product.name)
      );
      const exactName = normalize(product.name) === normalize(item.name);
      return sameName && (sameBrand || explicitAlias || exactName) && !matchedIds.has(product.id);
    });

    if (candidates.length > 1) {
      throw new Error(`Coincidencia ambigua para ${item.brand} ${item.name}`);
    }

    const existing = candidates[0];
    const imageUrl = existing?.image_url?.trim() || genericImages[index % genericImages.length];
    const productValues = {
      name: item.name,
      brand: item.brand,
      description: item.description,
      notes: item.notes,
      category: 'Perfume',
      authenticity: 'original',
      image_url: imageUrl,
      active: true,
    };

    let productId;
    if (existing) {
      productId = existing.id;
      const { error } = await supabase.from('products').update(productValues).eq('id', productId);
      if (error) throw new Error(`No se pudo actualizar ${item.name}: ${error.message}`);
      matchedIds.add(productId);
      updated += 1;
    } else {
      const { data, error } = await supabase
        .from('products')
        .insert(productValues)
        .select('id')
        .single();
      if (error || !data) {
        throw new Error(`No se pudo crear ${item.name}: ${error?.message || 'sin respuesta'}`);
      }
      productId = data.id;
      inserted += 1;
    }

    const bottleLabel = item.bottle_label;
    const { data: variants, error: variantsError } = await supabase
      .from('product_variants')
      .select('id,label,active')
      .eq('product_id', productId);
    if (variantsError) {
      throw new Error(`No se pudieron leer las variantes de ${item.name}: ${variantsError.message}`);
    }

    for (const variant of variants) {
      if (
        ![bottleLabel, 'Decant 5ml', 'Decant 10ml'].some(
          (label) => normalize(label) === normalize(variant.label)
        ) &&
        variant.active
      ) {
        const { error } = await supabase
          .from('product_variants')
          .update({ active: false, stock: 0 })
          .eq('id', variant.id);
        if (error) throw new Error(`No se pudo desactivar variante extra: ${error.message}`);
      }
    }

    await ensureVariant(productId, bottleLabel, item.price, 500, 10, variants);
    await ensureVariant(productId, 'Decant 5ml', 5000, 40, 25, variants);
    await ensureVariant(productId, 'Decant 10ml', 10000, 60, 25, variants);
    syncedNames.push(item.name);
  }

  const { data: verification, error: verificationError } = await supabase
    .from('products')
    .select('id,name,brand,authenticity,active,product_variants(label,price,stock,active)')
    .eq('authenticity', 'original')
    .eq('active', true)
    .in('name', catalog.map((item) => item.name));
  if (verificationError) {
    throw new Error(`No se pudo verificar el catalogo: ${verificationError.message}`);
  }

  if (verification.length !== catalog.length) {
    throw new Error(
      `Verificacion incompleta: se esperaban ${catalog.length} productos y se encontraron ${verification.length}`
    );
  }

  for (const item of catalog) {
    const product = verification.find((entry) => entry.name === item.name);
    if (!product || product.authenticity !== 'original') {
      throw new Error(`Verificacion de autenticidad incompleta para ${item.name}`);
    }

    const activeVariants = product.product_variants.filter((variant) => variant.active);
    const hasDecant5 = activeVariants.some(
      (variant) =>
        variant.label === 'Decant 5ml' &&
        Number(variant.price) === 5000 &&
        variant.stock === 25
    );
    const hasDecant10 = activeVariants.some(
      (variant) =>
        variant.label === 'Decant 10ml' &&
        Number(variant.price) === 10000 &&
        variant.stock === 25
    );
    const bottle = activeVariants.find((variant) => variant.label === item.bottle_label);
    if (
      !hasDecant5 ||
      !hasDecant10 ||
      !bottle ||
      Number(bottle.price) !== item.price ||
      bottle.stock !== 10
    ) {
      throw new Error(`Verificacion de variantes incompleta para ${product.brand} ${product.name}`);
    }
  }

  console.log(
    JSON.stringify(
      {
        expected: catalog.length,
        inserted,
        updated,
        verified: verification.length,
        syncedNames,
      },
      null,
      2
    )
  );
}

sync().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
