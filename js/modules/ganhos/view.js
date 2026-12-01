import { esc, addDays, parse, today, diff } from '../../core/utils.js';
import { icon } from '../../components/icons.js';
import { stamp, monthLabel } from '../meuguru/dates.js';
import { money, localTime } from '../meuguru/model.js';
import { field, select, periodFields } from '../meuguru/forms.js';
import { activityBalance, goalKinds, monthStart, nextMonth, periodShortcuts, sum, withdrawalBalance } from './model.js';
import { between, ledger, goalProgress, series, totals, types, queryLedger, upcomingFinance } from './report.js';
import { agendaTypes } from './validation.js';

export const action = (name,label,id='',style='sm') => `<button type="button" class="${style}" data-fin="${name}"${id?` data-id="${esc(id)}"`:''}>${label}</button>`;
const activityLink = id => `<button type="button" class="sm" data-mg="details" data-id="${esc(id)}">Abrir atividade</button>`;
const empty = message => `<p class="muted mg-empty">${message}</p>`;
const metrics = values => `<div class="mg-metrics mg-metrics-primary" data-metric-count="${values.length}">${values.map(([label,value,tone])=>`<div class="tile${tone?' fin-tone-'+tone:''}"><span class="small muted">${label}</span><strong>${money(value)}</strong></div>`).join('')}</div>`;
const table = (headers,rows) => rows.length?`<div class="overflow fin-table"><table><thead><tr>${headers.map(title=>`<th scope="col">${title}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`:empty('Nenhum registro para estes filtros.');
const row = (...cells) => '<tr>'+cells.map(value=>'<td>'+value+'</td>').join('')+'</tr>';
const card = (title,body) => `<section class="card mg-section"><h3>${title}</h3>${body}</section>`;
export const financeTabs={overview:'Resumo',releases:'Liberações',withdrawals:'Saques',calendar:'Calendário',goals:'Metas',history:'Histórico'};
export const brDay = value => value ? stamp(value.slice(0,10)) : '';
export function dayField(label,name,value,required=false) {
  return field(label+' (DD/MM/AAAA)',name,brDay(value),'text','placeholder="DD/MM/AAAA"'+(required?' required':''));
}

function releaseRows(state, candidates) {
  const now=localTime();
  return table(['Atividade','Valor líquido','Entrega','Previsão','Prazo','Status','Ações'],candidates.map(item=>{
    const current=activityBalance(state.finance,item,now);
    const days=diff(item.release.slice(0,10),now.slice(0,10));
    return row(`<b>${esc(item.title)}</b><br><small>${esc(item.code||'Sem código')}</small>`,money(item.cents),stamp(item.delivered),stamp(item.release),
      days<0?`${-days} dia(s) após a previsão`:days===0?'Hoje':`${days} dia(s)`,
      `<span class="tag ${current.divergent||(current.release&&current.release.cents!==item.cents)||(!current.release&&item.release<=now)?'warn':'gold'}">${current.release?.cents!==undefined && current.release.cents!==item.cents?'Em divergência':current.status}</span>`,
      `<div class="row">${current.release ? action('reverse-release','Estornar',current.release.id) : action('confirm-release','Confirmar',item.id)}
      ${!current.release?action('forecast','Ajustar previsão',item.id):''}
      ${action(current.divergent?'resolve':'divergence',current.divergent?'Resolver divergência':'Registrar divergência',item.id)}${activityLink(item.id)}</div>`);
  }));
}

function withdrawalsView(state) {
  const {finance}=state;
  const rows=finance.withdrawals.slice().sort((a,b)=>b.at.localeCompare(a.at)).map(item=>{
    const balance=withdrawalBalance(finance,item);
    return row(stamp(item.at),stamp(item.expected),money(item.cents),money(balance.received),money(balance.pending),
      item.cancelledAt?'Cancelado':balance.pending?'Aguardando confirmação':'Recebido',
      `<div class="row">${action('withdrawal-detail','Histórico',item.id)}${balance.pending?action('receive','Confirmar recebimento',item.id)+action('cancel','Cancelar saldo pendente',item.id):''}</div>`);
  });
  return card('Solicitações de saque',`<div class="row">${action('withdraw','Registrar saque','','pri')}${action('withdraw-all','Registrar saque integral')}${action('receive-any','Confirmar recebimento')}</div>
    ${table(['Solicitação','Previsão','Solicitado','Recebido','Pendente','Status','Ações'],rows)}`);
}

function chart(title,entries,label=format=>format) {
  const max=Math.max(1,...entries.flatMap(([,a,b])=>[a,b||0]));
  return card(title,entries.length?`<div class="fin-chart">${entries.map(([key,a,b])=>`<div class="fin-chart-row">
    <b>${esc(label(key))}</b><div><div class="bar" aria-label="Produção ou realizado"><i style="width:${a/max*100}%"></i></div>
    ${b===undefined?'':`<div class="bar secondary" aria-label="Recebimento ou meta"><i style="width:${b/max*100}%"></i></div>`}</div>
    <small>${money(a)}${b===undefined?'':' / '+money(b)}</small></div>`).join('')}</div>`:empty('Nenhum valor neste período.'));
}

function summary(state,range,mode,shortcut) {
  const {work,finance}=state;
  const report=totals(work,finance,range.start,range.end);
  const graph=series(work,finance,range.start,range.end);
  const months=graph.months.filter(item=>item.month>=range.start.slice(0,7)&&item.month<=range.end.slice(0,7));
  const tableRows=months.map(item=>row(monthLabel(item.month),item.count,money(item.produced),money(item.released),money(item.received),item.goal?money(item.goal):'—',item.goal?Math.round(item.produced/item.goal*100)+'%':'—'));
  const pending=finance.withdrawals.filter(item=>withdrawalBalance(finance,item).pending);
  const dueToday=pending.filter(item=>item.expected===today()).length;
  return `<div class="row fin-shortcuts" role="group" aria-label="Atalhos de período">${Object.entries(periodShortcuts).map(([id,label])=>`<button type="button" class="sm${id===shortcut?' pri':''}" data-fin="period-shortcut" data-id="${id}" aria-pressed="${id===shortcut}">${label}</button>`).join('')}</div>
    <form id="fin-period" class="card mg-section"><div class="fin-fields">
    ${select('Tipo de período','mode',[['month','Mês'],['year','Ano'],['custom','Intervalo personalizado']],mode)}
    ${mode==='custom'?dayField('De','start',range.start,true)+dayField('Até','end',range.end,true):
      mode==='year'?field('Ano','periodYear',range.start.slice(0,4),'number','min="1000" max="9998" required'):periodFields(range.start.slice(0,7))}
    <button type="submit" class="sm">Aplicar período</button></div><p class="fin-form-error mg-error" role="alert"></p></form>
    ${card('Movimentação do período',metrics([['Produzido',report.produced,'production'],['Recebido',report.received,'received'],['Valor médio por atividade',report.average,'production']])+`<p class="small muted">${report.count} atividade(s) entregue(s) · ${stamp(range.start)} a ${stamp(range.end)}</p>`)}
    ${card('Posição atual',metrics([['Previsto em atividades não entregues',report.forecast],['Aguardando liberação',report.waiting,'waiting'],['Previsão atingida, sem confirmação',report.reached,'waiting'],['Disponível para saque',report.available,'received'],['Saque solicitado, pendente',report.pending,'withdrawal'],['Diferenças em conferência',report.excess,'divergence']])+'<p class="small muted">Os saldos atuais incluem todos os períodos. Diferenças ficam em conferência, separadas dos valores conciliados.</p>')}
    ${report.reached||pending.length||report.divergent?card('Acompanhar',`<div class="row"><span class="fin-event fin-pending">${report.divergent} divergência(s) · ${pending.length} saque(s) pendente(s) · ${dueToday} recebimento(s) previsto(s) para hoje</span>
    ${action('tab','Revisar liberações','releases')}${action('tab','Revisar saques','withdrawals')}${action('tab','Abrir histórico','history')}</div>`):''}
    <div class="mg-charts">${chart('Produção por dia',graph.daily,stamp)}${chart('Produção por semana',graph.weekly,stamp)}
    ${chart('Produção e recebimentos por mês',months.slice().reverse().map(item=>[item.month,item.produced,item.received]),monthLabel)}
    ${chart('Produção e meta mensal',months.filter(item=>item.goal).slice().reverse().map(item=>[item.month,item.produced,item.goal]),monthLabel)}</div>
    ${card('Resumo mensal',table(['Mês','Entregas','Produzido','Liberado','Recebido','Meta','Atingido'],tableRows))}`;
}

function calendarView(state,calendar) {
  const {month,day,span:windowDays,kinds,focus}=calendar;
  const first=monthStart(month),end=nextMonth(first);
  const allRows=ledger(state.work,state.finance);
  const current=today();
  const rows=allRows.filter(item=>kinds.includes(item.type));
  const focusedRows=rows.filter(item=>focus==='release' ? item.type==='forecast' : focus==='receipt' ? item.expectedReceipt : true);
  const timeline=focusedRows.filter(item=>windowDays ? between(item.date,current,addDays(current,windowDays-1)) : item.date===day).slice().reverse();
  const expectedToday=allRows.filter(item=>item.type==='forecast' && item.date===current);
  const periodSummary = [7,15,30].map(days=>{
    const result=upcomingFinance(allRows,current,days);
    return `<div class="tile"><h4>Próximos ${days} dias</h4><div class="row">
      ${action('calendar-summary','Liberações previstas '+money(result.release),days+'-release','sm fin-tone-waiting')}
      ${action('calendar-summary','Recebimentos previstos '+money(result.receipt),days+'-receipt','sm fin-tone-withdrawal')}</div></div>`;
  }).join('');
  const mapped=new Map();
  for (const item of rows) {
    if (item.date<first||item.date>=end) continue;
    if (!mapped.has(item.date)) mapped.set(item.date,new Map());
    const total=mapped.get(item.date);
    total.set(item.type,(total.get(item.type)||0)+item.cents);
  }
  const label = {forecast:'Prev.',release:'Lib.',withdrawal:'Saque',receipt:'Rec.',pending:'Pend.'};
  const cells=[];
  for (let date=first;date<end;date=addDays(date,1)) {
    cells.push(`<button type="button" class="${date===current && mapped.get(date)?.has('forecast')?'fin-due-today':''}" data-fin="day" data-id="${date}" aria-pressed="${date===day}" aria-label="${stamp(date)}">
      <b>${Number(date.slice(8))}</b>${[...(mapped.get(date)||[])].map(([type,cents])=>`<span class="fin-event fin-${type}"><span>${label[type]}</span> ${money(cents)}</span>`).join('')}</button>`);
  }
  const entries=agendaTypes.filter(type=>timeline.some(item=>item.type===type)).map(type=>`<span class="fin-event fin-${type}">${types[type]} ${money(sum(timeline.filter(item=>item.type===type)))}</span>`);
  return `<section class="card mg-section"><h3>Previsões a acompanhar</h3>
    <p class="small muted">Liberações e recebimentos previstos são exibidos separadamente. O resumo inclui todos os tipos de previsão, independentemente dos filtros do calendário.</p>
    ${expectedToday.length?`<div class="fin-today-notice">${action('calendar-summary','Liberações previstas para hoje · '+money(sum(expectedToday)),'1-release','sm fin-tone-waiting')}</div>`:''}
    <div class="mg-metrics" data-metric-count="3">${periodSummary}</div></section>
    <section class="card mg-section"><div class="row sb"><h3>${esc(monthLabel(first.slice(0,7)))}</h3><div class="row">
    ${action('month','Anterior','-1')}${action('today','Hoje')}${action('month','Próximo','1')}</div></div>
    <div class="row">${agendaTypes.map(type=>`<label class="fin-event fin-${type}"><input type="checkbox" data-fin="kind" value="${type}"${kinds.includes(type)?' checked':''}> ${types[type]}</label>`).join('')}</div>
    <details><summary>Mostrar também na Agenda integrada</summary><div class="row">${agendaTypes.map(type=>`<label><input type="checkbox" data-fin="agenda" value="${type}"${state.finance.preferences.agenda.includes(type)?' checked':''}> ${types[type]}</label>`).join('')}</div></details>
    <div class="fin-calendar"><div class="fin-calendar-grid">${['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(label=>`<span>${label}</span>`).join('')}
    ${'<span></span>'.repeat((parse(first).getDay()+6)%7)}${cells.join('')}</div></div></section>
    ${card(windowDays?(windowDays===1?'Previsões para hoje':`Próximos ${windowDays} dias`):`Eventos de ${stamp(day)}`,
      `<div class="row">${[7,15,30].map(value=>action('span','Próximos '+value+' dias',String(value))).join('')}</div><div class="row">${entries.join('')}</div>
      ${focus?`<p class="small muted">Mostrando ${focus==='release'?'liberações previstas':'recebimentos previstos'}.</p>`:''}${eventTable(timeline,true)}`) }`;
}

function eventTable(entries,actions=false) {
  return table(['Data','Evento','Código / atividade','Valor','Status','Observações',...(actions?['Ações']:[])],entries.map(item=>row(
    stamp(item.at),types[item.type],esc([item.code,item.title].filter(Boolean).join(' · ')||'—'),money(item.cents),esc(item.status),esc(item.notes),
    ...(actions?[`<div class="row">${item.type==='forecast'?action('confirm-release','Confirmar liberação',item.id):''}
    ${item.type==='withdrawal'?action('withdrawal-detail','Abrir saque',item.id):''}
    ${item.type==='receipt'?action('receipt-detail','Abrir recebimento',item.id):''}
    ${item.ids.map(activityLink).join('')}</div>`]:[])
  )));
}

function historyView(state,filters) {
  const events=ledger(state.work,state.finance);
  const rows=queryLedger(events,filters);
  const status=[...new Set(events.map(item=>item.status))].sort().map(value=>[value,value]);
  return card('Histórico financeiro',`<form id="fin-history">
    <div class="fin-fields">
    ${field('Código ou título','query',filters.query,'search')}${dayField('De','start',filters.start)}${dayField('Até','end',filters.end)}
    ${select('Tipo de evento','type',Object.entries(types),filters.type,'Todos')}${select('Status financeiro','status',status,filters.status,'Todos')}
    ${field('Valor mínimo (R$)','min',filters.minText)}${field('Valor máximo (R$)','max',filters.maxText)}<button class="sm" type="submit">Filtrar</button></div>
    <p class="fin-form-error mg-error" role="alert"></p></form>
    <div class="row">${[['history','Histórico'],['activities','Atividades'],['withdrawals','Saques'],['receipts','Recebimentos']].map(([id,label])=>action('csv','CSV de '+label.toLowerCase(),id)).join('')}</div>${eventTable(rows,true)}`);
}

function goalsView(state,date) {
  const key=date.slice(0,7);
  const legacy = key===today().slice(0,7) && state.work.preferences.goal ? {monthly:state.work.preferences.goal} : undefined;
  const record=state.finance.goals.find(item=>item.month===key) || legacy;
  const weekdays=record?.weekdays||state.finance.preferences.weekdays;
  const results=Object.entries(goalKinds).map(([id,label])=>[id,label,goalProgress(state.work,state.finance,record,date,today(),id)]);
  const rows=results.map(([,label,result])=>{
    return row(label,result.target?money(result.target):'Desativada',money(result.actual),result.target?result.percent+'%':'—',money(result.remaining),
      result.available,result.average===null?'Sem dias restantes':money(result.average),result.projected===null?'—':money(result.projected));
  });
  const previous=state.finance.goals.some(item=>item.month===nextMonth(date,-1).slice(0,7));
  const cards=results.map(([id,label,result])=>{
    const percentage=result.target?result.percent+'%':'Desativada';
    return `<div class="tile fin-goal ${id==='receipt'?'fin-tone-received':'fin-tone-production'}"><h4>${label}</h4>
      <strong>${percentage}</strong><progress aria-label="${label}" value="${Math.min(100,result.percent)}" max="100"></progress>
      <span>Restante ${money(result.remaining)}</span>
      <span>Média por dia ${!result.target?'—':result.average===null?'Sem dias restantes':money(result.average)}</span>
      ${result.target?`<span>Realizado ${money(result.actual)} de ${money(result.target)}</span>`:''}</div>`;
  }).join('');
  const monthEnd=addDays(nextMonth(date),-1);
  const expected=state.finance.withdrawals.filter(item=>between(item.expected,today()>monthStart(date)?today():monthStart(date),monthEnd))
    .reduce((total,item)=>total+withdrawalBalance(state.finance,item).pending,0);
  return `${card('Progresso das metas',`<div class="mg-metrics mg-metrics-primary">${cards}</div><p class="small muted">A projeção estatística da tabela usa o ritmo observado. Saques com recebimento previsto até o fim do mês consultado têm saldo pendente de <strong>${money(expected)}</strong>.</p>`)}
    ${card('Metas profissionais',`<form id="fin-goals-select"><div class="fin-fields">
    ${dayField('Dia de referência','date',date,true)}<button type="submit" class="sm">Consultar data</button></div><p class="fin-form-error mg-error" role="alert"></p></form>
    <p class="muted small">Período de ${monthLabel(key)}. A meta semanal considera segunda a domingo. A média usa os dias de trabalho ainda disponíveis, incluindo hoje.</p>
    ${table(['Meta','Valor','Realizado','Atingido','Restante','Dias disponíveis','Média necessária / dia','Projeção do período'],rows)}`)}
    ${card('Configurar metas de '+monthLabel(key),`<form id="fin-goals"><div class="fin-fields">${Object.entries(goalKinds).map(([id,label])=>field(label+' (R$)',id,record?.[id]?(record[id]/100).toFixed(2).replace('.',','):'','text','inputmode="decimal" placeholder="Desativada"')).join('')}</div>
    <fieldset class="mg-checks"><legend>Dias habituais de trabalho</legend>${[1,2,3,4,5,6,0].map((n,i)=>`<label><input type="checkbox" name="weekdays" value="${n}"${weekdays.includes(n)?' checked':''}> ${['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'][i]}</label>`).join('')}</fieldset>
    <p class="fin-form-error mg-error" role="alert"></p><div class="row"><button class="pri" type="submit">Salvar metas</button>${previous?action('copy-goals','Copiar metas do mês anterior'):''}</div></form>`)}
    ${card('Histórico de metas',table(['Mês',...Object.values(goalKinds)],state.finance.goals.slice().sort((a,b)=>b.month.localeCompare(a.month)).map(item=>
      row(`<button data-fin="goal-month" data-id="${item.month}" class="sm">${monthLabel(item.month)}</button>`,...Object.keys(goalKinds).map(id=>item[id]?money(item[id]):'—')))))}`;
}

export function withdrawalDetail(state,item) {
  const balance=withdrawalBalance(state.finance,item);
  const receipts=state.finance.receipts.filter(receipt=>receipt.withdrawalId===item.id);
  const changes=state.finance.adjustments.filter(entry=>entry.reference===item.id||receipts.some(receipt=>receipt.id===entry.reference));
  return `<p>Solicitação em ${stamp(item.at)} · previsão em ${stamp(item.expected)}</p><p>Solicitado ${money(item.cents)} · recebido ${money(balance.received)} · pendente ${money(balance.pending)} · cancelado ${money(balance.cancelled)}</p>
  <p>${esc(item.destination)} ${esc(item.notes)}</p><h3>Alocações</h3>
  ${table(['Atividade','Valor'],item.allocations.map(line=>row(`${esc(state.work.activities.find(a=>a.id===line.activityId)?.title)} ${activityLink(line.activityId)}`,money(line.cents))))}
  <h3>Recebimentos</h3>${table(['Data','Valor','Destino / observações','Ações'],receipts.map(receipt=>row(stamp(receipt.at),money(receipt.cents)+(receipt.cents>receipt.applied?' · '+money(receipt.cents-receipt.applied)+' em divergência':''),esc([receipt.destination,receipt.notes].filter(Boolean).join(' · ')),receipt.reversedAt?'Estornado':action('reverse-receipt','Estornar',receipt.id))))}
  ${changes.length?`<h3>Alterações</h3>${changes.map(entry=>`<p>${stamp(entry.at)} · ${types[entry.type]} · ${esc(entry.reason)}</p>`).join('')}`:''}`;
}

export function financeView(state,ui) {
  const contents={
    overview:()=>summary(state,ui.range,ui.mode,ui.shortcut),
    releases:()=>card('Conferência de liberações',`<p class="small muted">Entregas já cadastradas aparecem para conferência. Confirme somente os valores efetivamente liberados.</p>
      <div class="row">${action('confirm-batch','Confirmar várias liberações','','pri')}</div>
      ${releaseRows(state,state.work.activities.filter(item=>item.status==='done').sort((a,b)=>a.release.localeCompare(b.release)))}`),
    withdrawals:()=>withdrawalsView(state), calendar:()=>calendarView(state,ui.calendar),
    goals:()=>goalsView(state,ui.goalDate),history:()=>historyView(state,ui.filters)
  };
  return `<div class="mg fin"><header class="card mg-head theme-work"><div><span class="dash-icon">${icon('wallet',20)}</span><h2>Ganhos e recebimentos</h2>
  <p class="muted">Confira liberações, registre saques e acompanhe os recebimentos do MeuGuru.</p></div>
  <div class="row">${action('confirm-batch','Confirmar liberações')}${action('withdraw','Registrar saque')}${action('withdraw-all','Registrar saque integral','','pri')}</div></header>
  <nav class="row fin-tabs" aria-label="Área financeira">${Object.entries(financeTabs).map(([id,label])=>`<button type="button" class="sm${ui.tab===id?' pri':''}" data-fin="tab" data-id="${id}" aria-pressed="${ui.tab===id}">${label}</button>`).join('')}</nav>
  ${contents[ui.tab]()}</div>`;
}
