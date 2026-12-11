'use client';

import { useEffect, useMemo } from 'react';
import {
  MapContainer,
  Marker,
  TileLayer,
  Tooltip,
  ZoomControl,
  useMap,
} from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { divIcon } from 'leaflet';
import type { LatLngBoundsExpression } from 'leaflet';
import type { ShippingZone } from '@/types';
import { formatARS } from '@/lib/format';
import { getShippingZoneLabel } from '@/lib/shipping-zones';

interface ShippingZonesMapProps {
  zones: ShippingZone[];
  selectedZoneId: string;
  onSelectZone: (zoneId: string) => void;
}

function MapFocus({ zone }: { zone?: ShippingZone }) {
  const map = useMap();

  useEffect(() => {
    if (typeof zone?.latitude === 'number' && typeof zone.longitude === 'number') {
      map.flyTo([zone.latitude, zone.longitude], Math.max(map.getZoom(), 12), {
        duration: 0.6,
      });
    }
  }, [map, zone?.latitude, zone?.longitude]);

  return null;
}

export function ShippingZonesMap({
  zones,
  selectedZoneId,
  onSelectZone,
}: ShippingZonesMapProps) {
  const mappedZones = zones.filter(
    (zone) =>
      typeof zone.latitude === 'number' &&
      Number.isFinite(zone.latitude) &&
      typeof zone.longitude === 'number' &&
      Number.isFinite(zone.longitude)
  );
  const selectedZone = mappedZones.find((zone) => zone.id === selectedZoneId);
  const bounds = useMemo<LatLngBoundsExpression>(
    () =>
      mappedZones.length
        ? mappedZones.map((zone) => [zone.latitude!, zone.longitude!] as [number, number])
        : [
            [-34.95, -58.85],
            [-34.35, -58.15],
          ],
    [mappedZones]
  );

  return (
    <div className="shipping-map overflow-hidden rounded-xl border border-white/10">
      <MapContainer
        bounds={bounds}
        boundsOptions={{ padding: [24, 24] }}
        scrollWheelZoom={false}
        zoomControl={false}
        className="h-[340px] w-full sm:h-[430px]"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ZoomControl position="topright" />
        <MapFocus zone={selectedZone} />
        <MarkerClusterGroup
          chunkedLoading
          showCoverageOnHover={false}
          maxClusterRadius={40}
        >
          {mappedZones.map((zone) => {
            const isSelected = zone.id === selectedZoneId;
            return (
              <Marker
                key={zone.id}
                position={[zone.latitude!, zone.longitude!]}
                icon={divIcon({
                  className: `shipping-map-pin${isSelected ? ' is-selected' : ''}`,
                  html: '<span></span>',
                  iconSize: [20, 20],
                  iconAnchor: [10, 10],
                })}
                eventHandlers={{ click: () => onSelectZone(zone.id) }}
              >
                <Tooltip direction="top" offset={[0, -8]}>
                  <span className="font-semibold">{getShippingZoneLabel(zone)}</span>
                  <br />
                  {typeof zone.price === 'number' ? formatARS(zone.price) : 'Tarifa a configurar'}
                </Tooltip>
              </Marker>
            );
          })}
        </MarkerClusterGroup>
      </MapContainer>
    </div>
  );
}
