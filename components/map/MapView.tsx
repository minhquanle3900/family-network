import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Popup, Tooltip, LayersControl, Polyline, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { HomeAddress, LatLng, Person, Place, PlaceKind, Places } from '../../types';
import {
  directionsUrl, formatLatLng, isValidLatLng, MAX_ROUTE_STOPS, multiStopDirectionsUrl, orderByNearest, resolveGraveLocation, ResolvedLocation, viewOnMapUrl,
} from '../../utils/geo';
import { formatPhone, telUrl, zaloPhoneUrl } from '../../utils/contact';
import { deathAnniversaryLabel, formatLunarDate } from '../../utils/lunarCalendar';
import { dateYear, deathLunarOf, isRecordedDeceased, lifeYears, nextGioOf } from '../../utils/dates';
import {
  BASE_MAPS, BaseMapKey, DEFAULT_BASE_MAP, MARKER_COLORS, MAX_MAP_ZOOM, MIN_MAP_ZOOM, markerIcon, VIETNAM_BOUNDS, VIETNAM_VIEW,
} from './mapIcons';
import { BaseMapLayers, SovereigntyLabels } from './VietnamMapLayers';
import PlaceFormModal, { PLACE_KIND_LABELS } from './PlaceFormModal';
import { useDialogs } from '../ui/DialogProvider';

interface MapViewProps {
  peopleList: Person[];
  places: Places;
  placeList: Place[];
  getPerson: (id: string | undefined) => Person | undefined;
  onViewPerson: (person: Person) => void;
  onEditPerson: (person: Person) => void;
  onAddPlace: (data: Omit<Place, 'id'>) => string;
  onUpdatePlace: (id: string, data: Partial<Place>) => void;
  onDeletePlace: (id: string) => void;
  /** Person to fly to when the view opens (from "Xem trên bản đồ"). */
  focusPersonId?: string | null;
  /** Person whose grave should be marked by clicking the map as soon as the view opens. */
  markPersonId?: string | null;
  /** Sets the exact grave coordinates of a person (undefined clears them). */
  onSetGraveLocation: (personId: string, location: LatLng | undefined) => void;
  /** Adds sample graves/places; returns how many graves were placed. */
  onLoadSampleBurials: () => { gravesAdded: number; placesAdded: number; homesAdded: number };
}

interface GraveEntry {
  person: Person;
  resolved: ResolvedLocation | null;
}

type Tab = 'graves' | 'homes' | 'places' | 'missing';

interface HomeEntry {
  person: Person;
  home: HomeAddress;
  /** Marker / route key: 'h:<personId>:<homeId>'. */
  key: string;
}

interface RouteStop {
  key: string;
  name: string;
  location: LatLng;
}

const normalize = (s?: string) => (s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const years = (p: Person) => lifeYears(p) || '? – ?';
const toTuple = (p: LatLng): [number, number] => [p.lat, p.lng];

/** Fits the map to all markers once, on first render. */
const FitOnce: React.FC<{ points: LatLng[]; skip: boolean }> = ({ points, skip }) => {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || skip || points.length === 0) return;
    done.current = true;
    if (points.length === 1) map.setView(toTuple(points[0]), 17);
    else map.fitBounds(L.latLngBounds(points.map(toTuple)), { padding: [40, 40], maxZoom: 18 });
  }, [map, points, skip]);
  return null;
};

/** Re-fits the map to every marker each time `request` increases (after loading samples, "Xem tất cả"). */
const FitOnRequest: React.FC<{ points: LatLng[]; request: number }> = ({ points, request }) => {
  const map = useMap();
  useEffect(() => {
    if (request === 0 || points.length === 0) return;
    if (points.length === 1) map.flyTo(toTuple(points[0]), 18);
    else map.flyToBounds(L.latLngBounds(points.map(toTuple)), { padding: [40, 40], maxZoom: 19 });
    // Only on a new request, not whenever markers change.
  }, [map, request]);
  return null;
};

/** Bumps a counter after every pan/zoom so on-screen label placement can be recomputed. */
const ViewWatcher: React.FC<{ onChange: () => void }> = ({ onChange }) => {
  useMapEvents({ moveend: onChange, zoomend: onChange });
  useEffect(() => { onChange(); }, [onChange]);
  return null;
};

/** Window for the "giỗ sắp tới" filter. */
const GIO_SOON_DAYS = 90;

/** Approximate on-screen size of a grave name label, used to avoid overlapping labels. */
const LABEL_BOX = { width: 130, height: 22 };
type LabelSide = 'right' | 'left' | 'top' | 'bottom';
interface Box { left: number; right: number; top: number; bottom: number }
/** Sides tried in order for each grave's label. */
const LABEL_SIDES: LabelSide[] = ['right', 'left', 'top', 'bottom'];
/** Tooltip offsets per side, relative to the pin's tip (the pin is ~40px tall). */
const LABEL_OFFSETS: Record<LabelSide, [number, number]> = { right: [10, -22], left: [-10, -22], top: [0, -40], bottom: [0, 4] };
/** Screen box a label occupies on a given side of the grave at pixel (x, y). */
const labelBox = (side: LabelSide, x: number, y: number): Box => {
  const { width: w, height: h } = LABEL_BOX;
  switch (side) {
    case 'right': return { left: x + 10, right: x + 10 + w, top: y - 22 - h / 2, bottom: y - 22 + h / 2 };
    case 'left': return { left: x - 10 - w, right: x - 10, top: y - 22 - h / 2, bottom: y - 22 + h / 2 };
    case 'top': return { left: x - w / 2, right: x + w / 2, top: y - 40 - h, bottom: y - 40 };
    default: return { left: x - w / 2, right: x + w / 2, top: y + 4, bottom: y + 4 + h };
  }
};

