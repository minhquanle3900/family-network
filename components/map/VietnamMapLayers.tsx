import React from 'react';
import { LayerGroup, Marker } from 'react-leaflet';
import L from 'leaflet';
import BaseTileLayer from './BaseTileLayer';
import { BASE_MAPS, BaseMapKey, SOVEREIGNTY_LABELS } from './mapIcons';

/** All tile layers of one base map, stacked (e.g. imagery + roads + place names). */
export const BaseMapLayers: React.FC<{ baseMap: BaseMapKey }> = ({ baseMap }) => (
  <LayerGroup>
    {BASE_MAPS[baseMap].layers.map((providers) => (
      <BaseTileLayer key={providers[0].url} providers={providers} />
    ))}
  </LayerGroup>
);

const labelIcon = (text: string, size: 'lg' | 'md') =>
  L.divIcon({
    className: 'vn-sovereignty-label',
    html: `<span style="
      display:inline-block; transform:translate(-50%,-50%); white-space:nowrap;
      font: ${size === 'lg' ? 'italic 600 16px' : '600 12px'} system-ui, sans-serif;
      color:${size === 'lg' ? '#1e3a8a' : '#b91c1c'};
      text-shadow: 0 0 3px #fff, 0 0 3px #fff, 0 0 3px #fff;">${text}</span>`,
    iconSize: [0, 0],
  });

/** Vietnamese names for Hoàng Sa, Trường Sa and Biển Đông, independent of the tile provider. */
export const SovereigntyLabels: React.FC = () => (
  <>
    {SOVEREIGNTY_LABELS.map(({ text, position, size }) => (
      <Marker key={text} position={position} icon={labelIcon(text, size)} interactive={false} keyboard={false} zIndexOffset={-1000} />
    ))}
  </>
);
