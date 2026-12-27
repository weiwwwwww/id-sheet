// Preview only. A single changed span, bounded by matching text on both ends.
// Never align values from missing or duplicate keys. Keep the original strings intact.
let segmenter;
const units = value => {
  if (/^[\x20-\x7e]*$/.test(value)) return value;
  if (typeof Intl.Segmenter !== 'function') return [value];
  segmenter ??= new Intl.Segmenter('en', {granularity:'grapheme'});
  return Array.from(segmenter.segment(value), part => part.segment);
};
export function changedSpan(a,b) {
  if (!a || !b || a === b) return null;
  const x=units(a), y=units(b), limit=Math.min(x.length,y.length);
  let l=0, r=0;
  // When "0007" becomes "07", show that the *leading* zeros were lost.
  if (/^0\d+$/.test(a) && /^\d+$/.test(b) && a.length > b.length &&
      a.endsWith(b) && /^0+$/.test(a.slice(0,a.length-b.length))) r=y.length;
  while (l < limit-r && x[l]===y[l]) ++l;
  while (r < limit-l && x[x.length-r-1]===y[y.length-r-1]) ++r;
  const split = data => {
    const slice=(i,j)=>typeof data==='string' ? data.slice(i,j) : data.slice(i,j).join('');
    const end=data.length-r;
    return {before:slice(0,l), changed:slice(l,end), after:slice(end,data.length)};
  };
  return [split(x),split(y)];
}

export function initialView(hash,locale) {
  const [_, language, compare] = /^#(zh|en)(\/compare)?$/.exec(hash) || [];
  return {
    zh:language ? language==='zh' : /^zh\b/i.test(locale),
    checking:Boolean(compare || hash==='#compare')
  };
}
