import { pct, esc } from '../../core/utils.js';
import { icon } from '../../components/icons.js';

export function createView({ state, streak }) {
  function achData(){
    const mins=state().sessions.reduce((a,x)=>a+x.min,0),revs=state().subjects.reduce((a,s)=>a+s.topics.reduce((b,t)=>b+((t.revs||[]).length),0),0),qs=state().questions.reduce((a,q)=>a+q.total,0)+state().mocks.reduce((a,m)=>a+m.total,0),st=streak(),done=state().tasks.filter(k=>k.done).length,str=state().subjects.reduce((a,s)=>a+s.topics.filter(t=>t.studied).length,0);
    return [
      ['Primeiro passo','Estude o primeiro conteúdo',str,1],['Em ritmo','Estude 10 conteúdos',str,10],
      ['3 dias seguidos','Estude três dias seguidos',st,3],['Uma semana inteira','Estude sete dias seguidos',st,7],['Hábito firme','Estude 30 dias seguidos',st,30],
      ['10 horas','Acumule 10 horas de estudo',Math.floor(mins/60),10],['50 horas','Acumule 50 horas de estudo',Math.floor(mins/60),50],['100 horas','Acumule 100 horas de estudo',Math.floor(mins/60),100],
      ['Memória treinada','Faça 25 revisões',revs,25],['Revisão de ferro','Faça 100 revisões',revs,100],
      ['100 questões','Resolva 100 questões',qs,100],['500 questões','Resolva 500 questões',qs,500],
      ['Entregas em dia','Conclua 10 atividades',done,10]
    ].map(a=>({n:a[0],d:a[1],cur:a[2],goal:a[3],ok:a[2]>=a[3]}));
  }
  function vConq(){
    const A=achData(),ok=A.filter(a=>a.ok).length,mins=state().sessions.reduce((a,x)=>a+x.min,0),pts=Math.floor(mins/10)+state().subjects.reduce((a,s)=>a+s.topics.reduce((b,t)=>b+((t.revs||[]).length)*5+(t.studied?10:0),0),0)+ok*50,lvl=Math.floor(Math.sqrt(pts/40))+1,base=40*(lvl-1)*(lvl-1),next=40*lvl*lvl;
    return `<div class="card" style="margin-bottom:16px"><div class="lvl"><div class="big">Nível ${lvl}</div><div style="flex:1 1 200px"><div class="bar"><i style="width:${pct(pts-base,next-base)}%;background:var(--ink)"></i></div><div class="small muted" style="margin-top:6px">${pts} pontos · faltam ${next-pts} para o nível ${lvl+1}</div></div></div><p class="hint">Pontos: 1 por 10 minutos estudados, 10 por conteúdo, 5 por revisão e 50 por conquista.</p></div>
    <div class="row sb" style="margin-bottom:10px"><h2>Conquistas</h2><span class="tag gold">${ok} de ${A.length}</span></div>
    <div class="grid">${A.map(a=>`<div class="card ach${a.ok?'':' lock'}"><span class="bub">${icon('trophy',18)}</span><div style="flex:1;min-width:0"><b>${esc(a.n)}</b><div class="small muted">${esc(a.d)}</div>${a.ok?'<div class="small" style="color:var(--con);font-weight:700;margin-top:4px">Conquistada</div>':`<div class="bar" style="margin-top:8px;height:6px"><i style="width:${pct(a.cur,a.goal)}%;background:var(--gold)"></i></div><div class="small muted" style="margin-top:4px">${Math.min(a.cur,a.goal)} de ${a.goal}</div>`}</div></div>`).join('')}</div>`;
  }
  return { vConq, achData };
}
