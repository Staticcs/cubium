// Original block textures, painted in code from one shared palette.
import * as THREE from 'three';
import { BLOCKS } from '../../shared/blocks.ts';
const S = 32;
export const layerOf: { top: number; side: number; bottom: number }[] = [];
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
type C = CanvasRenderingContext2D;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
function shade(c: number, k: number) { const f = (v: number) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))); return `rgb(${f(c >> 16)},${f((c >> 8) & 255)},${f(c & 255)})`; }
function speck(g: C, c: number, n = 26, a = .07) { for (let i = 0; i < n; i++) { g.fillStyle = shade(c, rnd() > .5 ? a : -a); const w = 2 + Math.floor(rnd() * 3) * 2; g.fillRect(Math.floor(rnd() * 16) * 2, Math.floor(rnd() * 16) * 2, w, 2 + Math.floor(rnd() * 2) * 2); } }
const base = (g: C, c: number) => { g.fillStyle = hex(c); g.fillRect(0, 0, S, S); };
function paint(g: C, style: string, face: 'top' | 'side' | 'bottom', top: number, side: number) {
  const c = face === 'side' ? side : top; base(g, c);
  switch (style) {
    case 'grass': if (face === 'top') speck(g, top, 22, .05); else { base(g, side); speck(g, side, 26, .08); if (face === 'side') { g.fillStyle = hex(top); g.fillRect(0, 0, S, 8); for (let x = 0; x < S; x += 4) { g.fillStyle = hex(top); g.fillRect(x, 8, 4, Math.floor(rnd() * 3) * 2 + 1); } g.fillStyle = shade(top, .16); g.fillRect(0, 0, S, 2); } } break;
    case 'speck': speck(g, c, 24, .06); break;
    case 'rock': for (let i = 0; i < 7; i++) { g.fillStyle = shade(c, i % 2 ? .08 : -.08); g.fillRect(Math.floor(rnd() * 12) * 2, Math.floor(rnd() * 14) * 2, 6 + Math.floor(rnd() * 5) * 2, 4); } break;
    case 'log': if (face === 'side') { for (let x = 0; x < S; x += 4) { g.fillStyle = shade(side, (x / 4) % 2 ? -.1 : .06); g.fillRect(x, 0, 4, S); } for (let i = 0; i < 6; i++) { g.fillStyle = shade(side, -.22); g.fillRect(Math.floor(rnd() * 8) * 4, Math.floor(rnd() * 14) * 2, 2, 6); } } else { g.fillStyle = hex(side); g.fillRect(0, 0, S, S); g.fillStyle = hex(top); g.fillRect(3, 3, 26, 26); g.strokeStyle = shade(top, -.16); g.lineWidth = 2; g.strokeRect(8, 8, 16, 16); g.strokeRect(13, 13, 6, 6); } break;
    case 'leaf': for (let i = 0; i < 40; i++) { g.fillStyle = shade(c, [-.1, .07, -.05, .13][i % 4]); g.fillRect(Math.floor(rnd() * 16) * 2, Math.floor(rnd() * 16) * 2, 4, 4); } break;
    case 'plank': for (let y = 0; y < 4; y++) { g.fillStyle = shade(c, [0, -.05, .05, -.02][y]); g.fillRect(0, y * 8, S, 8); g.fillStyle = shade(c, -.2); g.fillRect(0, y * 8 + 7, S, 1); g.fillRect((y * 13 + 6) % 30, y * 8, 1, 8); } break;
    case 'cobble': g.fillStyle = shade(c, -.2); g.fillRect(0, 0, S, S); for (const [x, y, w, h] of [[0, 0, 13, 10], [14, 0, 10, 8], [25, 0, 7, 12], [0, 11, 8, 10], [9, 11, 15, 9], [14, 9, 10, 1], [25, 13, 7, 9], [0, 22, 14, 10], [15, 21, 9, 11], [25, 23, 7, 9]]) { g.fillStyle = shade(c, (rnd() - .4) * .22); g.fillRect(x, y, w, h); g.fillStyle = shade(c, .2); g.fillRect(x, y, w, 1); } break;
    case 'brick': g.fillStyle = shade(c, .45); g.fillRect(0, 0, S, S); for (let y = 0; y < 4; y++) for (let x = -1; x < 3; x++) { g.fillStyle = shade(c, (rnd() - .5) * .18); g.fillRect(x * 16 + (y % 2) * 8 + 1, y * 8 + 1, 14, 6); } break;
    case 'tile': for (let y = 0; y < 4; y++) for (let x = -1; x < 4; x++) { g.fillStyle = shade(c, -.2); g.fillRect(x * 8 + (y % 2) * 4, y * 8, 8, 8); g.fillStyle = shade(c, .02 + rnd() * .1); g.fillRect(x * 8 + (y % 2) * 4 + 1, y * 8, 6, 6); } break;
    case 'marble': speck(g, c, 8, -.03); g.strokeStyle = shade(c, -.1); g.lineWidth = 1; g.beginPath(); g.moveTo(0, 9); g.lineTo(12, 14); g.lineTo(20, 10); g.lineTo(32, 18); g.moveTo(6, 32); g.lineTo(15, 24); g.lineTo(32, 28); g.stroke(); break;
    case 'glass': g.clearRect(0, 0, S, S); g.fillStyle = 'rgba(190,234,245,.28)'; g.fillRect(0, 0, S, S); g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(0, 0, S, 2); g.fillRect(0, 30, S, 2); g.fillRect(0, 0, 2, S); g.fillRect(30, 0, 2, S); g.fillStyle = 'rgba(255,255,255,.6)'; for (let i = 0; i < 6; i++) g.fillRect(7 + i, 15 - i, 2, 2); break;
    case 'lamp': base(g, 0x7a5a3a); g.fillStyle = '#ffe9a8'; g.fillRect(4, 4, 24, 24); g.fillStyle = '#fff8dc'; g.fillRect(9, 9, 14, 14); g.fillStyle = '#7a5a3a'; g.fillRect(15, 4, 2, 24); g.fillRect(4, 15, 24, 2); break;
    case 'water': g.clearRect(0, 0, S, S); g.fillStyle = 'rgba(73,182,232,.78)'; g.fillRect(0, 0, S, S); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(4, 6, 10, 2); g.fillRect(18, 14, 8, 2); g.fillRect(8, 24, 12, 2); break;
    case 'iron': paint(g, 'rock', face, top, side); for (const [x, y] of [[4, 6], [18, 4], [10, 16], [22, 18], [6, 25], [18, 26]]) { g.fillStyle = '#d98f5c'; g.fillRect(x, y, 6, 4); g.fillStyle = '#f7c59f'; g.fillRect(x, y, 4, 2); } break;
    case 'gem': for (let i = 0; i < 8; i++) { g.fillStyle = shade(c, [.3, -.14, .5, -.08][i % 4]); g.beginPath(); const x = (i % 4) * 8, y = Math.floor(i / 4) * 16; g.moveTo(x + 4, y); g.lineTo(x + 8, y + 8); g.lineTo(x + 4, y + 16); g.lineTo(x, y + 8); g.fill(); } break;
    case 'soil': if (face === 'top') { base(g, side); g.fillStyle = hex(top); g.fillRect(3, 3, 26, 26); for (let y = 5; y < 28; y += 6) { g.fillStyle = shade(top, -.2); g.fillRect(3, y, 26, 2); } } else paint(g, 'plank', 'side', side, side); break;
    case 'forge': paint(g, 'cobble', face, top, side); if (face !== 'top') { g.fillStyle = '#2b2430'; g.fillRect(7, 12, 18, 16); g.fillStyle = '#ff7a2f'; g.fillRect(9, 20, 14, 8); g.fillStyle = '#ffd34d'; g.fillRect(12, 23, 8, 5); } break;
    case 'stall': if (face === 'top') for (let x = 0; x < 4; x++) { g.fillStyle = x % 2 ? '#fff5e6' : hex(top); g.fillRect(x * 8, 0, 8, S); } else { paint(g, 'plank', 'side', side, side); for (let x = 0; x < 4; x++) { g.fillStyle = x % 2 ? '#fff5e6' : hex(top); g.fillRect(x * 8, 0, 8, 10); g.beginPath(); g.arc(x * 8 + 4, 10, 4, 0, 7); g.fill(); } } break;
    case 'fence': g.clearRect(0, 0, S, S); if (face === 'side') { g.fillStyle = hex(side); g.fillRect(2, 4, 6, 28); g.fillRect(24, 4, 6, 28); g.fillStyle = shade(side, -.1); g.fillRect(0, 9, S, 5); g.fillRect(0, 20, S, 5); } else { g.fillStyle = hex(side); g.fillRect(0, 12, S, 8); } break;
  }
}
export function blockTexture() {
  const imgs: Uint8ClampedArray[] = []; const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d', { willReadFrequently: true })!;
  const icons: Record<string, string> = {};
  for (const b of BLOCKS) {
    const L: number[] = []; for (const f of ['top', 'side', 'bottom'] as const) { g.clearRect(0, 0, S, S); if (b.style !== 'none') paint(g, b.style, f, b.top, b.side); L.push(imgs.length); imgs.push(g.getImageData(0, 0, S, S).data); }
    layerOf[b.id] = { top: L[0], side: L[1], bottom: L[2] }; if (b.style !== 'none') icons[b.key] = cube(imgs[L[0]], imgs[L[1]]);
  }
  const data = new Uint8Array(S * S * 4 * imgs.length); imgs.forEach((d, i) => data.set(d, i * S * S * 4));
  const t = new THREE.DataArrayTexture(data, S, S, imgs.length); t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.generateMipmaps = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true;
  return { tex: t, icons };
}
function cube(top: Uint8ClampedArray, side: Uint8ClampedArray) {
  const mk = (d: Uint8ClampedArray) => { const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(d), S, S), 0, 0); return c; };
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; g.imageSmoothingEnabled = false; const T = mk(top), D = mk(side); const k = 27 / S, h = 14 / S;
  g.setTransform(k, h, -k, h, 32, 4); g.drawImage(T, 0, 0); g.setTransform(k, h, 0, 28 / S, 5, 18); g.drawImage(D, 0, 0); g.fillStyle = 'rgba(20,20,60,.12)'; g.globalCompositeOperation = 'source-atop'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over';
  g.setTransform(k, -h, 0, 28 / S, 32, 32); g.drawImage(D, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(20,20,60,.28)'; g.fillRect(0, 0, S, S); return c.toDataURL();
}
// Non-block item icons, drawn as simple shapes
export const itemIcon = (k: string) => itemCanvas(k).toDataURL();
export function itemCanvas(k: string) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; const px = (x: number, y: number, w: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(x * 4, y * 4, w * 4, h * 4); };
  const crops: Record<string, [string, string]> = { wheat: ['#f2c14e', '#d99a2b'], berry: ['#6fb7ff', '#3d7fd6'], melon: ['#ff8a4c', '#d9622b'], cocoa: ['#9b5de5', '#6f3bb5'], pepper: ['#ff3b30', '#b8221b'] };
  const s = k.replace('_seed', '');
  if (k.endsWith('_seed')) { px(3, 5, 10, 9, crops[s][0]); px(4, 3, 8, 2, crops[s][1]); px(5, 7, 6, 5, '#fff3dc'); px(6, 8, 2, 2, crops[s][0]); px(8, 10, 2, 1, crops[s][1]); px(9, 8, 1, 1, crops[s][0]); }
  else if (k === 'wheat') { for (const x of [4, 7, 10]) { px(x, 6, 1, 9, '#7fb069'); px(x - 1, 1 + (x % 2), 3, 6, '#f2c14e'); px(x, 2, 1, 4, '#d99a2b'); } }
  else if (crops[k]) { const [a, b] = crops[k]; px(4, 5, 8, 8, a); px(3, 6, 10, 6, a); px(4, 11, 8, 2, b); px(5, 6, 2, 2, '#ffffffaa'); px(7, 2, 2, 3, '#4d8f3a'); px(9, 3, 3, 1, '#6bbf52'); }
  else if (k === 'iron') { px(3, 7, 10, 5, '#cfd6e4'); px(4, 6, 8, 1, '#f2f5fb'); px(3, 11, 10, 1, '#97a1b8'); }
  else if (k === 'crystal') { px(6, 2, 4, 12, '#a78bff'); px(5, 4, 6, 7, '#a78bff'); px(6, 4, 2, 6, '#dccfff'); px(9, 8, 2, 4, '#7a5be0'); }
  else if (k === 'bone') { px(5, 5, 6, 6, '#0000'); for (let i = 0; i < 8; i++) px(4 + i, 11 - i, 2, 2, '#d8c9a3'); px(3, 11, 3, 3, '#bfae84'); px(11, 3, 3, 3, '#bfae84'); }
  else if (k === 'bread') { px(2, 6, 12, 6, '#d99a52'); px(3, 5, 10, 2, '#f0bd76'); px(5, 6, 1, 3, '#b87535'); px(8, 6, 1, 3, '#b87535'); px(11, 6, 1, 3, '#b87535'); }
  else if (k === 'fert') { px(4, 4, 8, 10, '#8a9b5a'); px(5, 2, 6, 2, '#6d7d43'); px(6, 7, 4, 4, '#eef3da'); px(7, 6, 2, 1, '#6bbf52'); }
  return c;
}
const tc = ['#c99a63', '#9aa3b5', '#e6ecf7', '#a78bff'];
export function toolCanvas(t: number) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; const p = (x: number, y: number, w: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(x * 4, y * 4, w * 4, h * 4); }; for (let i = 0; i < 9; i++) p(3 + i, 12 - i, 2, 2, '#8a5a3b'); p(5, 2, 7, 2, tc[t]); p(12, 4, 2, 7, tc[t]); p(11, 3, 2, 2, tc[t]); return c; }
