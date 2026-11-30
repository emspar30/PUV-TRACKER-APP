import { useRef, type Dispatch, type SetStateAction } from 'react';
import type { ViewStateChangeEvent } from '@maplibre/maplibre-react-native';

import { TILESET } from '@/data/map/tileset';
import { MAP_MIN_ZOOM, MAP_OVERZOOM_LEVELS } from '@/shared/config';
import type { LatLon } from '@/shared/geo/haversine';

import type { MapFocus } from './OfflineMap';

// A camera report within this many zoom levels of where the buttons sent it has arrived
const ZOOM_SETTLED = 0.01;

// CA1.1 (owner, 2026-11-26, Check-in tab): + and - zoom one step about the middle of the map. Taps
// in quick succession add up from where the last tap sent the camera, not from where it is mid-move.
export function useMapZoom(setFocus: Dispatch<SetStateAction<MapFocus | null>>) {
  const view = useRef<{ center: LatLon; zoom: number } | null>(null);
  const aim = useRef<{ center: LatLon; zoom: number } | null>(null);

  const zoomBy = (levels: number) => {
    const from = aim.current ?? view.current;
    if (!from) return;
    const zoom = Math.min(Math.max(from.zoom + levels, MAP_MIN_ZOOM), TILESET.maxZoom + MAP_OVERZOOM_LEVELS);
    aim.current = { center: from.center, zoom };
    setFocus((current) => ({ key: (current?.key ?? 0) + 1, kind: 'center', center: from.center, zoom }));
  };

  const onViewChange = (event: ViewStateChangeEvent) => {
    view.current = { center: { lon: event.center[0], lat: event.center[1] }, zoom: event.zoom };
    if (aim.current && Math.abs(event.zoom - aim.current.zoom) < ZOOM_SETTLED) aim.current = null;
  };

  // Moving the map by hand drops the buttons' last target
  const onUserMove = () => {
    aim.current = null;
  };

  return { zoomBy, onViewChange, onUserMove };
}
