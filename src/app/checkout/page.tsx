import React from 'react';
import { createServiceClient } from '@/lib/supabase/server';
import { CheckoutClient } from '@/components/CheckoutClient';
import type { StoreSettings } from '@/types';
import { DEFAULT_SHIPPING_ZONES } from '@/lib/shipping-zones';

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
    shipping_zones: DEFAULT_SHIPPING_ZONES,
  };

  const checkoutSettings = (settings as StoreSettings) || fallbackSettings;
  checkoutSettings.shipping_zones =
    checkoutSettings.shipping_zones?.length ? checkoutSettings.shipping_zones : DEFAULT_SHIPPING_ZONES;

  return <CheckoutClient settings={checkoutSettings} />;
}

