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

const productImages = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'supabase', 'product-images.json'), 'utf8')
);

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

async function sync() {
  const { data: products, error: productsError } = await supabase
    .from('products')
    .select('id,name,brand,authenticity,image_url,active')
    .eq('active', true);

  if (productsError) throw new Error(`No se pudo leer el catalogo: ${productsError.message}`);

  const plan = productImages.map((image) => {
    const names = new Set([image.name, ...(image.aliases || [])].map(normalize));
    const matches = products.filter(
      (product) =>
        product.authenticity === image.authenticity &&
        names.has(normalize(product.name))
    );

    if (matches.length !== 1) {
      throw new Error(
        `Se esperaba una coincidencia activa para ${image.authenticity} ${image.name}; se encontraron ${matches.length}`
      );
    }

    return { image, product: matches[0] };
  });

  const updates = [];
  for (const { image, product } of plan) {
    if (
      product.name !== image.name ||
      product.image_url !== image.image_url ||
      product.brand !== image.brand
    ) {
      const values = { name: image.name, image_url: image.image_url };
      if (product.brand !== image.brand) values.brand = image.brand;

      const { error } = await supabase.from('products').update(values).eq('id', product.id);
      if (error) {
        throw new Error(`No se pudo actualizar ${product.name}: ${error.message}`);
      }
      updates.push(product.name);
    }
  }

  const { data: verification, error: verificationError } = await supabase
    .from('products')
    .select('id,name,brand,authenticity,image_url,active')
    .eq('active', true)
    .in(
      'id',
      plan.map(({ product }) => product.id)
    );

  if (verificationError) {
    throw new Error(`No se pudo verificar el catalogo: ${verificationError.message}`);
  }

  if (verification.length !== productImages.length) {
    throw new Error(
      `Verificacion incompleta: se esperaban ${productImages.length} productos y se encontraron ${verification.length}`
    );
  }

  for (const { image, product: matchedProduct } of plan) {
    const product = verification.find(
      (entry) => entry.id === matchedProduct.id
    );
    if (
      !product ||
      product.name !== image.name ||
      product.image_url !== image.image_url ||
      product.brand !== image.brand
    ) {
      throw new Error(`Verificacion de imagen incompleta para ${image.brand} ${image.name}`);
    }
  }

  console.log(
    JSON.stringify(
      {
        expected: productImages.length,
        updated: updates.length,
        verified: verification.length,
        placeholders: productImages
          .filter((image) => image.image_url === '/images/perfume-placeholder.svg')
          .map((image) => image.name),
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
