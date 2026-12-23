// The dollar's official rate from the Central Bank of Uzbekistan, which sets it once each working day.
// The last known rate is kept, so the app still has one when the bank's website can't be reached.
// Kept free of imports so tests/ can run it directly.
import type { Redis } from './vault.ts';

export type Rate = { rate: number; date: string }; // so'm for one dollar, and the day it's for
const URL = 'https://cbu.uz/en/arkhiv-kursov-valyut/json/USD/';
const FRESH = 15 * 60; // seconds before asking the bank again

export function readRate(data: unknown): Rate | null {
  const row = Array.isArray(data) ? data.find((r) => r?.Ccy === 'USD') : null;
  const rate = Number(row?.Rate) / Number(row?.Nominal || 1);
  const day = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(row?.Date ?? '');
  return day && rate > 1000 && rate < 1_000_000 ? { rate, date: `${day[3]}-${day[2]}-${day[1]}` } : null;
}

export async function dollarRate(redis: Redis, http: typeof fetch = fetch): Promise<Rate | null> {
  const [saved, fresh] = await redis([['GET', 'money:rate'], ['GET', 'money:rate:fresh']]);
  const old = saved ? (JSON.parse(String(saved)) as Rate) : null;
  if (old && fresh) return old;
  try {
    const res = await http(URL, { signal: AbortSignal.timeout(6000) });
    const now = res.ok ? readRate(await res.json()) : null;
    if (!now) return old;
    await redis([['SET', 'money:rate', JSON.stringify(now)], ['SET', 'money:rate:fresh', 1, 'EX', FRESH]]);
    return now;
  } catch {
    return old;
  }
}
