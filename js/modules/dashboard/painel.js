import { addDays, esc, fmt, hm, parse, ymd } from '../../core/utils.js';
import { icon } from '../../components/icons.js';
import { weekDates } from './data.js';

const dayNames=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
const monthLabel=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'});
const dateLabel=new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long'});
const academic=entry=>['uni','con'].includes(entry.area);
const timeMinutes=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
const duration=block=>timeMinutes(block.end)-timeMinutes(block.start);
const button=(id,label,content,pressed='')=>`<button type="button" data-act="dash-date" data-id="${id}" aria-label="${esc(label)}" ${pressed}>${content}</button>`;
const total=(items,read)=>items.reduce((sum,item)=>sum+read(item),0);

function bars(values,label){
  const max=Math.max(1,...values);
  return `<div class="painel-bars" role="img" aria-label="${esc(label+': '+values.join(', '))}">${values.map((value,i)=>
    `<span><i style="--level:${Math.round(100*value/max)}%"></i><small>${dayNames[i]}</small></span>`).join('')}</div>`;
}

export function panel({state,today,selected,events,reviews,demo}){
  const week=weekDates(today), blocks=state.routine.blocks.filter(item=>academic(item)&&item.status!=='Cancelado');
  const weekly=blocks.filter(item=>item.date>=week[0]&&item.date<=week.at(-1));
  const todayBlocks=weekly.filter(item=>item.date===today);
  const sessions=state.sessions.filter(item=>academic(item)&&item.date>=week[0]&&item.date<=week.at(-1));
  const questions=state.questions.filter(item=>academic(item)&&item.date>=week[0]&&item.date<=week.at(-1));
  const first=selected.slice(0,7)+'-01', month=parse(first);
  const end=new Date(month.getFullYear(),month.getMonth()+1,0,12).getDate();
  const previous=ymd(new Date(month.getFullYear(),month.getMonth()-1,1,12));
  const next=ymd(new Date(month.getFullYear(),month.getMonth()+1,1,12));
  const marked=new Set(events.filter(item=>academic(item)&&!item.done&&!['session','mock'].includes(item.kind)).map(item=>item.date));
  const names={lesson:'Aula',exam:'Prova',task:'Atividade',rev:'Revisão',planned:'Bloco',manual:'Compromisso'};
  const daily=events.filter(item=>item.date===selected&&academic(item)&&Object.hasOwn(names,item.kind))
    .sort((a,b)=>(a.time||'24:00').localeCompare(b.time||'24:00'));
  const dailyBlocks=blocks.filter(item=>item.date===selected).sort((a,b)=>a.start.localeCompare(b.start));
  const upcoming=events.filter(item=>academic(item)&&item.kind==='exam'&&!item.done&&item.date>=today)
    .sort((a,b)=>a.date.localeCompare(b.date))[0];
  const qa=total(questions,item=>item.total), correct=total(questions,item=>item.correct);
  const hour=new Date().getHours(), greeting=hour<12?'Bom dia':hour<18?'Boa tarde':'Boa noite';
  return `<div class="painel">
    <div class="painel-main">
      <header class="painel-greeting"><h1>${greeting}${state.settings.displayName.trim()?', '+esc(state.settings.displayName.trim()):''}!</h1>
        <p>Hoje: ${todayBlocks.length} bloco(s) de estudo · ${hm(total(todayBlocks,duration))} planejados</p><nav class="painel-shortcuts" aria-label="Áreas de estudo"><a href="#universidade">Universidade</a><a href="#concurso">Concurso</a></nav></header>
      ${demo?'<div class="card row sb"><span>Demonstração temporária</span><button class="sm" data-act="leave-demo">Voltar aos meus dados</button></div>':''}
      <div class="painel-stats">
        <section class="painel-tile lavender"><h2>Blocos da semana</h2><div class="painel-metrics"><span><strong>${weekly.length}</strong>Planejados</span><span><strong>${weekly.filter(item=>item.status==='Concluído').length}</strong>Concluídos</span></div>
          ${bars(week.map(day=>weekly.filter(item=>item.date===day).length),'Blocos de segunda a domingo')}</section>
        <section class="painel-tile rose"><h2>Horas de estudo</h2><div class="painel-metrics"><span><strong>${hm(total(sessions,item=>item.min))}</strong>Registradas na semana</span><span><strong>${hm(total(weekly,duration))}</strong>Planejadas</span></div>
          ${bars(week.map(day=>total(sessions.filter(item=>item.date===day),item=>item.min)),'Minutos de estudo de segunda a domingo')}</section>
        <section class="painel-tile mint"><h2>Revisões pendentes</h2><div class="painel-metrics"><span><strong>${reviews.length}</strong>Para revisar</span></div><a href="#revisoes">Abrir revisões ${icon('chevron',14)}</a></section>
        <section class="painel-tile blue"><h2>Questões na semana</h2><div class="painel-metrics"><span><strong>${qa}</strong>Respondidas</span><span><strong>${qa-correct}</strong>Erros</span></div></section>
      </div>
      <section class="painel-list">
        <div class="row sb"><h2>Blocos de ${selected===today?'hoje':fmt(selected)}</h2><a href="#agenda">Planejamento semanal</a></div>
        ${dailyBlocks.length?dailyBlocks.map(item=>`<div class="painel-block"><span class="painel-symbol">${icon('book',19)}</span><div><b>${esc(item.title)}</b>
          <p>${item.start}–${item.end} · ${item.area==='uni'?'Universidade':'Concurso'} · ${esc(item.status)}</p></div><button type="button" class="sm" data-rt="block-edit" data-id="${esc(item.id)}">Editar</button></div>`).join(''):
          '<p class="painel-empty">Nenhum bloco de estudo nesta data.</p>'}
        ${upcoming?`<p class="painel-next"><b>Próxima prova</b> · ${fmt(upcoming.date)} · ${esc(upcoming.title)}</p>`:''}
      </section>
    </div>
    <aside class="painel-aside" aria-label="Calendário e agenda">
      <div class="painel-month"><div class="row sb">
        ${button(previous,'Mês anterior','‹')}<h2>${monthLabel.format(month)}</h2>${button(next,'Próximo mês','›')}
      </div><div class="painel-calendar">${dayNames.map(day=>`<span>${day}</span>`).join('')}
        ${'<i></i>'.repeat((month.getDay()+6)%7)}
        ${Array.from({length:end},(_,i)=>{
          const date=addDays(first,i);
          return button(date,dateLabel.format(parse(date)),(i+1)+(marked.has(date)?'<i></i>':''),`aria-pressed="${date===selected}"${date===today?' aria-current="date"':''}`);
        }).join('')}
      </div></div>
      <button class="painel-cta" type="button" data-rt="block-new" data-id="${selected}">Adicionar bloco ${icon('plus',16)}</button>
      <section class="painel-day">
        <div class="row sb"><h2>${dateLabel.format(parse(selected))}</h2>${selected===today?'':button(today,'Voltar para hoje','Hoje')}</div>
        ${daily.length?daily.map(item=>`<article><time>${esc(item.time||'—')}</time><div><b>${esc(item.title)}</b><p>${names[item.kind]}${item.done?' · Concluído':''}</p></div></article>`).join(''):
          '<p class="painel-empty">Dia livre na agenda de estudos.</p>'}
      </section>
      <a class="painel-week-link" href="#agenda">Ver semana completa ${icon('chevron',15)}</a>
    </aside>
  </div>`;
}
