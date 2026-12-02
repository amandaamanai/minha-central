import { agendaTypes } from '../ganhos/validation.js';
import { types } from '../ganhos/report.js';
import { today, parse, pad, esc, hm } from '../../core/utils.js';

export function createView({ events, areaName, minutesOn, MESES, financeTypes }) {
  function vCal({ calY, calM, calSel }){
    const ev={};const add=(d,k,o)=>{if(!d)return;((ev[d]=ev[d]||{rev:[],tsk:[],exm:[]})[k]).push(o)};
    const kinds = { task: 'tsk', exam: 'exm', rev: 'rev', lesson:'tsk', planned:'tsk',workout:'tsk',habit:'tsk', manual:'tsk', session:'tsk', mock:'tsk', work:'tsk', correction:'tsk', finance:'tsk', 'personal-finance':'tsk' };
    for (const event of events()) {
      if (!kinds[event.kind]) continue;
      add(event.date, kinds[event.kind], { l: event.title, s: event.s?.name || areaName(event.area), c: event.s?.color || '#386075', done: event.done, kind:event.kind, time:event.time, activityId:event.activityId, financial:event.financial, detail:event.detail });
    }
    const first=new Date(calY,calM,1),start=(first.getDay()+6)%7,dim=new Date(calY,calM+1,0).getDate();
    let cells='';['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].forEach(d=>cells+=`<div class="h">${d}</div>`);
    for(let i=0;i<start;i++)cells+='<button class="out" disabled></button>';
    for(let d=1;d<=dim;d++){
      const k=calY+'-'+pad(calM+1)+'-'+pad(d),e=ev[k];
      cells+=`<button data-act="cal-day" data-id="${k}" class="${k===today()?'today ':''}${k===calSel?'sel':''}" aria-label="${d} de ${MESES[calM]}"><span>${d}</span><span class="pls">${e&&e.exm.length?`<i class="pl exm">${e.exm.length}</i>`:''}${e&&e.tsk.length?`<i class="pl tsk">${e.tsk.length}</i>`:''}${e&&e.rev.length?`<i class="pl rev">${e.rev.length}</i>`:''}</span></button>`;
    }
    const e=ev[calSel]||{rev:[],tsk:[],exm:[]},day=parse(calSel),mins=minutesOn(calSel);
    const list=[...e.exm.map(x=>`<div class="item"><div class="t"><span class="tag warn">Prova</span> <b>${esc(x.l)}</b>${x.time?' · '+esc(x.time):''}</div></div>`),...e.tsk.map(x=>`<div class="item"><div class="t"><span class="tag gold">${x.financial ? (types[x.financial]||'Finanças pessoais') : x.kind==='correction'?'Correção MeuGuru':x.kind==='work'?'MeuGuru':({lesson:'Aula',planned:'Planejamento',workout:'Treino',habit:'Hábito',manual:'Compromisso',session:'Sessão',mock:'Simulado'}[x.kind]||'Atividade')}</span> <b${x.done?' style="text-decoration:line-through"':''}>${esc(x.l)}</b><div class="small muted">${esc(x.s)}${x.time?' · '+esc(x.time):''}${x.financial?' · '+esc(x.detail):x.done?' · feita':''}</div>${x.financial?`<button class="sm" ${x.financial==='personal'?'data-pf':'data-fin'}="calendar-link" data-id="${calSel}">Ver calendário financeiro</button>`:''}${x.activityId?`<button class="sm" data-mg="details" data-id="${x.activityId}">Abrir</button>`:''}</div></div>`),...e.rev.map(x=>`<div class="item"><div class="t"><span class="dot" style="background:${esc(x.c)}"></span><span class="tag con">Revisão</span> <b>${esc(x.l)}</b><div class="small muted">${esc(x.s)}</div></div></div>`)];
    return `<div class="integrated-calendar"><div class="card"><div class="row sb" style="margin-bottom:12px"><div class="row"><button class="sm" data-act="cal-prev" aria-label="Mês anterior">←</button><h2 style="min-width:150px;text-align:center">${MESES[calM]} ${calY}</h2><button class="sm" data-act="cal-next" aria-label="Próximo mês">→</button></div><button class="sm" data-act="cal-today">Hoje</button></div>
    <details class="mg-section"><summary>Eventos financeiros na agenda</summary><div class="row">${agendaTypes.map(type=>`<label><input type="checkbox" data-fin="agenda" value="${type}"${financeTypes().includes(type)?' checked':''}> ${types[type]}</label>`).join('')}</div></details>
    <div class="cal">${cells}</div>
    <div class="legend" style="margin-top:12px"><span><i class="pl rev">n</i> revisões</span><span><i class="pl tsk">n</i> atividades</span><span><i class="pl exm">n</i> provas</span></div></div>
    <div class="card" style="margin-top:16px"><div class="row sb"><h2>${day.getDate()} de ${MESES[day.getMonth()].toLowerCase()}${calSel===today()?' (hoje)':''}</h2>${mins?`<span class="tag">${hm(mins)} estudados</span>`:''}</div>${list.length?list.join(''):'<p class="muted" style="margin-top:10px">Nada marcado para este dia.</p>'}</div></div>`;
  }
  return vCal;
}
