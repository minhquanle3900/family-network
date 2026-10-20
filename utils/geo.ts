import { LatLng, Person, Place, Places } from '../types';

export const isValidLatLng = (value: unknown): value is LatLng => {
  const v = value as LatLng | undefined;
  return !!v && Number.isFinite(v.lat) && Number.isFinite(v.lng) && Math.abs(v.lat) <= 90 && Math.abs(v.lng) <= 180;
};

const dmsToDecimal = (deg: string, min = '0', sec = '0', hemi = ''): number => {
  const value = Number(deg) + Number(min) / 60 + Number(sec) / 3600;
  return /[SW]/i.test(hemi) ? -value : value;
};

/**
 * Reads coordinates from what people usually paste:
 * "21.0285, 105.8542", Google Maps links (…/@21.02,105.85,17z, ?q=21.02,105.85, ?ll=…),
 * and degrees-minutes-seconds such as 21°01'42.6"N 105°51'15.1"E.
 */
export const parseCoordinates = (input: string): LatLng | null => {
  const text = input.trim();
  if (!text) return null;

  const fromPair = (lat: string, lng: string) => {
    const point = { lat: Number(lat), lng: Number(lng) };
    return isValidLatLng(point) ? point : null;
  };

  const urlPatterns = [
    /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/, // google.com/maps/@lat,lng,zoom
    /[?&](?:q|query|ll|destination|center)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/, // place links carry !3dLAT!4dLNG
  ];
  for (const pattern of urlPatterns) {
    const match = text.match(pattern);
    if (match) return fromPair(match[1], match[2]);
  }

  const dms = text.match(/(\d+(?:\.\d+)?)°\s*(?:(\d+(?:\.\d+)?)['′]\s*)?(?:(\d+(?:\.\d+)?)["″]\s*)?([NS])[\s,]+(\d+(?:\.\d+)?)°\s*(?:(\d+(?:\.\d+)?)['′]\s*)?(?:(\d+(?:\.\d+)?)["″]\s*)?([EW])/i);
  if (dms) {
    const point = { lat: dmsToDecimal(dms[1], dms[2], dms[3], dms[4]), lng: dmsToDecimal(dms[5], dms[6], dms[7], dms[8]) };
    return isValidLatLng(point) ? point : null;
  }

  const pair = text.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
  return pair ? fromPair(pair[1], pair[2]) : null;
};

export const formatLatLng = (point: LatLng): string => `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`;

/** Opens turn-by-turn directions in Google Maps (works on phones and desktop). */
export const directionsUrl = (point: LatLng): string =>
  `https://www.google.com/maps/dir/?api=1&destination=${point.lat},${point.lng}`;

export const viewOnMapUrl = (point: LatLng): string =>
  `https://www.google.com/maps/search/?api=1&query=${point.lat},${point.lng}`;

export interface ResolvedLocation {
  location: LatLng;
  /** True when only the cemetery's position is known, not the grave's own. */
  approximate: boolean;
  place?: Place;
}

/** Grave position: the grave's own coordinates, else its cemetery's. */
export const resolveGraveLocation = (person: Person, places: Places): ResolvedLocation | null => {
  const place = person.burial?.placeId ? places[person.burial.placeId] : undefined;
  if (isValidLatLng(person.burial?.location)) return { location: person.burial!.location!, approximate: false, place };
  if (place && isValidLatLng(place.location)) return { location: place.location, approximate: true, place };
  return null;
};

/** Google Maps allows up to 9 waypoints plus the destination in a directions link. */
export const MAX_ROUTE_STOPS = 10;

/** Directions through several stops in order, starting from the user's current position. */
export const multiStopDirectionsUrl = (stops: LatLng[]): string => {
  const [destination, ...rest] = [...stops.slice(0, MAX_ROUTE_STOPS)].reverse();
  const waypoints = rest.reverse().map((p) => `${p.lat},${p.lng}`).join('|');
  return `https://www.google.com/maps/dir/?api=1&destination=${destination.lat},${destination.lng}${waypoints ? `&waypoints=${encodeURIComponent(waypoints)}` : ''}&travelmode=driving`;
};

const distance = (a: LatLng, b: LatLng) => {
  // Equirectangular approximation: plenty for ordering stops a few km apart.
  const x = (b.lng - a.lng) * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  return Math.hypot(x, b.lat - a.lat);
};

/** Greedy nearest-neighbour order of `items`, starting nearest to `start` (or from the first item). */
export const orderByNearest = <T>(items: T[], locate: (item: T) => LatLng, start?: LatLng): T[] => {
  const remaining = [...items];
  const ordered: T[] = [];
  let current = start ?? (remaining[0] ? locate(remaining[0]) : undefined);
  while (remaining.length > 0 && current) {
    let best = 0;
    remaining.forEach((item, i) => { if (distance(current!, locate(item)) < distance(current!, locate(remaining[best]))) best = i; });
    const [next] = remaining.splice(best, 1);
    ordered.push(next);
    current = locate(next);
  }
  return ordered;
};
