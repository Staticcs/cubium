// The character picker: used on the title screen and in the game.
import type * as THREE from 'three'; import { LOOKS, COLORS, splitSkin } from '../../shared/looks.ts'; import { portraits } from './actors.ts'; import { el } from './ui.ts';
export function looksPicker(box: HTMLElement, R: THREE.WebGLRenderer, get: () => number, set: (n: number) => void) {
  const pick = (n: number) => { set(n); paint(); };
  const who = LOOKS.map((l, i) => el('button', { type: 'button', role: 'radio', cls: 'face', title: l.name, 'aria-label': l.name, onclick: () => pick(i + splitSkin(get()).color * 100) }, el('img', { alt: '', draggable: 'false' }), el('span', {}, l.name)));
  const dye = COLORS.map((c, i) => el('button', { type: 'button', role: 'radio', cls: 'dye', title: c.name, 'aria-label': c.name + ' outfit', style: i ? `--c:#${c.hex.toString(16).padStart(6, '0')}` : '', onclick: () => pick(splitSkin(get()).char + i * 100) }));
  function paint() { const { char, color } = splitSkin(get()); const pics = portraits(R, LOOKS.map((_, i) => i + color * 100)); who.forEach((b, i) => { (b.firstChild as HTMLImageElement).src = pics[i]; b.setAttribute('aria-checked', String(i === char)); }); dye.forEach((b, i) => b.setAttribute('aria-checked', String(i === color))); }
  box.replaceChildren(el('div', { cls: 'faces', role: 'radiogroup', 'aria-label': 'Character' }, ...who), el('div', { cls: 'dyes', role: 'radiogroup', 'aria-label': 'Outfit color' }, ...dye)); paint();
}
