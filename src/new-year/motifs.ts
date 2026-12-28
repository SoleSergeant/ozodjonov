// The five flowers. Only meanings that sources agree on are given.
import anor from './art/anor.webp';
import anorChalk from './art/anor-chalk.webp';
import bodom from './art/bodom.webp';
import bodomChalk from './art/bodom-chalk.webp';
import lola from './art/lola.webp';
import lolaChalk from './art/lola-chalk.webp';
import kalampir from './art/kalampir.webp';
import kalampirChalk from './art/kalampir-chalk.webp';
import gul from './art/gul.webp';
import gulChalk from './art/gul-chalk.webp';
import type { Motif } from '../lib/wishes';

export const motifs: Record<Motif, { name: string; about: string; sewn: string; chalk: string; thread: string }> = {
  anor: { name: 'pomegranate', about: 'Anor, the pomegranate. A wish for plenty.', sewn: anor.src, chalk: anorChalk.src, thread: '#df4a2a' },
  bodom: { name: 'almond', about: 'Bodom, the almond. A wish for life.', sewn: bodom.src, chalk: bodomChalk.src, thread: '#3b958f' },
  lola: { name: 'tulip', about: 'Lola, the tulip that covers the hills in spring.', sewn: lola.src, chalk: lolaChalk.src, thread: '#df4a2a' },
  kalampir: { name: 'pepper', about: 'Kalampir, the pepper. It keeps the evil eye away.', sewn: kalampir.src, chalk: kalampirChalk.src, thread: '#df4a2a' },
  gul: { name: 'flower', about: 'Gul, simply a flower.', sewn: gul.src, chalk: gulChalk.src, thread: '#d86a63' },
};
