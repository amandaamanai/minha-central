import { today, parse, pad, esc, hm } from '../../core/utils.js';

export function createView({ state, topicsAll, subj, areaName, minutesOn, MESES, nextReview }) {
  function vCal({ calY, calM, calSel }){
    const ev={};const add=(d,k,o)=>{if(!d)return;((ev[d]=ev[d]||{rev:[],tsk:[],exm:[]})[k]).push(o)};
    topicsAll().forEach(x=>{add(nextReview(x.t,x.s),'rev',{l:x.t.name,s:x.s.name,c:x.s.color})});
    state().tasks.forEach(k=>add(k.due,'tsk',{l:k.title,s:(subj(k.subj)||{}).name||areaName(k.area),done:k.done,id:k.id}));
    state().subjects.forEach(s=>{if(s.exam)add(s.exam,'exm',{l:'Prova de '+s.name,s:areaName(s.area)})});
    if(state().settings.conDate)add(state().settings.conDate,'exm',{l:'Prova do '+state().settings.conName,s:areaName('con')});
    const first=new Date(calY,calM,1),start=first.getDay(),dim=new Date(calY,calM+1,0).getDate();
    let cells='';['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].forEach(d=>cells+=`<div class="h">${d}</div>`);
    for(let i=0;i<start;i++)cells+='<button class="out" disabled></button>';
    for(let d=1;d<=dim;d++){
      const k=calY+'-'+pad(calM+1)+'-'+pad(d),e=ev[k];
      cells+=`<button data-act="cal-day" data-id="${k}" class="${k===today()?'today ':''}${k===calSel?'sel':''}" aria-label="${d} de ${MESES[calM]}"><span>${d}</span><span class="pls">${e&&e.exm.length?`<i class="pl exm">${e.exm.length}</i>`:''}${e&&e.tsk.length?`<i class="pl tsk">${e.tsk.length}</i>`:''}${e&&e.rev.length?`<i class="pl rev">${e.rev.length}</i>`:''}</span></button>`;
    }
    const e=ev[calSel]||{rev:[],tsk:[],exm:[]},day=parse(calSel),mins=minutesOn(calSel);
    const list=[...e.exm.map(x=>`<div class="item"><div class="t"><span class="tag warn">Prova</span> <b>${esc(x.l)}</b></div></div>`),...e.tsk.map(x=>`<div class="item"><div class="t"><span class="tag gold">Atividade</span> <b${x.done?' style="text-decoration:line-through"':''}>${esc(x.l)}</b><div class="small muted">${esc(x.s)}${x.done?' · feita':''}</div></div></div>`),...e.rev.map(x=>`<div class="item"><div class="t"><span class="dot" style="background:${esc(x.c)}"></span><span class="tag con">Revisão</span> <b>${esc(x.l)}</b><div class="small muted">${esc(x.s)}</div></div></div>`)];
    return `<div class="card"><div class="row sb" style="margin-bottom:12px"><div class="row"><button class="sm" data-act="cal-prev" aria-label="Mês anterior">←</button><h2 style="min-width:150px;text-align:center">${MESES[calM]} ${calY}</h2><button class="sm" data-act="cal-next" aria-label="Próximo mês">→</button></div><button class="sm" data-act="cal-today">Hoje</button></div>
    <div class="cal">${cells}</div>
    <div class="legend" style="margin-top:12px"><span><i class="pl rev">n</i> revisões</span><span><i class="pl tsk">n</i> atividades</span><span><i class="pl exm">n</i> provas</span></div></div>
    <div class="card" style="margin-top:16px"><div class="row sb"><h2>${day.getDate()} de ${MESES[day.getMonth()].toLowerCase()}${calSel===today()?' (hoje)':''}</h2>${mins?`<span class="tag">${hm(mins)} estudados</span>`:''}</div>${list.length?list.join(''):'<p class="muted" style="margin-top:10px">Nada marcado para este dia.</p>'}</div>`;
  }
  return vCal;
}
