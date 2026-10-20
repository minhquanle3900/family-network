import { toPng } from 'html-to-image';
import { getRectOfNodes, Node } from 'reactflow';

/** Browsers refuse canvases much beyond this (iOS Safari: ~16.7 million pixels). */
const MAX_PIXELS = 16_000_000;
const PADDING = 48;
const TRANSPARENT_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

/**
 * PNG of the whole tree (every node, not just what is on screen), drawn from React Flow's
 * viewport element. Huge trees are scaled down to stay within what the browser can paint.
 */
export const renderTreeImage = async (viewport: HTMLElement, nodes: Node[]): Promise<string> => {
  const bounds = getRectOfNodes(nodes);
  const width = Math.round(bounds.width + PADDING * 2);
  const height = Math.round(bounds.height + PADDING * 2);
  return toPng(viewport, {
    backgroundColor: '#f8fafc',
    width,
    height,
    // The cards are laid out at their real size (scaling them with CSS re-wraps their text);
    // the pixel ratio sharpens small trees and shrinks huge ones to the pixel budget.
    pixelRatio: Math.min(2, Math.sqrt(MAX_PIXELS / (width * height))),
    skipFonts: true,
    // A photo the browser may not copy (no CORS) is left blank instead of failing the export.
    imagePlaceholder: TRANSPARENT_PIXEL,
    // Hover-only controls (quick actions, collapse toggles) stay off the picture.
    filter: (node) => !(node instanceof HTMLElement && node.dataset.exportHidden !== undefined),
    style: {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate(${PADDING - bounds.x}px, ${PADDING - bounds.y}px)`,
    },
  });
};

/** Prints an image on its own landscape page (the browser offers "Save as PDF" there too). */
export const printImage = (dataUrl: string, title: string) => {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title></title>
<style>@page{size:landscape;margin:10mm}body{margin:0;font-family:system-ui,sans-serif}
h1{font-size:16pt;margin:0 0 6mm}img{max-width:100%;max-height:170mm;object-fit:contain}</style></head>
<body><h1></h1><img alt=""></body></html>`);
  doc.close();
  doc.title = title;
  doc.querySelector('h1')!.textContent = title;
  const img = doc.querySelector('img')!;
  img.onload = () => {
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    setTimeout(() => frame.remove(), 1000);
  };
  img.src = dataUrl;
};
