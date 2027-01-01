// What the saved days mean: dates, the weather each one makes, and what the ship has earned. No page code here.
import { MOODS } from './moods.js';

export const DAYS = 365, MAX_PHOTOS = 8;
const START = Date.UTC(2027, 0, 1), DAY = 864e5;
export const dateOf = i => new Date(2027, 0, 1 + i);
export const idOf = i => new Date(START + i * DAY).toISOString().slice(0, 10);
export const idxOf = id => { const m = /^2027-(\d\d)-(\d\d)$/.exec(id); if (!m) return -1; const i = Math.round((Date.UTC(2027, m[1] - 1, +m[2]) - START) / DAY); return i >= 0 && i < DAYS && idOf(i) === id ? i : -1; };
export const todayIdx = (d = new Date()) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - START) / DAY);

/** One saved day, made safe to draw. Days from before the ship have no mood unless they were a mood. */
export function readDay(id, v) {
  const i = idxOf(id); if (i < 0 || !v) return null;
  const mood = Object.hasOwn(MOODS, v.mood) ? v.mood : null, photos = Array.isArray(v.photos) ? v.photos : v.photo ? [{ id: v.photo, thumb: v.thumb }] : [];
  return {
    i, line: String(v.line || '').slice(0, 400), kind: ['win', 'moment', 'mood'].includes(v.kind) ? v.kind : 'moment', mood, land: mood === 'bright' ? String(v.land || '').slice(0, 40) : '',
    pics: photos.filter(p => p && /^[\w.-]+$/.test(p.id || '') && /^data:image\/jpeg;base64,[\w+/=]+$/.test(p.thumb || '')).slice(0, MAX_PHOTOS).map(p => ({ id: p.id, thumb: p.thumb })),
  };
}

export const isRaid = e => e.mood === 'bright' && e.kind === 'win';
const WEATHER = { stormy: 'storm', calm: 'calm', tender: 'tender', tired: 'tired' };
// A day without a mood keeps yesterday's weather, settled.
const AFTER = { stormy: 'calm', bright: 'open', calm: 'calm', tender: 'tender', tired: 'tired' };

/** storm, calm, tender, tired, open, land, raid, night or last. */
export function sceneOf(days, i) {
  if (i === DAYS - 1) return 'last';
  const e = days.find(x => x.i === i), before = days.find(x => x.i === i - 1);
  if (e && e.mood === 'bright') return isRaid(e) ? 'raid' : 'land';
  const s = e && e.mood ? WEATHER[e.mood] : before && before.mood ? AFTER[before.mood] : 'open';
  return dateOf(i).getMonth() === 11 && s !== 'storm' ? 'night' : s;
}

export function tally(days, i) {
  const past = days.filter(e => e.i <= i);
  return { wins: past.filter(e => e.kind === 'win').length, raids: past.filter(isRaid).length, moments: past.filter(e => e.kind === 'moment').length };
}

/** Good days from before day i: bright ones, or wins when there are none. */
export function memories(days, i) {
  const past = days.filter(e => e.i < i), bright = past.filter(e => e.mood === 'bright');
  return bright.length ? bright : past.filter(e => e.kind === 'win');
}
