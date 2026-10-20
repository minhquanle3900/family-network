import React, { useRef, useState } from 'react';
import { TileLayer } from 'react-leaflet';
import { MAX_MAP_ZOOM, TileProvider } from './mapIcons';

/** Errors with no tile loaded yet before giving up on a provider. */
const MAX_ERRORS_BEFORE_FALLBACK = 6;

/** A tile layer that moves on to the next provider when the current one cannot be reached. */
const BaseTileLayer: React.FC<{ providers: TileProvider[] }> = ({ providers }) => {
  const [index, setIndex] = useState(0);
  const stats = useRef({ loaded: 0, errors: 0 });
  const provider = providers[index];

  return (
    <TileLayer
      key={provider.url}
      url={provider.url}
      attribution={provider.attribution}
      // Upscale the last native zoom level so graves a few metres apart can still be separated.
      maxNativeZoom={provider.maxZoom}
      maxZoom={MAX_MAP_ZOOM}
      eventHandlers={{
        tileload: () => { stats.current.loaded++; },
        tileerror: () => {
          stats.current.errors++;
          if (stats.current.loaded === 0 && stats.current.errors >= MAX_ERRORS_BEFORE_FALLBACK && index < providers.length - 1) {
            stats.current = { loaded: 0, errors: 0 };
            setIndex(index + 1);
          }
        },
      }}
    />
  );
};

export default BaseTileLayer;
