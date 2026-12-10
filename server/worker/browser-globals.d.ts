// utils/backup.ts also holds download helpers for the browser; the Worker never calls them, but
// type-checking it without the DOM library needs the name.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const document: any;
