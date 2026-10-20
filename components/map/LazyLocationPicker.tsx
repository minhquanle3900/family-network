import React, { Suspense, lazy } from 'react';

// Leaflet is only downloaded when a coordinate picker is actually shown.
const LocationPicker = lazy(() => import('./LocationPicker'));

const LazyLocationPicker: React.FC<React.ComponentProps<typeof LocationPicker>> = (props) => (
  <Suspense fallback={<div className="h-56 rounded-md bg-gray-100 animate-pulse flex items-center justify-center text-sm text-gray-500">Đang tải bản đồ…</div>}>
    <LocationPicker {...props} />
  </Suspense>
);

export default LazyLocationPicker;
