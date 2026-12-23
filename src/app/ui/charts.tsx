import { useState } from 'react';
import { money, type Currency, daysIn } from '../money/types';
import { useWidth } from './parts';

/** Spending so far this month against the month before, day by day. */
export function MonthLines({ now, before, cur, name, nameBefore, month }: { now: number[]; before: number[] | null; cur: Currency; name: string; nameBefore: string; month: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const h = 190, top = 26, base = h - 28;
  const days = Math.max(daysIn(month), before?.length ?? 0);
  const max = Math.max(1, ...now, ...(before ?? []));
  const x = (i: number) => 8 + (i * (width - 16)) / (days - 1);
  const y = (v: number) => base - (v / max) * (base - top);
  const line = (list: number[]) => list.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const end = now.length - 1;
  // Both names sit on their own line's far side, so they never cover each other.
  const higher = !before || now[end] >= (before[Math.min(end, before.length - 1)] ?? 0);
  const last = before ? before.length - 1 : 0;
  const near = before && end > days - 8; // the two ends are close: name the earlier month further left
  const spot = near ? Math.round(days * 0.55) : last;
  // Below a rising line there's only room to the right, unless the month is nearly over.
  const beside = x(end) + 95 < width;
  const nameX = beside ? x(end) - (higher ? 30 : 4) : width - 8;
  const pick = (clientX: number, box: DOMRect) => setAt(Math.max(0, Math.min(days - 1, Math.round(((clientX - box.left - 8) / (width - 16)) * (days - 1)))));
  const left = at === null ? 0 : Math.min(Math.max(x(at) - 105, 0), Math.max(0, width - 210));
  return (
    <div ref={ref} className="chart" style={{ height: h }}
      onPointerMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())} onPointerDown={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())} onPointerLeave={() => setAt(null)}>
      {width > 0 && (
        <svg width={width} height={h} role="img" aria-label={`${name}: ${money(now[end] ?? 0, cur)} by day ${end + 1}.${before ? ` ${nameBefore}: ${money(before[last], cur)} in all.` : ''}`}>
          <line x1={8} x2={width - 8} y1={base} y2={base} className="axis" />
          {at !== null && <line x1={x(at)} x2={x(at)} y1={top - 10} y2={base} className="axis" />}
          {before && <path d={line(before)} className="before" />}
          {before && <text x={Math.min(x(spot), width - 8)} y={near ? (higher ? y(before[spot]) + 22 : y(before[spot]) - 12) : y(before[last]) - 10} textAnchor="end">{nameBefore}</text>}
          {end > 0 && <path d={line(now)} className="now" />}
          <circle cx={x(end)} cy={y(now[end] ?? 0)} r={6} className="dot" />
          <text className="strong" x={nameX} textAnchor={beside ? 'start' : 'end'}
            y={higher ? Math.max(14, y(now[end] ?? 0) - 14) : Math.min(base - 6, y(now[end] ?? 0) + 24)}>{name}</text>
          <text x={8} y={h - 6}>1</text>
          <text x={x(14)} y={h - 6} textAnchor="middle">15</text>
          <text x={width - 8} y={h - 6} textAnchor="end">{days}</text>
        </svg>
      )}
      {at !== null && (
        <div className="tip" style={{ left }}>
          <span>By day {at + 1}</span>
          {at <= end && <span><i className="key now" />{name}<b>{money(now[at], cur)}</b></span>}
          {before && <span><i className="key" />{nameBefore}<b>{money(before[Math.min(at, last)], cur)}</b></span>}
        </div>
      )}
    </div>
  );
}

/** "750 000 so'm" as "750" when the chart is in thousands. */
export function scaleOf(values: number[], cur: Currency): { name: string; text: (v: number) => string } {
  const max = Math.max(0, ...values) / 100;
  if (cur === 'USD') return { name: 'dollars', text: (v) => String(Math.round(v / 100)) };
  if (max >= 1e6) return { name: 'million so’m', text: (v) => (v ? (v / 1e8).toFixed(1) : '0') };
  return { name: 'thousand so’m', text: (v) => String(Math.round(v / 1e5)) };
}

export function Columns({ items, cur, on, onPick }: { items: { key: string; name: string; amount: number }[]; cur: Currency; on: string; onPick?: (key: string) => void }) {
  const max = Math.max(1, ...items.map((i) => i.amount));
  const scale = scaleOf(items.map((i) => i.amount), cur);
  return (
    <div className="columns">
      {items.map((i) => {
        const inside = <><span>{scale.text(i.amount)}</span><u style={{ height: Math.max(i.amount ? 3 : 0, (i.amount / max) * 96) }} /><span>{i.name}</span></>;
        const label = `${i.name}: ${money(i.amount, cur)}`;
        return onPick
          ? <button key={i.key} type="button" className={i.key === on ? 'on' : ''} title={label} aria-label={label} onClick={() => onPick(i.key)}>{inside}</button>
          : <div key={i.key} className={i.key === on ? 'on' : ''} title={label}>{inside}</div>;
      })}
    </div>
  );
}
