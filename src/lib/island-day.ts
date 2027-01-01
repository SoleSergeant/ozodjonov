// What one saved day of "My 2027" may hold. No imports, so the tests can load it on its own.
export const PHOTO_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function isDay(id: string) {
  const at = new Date(`${id}T00:00:00Z`);
  return /^2027-\d\d-\d\d$/.test(id) && !Number.isNaN(+at) && at.toISOString().slice(0, 10) === id;
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Keeps only the fields a day has. Returns null when there is nothing worth saving. */
export function cleanDoc(id: string, body: Record<string, unknown>) {
  const line = text(body.line, 400);
  const at = new Date().toISOString();
  if (id === 'seed') return line ? { line, at } : null;
  const photos = (Array.isArray(body.photos) ? body.photos : [])
    .filter((p) => p && PHOTO_ID.test(p.id) && typeof p.thumb === 'string' && p.thumb.length < 20000 && /^data:image\/jpeg;base64,[\w+/=]+$/.test(p.thumb))
    .slice(0, 8)
    .map((p) => ({ id: p.id as string, thumb: p.thumb as string }));
  if (!line && !photos.length) return null;
  const kind = ['win', 'moment', 'mood'].includes(body.kind as string) ? (body.kind as string) : 'moment';
  // The mood sets the weather, so any kind of day can have one. A bright day can also name the land it found.
  const mood = typeof body.mood === 'string' && /^[a-z]{1,20}$/.test(body.mood) ? { mood: body.mood } : {};
  const land = body.mood === 'bright' ? text(body.land, 40) : '';
  return { line, kind, at, ...mood, ...(land ? { land } : {}), ...(photos.length ? { photos } : {}) };
}
