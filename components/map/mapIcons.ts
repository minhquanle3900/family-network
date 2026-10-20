import L from 'leaflet';

/** Glyphs drawn in white inside the pin (24×24 viewBox). */
const GLYPHS = {
  grave: '<path d="M8 20V11a4 4 0 0 1 8 0v9z" fill="#fff"/><path d="M12 12.5v4M10.3 14h3.4" stroke="#475569" stroke-width="1.4" stroke-linecap="round"/>',
  cemetery: '<path d="M4.5 20v-7a3 3 0 0 1 6 0v7zM13.5 20v-7a3 3 0 0 1 6 0v7z" fill="#fff"/>',
  worship: '<path d="M3 10.5 12 5l9 5.5" stroke="#fff" stroke-width="2" fill="none" stroke-linejoin="round"/><path d="M6 10.5V19h12v-8.5" fill="#fff"/><path d="M10.5 19v-4h3v4" fill="#b91c1c"/>',
  me: '<circle cx="12" cy="12" r="4" fill="#fff"/>',
  home: '<path d="M4 11.5 12 5l8 6.5" stroke="#fff" stroke-width="2" fill="none" stroke-linejoin="round"/><path d="M6.5 11v8h11v-8" fill="#fff"/><path d="M10.5 19v-4.5h3V19" fill="#059669"/>',
} as const;

export type MarkerKind = keyof typeof GLYPHS;

export const MARKER_COLORS: Record<MarkerKind, string> = {
  grave: '#475569',
  cemetery: '#b45309',
  worship: '#b91c1c',
  me: '#2563eb',
  home: '#059669',
};

/**
 * Inline-SVG pin, so no image assets are needed (Leaflet's default PNG icons break under bundlers).
 * `approximate` draws a hollow, dashed pin for a grave placed at its cemetery's position.
 */
export const markerIcon = (kind: MarkerKind, options: { approximate?: boolean; highlighted?: boolean } = {}) => {
  const color = MARKER_COLORS[kind];
  const size = options.highlighted ? 42 : 34;
  const fill = options.approximate ? '#ffffff' : color;
  const glyph = options.approximate ? GLYPHS[kind].replaceAll('#fff', color) : GLYPHS[kind];
  const html = `
    <svg width="${size}" height="${size * 1.25}" viewBox="0 0 32 40" aria-hidden="true" style="filter: drop-shadow(0 1px 2px rgba(0,0,0,.35))">
      <path d="M16 39C16 39 3 24.5 3 15a13 13 0 1 1 26 0c0 9.5-13 24-13 24z" fill="${fill}" stroke="${color}" stroke-width="2"
        ${options.approximate ? 'stroke-dasharray="4 3"' : ''}/>
      <svg x="4" y="3" width="24" height="24" viewBox="0 0 24 24">${glyph}</svg>
    </svg>`;
  return L.divIcon({
    html,
    className: 'family-map-marker',
    iconSize: [size, size * 1.25],
    iconAnchor: [size / 2, size * 1.25],
    popupAnchor: [0, -size * 1.1],
  });
};

export interface TileProvider {
  url: string;
  attribution: string;
  maxZoom: number;
}

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const esri = (service: string, attribution: string): TileProvider =>
  ({ url: `${ESRI}${service}/MapServer/tile/{z}/{y}/{x}`, attribution, maxZoom: 19 });

const IMAGERY = esri('World_Imagery', 'Ảnh &copy; Esri, Maxar, Earthstar Geographics');
const ROADS = esri('Reference/World_Transportation', 'Đường &copy; Esri');
const PLACE_NAMES = esri('Reference/World_Boundaries_and_Places', 'Địa danh &copy; Esri');
const STREETS = esri('World_Street_Map', 'Bản đồ &copy; Esri');
const TOPO = esri('World_Topo_Map', 'Bản đồ &copy; Esri');

export type BaseMapKey = 'hybrid' | 'satellite' | 'street';

/**
 * Base maps. Each one stacks tile layers (bottom first); each layer lists fallback providers
 * tried in order when its tiles keep failing to load.
 *
 * Only Esri layers are used: checked over Biển Đông (zoom 5) and Hoàng Sa / Trường Sa (zoom 7)
 * they draw no "nine-dash line" and no claimed sea boundaries. OpenStreetMap's standard tiles
 * were dropped because they outline territorial waters around Hoàng Sa and Trường Sa.
 */
export const BASE_MAPS: Record<BaseMapKey, { name: string; layers: TileProvider[][] }> = {
  hybrid: { name: 'Vệ tinh + đường phố', layers: [[IMAGERY], [ROADS], [PLACE_NAMES]] },
  satellite: { name: 'Ảnh vệ tinh', layers: [[IMAGERY]] },
  street: { name: 'Bản đồ đường phố', layers: [[STREETS, TOPO]] },
};

export const DEFAULT_BASE_MAP: BaseMapKey = 'hybrid';

/** Vietnam including Hoàng Sa and Trường Sa; the map cannot be panned beyond this. */
export const VIETNAM_BOUNDS: [[number, number], [number, number]] = [[4.0, 100.0], [24.5, 118.5]];
/** Mainland Vietnam plus both archipelagos, used for the initial view when nothing is mapped. */
export const VIETNAM_VIEW: [[number, number], [number, number]] = [[8.2, 102.1], [23.4, 117.8]];
export const MIN_MAP_ZOOM = 5;

/** Labels for Vietnam's islands and sea, drawn by the app on top of any base map. */
export const SOVEREIGNTY_LABELS: { text: string; position: [number, number]; size: 'lg' | 'md' }[] = [
  { text: 'Quần đảo Hoàng Sa (Việt Nam)', position: [16.5, 112.0], size: 'md' },
  { text: 'Quần đảo Trường Sa (Việt Nam)', position: [9.6, 114.4], size: 'md' },
  { text: 'Biển Đông', position: [13.3, 113.2], size: 'lg' },
];

/** Beyond the tiles' native zoom (19), tiles are upscaled; graves can be just a few metres apart. */
export const MAX_MAP_ZOOM = 21;
