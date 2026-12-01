const uid = () => globalThis.crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d,12)};
const today=()=>ymd(new Date());
const addDays=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return ymd(d)};
const diff=(a,b)=>Math.round((parse(a)-parse(b))/864e5);
const fmt=s=>s?pad(parse(s).getDate())+'/'+pad(parse(s).getMonth()+1):'';
const fmtFull=s=>s?fmt(s)+'/'+parse(s).getFullYear():'';
function rel(s){const n=diff(s,today());if(n===0)return 'hoje';if(n===1)return 'amanhã';if(n===-1)return 'ontem';return n>0?'em '+n+' dias':'há '+(-n)+' dias'}
function safeUrl(value) {
  let input = String(value || '').trim();
  if (!input) return '';
  if (!/^https?:\/\//i.test(input)) {
    if (/^(?![^:/]+:\d+(?:[/?#]|$))[a-z][a-z0-9+.-]*:/i.test(input)) return '';
    input = 'https://' + input;
  }
  try {
    const url = new URL(input);
    return url.username || url.password ? '' : url.href;
  } catch {
    return '';
  }
}
const hm=m=>m>=60?Math.floor(m/60)+'h'+(m%60?pad(m%60):''):m+'min';
const pct=(a,b)=>b?Math.round(a/b*100):0;

export { uid, esc, pad, ymd, parse, today, addDays, diff, fmt, fmtFull, rel, safeUrl, hm, pct };
