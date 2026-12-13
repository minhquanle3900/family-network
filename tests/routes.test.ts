import { describe, expect, it } from 'vitest';
import { parseViewFromPath, pathForView, VIEW_SLUGS, ViewMode } from '../utils/routes';

describe('routes', () => {
  it('maps every page to a unique URL and parses it back', () => {
    const modes = Object.keys(VIEW_SLUGS) as ViewMode[];
    const paths = modes.map((mode) => pathForView(mode, '/'));
    expect(new Set(paths).size).toBe(modes.length);

    modes.forEach((mode) => {
      const path = pathForView(mode, '/');
      expect(parseViewFromPath(path)).toBe(mode);
      expect(parseViewFromPath(`${path}/`)).toBe(mode);
    });
  });

  it('defaults root and unknown paths to tree', () => {
    expect(parseViewFromPath('/')).toBe('tree');
    expect(parseViewFromPath('')).toBe('tree');
    expect(parseViewFromPath('/unknown-page')).toBe('tree');
  });

  it('preserves subpath hosting prefixes (e.g. GitHub Pages)', () => {
    expect(pathForView('map', '/family-network/')).toBe('/family-network/ban-do');
    expect(pathForView('list', '/family-network/ban-do')).toBe('/family-network/danh-sach');
    expect(pathForView('tree', '/family-network/danh-sach')).toBe('/family-network/');
    expect(parseViewFromPath('/family-network/su-kien')).toBe('events');
  });
});
