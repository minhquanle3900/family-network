/**
 * One-time parameters in the page address (?login=, ?reset=, ?invite=, ?join=, ?share=, ?family=):
 * read once, then removed so a reload, a bookmark or a shared screenshot does not carry them.
 */
export const readParam = (name: string): string | null => new URLSearchParams(window.location.search).get(name);

export const removeParams = (...names: string[]) => {
  const url = new URL(window.location.href);
  let changed = false;
  names.forEach((name) => {
    if (url.searchParams.has(name)) { url.searchParams.delete(name); changed = true; }
  });
  if (changed) window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
};

export const takeParam = (name: string): string | null => {
  const value = readParam(name);
  if (value !== null) removeParams(name);
  return value;
};
