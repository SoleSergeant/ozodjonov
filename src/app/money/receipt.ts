// Finds the amount, date and shop in the text read from a payment screen (Uzbek, Russian or English).
import { amountOf } from './parse.ts';
import type { Currency } from './types.ts';

export type Receipt = {
  amounts: { amount: number; cur: Currency; label: 'total' | 'amount' | '' }[]; // likeliest first
  sure: boolean; // false: the owner has to choose
  shop: string; date: string; time: string;
};

const Q = "['‘’ʻʼ`´]?";
const TOTAL = /jami|жами|итого|всего|total|к оплате|umumiy|умумий/i;
const AMOUNT = new RegExp(`summa|сумма|miqdor|миқдор|amount|to${Q}lov|тўлов|оплат|paid|spisano|списан|yechil`, 'i');
const SKIP = /komiss|комисс|fee|qoldiq|қолдиқ|баланс|остат|balan[sc]|cashback|keshb|кешб|кэшб|qqs|ққс|ндс|vat|chegirma|скидк|discount/i;
const SHOP = new RegExp(`^(?:do${Q}kon|дўкон|магазин|shop|merchant|store|qabul qiluvchi|қабул қилувчи|получатель|recipient|savdo nuqtasi|савдо нуқтаси|torговая точка|торговая точка|xizmat|услуга)\\s*[:\\-–]?\\s*(.*)$`, 'i');
const CURRENCY = new RegExp(`so${Q}m|сум|сўм|uzs|\\bsum\\b|\\$|usd`, 'i');
const NUMBER = new RegExp(`(\\$\\s*)?(?<![\\d.,*+])(\\d{1,3}(?:[ \\u00a0.,]\\d{3})+(?:[.,]\\d{2})?|\\d+(?:[.,]\\d{1,2})?)(?![\\d*])\\s*(so${Q}m|сум|сўм|uzs|sum|usd|\\$)?`, 'gi');

const strip = (line: string) => line
  .replace(/\+?998[\s()\-]*\d{2}[\s()\-]*\d{3}[\s\-]*\d{2}[\s\-]*\d{2}/g, ' ') // phone numbers
  .replace(/\d{4}[\s*•xX·]*(?:[*•xX·]{2,}[\s*•xX·]*)+\d{0,4}|(?:\d{4}[ ]){3}\d{4}/g, ' ') // card numbers
  .replace(/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/g, ' ') // dates
  .replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, ' '); // times

export function readReceipt(text: string): Receipt {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const found = new Map<string, Receipt['amounts'][number] & { score: number }>();
  let shop = '';
  lines.forEach((line, i) => {
    // The label may stand on its own line above the value.
    const label = /\d/.test(strip(line)) && !/\p{L}{3}/u.test(line.replace(CURRENCY, '')) ? `${lines[i - 1] ?? ''} ${line}` : line;
    if (!SKIP.test(label)) {
      for (const m of strip(line).matchAll(NUMBER)) {
        const amount = amountOf(m[2]);
        const marked = !!(m[1] || m[3]);
        const kind = TOTAL.test(label) ? 'total' : AMOUNT.test(label) ? 'amount' : '';
        // A bare number counts only with a label, or when written like money ("64 500").
        if (!amount || (!marked && !kind && !/\d[ \u00a0]\d{3}/.test(m[2])) || (!marked && amount < 10000)) continue;
        const cur: Currency = m[1] || /\$|usd/i.test(m[3] ?? '') ? 'USD' : 'UZS';
        const score = (kind === 'total' ? 4 : kind ? 2 : 0) + (marked ? 1 : 0);
        const old = found.get(cur + amount);
        if (!old || old.score < score) found.set(cur + amount, { amount, cur, label: kind, score });
      }
    }
    const s = SHOP.exec(line);
    if (s && !shop) shop = (s[1] || (/\d{3}/.test(lines[i + 1] ?? '') ? '' : lines[i + 1] ?? '')).trim().slice(0, 60);
  });
  const amounts = [...found.values()].sort((a, b) => b.score - a.score || b.amount - a.amount).slice(0, 4);
  const d = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b/.exec(text);
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  const date = iso ? iso[0] : d ? `${d[3].length === 2 ? `20${d[3]}` : d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}` : '';
  const time = /\b([01]?\d|2[0-3]):([0-5]\d)\b/.exec(text);
  return {
    amounts: amounts.map(({ amount, cur, label }) => ({ amount, cur, label })),
    sure: amounts.length === 1 || (amounts.length > 1 && amounts[0].score > amounts[1].score && amounts[0].score >= 2),
    shop,
    date: Number.isNaN(+new Date(date)) ? '' : date,
    time: time ? `${time[1].padStart(2, '0')}:${time[2]}` : '',
  };
}
