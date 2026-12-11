import type { ShippingZone } from '@/types';
import officialLocalities from './amba-localities.json';

const legacyZoneCoordinates: Record<string, { latitude: number; longitude: number }> = {
  caba: { latitude: -34.6095579, longitude: -58.3887904 },
  avellaneda: { latitude: -34.6648394, longitude: -58.3628061 },
  lanus: { latitude: -34.7073871, longitude: -58.3905998 },
  'lomas-de-zamora': { latitude: -34.7572582, longitude: -58.4026638 },
  banfield: { latitude: -34.7437455, longitude: -58.3960811 },
  temperley: { latitude: -34.7758816, longitude: -58.3971199 },
  adrogue: { latitude: -34.7973853, longitude: -58.3885508 },
  burzaco: { latitude: -34.8258956, longitude: -58.3950536 },
  berazategui: { latitude: -34.7632677, longitude: -58.2116604 },
  quilmes: { latitude: -34.7257054, longitude: -58.2630762 },
  bernal: { latitude: -34.7175436, longitude: -58.3001472 },
  'florencio-varela': { latitude: -34.8044384, longitude: -58.2783224 },
  'almirante-brown': { latitude: -34.7973853, longitude: -58.3885508 },
  'esteban-echeverria': { latitude: -34.8192731, longitude: -58.4664257 },
  'monte-grande': { latitude: -34.8192731, longitude: -58.4664257 },
  ezeiza: { latitude: -34.849086, longitude: -58.5228031 },
  'la-matanza': { latitude: -34.6774186, longitude: -58.5607837 },
  moron: { latitude: -34.6510527, longitude: -58.6217416 },
  ituzaingo: { latitude: -34.6583293, longitude: -58.6671441 },
  hurlingham: { latitude: -34.5933423, longitude: -58.6378405 },
  merlo: { latitude: -34.6604988, longitude: -58.7321695 },
  moreno: { latitude: -34.6396556, longitude: -58.7898326 },
  'san-miguel': { latitude: -34.543006, longitude: -58.711966 },
  'jose-c-paz': { latitude: -34.511906, longitude: -58.7776777 },
  'malvinas-argentinas': { latitude: -34.5106413, longitude: -58.699072 },
  tigre: { latitude: -34.4235341, longitude: -58.5817628 },
  'san-fernando': { latitude: -34.4471919, longitude: -58.5701505 },
  'san-isidro': { latitude: -34.4739792, longitude: -58.5264866 },
  'vicente-lopez': { latitude: -34.525763, longitude: -58.4748977 },
  'general-san-martin': { latitude: -34.5771577, longitude: -58.5377237 },
  'tres-de-febrero': { latitude: -34.607366, longitude: -58.5661311 },
  'quilmes-oeste': { latitude: -34.7461418, longitude: -58.287826 },
  wilde: { latitude: -34.6984264, longitude: -58.314592 },
  sarandi: { latitude: -34.680758, longitude: -58.3463289 },
  gerli: { latitude: -34.685666, longitude: -58.3826877 },
  'remedios-de-escalada': { latitude: -34.7275895, longitude: -58.3953738 },
  llavallol: { latitude: -34.7965742, longitude: -58.4301778 },
  'rafael-calzada': { latitude: -34.7916002, longitude: -58.3507175 },
  claypole: { latitude: -34.8042867, longitude: -58.3440907 },
  glew: { latitude: -34.888445, longitude: -58.3845646 },
  longchamps: { latitude: -34.85803, longitude: -58.3881462 },
  'tristan-suarez': { latitude: -34.8894215, longitude: -58.5678483 },
  'ciudad-evita': { latitude: -34.7176772, longitude: -58.5295556 },
  'ramos-mejia': { latitude: -34.6481661, longitude: -58.5622869 },
  'san-justo': { latitude: -34.6774186, longitude: -58.5607837 },
  castelar: { latitude: -34.6555638, longitude: -58.6425128 },
  'villa-ballester': { latitude: -34.5509077, longitude: -58.5559691 },
  olivos: { latitude: -34.5110708, longitude: -58.4901197 },
  'don-torcuato': { latitude: -34.4886587, longitude: -58.6266492 },
  'general-pacheco': { latitude: -34.4537215, longitude: -58.6351056 },
};

export const DEFAULT_SHIPPING_ZONES: ShippingZone[] = officialLocalities;

export function mergeShippingZones(savedZones: ShippingZone[] = []): ShippingZone[] {
  const savedById = new Map(savedZones.map((zone) => [zone.id, zone]));
  const defaultIds = new Set(DEFAULT_SHIPPING_ZONES.map((zone) => zone.id));
  const officialZones = DEFAULT_SHIPPING_ZONES.map((zone) => {
    const savedZone = savedById.get(zone.id);
    return {
      ...zone,
      price: savedZone?.price ?? zone.price,
    };
  });
  const legacyZones = withDefaultShippingZoneCoordinates(
    savedZones.filter((zone) => !defaultIds.has(zone.id))
  );

  return [...officialZones, ...legacyZones];
}

export function withDefaultShippingZoneCoordinates(zones: ShippingZone[]): ShippingZone[] {
  const defaultZones = new Map(DEFAULT_SHIPPING_ZONES.map((zone) => [zone.id, zone]));
  return zones.map((zone) => {
    const defaultZone = defaultZones.get(zone.id);
    const coordinates = legacyZoneCoordinates[zone.id];
    return {
      ...zone,
      latitude: zone.latitude ?? defaultZone?.latitude ?? coordinates?.latitude ?? null,
      longitude: zone.longitude ?? defaultZone?.longitude ?? coordinates?.longitude ?? null,
    };
  });
}

export function getShippingZoneLabel(zone: ShippingZone): string {
  if (!zone.municipality || zone.municipality === 'CABA') return zone.name;
  return `${zone.name} · ${zone.municipality}`;
}

export function filterShippingZones(zones: ShippingZone[], query: string): ShippingZone[] {
  const normalize = (value: string) =>
    value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
  const search = normalize(query.trim());
  if (!search) return zones;

  return zones.filter((zone) =>
    normalize(`${zone.name} ${zone.municipality || ''}`).includes(search)
  );
}
