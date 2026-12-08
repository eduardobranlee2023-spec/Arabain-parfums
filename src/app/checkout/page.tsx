import React from 'react';
import { createServiceClient } from '@/lib/supabase/server';
import { CheckoutClient } from '@/components/CheckoutClient';
import type { StoreSettings } from '@/types';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage() {
  const supabase = createServiceClient();
  const { data: settings } = await supabase
    .from('store_settings')
    .select('*')
    .eq('id', 1)
    .single();

  const fallbackSettings: StoreSettings = {
    id: 1,
    store_name: 'Al-Qasr Parfums',
    alias_mp: 'ALQASR.PARFUMS.MP',
    cbu_cvu: '0000003100012345678901',
    account_holder: 'Al-Qasr Parfums',
    origin_postal_code: '1842',
    shipping_buffer_percent: 0,
    fallback_branch_price: 11500,
    fallback_home_price: 14800,
  };

  return <CheckoutClient settings={(settings as StoreSettings) || fallbackSettings} />;
}

