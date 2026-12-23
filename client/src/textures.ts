// Original block textures, painted in code from one shared palette.
import * as THREE from 'three';
import { BLOCKS } from '../../shared/blocks.ts';
const S = 64; // shapes below use a 32-unit grid
export const layerOf: { top: number; side: number; bottom: number }[] = [];
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
type C = CanvasRenderingContext2D;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
function shade(c: number, k: number) { const f = (v: number) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))); return `rgb(${f(c >> 16)},${f((c >> 8) & 255)},${f(c & 255)})`; }
function speck(g: C, c: number, n = 26, a = .07) { for (let i = 0; i < n * .6; i++) { g.fillStyle = shade(c, rnd() > .5 ? a : -a); g.beginPath(); g.ellipse(rnd() * 32, rnd() * 32, 1 + rnd() * 2.2, .8 + rnd() * 1.4, rnd() * 3, 0, 7); g.fill(); } }
const rr = (g: C, x: number, y: number, w: number, h: number, r = 2) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const base = (g: C, c: number) => { g.fillStyle = hex(c); g.fillRect(0, 0, 32, 32); };
function paint(g: C, style: string, face: 'top' | 'side' | 'bottom', top: number, side: number) {
  const c = face === 'side' ? side : top; base(g, c);
  switch (style) {
    case 'grass': if (face === 'top') speck(g, top, 22, .05); else { base(g, side); speck(g, side, 26, .08); if (face === 'side') { g.fillStyle = hex(top); g.fillRect(0, 0, 32, 8); for (let x = 0; x < 32; x += 4) { g.fillStyle = hex(top); g.fillRect(x, 8, 4, Math.floor(rnd() * 3) * 2 + 1); } g.fillStyle = shade(top, .16); g.fillRect(0, 0, 32, 2); } } break;
    case 'speck': speck(g, c, 24, .06); break;
    case 'rock': for (let i = 0; i < 7; i++) { g.fillStyle = shade(c, i % 2 ? .08 : -.08); g.fillRect(Math.floor(rnd() * 12) * 2, Math.floor(rnd() * 14) * 2, 6 + Math.floor(rnd() * 5) * 2, 4); } break;
    case 'log': if (face === 'side') { for (let x = 0; x < 32; x += 4) { g.fillStyle = shade(side, (x / 4) % 2 ? -.1 : .06); g.fillRect(x, 0, 4, 32); } for (let i = 0; i < 6; i++) { g.fillStyle = shade(side, -.22); g.fillRect(Math.floor(rnd() * 8) * 4, Math.floor(rnd() * 14) * 2, 2, 6); } } else { g.fillStyle = hex(side); g.fillRect(0, 0, 32, 32); g.fillStyle = hex(top); g.fillRect(3, 3, 26, 26); g.strokeStyle = shade(top, -.16); g.lineWidth = 2; g.strokeRect(8, 8, 16, 16); g.strokeRect(13, 13, 6, 6); } break;
    case 'leaf': for (let i = 0; i < 40; i++) { g.fillStyle = shade(c, [-.1, .07, -.05, .13][i % 4]); g.fillRect(Math.floor(rnd() * 16) * 2, Math.floor(rnd() * 16) * 2, 4, 4); } break;
    case 'plank': for (let y = 0; y < 4; y++) { g.fillStyle = shade(c, -.2); g.fillRect(0, y * 8, 32, 8); g.fillStyle = shade(c, [0, -.05, .06, -.02][y]); const j = (y * 13 + 6) % 30; rr(g, j - 32 + .4, y * 8 + .4, 31.2, 7.2, 1.6); rr(g, j + .4, y * 8 + .4, 31.2, 7.2, 1.6); g.strokeStyle = shade(c, -.09); g.lineWidth = .6; g.beginPath(); g.moveTo(j + 4, y * 8 + 3); g.quadraticCurveTo(j + 12, y * 8 + 5, j + 22, y * 8 + 3.4); g.stroke(); } break;
    case 'cobble': g.fillStyle = shade(c, -.17); g.fillRect(0, 0, 32, 32); for (const [x, y, w, h] of [[.6, .6, 12, 9], [13.4, .6, 9.4, 7.6], [23.6, .6, 8, 11], [.6, 10.4, 8, 10], [9.4, 9.2, 13.4, 10], [23.6, 12.4, 8, 9], [.6, 21.2, 13, 10.2], [14.4, 20, 8.4, 11.4], [23.6, 22.2, 8, 9.2]]) { g.fillStyle = shade(c, (rnd() - .35) * .2); rr(g, x, y, w, h, 3); g.fillStyle = 'rgba(255,255,255,.16)'; rr(g, x + 1.2, y + 1, w - 2.4, 1.6, 1); } break;
    case 'brick': g.fillStyle = shade(c, .5); g.fillRect(0, 0, 32, 32); for (let y = 0; y < 4; y++) for (let x = -1; x < 3; x++) { g.fillStyle = shade(c, (rnd() - .5) * .18); rr(g, x * 16 + (y % 2) * 8 + .7, y * 8 + .7, 14.6, 6.6, 1.8); } break;
    case 'tile': g.fillStyle = shade(c, -.24); g.fillRect(0, 0, 32, 32); for (let y = 3; y >= -1; y--) for (let x = -1; x < 4; x++) { g.fillStyle = shade(c, -.02 + rnd() * .1); g.beginPath(); g.roundRect(x * 8 + ((y + 4) % 2) * 4 + .4, y * 8 - 3, 7.2, 14.2, [0, 0, 3.6, 3.6]); g.fill(); g.strokeStyle = shade(c, -.24); g.lineWidth = .7; g.stroke(); } break;
    case 'marble': g.lineCap = 'round'; speck(g, c, 8, -.03); g.strokeStyle = shade(c, -.1); g.lineWidth = 1; g.beginPath(); g.moveTo(0, 9); g.lineTo(12, 14); g.lineTo(20, 10); g.lineTo(32, 18); g.moveTo(6, 32); g.lineTo(15, 24); g.lineTo(32, 28); g.stroke(); break;
    case 'glass': g.clearRect(0, 0, 32, 32); g.fillStyle = 'rgba(170,235,240,.26)'; g.fillRect(0, 0, 32, 32); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2; g.beginPath(); g.roundRect(1, 1, 30, 30, 4); g.stroke(); g.lineWidth = 1.6; g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.moveTo(7, 14); g.lineTo(14, 7); g.moveTo(8, 20); g.lineTo(12, 16); g.stroke(); break;
    case 'lamp': base(g, 0x7a5a3a); g.fillStyle = '#ffe9a8'; g.fillRect(4, 4, 24, 24); g.fillStyle = '#fff8dc'; g.fillRect(9, 9, 14, 14); g.fillStyle = '#7a5a3a'; g.fillRect(15, 4, 2, 24); g.fillRect(4, 15, 24, 2); break;
    case 'water': g.clearRect(0, 0, 32, 32); g.fillStyle = 'rgba(63,196,221,.8)'; g.fillRect(0, 0, 32, 32); g.strokeStyle = 'rgba(255,255,255,.42)'; g.lineWidth = 1.2; g.lineCap = 'round'; for (const [x, y, w] of [[3, 8, 9], [18, 15, 8], [7, 25, 11]]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 3, x + w, y); g.stroke(); } break;
    case 'iron': paint(g, 'rock', face, top, side); for (const [x, y] of [[4, 6], [18, 4], [10, 16], [22, 18], [6, 25], [18, 26]]) { g.fillStyle = '#d98f5c'; g.fillRect(x, y, 6, 4); g.fillStyle = '#f7c59f'; g.fillRect(x, y, 4, 2); } break;
    case 'gem': { const G = g.createLinearGradient(0, 0, 0, 32); G.addColorStop(0, shade(c, .55)); G.addColorStop(1, shade(c, -.12)); g.fillStyle = G; g.fillRect(0, 0, 32, 32); } break;
    case 'soil': if (face === 'top') { base(g, side); g.fillStyle = hex(top); rr(g, 4, 4, 24, 24, 7); for (let y = 8; y < 27; y += 5.4) { g.strokeStyle = shade(top, -.22); g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath(); g.moveTo(7, y); g.quadraticCurveTo(16, y - 1.6, 25, y); g.stroke(); } } else paint(g, 'plank', 'side', side, side); break;
    case 'forge': paint(g, 'cobble', face, top, side); if (face !== 'top') { g.fillStyle = '#2b2430'; g.fillRect(7, 12, 18, 16); g.fillStyle = '#ff7a2f'; g.fillRect(9, 20, 14, 8); g.fillStyle = '#ffd34d'; g.fillRect(12, 23, 8, 5); } break;
    case 'stall': if (face === 'top') for (let x = 0; x < 4; x++) { g.fillStyle = x % 2 ? '#fff5e6' : hex(top); g.fillRect(x * 8, 0, 8, 32); } else { paint(g, 'plank', 'side', side, side); for (let x = 0; x < 4; x++) { g.fillStyle = x % 2 ? '#fff5e6' : hex(top); g.fillRect(x * 8, 0, 8, 10); g.beginPath(); g.arc(x * 8 + 4, 10, 4, 0, 7); g.fill(); } } break;
    case 'fence': g.clearRect(0, 0, 32, 32); if (face === 'side') { g.fillStyle = hex(side); g.fillRect(2, 4, 6, 28); g.fillRect(24, 4, 6, 28); g.fillStyle = shade(side, -.1); g.fillRect(0, 9, 32, 5); g.fillRect(0, 20, 32, 5); } else { g.fillStyle = hex(side); g.fillRect(0, 12, 32, 8); } break;
  }
}
export function blockTexture() {
  const imgs: Uint8ClampedArray[] = []; const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d', { willReadFrequently: true })!; g.scale(2, 2);
  for (const b of BLOCKS) {
    const L: number[] = []; for (const f of ['top', 'side', 'bottom'] as const) { g.clearRect(0, 0, 32, 32); if (b.style !== 'none') paint(g, b.style, f, b.top, b.side); L.push(imgs.length); imgs.push(g.getImageData(0, 0, S, S).data); }
    layerOf[b.id] = { top: L[0], side: L[1], bottom: L[2] };
  }
  const data = new Uint8Array(S * S * 4 * imgs.length); imgs.forEach((d, i) => data.set(d, i * S * S * 4));
  const t = new THREE.DataArrayTexture(data, S, S, imgs.length); t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
