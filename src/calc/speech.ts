// Turns what was said into a calculation, or into something to do.
export type Heard =
  | { do: 'type'; text: string }
  | { do: 'solve' | 'table'; text: string }
  | { do: 'mode'; mode: 'deg' | 'rad' }
  | { do: 'tab'; tab: 'calculate' | 'solve' | 'table' | 'statistics' }
  | { do: 'undo' | 'clear' | 'delete' | 'equals' };

const SMALL = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const isNumber = (w: string) => SMALL.includes(w) || TENS.includes(w) || w === 'hundred' || w === 'thousand' || w === 'million';

/** "two hundred and five point one" → "205.1" */
function numbers(words: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < words.length;) {
    if (!isNumber(words[i]) && words[i] !== 'point') { out.push(words[i++]); continue; }
    let total = 0, part = 0, last = '', any = false;
    for (; i < words.length; i++) {
      const w = words[i];
      if (w === 'and' && any && isNumber(words[i + 1] ?? '') && (last === 'hundred' || last === 'thousand')) continue;
      if (!isNumber(w)) break;
      if (w === 'hundred') part = (part || 1) * 100;
      else if (w === 'thousand' || w === 'million') { total += (part || 1) * (w === 'million' ? 1e6 : 1e3); part = 0; }
      else {
        const v = SMALL.includes(w) ? SMALL.indexOf(w) : (TENS.indexOf(w) + 2) * 10;
        // "twenty five" is 25, but "three four" is two numbers
        if (any && !(last === 'hundred' || last === 'thousand' || last === 'million' || (TENS.includes(last) && v > 0 && v < 10))) break;
        part += v;
      }
      last = w; any = true;
    }
    let text = any ? String(total + part) : /^\d+$/.test(out[out.length - 1] ?? '') ? out.pop()! : '0';
    if (words[i] === 'point') {
      let digits = '', j = i + 1;
      while (j < words.length && (/^\d+$/.test(words[j]) || (SMALL.includes(words[j]) && SMALL.indexOf(words[j]) < 10))) digits += /^\d/.test(words[j]) ? words[j] : SMALL.indexOf(words[j]), j++;
      if (digits) { text += `.${digits}`; i = j; } else if (!any) i++;
      else i = j;
    }
    out.push(text);
  }
  return out;
}

