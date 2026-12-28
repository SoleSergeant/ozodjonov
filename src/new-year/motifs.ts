// What a guest can add: a naqsh sewn into the cloth, or a meal set down on it.
// Only meanings that sources agree on are given.
import anor from './art/anor.webp';
import anorChalk from './art/anor-chalk.webp';
import bodom from './art/bodom.webp';
import bodomChalk from './art/bodom-chalk.webp';
import kalampir from './art/kalampir.webp';
import kalampirChalk from './art/kalampir-chalk.webp';
import oy from './art/oy.webp';
import oyChalk from './art/oy-chalk.webp';
import shox from './art/shox.webp';
import shoxChalk from './art/shox-chalk.webp';
import somsa from './art/somsa.webp';
import manti from './art/manti.webp';
import kabob from './art/kabob.webp';
import lagmon from './art/lagmon.webp';
import holva from './art/holva.webp';
import plate from './art/plate-chalk.webp';
import type { Motif } from '../lib/wishes';
import { picture, THREADS, unpack } from './own';

/** `thread` is the colour a naqsh is sewn with. A meal has none. */
type Look = { name: string; about: string; picture: string; chalk: string; thread?: string };
export const motifs: Record<Exclude<Motif, 'own'>, Look> = {
  anor: { name: 'pomegranate', about: 'Pomegranate, for plenty', picture: anor.src, chalk: anorChalk.src, thread: '#df4a2a' },
  bodom: { name: 'almond', about: 'Almond, for life', picture: bodom.src, chalk: bodomChalk.src, thread: '#3b958f' },
  kalampir: { name: 'pepper', about: 'Pepper, against the evil eye', picture: kalampir.src, chalk: kalampirChalk.src, thread: '#df4a2a' },
  oy: { name: 'moon', about: 'Moon, from old suzanis', picture: oy.src, chalk: oyChalk.src, thread: '#e2a32f' },
  shox: { name: 'ram’s horn', about: 'Ram’s horn, for strength', picture: shox.src, chalk: shoxChalk.src, thread: '#3b958f' },
  somsa: { name: 'somsa', about: 'Somsa, from a clay oven', picture: somsa.src, chalk: plate.src },
  manti: { name: 'manti', about: 'Manti, steamed dumplings', picture: manti.src, chalk: plate.src },
  kabob: { name: 'kabob', about: 'Kabob, off the coals', picture: kabob.src, chalk: plate.src },
  lagmon: { name: 'lag‘mon', about: 'Lag‘mon, hand-pulled noodles', picture: lagmon.src, chalk: plate.src },
  holva: { name: 'holva', about: 'Holva, for a sweet year', picture: holva.src, chalk: plate.src },
};

/** How a wish looks, with the guest's own drawing if there is one. Null when it can't be shown. */
export function look(w: { motif: Motif; drawing?: string }): Look | null {
  if (w.motif !== 'own') return motifs[w.motif] ?? null;
  const d = unpack(w.drawing);
  return d && { name: 'naqsh', about: 'Your own naqsh', picture: picture(d), chalk: picture(d, true), thread: THREADS[d.lines[0].thread].colour };
}
