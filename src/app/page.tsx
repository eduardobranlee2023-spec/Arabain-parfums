import React from 'react';
import { createServiceClient } from '@/lib/supabase/server';
import { StorefrontClient } from '@/components/StorefrontClient';
import type { Product } from '@/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

export default async function HomePage() {
  const supabase = createServiceClient();

  const [{ data: products }, { data: settings }] = await Promise.all([
    supabase
      .from('products')
      .select('*, product_variants(*)')
      .eq('active', true)
      .order('created_at', { ascending: false }),
    supabase.from('store_settings').select('store_name').eq('id', 1).single(),
  ]);

  return (
    <StorefrontClient
      products={(products as Product[]) || []}
      storeName={settings?.store_name || 'Arabian Perfumes ARG'}
    />
  );
}