const PHRASES: [RegExp, string][] = [
  [/\b(?:inverse|arc) ?(sine|sin|sign|cosine|cos|tangent|tan)\b/g, ' a$1 '], [/\b(sine|sin|sign|cosine|cos|tangent|tan) inverse\b/g, ' a$1 '],
  [/\b(a?)(?:sine|sign|sin)\b/g, ' $1sin '], [/\b(a?)(?:cosine|cos|cause|because|course)\b/g, ' $1cos '], [/\b(a?)(?:tangent|tan|ten of)\b/g, ' $1tan '],
  [/\bnatural log(?:arithm)?\b|\bl ?n\b/g, ' ln '], [/\blogarithm\b/g, ' log '], [/\blog (?:to )?(?:the )?base (\w+) of\b/g, ' logbase $1 '], [/\blog (?:to )?(?:the )?base (\w+)\b/g, ' logbase $1 '],
  [/\bsquare root\b|√/g, ' root '], [/\b(?:cube|cubed) root\b|∛/g, ' cuberoot '],
  [/\bto the (?:power of|power)\b|\braised to\b|\bto the\b|\^/g, ' power '], [/\bsquared?\b|²/g, ' squared '], [/\bcubed?\b|³/g, ' cubed '],
  [/\ball over\b/g, ' allover '], [/\bdivided? by\b|\bdivide\b|÷/g, ' divide '], [/\bover\b|\bout of\b|\//g, ' over '],
  [/\bmultipl(?:y|ied) by\b|\btimesed by\b|\btimes by\b|\btimes\b|×|\*/g, ' times '], [/\bplus\b|\badd\b|\badded to\b|\+/g, ' plus '],
  [/\bminus\b|\bsubtract\b|\btake away\b|\bnegative\b|−|–|(?<=^|\s)-|-(?=\d)/g, ' minus '],
  [/\b(?:is equal to|equal to|equals|equal)\b|=/g, ' equals '], [/\bchoose\b|\bc\b/g, ' choose '], [/\bpermute\b|\bp\b/g, ' permute '],
  [/\b(?:open|left) (?:bracket|brackets|parenthesis)\b|\(/g, ' open '], [/\b(?:close|closed|right) (?:bracket|brackets|parenthesis)\b|\)/g, ' shut '],
  [/\bpie?\b|π/g, ' pi '], [/\b(?:ex|eggs)\b/g, ' x '], [/\b(?:the )?(?:last |previous )?answer\b|\bans\b/g, ' ans '],
  [/\b(?:a|one) half\b|\bhalf\b/g, ' half '], [/\b(?:one|a) third\b/g, ' third '], [/\b(?:one|a) quarter\b/g, ' quarter '], [/%|\bpercent\b/g, ' percent '],
];
const FILLER = new Set(['of', 'the', 'what', 'is', 'whats', 'calculate', 'work', 'out', 'find', 'me', 'please', 'and', 'by', 'a', 'um', 'uh', 'er', 'so', 'okay', 'ok', 'hey', 'can', 'you', 'tell']);

/** The maths in what was said, such as "four cos pi over six" → "4cos(π/6)". */
export function maths(said: string): string {
  let s = ` ${said.toLowerCase().replace(/(\d),(\d{3})\b/g, '$1$2').replace(/[’',?!;:]|\.(?!\d)/g, '').replace(/(\d)(?=x\b)/g, '$1 ')} `.replace(/\b(\w+)ty-(\w+)\b/g, '$1ty $2');
  for (const [re, to] of PHRASES) s = s.replace(re, to);
  let out = '', open: ('fn' | 'root' | 'power' | 'hand')[] = [];
  const close = (...kinds: string[]) => { while (open.length && kinds.includes(open[open.length - 1])) { out += ')'; open.pop(); } };
  for (const w of numbers(s.split(/\s+/).filter(Boolean))) {
    const fresh = out === '' || /[(+−×÷/=]$/.test(out);
    if (/^a?(sin|cos|tan)$|^ln$|^log$/.test(w)) { close('root', 'power'); if (!fresh) close('fn'); out += w[0] === 'a' ? `${w.slice(1)}⁻¹(` : `${w}(`; open.push('fn'); }
    else if (w === 'logbase') { close('root', 'power'); if (!fresh) close('fn'); out += 'log_'; }
    else if (/log_$/.test(out)) { out += `(${w})(`; open.push('fn'); }
    else if (w === 'root' || w === 'cuberoot') { close('root', 'power'); out += w === 'root' ? '√(' : '∛('; open.push('root'); }
    else if (w === 'squared' || w === 'cubed') {
      const mark = w === 'squared' ? '²' : '³';
      if (/(sin|cos|tan)\($/.test(out)) out = `${out.slice(0, -1)}${mark}(`; // "sine squared thirty"
      else { close('power'); out += mark; }
    } else if (w === 'factorial') out += '!';
    else if (w === 'percent') out += '/100';
    else if (w === 'power') { close('power'); out += '^('; open.push('power'); }
    else if (w === 'over' && open[open.length - 1] === 'power' && /\^\(\d+$/.test(out)) out += '/'; // "to the two over three"
    else if (w === 'over') { close('root', 'power'); out += '/'; }
    else if (w === 'allover') { close('fn', 'root', 'power', 'hand'); out = `(${out})/`; }
    else if (w === 'minus' && fresh) out += '−';
    else if (w === 'plus' && fresh) continue;
    else if (w === 'times' && out === '') out = 'Ans×';
    else if (w === 'plus' || w === 'minus' || w === 'times' || w === 'divide') { close('fn', 'root', 'power'); out += { plus: '+', minus: '−', times: '×', divide: '÷' }[w]; }
    else if (w === 'equals') { close('fn', 'root', 'power', 'hand'); out += '='; }
    else if (w === 'choose') out += 'C';
    else if (w === 'permute') out += 'P';
    else if (w === 'open') { out += '('; open.push('hand'); }
    else if (w === 'shut') { close('fn', 'root', 'power'); if (open.pop()) out += ')'; }
    else if (w === 'half' || w === 'third' || w === 'quarter') out += `(1/${{ half: 2, third: 3, quarter: 4 }[w]})`;
    else if (w === 'pi') out += 'π';
    else if (w === 'ans') out += 'Ans';
    else if (w === 'x' || w === 'e') { close('root', 'power'); out += w; }
    else if (w === 'degrees' || w === 'radians') continue;
    else if (/^\d+(\.\d+)?$/.test(w)) out += /[\d)]$/.test(out) ? `×${w}` : w;
    else if (/^\d+(\.\d+)?x$/.test(w)) out += w;
    else if (!FILLER.has(w)) return '';
  }
  while (open.length) { out += ')'; open.pop(); }
  return out.replace(/\((\d+|x|π)\)(?=$|[+−×÷/=)])/g, (m, n, at, all) => (/[√∛^]$/.test(all.slice(0, at)) ? n : m)).replace(/=$/, '');
}

export function hear(said: string): Heard | null {
  const s = said.toLowerCase().replace(/[.,!?’']/g, '').trim();
  const mode = /^(?:(?:use|switch to|change to|go to|set|in) )?(degrees|radians)(?: mode)?$/.exec(s);
  if (mode) return { do: 'mode', mode: mode[1] === 'degrees' ? 'deg' : 'rad' };
  const tab = /^(?:(?:open|go to|show|switch to) )(?:the )?(calculate|calculator|solve|table|statistics|stats)$/.exec(s);
  if (tab) return { do: 'tab', tab: tab[1] === 'calculator' ? 'calculate' : tab[1] === 'stats' ? 'statistics' : (tab[1] as 'table') };
  if (/^(undo|go back)( that)?$/.test(s)) return { do: 'undo' };
  if (/^(clear|clear all|all clear|start again|start over)$/.test(s)) return { do: 'clear' };
  if (/^(delete|backspace|delete that)$/.test(s)) return { do: 'delete' };
  if (/^(equals|enter|go|equal)$/.test(s)) return { do: 'equals' };
  const job = /^(solve|(?:make |draw |show )?(?:a |the )?table (?:of|for))\s+(?:the )?(?:equation )?(?:y (?:equals|=) )?(.+)$/.exec(said.toLowerCase().trim());
  if (job) { const text = maths(job[2]); return text ? { do: job[1] === 'solve' ? 'solve' : 'table', text } : null; }
  // "times that by five", "add five", "minus two", "divide that by three": carry on from the last answer
  const onto = /^(times|multiply|divide|add|plus|subtract|take away)\s+(?:(?:that|this|it)\s+)?(?:by\s+|to (?:that|it)\s+)?(.+)$/.exec(s);
  if (onto) {
    const b = maths(onto[2]); const op = { t: '×', m: '×', d: '÷', a: '+', p: '+', s: '−' }[onto[1] === 'take away' ? 's' : onto[1][0] as 't'];
    return b ? { do: 'type', text: `Ans${op}${/[+−]/.test(b) && op !== '+' ? `(${b})` : b}` } : null;
  }
  const text = maths(said);
  return text ? { do: 'type', text } : null;
}