/** While placing a grave, the next click on the map sets its position. */
const PlacementHandler: React.FC<{ active: boolean; onPick: (point: LatLng) => void }> = ({ active, onPick }) => {
  const map = useMapEvents({ click: (e) => { if (active) onPick({ lat: e.latlng.lat, lng: e.latlng.lng }); } });
  useEffect(() => {
    map.getContainer().style.cursor = active ? 'crosshair' : '';
  }, [map, active]);
  return null;
};

const getCurrentPosition = (): Promise<LatLng> =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Trình duyệt không hỗ trợ định vị.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => reject(new Error(err.code === err.PERMISSION_DENIED ? 'Bạn chưa cho phép truy cập vị trí.' : 'Không lấy được vị trí GPS hiện tại.')),
      { enableHighAccuracy: true, timeout: 20000 }
    );
  });

/** Copies text; falls back to a prompt where the Clipboard API is unavailable (plain-http LAN). */
const copyText = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    window.prompt('Sao chép nội dung sau:', text);
    return false;
  }
};

const DirectionsLink: React.FC<{ point: LatLng }> = ({ point }) => (
  <a href={directionsUrl(point)} target="_blank" rel="noopener noreferrer" className="inline-block bg-blue-600 text-white! px-2.5 py-1 rounded text-xs font-semibold hover:bg-blue-700">
    Chỉ đường
  </a>
);

