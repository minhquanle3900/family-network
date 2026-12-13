export type ViewMode = 'tree' | 'kin' | 'list' | 'events' | 'timeline' | 'dashboard' | 'map';

/** URL slug for each page (`tree` lives at the app root `/`). */
export const VIEW_SLUGS: Record<ViewMode, string> = {
  tree: '',
  kin: 'ho-hang',
  list: 'danh-sach',
  events: 'su-kien',
  timeline: 'dong-thoi-gian',
  map: 'ban-do',
  dashboard: 'thong-ke',
};

const SLUG_TO_VIEW = new Map<string, ViewMode>(
  (Object.entries(VIEW_SLUGS) as [ViewMode, string][])
    .filter(([, slug]) => slug.length > 0)
    .map(([mode, slug]) => [slug, mode]),
);

const trimSlashes = (pathname: string): string => pathname.replace(/\/+$/, '');

/** Extracts the base prefix (e.g. '' at root, '/family-network' on GitHub Pages) from a pathname. */
export const basePrefixFromPath = (pathname: string): string => {
  const clean = trimSlashes(pathname);
  if (!clean) return '';
  const idx = clean.lastIndexOf('/');
  const last = clean.slice(idx + 1);
  if (SLUG_TO_VIEW.has(last)) return clean.slice(0, idx);
  if (pathname.endsWith('/')) return clean;
  if (idx <= 0) return '';
  return clean;
};

/** Reads the active page from a URL pathname; unknown paths fall back to 'tree'. */
export const parseViewFromPath = (pathname: string): ViewMode => {
  const clean = trimSlashes(pathname);
  if (!clean) return 'tree';
  const last = clean.slice(clean.lastIndexOf('/') + 1);
  return SLUG_TO_VIEW.get(last) ?? 'tree';
};

/** Builds the canonical pathname for a page, preserving any subpath prefix. */
export const pathForView = (mode: ViewMode, currentPathname: string): string => {
  const base = basePrefixFromPath(currentPathname);
  const slug = VIEW_SLUGS[mode];
  if (!slug) return base ? `${base}/` : '/';
  return `${base}/${slug}`;
};
