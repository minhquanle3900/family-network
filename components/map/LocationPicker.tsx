import React, { useEffect, useState } from 'react';
import { MapContainer, Marker, useMap, useMapEvents } from 'react-leaflet';
import { BaseMapLayers, SovereigntyLabels } from './VietnamMapLayers';
import 'leaflet/dist/leaflet.css';
import { LatLng } from '../../types';
import { formatLatLng, parseCoordinates } from '../../utils/geo';
import {
  BASE_MAPS, BaseMapKey, DEFAULT_BASE_MAP, MAX_MAP_ZOOM, MIN_MAP_ZOOM, markerIcon, MarkerKind, VIETNAM_BOUNDS, VIETNAM_VIEW,
} from './mapIcons';

interface LocationPickerProps {
  value?: LatLng;
  onChange: (value: LatLng | undefined) => void;
  /** Where to centre the map when there is no value yet (e.g. the cemetery). */
  fallbackCenter?: LatLng;
  markerKind?: MarkerKind;
}

const ClickToPlace: React.FC<{ onPick: (point: LatLng) => void }> = ({ onPick }) => {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
};

/** Keeps the map centred on the value when it changes from outside (typing, GPS). */
const FollowValue: React.FC<{ value?: LatLng }> = ({ value }) => {
  const map = useMap();
  useEffect(() => {
    if (value) map.setView([value.lat, value.lng], Math.max(map.getZoom(), 17));
  }, [value, map]);
  return null;
};

/**
 * Coordinate field with a small map: click/drag on the map, paste coordinates or a
 * Google Maps link, or use the device's GPS (handy when standing at the grave).
 */
const LocationPicker: React.FC<LocationPickerProps> = ({ value, onChange, fallbackCenter, markerKind = 'grave' }) => {
  const [text, setText] = useState(value ? formatLatLng(value) : '');
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [baseMap, setBaseMap] = useState<BaseMapKey>(DEFAULT_BASE_MAP);

  useEffect(() => {
    setText(value ? formatLatLng(value) : '');
  }, [value]);

  const commitText = () => {
    if (!text.trim()) {
      setError(null);
      onChange(undefined);
      return;
    }
    const parsed = parseCoordinates(text);
    if (parsed) {
      setError(null);
      onChange(parsed);
    } else {
      setError('Không đọc được tọa độ. Ví dụ: 21.028511, 105.854202 hoặc dán link Google Maps.');
    }
  };

  const useCurrentPosition = () => {
    if (!navigator.geolocation) {
      setError('Trình duyệt không hỗ trợ định vị.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setError(null);
        onChange({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      (err) => {
        setLocating(false);
        setError(err.code === err.PERMISSION_DENIED ? 'Bạn chưa cho phép truy cập vị trí.' : 'Không lấy được vị trí hiện tại.');
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const center = value ?? fallbackCenter;

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commitText}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitText(); } }}
          placeholder="Vĩ độ, kinh độ — hoặc dán link Google Maps"
          className="flex-1 min-w-0 border border-gray-300 rounded-md p-2 text-sm bg-gray-50"
          aria-label="Tọa độ"
        />
        <button type="button" onClick={useCurrentPosition} disabled={locating} className="px-3 py-2 text-sm rounded-md bg-blue-50 text-blue-700 hover:bg-blue-100 whitespace-nowrap disabled:opacity-60">
          {locating ? 'Đang định vị…' : 'Vị trí của tôi'}
        </button>
        {value && (
          <button type="button" onClick={() => onChange(undefined)} className="px-3 py-2 text-sm rounded-md text-gray-500 hover:text-red-600" title="Xoá tọa độ">
            Xoá
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="relative isolate h-56 rounded-md overflow-hidden border border-gray-200">
        <MapContainer
          {...(center ? { center: [center.lat, center.lng] as [number, number], zoom: 17 } : { bounds: VIETNAM_VIEW })}
          maxBounds={VIETNAM_BOUNDS}
          maxBoundsViscosity={1}
          minZoom={MIN_MAP_ZOOM}
          maxZoom={MAX_MAP_ZOOM}
          className="h-full w-full"
          scrollWheelZoom
        >
          <BaseMapLayers key={baseMap} baseMap={baseMap} />
          <SovereigntyLabels />
          <ClickToPlace onPick={onChange} />
          <FollowValue value={value} />
          {value && (
            <Marker
              position={[value.lat, value.lng]}
              icon={markerIcon(markerKind)}
              draggable
              eventHandlers={{ dragend: (e) => { const p = e.target.getLatLng(); onChange({ lat: p.lat, lng: p.lng }); } }}
            />
          )}
        </MapContainer>
        <button
          type="button"
          onClick={() => setBaseMap((b) => (b === 'street' ? DEFAULT_BASE_MAP : 'street'))}
          className="absolute top-2 right-2 z-[1000] bg-white/95 text-xs font-semibold px-2 py-1 rounded shadow"
        >
          {baseMap === 'street' ? BASE_MAPS[DEFAULT_BASE_MAP].name : BASE_MAPS.street.name}
        </button>
      </div>
      <p className="text-xs text-gray-500">Bấm lên bản đồ để đặt vị trí, kéo ghim để chỉnh.</p>
    </div>
  );
};

export default LocationPicker;