const MapView: React.FC<MapViewProps> = ({
  peopleList, places, placeList, getPerson, onViewPerson, onEditPerson, onAddPlace, onUpdatePlace, onDeletePlace, focusPersonId,
  onSetGraveLocation, onLoadSampleBurials, markPersonId,
}) => {
  const [viewVersion, setViewVersion] = useState(0);
  const bumpView = useCallback(() => setViewVersion((v) => v + 1), []);
  /** Person whose grave is being placed by clicking the map. */
  const [placingId, setPlacingId] = useState<string | null>(null);
  /** Person whose grave marker is currently draggable. */
  const [movingId, setMovingId] = useState<string | null>(null);
  const [gpsBusyId, setGpsBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [fitRequest, setFitRequest] = useState(0);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);
  const [tab, setTab] = useState<Tab>('graves');
  const [query, setQuery] = useState('');
  const [branch, setBranch] = useState('all');
  const [layers, setLayers] = useState({ graves: true, homes: true, cemeteries: true, worship: true });
  /** Only graves whose giỗ falls in the next GIO_SOON_DAYS days. */
  const [gioSoon, setGioSoon] = useState(false);
  /** Stops picked for a visit (graves for tảo mộ, relatives' homes), in visiting order: 'g:<personId>' or 'h:<personId>:<homeId>'. */
  const [routeIds, setRouteIds] = useState<string[]>([]);
  const [placeModal, setPlaceModal] = useState<{ open: boolean; place: Place | null; kind?: PlaceKind }>({ open: false, place: null });
  const [myLocation, setMyLocation] = useState<LatLng | null>(null);
  const [locateError, setLocateError] = useState<string | null>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const { confirm, notify } = useDialogs();
  const markerRefs = useRef<Record<string, L.Marker | null>>({});

  const branches = useMemo(() => [...new Set(peopleList.map((p) => p.branch).filter(Boolean) as string[])].sort(), [peopleList]);

  // Everyone who has died or has burial details.
  const graves = useMemo<GraveEntry[]>(() =>
    peopleList
      .filter((p) => isRecordedDeceased(p) || p.burial)
      .map((person) => ({ person, resolved: resolveGraveLocation(person, places) }))
      .sort((a, b) => (a.person.deathDate ?? '').localeCompare(b.person.deathDate ?? '')),
  [peopleList, places]);

  // Next lunar death anniversary of everyone buried, for the "giỗ sắp tới" filter and badges.
  const upcomingGio = useMemo(() => {
    const soon = new Map<string, { date: Date; years: number | null; days: number }>();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    graves.forEach(({ person }) => {
      const gio = nextGioOf(person, today);
      if (!gio) return;
      const days = Math.round((gio.date.getTime() - today.getTime()) / 86400000);
      if (days <= GIO_SOON_DAYS) soon.set(person.id, { date: gio.date, years: gio.years, days });
    });
    return soon;
  }, [graves]);

  // Every home with a map position, for the "Nhà ở" layer and tab.
  const homes = useMemo<HomeEntry[]>(() =>
    peopleList.flatMap((person) => (person.homes ?? [])
      .filter((home) => isValidLatLng(home.location))
      .map((home) => ({ person, home, key: `h:${person.id}:${home.id}` }))),
  [peopleList]);

  const routeStops = routeIds.flatMap((key): RouteStop[] => {
    if (key.startsWith('g:')) {
      const g = graves.find((x) => x.person.id === key.slice(2));
      return g?.resolved ? [{ key, name: `Mộ ${g.person.name}`, location: g.resolved.location }] : [];
    }
    const h = homes.find((x) => x.key === key);
    return h ? [{ key, name: `Nhà ${h.person.name}`, location: h.home.location! }] : [];
  });
  const toggleRoute = (key: string) =>
    setRouteIds((ids) => (ids.includes(key) ? ids.filter((x) => x !== key) : [...ids, key]));
  /** Re-orders the stops so each one is the closest to the previous (from the user's position if known). */
  const optimiseRoute = () =>
    setRouteIds(orderByNearest(routeStops, (stop) => stop.location, myLocation ?? undefined).map((stop) => stop.key));

  const matches = (p: Person) =>
    (branch === 'all' || p.branch === branch) && (!query.trim() || normalize(p.name).includes(normalize(query)))
    && (!gioSoon || upcomingGio.has(p.id));
  const visibleGraves = graves.filter((g) => matches(g.person));
  const visibleHomes = homes.filter((h) => (branch === 'all' || h.person.branch === branch) && (!query.trim() || normalize(h.person.name).includes(normalize(query)) || normalize(h.home.address).includes(normalize(query))));
  const locatedGraves = visibleGraves.filter((g) => g.resolved);
  const missingGraves = visibleGraves.filter((g) => !g.resolved);

  const peopleByWorshipPlace = useMemo(() => {
    const map = new Map<string, Person[]>();
    peopleList.forEach((p) => {
      if (p.worship?.placeId) map.set(p.worship.placeId, [...(map.get(p.worship.placeId) ?? []), p]);
    });
    return map;
  }, [peopleList]);
  const gravesByPlace = useMemo(() => {
    const map = new Map<string, Person[]>();
    peopleList.forEach((p) => {
      if (p.burial?.placeId) map.set(p.burial.placeId, [...(map.get(p.burial.placeId) ?? []), p]);
    });
    return map;
  }, [peopleList]);

  const visiblePlaces = placeList.filter((p) =>
    (p.kind === PlaceKind.Cemetery ? layers.cemeteries : layers.worship) && (!query.trim() || normalize(p.name).includes(normalize(query))));

  const allPoints = useMemo(() => [
    ...graves.map((g) => g.resolved?.location).filter((p): p is LatLng => !!p),
    ...placeList.map((p) => p.location).filter(isValidLatLng),
    ...homes.map((h) => h.home.location!),
  ], [graves, placeList, homes]);

  // Opening view: the family's burial grounds (graves and cemeteries); places of worship only if
  // there is nothing else, and all of Vietnam when nothing has coordinates yet.
  const burialPoints = useMemo(() => {
    const points = [
      ...graves.map((g) => g.resolved?.location).filter((p): p is LatLng => !!p),
      ...placeList.filter((p) => p.kind === PlaceKind.Cemetery).map((p) => p.location).filter(isValidLatLng),
    ];
    return points.length > 0 ? points : allPoints;
  }, [graves, placeList, allPoints]);

  // Graves known only by their cemetery would sit on the same point; fan them out a few metres
  // around it so each one can be seen and clicked. Display only: stored data is unchanged.
  const displayPositions = useMemo(() => {
    const positions = new Map<string, LatLng>();
    const byPoint = new Map<string, GraveEntry[]>();
    locatedGraves.filter((g) => g.resolved!.approximate).forEach((g) => {
      const key = formatLatLng(g.resolved!.location);
      byPoint.set(key, [...(byPoint.get(key) ?? []), g]);
    });
    byPoint.forEach((group) => {
      if (group.length < 2) return;
      group.forEach((g, i) => {
        const angle = (2 * Math.PI * i) / group.length;
        const { lat, lng } = g.resolved!.location;
        positions.set(g.person.id, { lat: lat + 0.00003 * Math.cos(angle), lng: lng + 0.00003 * Math.sin(angle) });
      });
    });
    return positions;
  }, [locatedGraves]);

  // Graves whose name label stays on screen, and on which side: every grave whose label fits to
  // the right or else to the left without covering another (elders first); the others show
  // their name on hover until the map is zoomed in further.
  const labelledGraves = useMemo(() => {
    const labelled = new Map<string, LabelSide>();
    if (!map) return labelled;
    const placed: Box[] = [];
    [...locatedGraves]
      .sort((a, b) => (a.person.deathDate ?? '9999').localeCompare(b.person.deathDate ?? '9999'))
      .forEach((g) => {
        const position = displayPositions.get(g.person.id) ?? g.resolved!.location;
        const { x, y } = map.latLngToContainerPoint(toTuple(position));
        const overlaps = (b: Box) => placed.some((p) => b.left < p.right && b.right > p.left && b.top < p.bottom && b.bottom > p.top);
        for (const side of LABEL_SIDES) {
          const box = labelBox(side, x, y);
          if (!overlaps(box)) {
            placed.push(box);
            labelled.set(g.person.id, side);
            break;
          }
        }
      });
    return labelled;
    // viewVersion: recompute after every pan/zoom.
  }, [map, locatedGraves, displayPositions, viewVersion]);

  const flyTo = (key: string, point: LatLng) => {
    if (!map) return;
    map.flyTo(toTuple(point), Math.max(map.getZoom(), 18), { duration: 0.8 });
    // Open the popup once the fly animation has settled.
    map.once('moveend', () => markerRefs.current[key]?.openPopup());
  };

  // "Xem trên bản đồ" from the details modal.
  useEffect(() => {
    if (!map || !focusPersonId) return;
    const entry = graves.find((g) => g.person.id === focusPersonId);
    if (entry?.resolved) {
      setLayers((l) => ({ ...l, graves: true }));
      flyTo(`grave-${focusPersonId}`, entry.resolved.location);
      return;
    }
    const home = homes.filter((h) => h.person.id === focusPersonId).sort((a, b) => Number(!!b.home.primary) - Number(!!a.home.primary))[0];
    if (home) {
      setLayers((l) => ({ ...l, homes: true }));
      setTab('homes');
      flyTo(home.key, home.home.location!);
    }
    // Only when the map is ready or the requested person changes, not on every data edit.
  }, [map, focusPersonId]);

  /** Zooms in on one cemetery so every grave and its name can be told apart. */
  const zoomToCemetery = (placeId: string) => {
    if (!map) return;
    const points = locatedGraves.filter((g) => g.person.burial?.placeId === placeId).map((g) => displayPositions.get(g.person.id) ?? g.resolved!.location);
    map.closePopup();
    if (points.length === 1) map.flyTo(toTuple(points[0]), 20);
    else if (points.length > 1) map.flyToBounds(L.latLngBounds(points.map(toTuple)), { padding: [60, 60], maxZoom: MAX_MAP_ZOOM });
  };

  const placingPerson = placingId ? peopleList.find((p) => p.id === placingId) : undefined;

  // "Đánh dấu mộ trên bản đồ" from the profile: start in placing mode for that person.
  useEffect(() => {
    if (!map || !markPersonId) return;
    const person = peopleList.find((p) => p.id === markPersonId);
    if (person) startPlacing(person);
    // Only when the map is ready or a new person is requested.
  }, [map, markPersonId]);

  const startPlacing = (person: Person) => {
    setMovingId(null);
    setPlacingId(person.id);
    map?.closePopup();
    // Start from the person's cemetery when known, so the click lands in the right area.
    const cemetery = person.burial?.placeId ? places[person.burial.placeId] : undefined;
    if (map && isValidLatLng(cemetery?.location)) map.flyTo(toTuple(cemetery.location), Math.max(map.getZoom(), 18));
  };

  const finishPlacing = (point: LatLng) => {
    if (!placingPerson) return;
    onSetGraveLocation(placingPerson.id, point);
    setToast(`Đã gắn vị trí mộ cho ${placingPerson.name}.`);
    setPlacingId(null);
  };

  /** Saves the phone's current GPS position as the grave's coordinates. */
  const assignGps = async (person: Person) => {
    setGpsBusyId(person.id);
    try {
      const point = await getCurrentPosition();
      onSetGraveLocation(person.id, point);
      setMyLocation(point);
      setToast(`Đã lưu tọa độ GPS cho mộ ${person.name}: ${formatLatLng(point)}`);
      map?.flyTo(toTuple(point), 18);
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Không lấy được vị trí GPS.');
    } finally {
      setGpsBusyId(null);
    }
  };

  const shareLocation = async (title: string, point: LatLng) => {
    const url = viewOnMapUrl(point);
    if (navigator.share) {
      try {
        await navigator.share({ title, text: `${title} — ${formatLatLng(point)}`, url });
        return;
      } catch {
        // Cancelled or unsupported: fall back to copying the link.
      }
    }
    if (await copyText(url)) setToast('Đã sao chép link Google Maps.');
  };

  const copyCoordinates = async (point: LatLng) => {
    if (await copyText(formatLatLng(point))) setToast(`Đã sao chép tọa độ ${formatLatLng(point)}.`);
  };

  const loadSamples = async () => {
    if (!(await confirm({ title: 'Thêm dữ liệu mẫu?', message: 'Thêm khu mộ và nhà thờ họ mẫu, vị trí mộ mẫu cho người đã mất chưa có vị trí, và địa chỉ nhà mẫu cho gia đình mẫu. Dữ liệu bạn đã nhập không bị thay đổi.', confirmText: 'Thêm dữ liệu mẫu' }))) return;
    const { gravesAdded, placesAdded, homesAdded } = onLoadSampleBurials();
    // Wait for the new markers to render, then frame them.
    setTimeout(() => setFitRequest((n) => n + 1), 50);
    setToast(gravesAdded + placesAdded + homesAdded > 0
      ? `Đã thêm ${gravesAdded} vị trí mộ, ${placesAdded} địa điểm và ${homesAdded} địa chỉ nhà mẫu.`
      : 'Mọi người đã mất đều đã có vị trí; không cần thêm mẫu.');
  };

  const locateMe = () => {
    setLocateError(null);
    navigator.geolocation?.getCurrentPosition(
      (pos) => {
        const point = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMyLocation(point);
        map?.flyTo(toTuple(point), 17);
      },
      () => setLocateError('Không lấy được vị trí hiện tại (kiểm tra quyền truy cập vị trí).'),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const savePlace = (data: Omit<Place, 'id'>, id?: string) => {
    if (id) onUpdatePlace(id, data);
    else onAddPlace(data);
    setPlaceModal({ open: false, place: null });
  };

  const deletePlace = async (id: string) => {
    const linked = (gravesByPlace.get(id)?.length ?? 0) + (peopleByWorshipPlace.get(id)?.length ?? 0);
    const message = linked > 0
      ? `Địa điểm này đang gắn với ${linked} thành viên. Xoá địa điểm sẽ bỏ liên kết (tọa độ riêng của từng mộ vẫn giữ). Tiếp tục?`
      : 'Xoá địa điểm này?';
    if (!(await confirm({ title: 'Xoá địa điểm?', message, confirmText: 'Xoá', tone: 'danger' }))) return;
    onDeletePlace(id);
    setPlaceModal({ open: false, place: null });
  };

  const lunarDeath = (p: Person) => {
    const lunar = deathLunarOf(p);
    return lunar ? formatLunarDate(lunar, false) : null;
  };

  const tabButton = (value: Tab, label: string, count: number) => (
    <button
      onClick={() => setTab(value)}
      className={`flex-1 px-2 py-1.5 text-sm font-semibold rounded-md ${tab === value ? 'bg-white text-blue-600 shadow-xs' : 'text-gray-600 hover:bg-gray-300'}`}
    >
      {label} <span className="text-xs text-gray-400">{count}</span>
    </button>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-4">
      <aside className="bg-white rounded-lg shadow-md flex flex-col lg:h-[calc(100vh-150px)] lg:min-h-[560px] min-h-0">
        <div className="p-4 border-b space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-gray-800">Mộ phần & nơi thờ tự</h2>
            <button onClick={() => setPlaceModal({ open: true, place: null, kind: PlaceKind.Cemetery })} className="text-sm font-semibold text-blue-600 hover:text-blue-800">
              + Địa điểm
            </button>
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo tên người hoặc địa điểm…"
            className="w-full border border-gray-300 rounded-md p-2 text-sm"
          />
          <div className="flex gap-2">
            <select value={branch} onChange={(e) => setBranch(e.target.value)} className="flex-1 min-w-0 border border-gray-300 rounded-md p-1.5 text-sm" aria-label="Lọc theo chi">
              <option value="all">Tất cả các chi</option>
              {branches.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
            <button onClick={locateMe} className="px-2 py-1.5 text-sm rounded-md bg-blue-50 text-blue-700 hover:bg-blue-100 whitespace-nowrap">Vị trí của tôi</button>
            <button onClick={() => setFitRequest((n) => n + 1)} className="px-2 py-1.5 text-sm rounded-md bg-gray-100 text-gray-700 hover:bg-gray-200 whitespace-nowrap" title="Thu phóng để thấy mọi ghim">Xem tất cả</button>
          </div>
          {locateError && <p className="text-xs text-red-600">{locateError}</p>}
          {(missingGraves.length > 0 || placeList.length === 0 || homes.length === 0) && (
            <button onClick={loadSamples} className="w-full text-sm font-semibold px-3 py-2 rounded-md border border-dashed border-amber-400 bg-amber-50 text-amber-800 hover:bg-amber-100">
              Thêm dữ liệu mẫu (mộ, nơi thờ, nhà ở)
            </button>
          )}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-700">
            {([['graves', 'Mộ phần', MARKER_COLORS.grave], ['homes', 'Nhà ở', MARKER_COLORS.home], ['cemeteries', 'Khu mộ', MARKER_COLORS.cemetery], ['worship', 'Nơi thờ tự', MARKER_COLORS.worship]] as const).map(([key, label, color]) => (
              <label key={key} className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={layers[key]} onChange={() => setLayers((l) => ({ ...l, [key]: !l[key] }))} />
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: color }} />
                {label}
              </label>
            ))}
          </div>
          <button
            onClick={() => setGioSoon((v) => !v)}
            aria-pressed={gioSoon}
            className={`w-full text-left text-sm px-3 py-2 rounded-md border transition ${gioSoon ? 'bg-amber-100 border-amber-300 text-amber-900 font-semibold' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}`}
          >
            {gioSoon ? '✓ ' : ''}Chỉ mộ có giỗ trong {GIO_SOON_DAYS} ngày tới <span className="text-gray-500 font-normal">({upcomingGio.size})</span>
          </button>
          <div className="bg-gray-200 p-1 rounded-lg flex">
            {tabButton('graves', 'Mộ phần', locatedGraves.length)}
            {tabButton('homes', 'Nhà ở', visibleHomes.length)}
            {tabButton('places', 'Địa điểm', visiblePlaces.length)}
            {tabButton('missing', 'Chưa có vị trí', missingGraves.length)}
          </div>
        </div>

        <ul className="flex-1 overflow-y-auto divide-y max-h-[50vh] lg:max-h-none">
          {tab === 'graves' && locatedGraves.map(({ person, resolved }) => (
            <li key={person.id} className="flex items-stretch">
              <label className="flex items-center pl-4 pr-1 cursor-pointer" title="Thêm vào lộ trình tảo mộ">
                <input type="checkbox" checked={routeIds.includes(`g:${person.id}`)} onChange={() => toggleRoute(`g:${person.id}`)} aria-label={`Thêm mộ ${person.name} vào lộ trình`} />
              </label>
              <button onClick={() => flyTo(`grave-${person.id}`, resolved!.location)} className="flex-1 text-left pl-2 pr-4 py-2.5 hover:bg-gray-50">
                <p className="font-semibold text-gray-800 flex items-center gap-2">
                  {person.name}
                  {upcomingGio.has(person.id) && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800" title={deathAnniversaryLabel(upcomingGio.get(person.id)!.years)}>
                      Giỗ {upcomingGio.get(person.id)!.days === 0 ? 'hôm nay' : `còn ${upcomingGio.get(person.id)!.days} ngày`}
                    </span>
                  )}
                </p>
                <p className="text-xs text-gray-500">
                  {years(person)}
                  {resolved!.place && ` · ${resolved!.place.name}`}
                  {person.burial?.plot && ` · ${person.burial.plot}`}
                  {resolved!.approximate && ' · vị trí gần đúng'}
                </p>
              </button>
            </li>
          ))}
          {tab === 'places' && visiblePlaces.map((place) => (
            <li key={place.id} className="px-4 py-2.5 hover:bg-gray-50 flex items-start gap-2">
              <span className="mt-1.5 w-2.5 h-2.5 rounded-full shrink-0" style={{ background: place.kind === PlaceKind.Cemetery ? MARKER_COLORS.cemetery : MARKER_COLORS.worship }} />
              <button
                onClick={() => place.location ? flyTo(`place-${place.id}`, place.location) : setPlaceModal({ open: true, place })}
                className="flex-1 text-left"
              >
                <p className="font-semibold text-gray-800">{place.name}</p>
                <p className="text-xs text-gray-500">
                  {place.kind === PlaceKind.Cemetery
                    ? `${gravesByPlace.get(place.id)?.length ?? 0} ngôi mộ`
                    : `Thờ ${peopleByWorshipPlace.get(place.id)?.length ?? 0} người`}
                  {!place.location && ' · chưa có tọa độ'}
                </p>
              </button>
              <button onClick={() => setPlaceModal({ open: true, place })} className="text-xs text-blue-600 hover:text-blue-800">Sửa</button>
            </li>
          ))}
          {tab === 'homes' && visibleHomes.map(({ person, home, key }) => (
            <li key={key} className="flex items-stretch">
              <label className="flex items-center pl-4 pr-1 cursor-pointer" title="Thêm vào lộ trình">
                <input type="checkbox" checked={routeIds.includes(key)} onChange={() => toggleRoute(key)} aria-label={`Thêm nhà ${person.name} vào lộ trình`} />
              </label>
              <button onClick={() => flyTo(key, home.location!)} className="flex-1 text-left pl-2 pr-4 py-2.5 hover:bg-gray-50">
                <p className="font-semibold text-gray-800">{person.name} <span className="text-xs font-normal text-emerald-700">· {home.kind}</span></p>
                <p className="text-xs text-gray-500 truncate">{home.address}</p>
              </button>
            </li>
          ))}
          {tab === 'missing' && missingGraves.map(({ person }) => (
            <li key={person.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
              <button onClick={() => onViewPerson(person)} className="text-left">
                <p className="font-semibold text-gray-800">{person.name}</p>
                <p className="text-xs text-gray-500">{years(person)}{person.branch && ` · ${person.branch}`}</p>
              </button>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <button onClick={() => startPlacing(person)} className={`text-xs font-semibold whitespace-nowrap ${placingId === person.id ? 'text-amber-700' : 'text-blue-600 hover:text-blue-800'}`}>
                  {placingId === person.id ? 'Đang chọn…' : 'Đặt trên bản đồ'}
                </button>
                <button onClick={() => assignGps(person)} disabled={gpsBusyId === person.id} className="text-xs font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap disabled:opacity-60">
                  {gpsBusyId === person.id ? 'Đang định vị…' : 'Dùng GPS hiện tại'}
                </button>
                <button onClick={() => onEditPerson(person)} className="text-xs text-gray-500 hover:text-gray-800">Sửa chi tiết</button>
              </div>
            </li>
          ))}
          {((tab === 'graves' && locatedGraves.length === 0) || (tab === 'homes' && visibleHomes.length === 0) || (tab === 'places' && visiblePlaces.length === 0) || (tab === 'missing' && missingGraves.length === 0)) && (
            <li className="px-4 py-6 text-sm text-gray-500 text-center">
              {tab === 'missing' ? 'Mọi người đã mất đều đã có vị trí mộ.' : tab === 'homes' ? 'Chưa có nhà nào được gắn vị trí. Thêm địa chỉ nhà và vị trí trong hồ sơ từng người.' : 'Không có mục nào phù hợp.'}
            </li>
          )}
        </ul>

        {/* Visit route (tảo mộ): the picked graves in order, opened as one Google Maps itinerary. */}
        <div className="border-t p-4 space-y-2 bg-gray-50 rounded-b-lg">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-gray-800">Lộ trình thăm viếng <span className="font-normal text-gray-500">({routeStops.length} điểm)</span></p>
            {routeStops.length > 0 && <button onClick={() => setRouteIds([])} className="text-xs text-gray-500 hover:text-red-600">Xoá hết</button>}
          </div>
          {routeStops.length === 0 ? (
            <p className="text-xs text-gray-500">Tích chọn các ngôi mộ hoặc nhà người thân (tab "Nhà ở"), hoặc "+ Lộ trình" trên bản đồ, để lập đường đi lần lượt — tảo mộ, thăm họ hàng dịp Tết.</p>
          ) : (
            <>
              <ol className="space-y-1 max-h-32 overflow-y-auto">
                {routeStops.map((stop, i) => (
                  <li key={stop.key} className="flex items-center gap-2 text-sm">
                    <span className={`w-5 h-5 rounded-full text-white text-[11px] font-bold flex items-center justify-center shrink-0 ${stop.key.startsWith('h:') ? 'bg-emerald-600' : 'bg-blue-600'}`}>{i + 1}</span>
                    <span className="flex-1 truncate">{stop.name}</span>
                    <button onClick={() => toggleRoute(stop.key)} className="text-gray-400 hover:text-red-600" aria-label={`Bỏ ${stop.name}`}>✕</button>
                  </li>
                ))}
              </ol>
              {routeStops.length > MAX_ROUTE_STOPS && <p className="text-xs text-amber-700">Google Maps chỉ nhận {MAX_ROUTE_STOPS} điểm; các điểm sau đó sẽ không có trong chỉ đường.</p>}
              <div className="flex gap-2">
                {routeStops.length > 1 && <button onClick={optimiseRoute} className="flex-1 px-3 py-1.5 rounded-md border bg-white text-sm font-semibold hover:bg-gray-100" title="Sắp xếp để đi quãng đường ngắn nhất (từ vị trí của bạn nếu đã bật)">Sắp xếp gần nhất</button>}
                <a href={multiStopDirectionsUrl(routeStops.map((stop) => stop.location))} target="_blank" rel="noopener noreferrer" className="flex-1 text-center px-3 py-1.5 rounded-md bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700">
                  Chỉ đường Google Maps
                </a>
              </div>
            </>
          )}
        </div>
      </aside>

      {/* `isolate` keeps Leaflet's high z-index panes and controls from covering the app's modals. */}
      <div className="relative isolate h-[60vh] lg:h-[calc(100vh-150px)] lg:min-h-[560px] rounded-lg overflow-hidden shadow-md border bg-white">
        {placingPerson && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[1000] bg-amber-50 border border-amber-300 text-amber-900 text-sm rounded-lg shadow px-3 py-2 flex flex-wrap items-center gap-2 max-w-[90%]">
            <span>Bấm lên bản đồ tại vị trí mộ của <b>{placingPerson.name}</b></span>
            <button onClick={() => assignGps(placingPerson).then(() => setPlacingId(null))} className="px-2 py-0.5 rounded bg-white border text-xs font-semibold">Dùng GPS</button>
            <button onClick={() => setPlacingId(null)} className="px-2 py-0.5 rounded bg-white border text-xs">Hủy</button>
          </div>
        )}
        {movingId && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[1000] bg-blue-50 border border-blue-300 text-blue-900 text-sm rounded-lg shadow px-3 py-2 flex items-center gap-2">
            <span>Kéo ghim mộ của <b>{peopleList.find((p) => p.id === movingId)?.name}</b> đến đúng chỗ</span>
            <button onClick={() => setMovingId(null)} className="px-2 py-0.5 rounded bg-white border text-xs font-semibold">Xong</button>
          </div>
        )}
        {toast && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-[1000] bg-gray-900/90 text-white text-sm rounded-lg shadow px-4 py-2 max-w-[90%]" role="status">
            {toast}
          </div>
        )}
        <MapContainer
          bounds={VIETNAM_VIEW}
          maxBounds={VIETNAM_BOUNDS}
          maxBoundsViscosity={1}
          minZoom={MIN_MAP_ZOOM}
          maxZoom={MAX_MAP_ZOOM}
          className="h-full w-full"
          ref={setMap}
          scrollWheelZoom
        >
          <LayersControl position="topright">
            {(Object.keys(BASE_MAPS) as BaseMapKey[]).map((key) => (
              <LayersControl.BaseLayer key={key} checked={key === DEFAULT_BASE_MAP} name={BASE_MAPS[key].name}>
                <BaseMapLayers baseMap={key} />
              </LayersControl.BaseLayer>
            ))}
          </LayersControl>
          <SovereigntyLabels />
          <FitOnce points={burialPoints} skip={!!focusPersonId} />
          <PlacementHandler active={!!placingPerson} onPick={finishPlacing} />
          <ViewWatcher onChange={bumpView} />
          {routeStops.length > 1 && (
            <Polyline
              positions={[...(myLocation ? [toTuple(myLocation)] : []), ...routeStops.map((stop) => toTuple(stop.location))]}
              pathOptions={{ color: '#2563eb', weight: 3, dashArray: '8 6', opacity: 0.8 }}
            />
          )}
          <FitOnRequest points={allPoints} request={fitRequest} />

          {layers.graves && locatedGraves.map(({ person, resolved }) => {
            const worshipPlace = person.worship?.placeId ? places[person.worship.placeId] : undefined;
            const lunar = lunarDeath(person);
            const position = displayPositions.get(person.id) ?? resolved!.location;
            return (
              <Marker
                key={`grave-${person.id}`}
                position={toTuple(position)}
                icon={markerIcon('grave', { approximate: resolved!.approximate, highlighted: person.id === focusPersonId || person.id === movingId })}
                ref={(m) => { markerRefs.current[`grave-${person.id}`] = m; }}
                draggable={movingId === person.id}
                // Lift the grave being moved above its neighbours, which can be a few metres away.
                zIndexOffset={movingId === person.id ? 1000 : 0}
                eventHandlers={{
                  dragend: (e) => {
                    const p = e.target.getLatLng();
                    onSetGraveLocation(person.id, { lat: p.lat, lng: p.lng });
                    setToast(`Đã cập nhật vị trí mộ ${person.name}.`);
                  },
                }}
              >
                {/* Name of the deceased next to each grave: shown when there is room, on hover otherwise. */}
                <Tooltip
                  key={labelledGraves.get(person.id) ?? 'hover'}
                  permanent={labelledGraves.has(person.id)}
                  direction={labelledGraves.get(person.id) ?? 'right'}
                  offset={LABEL_OFFSETS[labelledGraves.get(person.id) ?? 'right']}
                  className="grave-label"
                >
                  {person.name}{dateYear(person.deathDate) && <span className="grave-label-year"> · {dateYear(person.deathDate)}</span>}
                </Tooltip>
                <Popup minWidth={220}>
                  <div className="space-y-1 text-sm">
                    <button onClick={() => onViewPerson(person)} className="font-bold text-base text-gray-900 hover:text-blue-700 text-left">{person.name}</button>
                    <p className="m-0! text-gray-600">{years(person)}{person.branch && ` · ${person.branch}`}</p>
                    {person.burial?.photoUrl && <img src={person.burial.photoUrl} alt={`Mộ ${person.name}`} className="w-full max-h-36 object-cover rounded-md border my-1" />}
                    {lunar && (
                      <p className="m-0! text-gray-600">
                        Giỗ: ngày {lunar} âm lịch
                        {upcomingGio.has(person.id) && <b className="text-amber-700"> · còn {upcomingGio.get(person.id)!.days} ngày</b>}
                      </p>
                    )}
                    {resolved!.place && <p className="m-0! text-gray-600">An táng: {resolved!.place.name}</p>}
                    {person.burial?.plot && <p className="m-0! text-gray-600">Vị trí: {person.burial.plot}</p>}
                    {person.burial?.graveType && <p className="m-0! text-gray-600">{person.burial.graveType}</p>}
                    {worshipPlace && <p className="m-0! text-gray-600">Thờ tại: {worshipPlace.name}</p>}
                    {resolved!.approximate && <p className="m-0! text-amber-700 text-xs">Chưa có tọa độ mộ — đang hiển thị vị trí khu mộ.</p>}
                    <div className="flex gap-2 pt-1">
                      <DirectionsLink point={resolved!.location} />
                      <button onClick={() => onEditPerson(person)} className="px-2.5 py-1 rounded text-xs font-semibold bg-gray-100 hover:bg-gray-200">Sửa</button>
                      <button onClick={() => toggleRoute(`g:${person.id}`)} className="px-2.5 py-1 rounded text-xs font-semibold bg-gray-100 hover:bg-gray-200">
                        {routeIds.includes(`g:${person.id}`) ? `Bỏ khỏi lộ trình (${routeIds.indexOf(`g:${person.id}`) + 1})` : '+ Lộ trình'}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-xs">
                      <button onClick={() => { setPlacingId(null); setMovingId(person.id); map?.closePopup(); }} className="text-blue-700 hover:underline">Kéo chỉnh vị trí</button>
                      <button onClick={() => assignGps(person)} disabled={gpsBusyId === person.id} className="text-blue-700 hover:underline disabled:opacity-60">
                        {gpsBusyId === person.id ? 'Đang định vị…' : 'Lấy GPS tại đây'}
                      </button>
                      <button onClick={() => copyCoordinates(resolved!.location)} className="text-blue-700 hover:underline">Sao chép tọa độ</button>
                      <button onClick={() => shareLocation(`Mộ ${person.name}`, resolved!.location)} className="text-blue-700 hover:underline">Chia sẻ link</button>
                    </div>
                    <p className="m-0! text-[11px] text-gray-400">{formatLatLng(resolved!.location)}</p>
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {visiblePlaces.filter((p) => isValidLatLng(p.location)).map((place) => {
            const caretaker = getPerson(place.caretakerId);
            const linked = place.kind === PlaceKind.Cemetery ? gravesByPlace.get(place.id) : peopleByWorshipPlace.get(place.id);
            return (
              <Marker
                key={`place-${place.id}`}
                position={toTuple(place.location!)}
                icon={markerIcon(place.kind === PlaceKind.Cemetery ? 'cemetery' : 'worship')}
                ref={(m) => { markerRefs.current[`place-${place.id}`] = m; }}
                zIndexOffset={-100}
              >
                {place.kind === PlaceKind.Cemetery && (
                  // Cemetery names stay visible so the family's burial grounds are found at a glance.
                  <Tooltip permanent direction="top" offset={[0, -40]} className="cemetery-label">
                    {place.name}{linked && linked.length > 0 ? ` · ${linked.length} mộ` : ''}
                  </Tooltip>
                )}
                <Popup minWidth={240}>
                  <div className="space-y-1 text-sm">
                    <p className="m-0! font-bold text-base text-gray-900">{place.name}</p>
                    <p className="m-0! text-xs text-gray-500">{PLACE_KIND_LABELS[place.kind]}</p>
                    {place.address && <p className="m-0! text-gray-600">{place.address}</p>}
                    {caretaker && <p className="m-0! text-gray-600">Trông nom: {caretaker.name}</p>}
                    {place.notes && <p className="m-0! text-gray-600 whitespace-pre-wrap">{place.notes}</p>}
                    {linked && linked.length > 0 && (
                      <p className="m-0! text-gray-600">
                        {place.kind === PlaceKind.Cemetery ? 'An táng: ' : 'Thờ: '}
                        {linked.slice(0, 6).map((p) => p.name).join(', ')}{linked.length > 6 && ` và ${linked.length - 6} người khác`}
                      </p>
                    )}
                    <div className="flex gap-2 pt-1">
                      <DirectionsLink point={place.location!} />
                      <button onClick={() => setPlaceModal({ open: true, place })} className="px-2.5 py-1 rounded text-xs font-semibold bg-gray-100 hover:bg-gray-200">Sửa</button>
                    </div>
                    <div className="flex gap-3 pt-1 text-xs">
                      {place.kind === PlaceKind.Cemetery && (linked?.length ?? 0) > 0 && (
                        <button onClick={() => zoomToCemetery(place.id)} className="text-blue-700 font-semibold hover:underline">Xem từng ngôi mộ</button>
                      )}
                      <button onClick={() => copyCoordinates(place.location!)} className="text-blue-700 hover:underline">Sao chép tọa độ</button>
                      <button onClick={() => shareLocation(place.name, place.location!)} className="text-blue-700 hover:underline">Chia sẻ link</button>
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {layers.homes && visibleHomes.map(({ person, home, key }) => (
            <Marker key={key} position={toTuple(home.location!)} icon={markerIcon('home')} ref={(m) => { markerRefs.current[key] = m; }}>
              <Tooltip direction="right" offset={[10, -22]} className="grave-label">{person.name}</Tooltip>
              <Popup minWidth={230}>
                <div className="space-y-1 text-sm">
                  <button onClick={() => onViewPerson(person)} className="font-bold text-base text-gray-900 hover:text-blue-700 text-left">{person.name}</button>
                  <p className="m-0! text-xs font-semibold text-emerald-700">{home.kind}{home.primary && ' · địa chỉ chính'}</p>
                  <p className="m-0! text-gray-700">{home.address}</p>
                  {home.note && <p className="m-0! text-gray-500 italic">{home.note}</p>}
                  {[home.phone, ...(person.contact?.phones?.map((p) => p.number) ?? [])].filter(Boolean).slice(0, 2).map((phone) => (
                    <p key={phone} className="m-0! flex items-center gap-2">
                      <span className="tabular-nums">{formatPhone(phone!)}</span>
                      <a href={telUrl(phone!)} className="text-emerald-700 font-semibold">Gọi</a>
                      <a href={zaloPhoneUrl(phone!)} target="_blank" rel="noopener noreferrer" className="text-blue-700 font-semibold">Zalo</a>
                    </p>
                  ))}
                  <div className="flex gap-2 pt-1">
                    <DirectionsLink point={home.location!} />
                    <button onClick={() => toggleRoute(key)} className="px-2.5 py-1 rounded text-xs font-semibold bg-gray-100 hover:bg-gray-200">
                      {routeIds.includes(key) ? `Bỏ khỏi lộ trình (${routeIds.indexOf(key) + 1})` : '+ Lộ trình'}
                    </button>
                    <button onClick={() => onEditPerson(person)} className="px-2.5 py-1 rounded text-xs font-semibold bg-gray-100 hover:bg-gray-200">Sửa</button>
                  </div>
                </div>
              </Popup>
            </Marker>
          ))}

          {myLocation && (
            <Marker position={toTuple(myLocation)} icon={markerIcon('me')}>
              <Popup>Vị trí của bạn<br /><span className="text-xs text-gray-500">{formatLatLng(myLocation)}</span></Popup>
            </Marker>
          )}
        </MapContainer>
      </div>

      <PlaceFormModal
        isOpen={placeModal.open}
        place={placeModal.place}
        defaultKind={placeModal.kind}
        peopleList={peopleList}
        onClose={() => setPlaceModal({ open: false, place: null })}
        onSave={savePlace}
        onDelete={deletePlace}
      />
    </div>
  );
};

export default MapView;
