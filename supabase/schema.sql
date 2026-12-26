-- ============================================================================
-- ARABIAN PARFUMS ARGENTINA - SUPABASE SCHEMA & SEED
-- Ejecutar en el SQL Editor de Supabase
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PRODUCTOS
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  brand text NOT NULL,
  description text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  category text NOT NULL CHECK (category IN ('Perfume', 'Mini Perfume', 'Decant', 'Gorras')),
  authenticity text NOT NULL DEFAULT 'original',
  image_url text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_category_check;
ALTER TABLE public.products
  ADD CONSTRAINT products_category_check
  CHECK (category IN ('Perfume', 'Mini Perfume', 'Decant', 'Gorras'));

-- 2. VARIANTES DE PRODUCTO (Botella sellada, Mini, Decant 5ml, Decant 10ml)
CREATE TABLE IF NOT EXISTS public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  label text NOT NULL,
  price numeric(12, 2) NOT NULL CHECK (price >= 0),
  weight_gr int NOT NULL DEFAULT 50 CHECK (weight_gr > 0),
  stock int NOT NULL DEFAULT 0 CHECK (stock >= 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_variants_product_id ON public.product_variants(product_id);

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS authenticity text NOT NULL DEFAULT 'original';

-- 3. CONFIGURACIÓN DE LA TIENDA
CREATE TABLE IF NOT EXISTS public.store_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  store_name text NOT NULL DEFAULT 'Al-Qasr Parfums',
  alias_mp text NOT NULL DEFAULT 'ALQASR.PARFUMS.MP',
  cbu_cvu text NOT NULL DEFAULT '0000003100012345678901',
  account_holder text NOT NULL DEFAULT 'Al-Qasr Parfums SAS',
  shipping_zones jsonb NOT NULL DEFAULT '[]'::jsonb
);

ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS shipping_zones jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 4. PEDIDOS
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number serial UNIQUE,
  customer_name text NOT NULL,
  customer_dni text NOT NULL,
  customer_phone text NOT NULL,
  customer_email text NOT NULL,
  address_street text NOT NULL,
  address_number text NOT NULL,
  address_floor_apt text NOT NULL DEFAULT '',
  city text NOT NULL,
  province text NOT NULL,
  postal_code text NOT NULL DEFAULT '',
  shipping_type text NOT NULL CHECK (shipping_type IN ('branch', 'home', 'pilot', 'pickup')),
  shipping_zone_id text,
  shipping_zone_name text,
  shipping_cost numeric(12, 2) NOT NULL DEFAULT 0,
  subtotal numeric(12, 2) NOT NULL DEFAULT 0,
  total_amount numeric(12, 2) NOT NULL DEFAULT 0,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  receipt_url text NULL,
  status text NOT NULL DEFAULT 'PENDING_VERIFICATION' CHECK (status IN ('PENDING_VERIFICATION', 'PAID', 'SHIPPED', 'CANCELLED')),
  tracking_code text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS shipping_zone_id text,
  ADD COLUMN IF NOT EXISTS shipping_zone_name text;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_shipping_type_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_shipping_type_check
  CHECK (shipping_type IN ('branch', 'home', 'pilot', 'pickup'));

CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);

-- 5. SUSCRIPCIONES WEB PUSH
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint text UNIQUE NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

-- Lectura pública para catálogo y configuración de tienda
DROP POLICY IF EXISTS "Public read active products" ON public.products;
CREATE POLICY "Public read active products"
  ON public.products FOR SELECT
  USING (active = true);

DROP POLICY IF EXISTS "Public read active variants" ON public.product_variants;
CREATE POLICY "Public read active variants"
  ON public.product_variants FOR SELECT
  USING (active = true);

DROP POLICY IF EXISTS "Public read store settings" ON public.store_settings;
CREATE POLICY "Public read store settings"
  ON public.store_settings FOR SELECT
  USING (true);

-- Orders y push_subscriptions se gestionan exclusivamente vía API Routes con SUPABASE_SERVICE_ROLE_KEY

-- ============================================================================
-- STORAGE BUCKET PARA COMPROBANTES
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('comprobantes', 'comprobantes', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read comprobantes" ON storage.objects;
CREATE POLICY "Public read comprobantes"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'comprobantes');

