import { randomUUID } from 'node:crypto';
import type { ShippingZone, StoreSettings } from '@/types';
import { getShippingZoneLabel, mergeShippingZones } from '@/lib/shipping-zones';
import { createServiceClient } from './server';
import { createTridenteServiceClient } from './tridente';

type SharedSettings = Pick<
  StoreSettings,
  'alias_mp' | 'cbu_cvu' | 'account_holder' | 'shipping_zones'
>;

function throwOnDatabaseError(
  operation: string,
  error: { code?: string } | null,
): void {
  if (!error) return;
  console.error(`${operation} failed (Supabase ${error.code || 'unknown error'}).`);
  throw new Error(`No se pudo sincronizar la configuración compartida con Tridente (${error.code || 'error'}).`);
}

export async function syncTridenteSharedSettings(sourceSettings?: SharedSettings): Promise<void> {
  const tridente = createTridenteServiceClient();
  if (!tridente) {
    throw new Error('Falta configurar la conexión privada con la base de Tridente.');
  }

  let settings = sourceSettings;
  if (!settings) {
    const result = await createServiceClient()
      .from('store_settings')
      .select('alias_mp,cbu_cvu,account_holder,shipping_zones')
      .eq('id', 1)
      .single();
    throwOnDatabaseError('Reading Arabian shared settings', result.error);
    if (!result.data) {
      throw new Error('No se encontró la configuración principal de Arabian Parfums.');
    }
    settings = result.data;
  }

  if (!Array.isArray(settings.shipping_zones)) {
    throw new Error('La configuración de zonas de Arabian Parfums no es válida.');
  }

  const shippingZones = mergeShippingZones(settings.shipping_zones);
  const tridenteZones = shippingZones.map((zone: ShippingZone) => ({
    name: getShippingZoneLabel(zone),
    locality: zone.name,
    municipality: zone.municipality,
    latitude: zone.latitude,
    longitude: zone.longitude,
    enabled: true,
  }));
  const zoneNames = new Set<string>();
  for (const zone of tridenteZones) {
    if (!zone.name || zoneNames.has(zone.name)) {
      throw new Error('Hay zonas repetidas o inválidas en Arabian Parfums.');
    }
    zoneNames.add(zone.name);
  }

  let upsertedZones = tridenteZones.length
    ? await tridente
        .from('shipping_zones')
        .upsert(tridenteZones, { onConflict: 'name' })
        .select('id,name')
    : { data: [], error: null };
  if (upsertedZones.error?.code === 'PGRST204') {
    upsertedZones = tridenteZones.length
      ? await tridente
          .from('shipping_zones')
          .upsert(tridenteZones.map(({ name, enabled }) => ({ name, enabled })), { onConflict: 'name' })
          .select('id,name')
      : { data: [], error: null };
  }
  throwOnDatabaseError('Writing Tridente shipping zones', upsertedZones.error);
  const zoneIds = new Map((upsertedZones.data || []).map((zone) => [zone.name, zone.id]));

  const { data: existingZones, error: existingZonesError } = await tridente
    .from('shipping_zones')
    .select('id,name');
  throwOnDatabaseError('Reading Tridente shipping zones', existingZonesError);
  const staleZoneIds = (existingZones || [])
    .filter((zone) => !zoneNames.has(zone.name))
    .map((zone) => zone.id);
  if (staleZoneIds.length) {
    const { error } = await tridente
      .from('shipping_zones')
      .update({ enabled: false })
      .in('id', staleZoneIds);
    throwOnDatabaseError('Disabling old Tridente shipping zones', error);
  }

  const { data: existingOptions, error: existingOptionsError } = await tridente
    .from('shipping_options')
    .select('id,method,zone_id');
  throwOnDatabaseError('Reading Tridente shipping options', existingOptionsError);

  const desiredOptions: {
    id: string;
    label: string;
    method: 'pilot' | 'pickup';
    zone_id: string | null;
    price: number;
    instructions: string;
    enabled: boolean;
  }[] = [];
  for (const zone of shippingZones) {
    if (zone.price === null || zone.price === undefined) continue;
    if (!Number.isSafeInteger(zone.price) || zone.price < 0) {
      throw new Error(`La tarifa de piloto de ${zone.name} debe ser un monto entero no negativo.`);
    }
    const label = getShippingZoneLabel(zone);
    const zoneId = zoneIds.get(label);
    if (!zoneId) {
      throw new Error(`No se pudo sincronizar la zona ${label} con Tridente.`);
    }
    const existing = (existingOptions || []).find(
      (option) => option.method === 'pilot' && option.zone_id === zoneId,
    );
    desiredOptions.push({
      id: existing?.id || randomUUID(),
      label: `Envío por piloto · ${label}`,
      method: 'pilot',
      zone_id: zoneId,
      price: zone.price,
      instructions: '',
      enabled: true,
    });
  }

  const existingPickup = (existingOptions || []).find(
    (option) => option.method === 'pickup' && option.zone_id === null,
  );
  desiredOptions.push({
    id: existingPickup?.id || randomUUID(),
    label: 'Retiro en el local · Monte Grande',
    method: 'pickup',
    zone_id: null,
    price: 0,
    instructions: 'Retiro en el local de Monte Grande.',
    enabled: true,
  });

  const { error: optionsError } = await tridente
    .from('shipping_options')
    .upsert(desiredOptions, { onConflict: 'id' });
  throwOnDatabaseError('Writing Tridente shared delivery options', optionsError);

  const desiredOptionIds = new Set(desiredOptions.map((option) => option.id));
  const staleOptionIds = (existingOptions || [])
    .filter((option) => !desiredOptionIds.has(option.id))
    .map((option) => option.id);
  if (staleOptionIds.length) {
    const { error } = await tridente
      .from('shipping_options')
      .update({ enabled: false })
      .in('id', staleOptionIds);
    throwOnDatabaseError('Disabling old Tridente delivery options', error);
  }

  const alias = settings.alias_mp.trim();
  const accountHolder = settings.account_holder.trim();
  const cbu = settings.cbu_cvu.trim();
  const instructions = [
    alias ? `Alias: ${alias}` : '',
    accountHolder ? `Titular: ${accountHolder}` : '',
    cbu ? `CBU/CVU: ${cbu}` : '',
  ].filter(Boolean).join(' · ');
  const paymentMethods = instructions
    ? [{
        id: 'bank_transfer',
        label: 'Transferencia bancaria',
        instructions,
        alias_mp: alias || null,
        cbu_cvu: cbu || null,
        account_holder: accountHolder || null,
        active: true,
      }]
    : [];

  const { data: existingSettings, error: existingSettingsError } = await tridente
    .from('store_settings')
    .select('support_contact')
    .eq('id', 1)
    .maybeSingle();
  throwOnDatabaseError('Reading Tridente store settings', existingSettingsError);

  const { error: settingsError } = await tridente
    .from('store_settings')
    .upsert({
      id: 1,
      store_name: 'Tridente Shop',
      support_contact: existingSettings?.support_contact || null,
      payment_methods: paymentMethods,
    }, { onConflict: 'id' });
  throwOnDatabaseError('Writing Tridente shared payment settings', settingsError);
}
