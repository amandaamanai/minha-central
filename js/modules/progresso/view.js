import { today, addDays, pct, fmt, parse, hm, esc } from '../../core/utils.js';

export function createView({ state, minutesOn, areaName, streak, acc }) {
  function chart(){
    const days=[];for(let i=13;i>=0;i--)days.push(addDays(today(),-i));
    const data=days.map(d=>({d,u:minutesOn(d,'uni'),c:minutesOn(d,'con')}));
    const mx=Math.max(60,...data.map(x=>x.u+x.c)),stepY=mx<=120?30:mx<=300?60:Math.ceil(mx/600)*120,ymax=Math.ceil(mx/stepY)*stepY;
    const W=480,H=220,L=38,R=6,T=10,B=26,pw=W-L-R,ph=H-T-B,bw=pw/14,y=v=>T+ph-v/ymax*ph;
    let s=`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Minutos estudados por dia nos últimos 14 dias, universidade e ${esc(areaName('con'))}">`;
    for(let v=0;v<=ymax;v+=stepY)s+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="#DCE4E7"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${v}</text>`;
    data.forEach((x,i)=>{
      const cx=L+i*bw+bw/2,w=bw*.6;
      if(x.u)s+=`<rect x="${cx-w/2}" y="${y(x.u)}" width="${w}" height="${x.u/ymax*ph}" fill="#2D5BE3"><title>${fmt(x.d)}: universidade ${x.u} min</title></rect>`;
      if(x.c)s+=`<rect x="${cx-w/2}" y="${y(x.u+x.c)}" width="${w}" height="${x.c/ymax*ph}" fill="#0B7F6B"><title>${fmt(x.d)}: concurso ${x.c} min</title></rect>`;
      s+=`<text x="${cx}" y="${H-8}" text-anchor="middle">${parse(x.d).getDate()}</text>`;
    });
    return s+`<text x="${L}" y="9" style="font-size:11px">minutos</text></svg>`;
  }
  function vProg(){
    const from=addDays(today(),-6),wk=state().sessions.filter(x=>x.date>=from).reduce((a,x)=>a+x.min,0),all=state().sessions.reduce((a,x)=>a+x.min,0),q=acc(state().questions);
    const rows=state().subjects.map(s=>({s,a:acc(state().questions.filter(x=>x.subj===s.id)),done:s.topics.filter(t=>t.studied).length,n:s.topics.length,min:state().sessions.filter(x=>x.subj===s.id).reduce((a,x)=>a+x.min,0)}));
    const weak=rows.filter(r=>r.a.t>=5).sort((a,b)=>a.a.p-b.a.p).slice(0,3);
    return `<div class="tiles" style="margin-bottom:16px"><div class="tile"><div class="big">${streak()}</div><div class="small muted">dias seguidos</div></div><div class="tile"><div class="big">${hm(wk)}</div><div class="small muted">nos últimos 7 dias</div></div><div class="tile"><div class="big">${hm(all)}</div><div class="small muted">tempo total</div></div><div class="tile"><div class="big">${q.t?q.p+'%':'—'}</div><div class="small muted">acertos em ${q.t} questões</div></div></div>
    <div class="card"><h2>Últimos 14 dias</h2><div class="legend" style="margin:6px 0 8px"><span><span class="dot" style="background:#2D5BE3"></span>Universidade</span><span><span class="dot" style="background:#0B7F6B"></span>${esc(areaName('con'))}</span></div>${chart()}</div>
    ${weak.length?`<div class="card" style="margin-top:16px"><h2>Pontos para reforçar</h2><p class="muted small" style="margin:4px 0">Menor taxa de acerto, considerando ao menos 5 questões.</p>${weak.map(r=>`<div class="item"><div class="t"><span class="dot" style="background:${esc(r.s.color)}"></span><b>${esc(r.s.name)}</b></div><span class="tag warn">${r.a.p}% de acerto</span></div>`).join('')}</div>`:''}
    <div class="card" style="margin-top:16px"><h2>Por disciplina e matéria</h2>${rows.length?`<div class="overflow"><table><thead><tr><th>Nome</th><th>Conteúdos</th><th>Tempo</th><th>Acertos</th></tr></thead><tbody>${rows.map(r=>`<tr><td><span class="dot" style="background:${esc(r.s.color)}"></span>${esc(r.s.name)}</td><td>${r.done}/${r.n}</td><td>${hm(r.min)}</td><td>${r.a.t?r.a.p+'% ('+r.a.c+'/'+r.a.t+')':'—'}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted" style="margin-top:10px">Cadastre disciplinas e matérias para acompanhar o progresso de cada uma.</p>'}</div>`;
  }
  return vProg;
}