-- ============================================================================
-- DATOS SEMILLA (SEED)
-- ============================================================================
INSERT INTO public.store_settings (
  id, store_name, alias_mp, cbu_cvu, account_holder, shipping_zones
) VALUES (
  1, 'Al-Qasr Parfums', 'ALQASR.PARFUMS.MP', '0000003100012345678901',
  'Al-Qasr Parfums', '[]'::jsonb
) ON CONFLICT (id) DO NOTHING;

-- Seed de Perfumes Árabes + Variantes (Decant 5ml $5000, Decant 10ml $10000, Mini, Frasco 100ml)
DO $$
DECLARE
  p_khamrah uuid := gen_random_uuid();
  p_cdnim uuid := gen_random_uuid();
  p_9pm uuid := gen_random_uuid();
  p_yara uuid := gen_random_uuid();
  p_hawas uuid := gen_random_uuid();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.products LIMIT 1) THEN
    INSERT INTO public.products (id, name, brand, description, notes, category, image_url, active) VALUES
      (
        p_khamrah,
        'Khamrah EDP',
        'Lattafa',
        'Gourmand especiado y licoroso de altísima proyección. Uno de los perfumes árabes más deseados.',
        'Canela, Nuez moscada, Dátiles, Praliné, Vainilla, Haba tonka, Mirra',
        'Perfume',
        'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80',
        true
      ),
      (
        p_cdnim,
        'Club de Nuit Intense Man',
        'Armaf',
        'El rey de los cumplidos. Cítrico ahumado con madera de abedul y duración extrema.',
        'Limón, Piña, Grosella negra, Abedul, Jazmín, Almizcle, Ámbar gris',
        'Perfume',
        'https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=800&q=80',
        true
      ),
      (
        p_9pm,
        '9PM EDP',
        'Afnan',
        'Dulce, seductor y nocturno. Ideal para salidas y climas frescos.',
        'Manzana, Canela, Lavanda silvestre, Flor de azahar, Vainilla, Ámbar',
        'Decant',
        'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=800&q=80',
        true
      ),
      (
        p_yara,
        'Yara Rosa',
        'Lattafa',
        'Cremoso, tropical y atalcado. Fragancia femenina envolvente con aura de vainilla y orquídea.',
        'Orquídea, Heliotropo, Mandarina, Acorde gourmand, Frutas tropicales, Vainilla',
        'Mini Perfume',
        'https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=800&q=80',
        true
      ),
      (
        p_hawas,
        'Hawas for Him',
        'Rasasi',
        'Fresco acuático con un toque dulce especiado. Versátil para todo el año.',
        'Manzana, Bergamota, Limón, Canela, Notas acuáticas, Ámbar gris, Almizcle',
        'Perfume',
        'https://images.unsplash.com/photo-1587017539504-67cfbddac569?auto=format&fit=crop&w=800&q=80',
        true
      );

    -- Variantes para Khamrah
    INSERT INTO public.product_variants (product_id, label, price, weight_gr, stock, active) VALUES
      (p_khamrah, 'Decant 5ml', 5000, 40, 25, true),
      (p_khamrah, 'Decant 10ml', 10000, 60, 20, true),
      (p_khamrah, '100ml Sellado', 58000, 500, 8, true);

    -- Variantes para CDNIM
    INSERT INTO public.product_variants (product_id, label, price, weight_gr, stock, active) VALUES
      (p_cdnim, 'Decant 5ml', 5000, 40, 30, true),
      (p_cdnim, 'Decant 10ml', 10000, 60, 18, true),
      (p_cdnim, '105ml Sellado', 62000, 520, 6, true);

    -- Variantes para 9PM
    INSERT INTO public.product_variants (product_id, label, price, weight_gr, stock, active) VALUES
      (p_9pm, 'Decant 5ml', 5000, 40, 20, true),
      (p_9pm, 'Decant 10ml', 10000, 60, 15, true);

    -- Variantes para Yara
    INSERT INTO public.product_variants (product_id, label, price, weight_gr, stock, active) VALUES
      (p_yara, 'Mini 25ml', 22000, 150, 12, true),
      (p_yara, 'Decant 5ml', 5000, 40, 20, true),
      (p_yara, 'Decant 10ml', 10000, 60, 15, true);

    -- Variantes para Hawas
    INSERT INTO public.product_variants (product_id, label, price, weight_gr, stock, active) VALUES
      (p_hawas, 'Decant 5ml', 5000, 40, 20, true),
      (p_hawas, 'Decant 10ml', 10000, 60, 14, true),
      (p_hawas, '100ml Sellado', 69000, 500, 5, true);
  END IF;
END $$;

