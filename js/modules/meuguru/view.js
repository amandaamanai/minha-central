import { stamp, monthLabel } from './dates.js';
import { esc } from '../../core/utils.js';
import { icon } from '../../components/icons.js';
import { localTime, money, priorities, statuses, urgency } from './model.js';
import { filterActivities, pendingCorrections, report, toolIds } from './report.js';
import { choices, field, periodFields, picker, select } from './forms.js';

const btn = (action,label,id='',cls='sm') => `<button type="button" class="${cls}" data-mg="${action}"${id?` data-id="${id}"`:''}>${label}</button>`;
const empty = message => `<p class="muted mg-empty">${message}</p>`;
const lookup = (items,id) => items.find(item=>item.id===id)?.name || 'Sem categoria';
const toolNames = (work,item) => work.tools.filter(tool=>toolIds(work,item).includes(tool.id)).map(tool=>tool.name).join(', ');
const emails = (work,item) => work.accounts.filter(account=>item.accountIds.includes(account.id)).map(account=>account.email).join(', ');

function top(title, body, actions = '') {
  return `<header class="mg-head card theme-work"><div><span class="dash-icon">${icon('briefcase',20)}</span><h2>${title}</h2><p class="muted">${body}</p></div><div class="row">${actions}</div></header>`;
}
function metrics(values, modifier = '') {
  return `<div class="mg-metrics ${modifier}">${values.map(([label,value])=>`<div class="tile"><span class="muted small">${label}</span><strong>${value}</strong></div>`).join('')}</div>`;
}
function barChart(title, rows, label, format = value=>value) {
  const max = Math.max(1,...rows.map(([,value])=>value));
  return `<section class="card mg-chart"><h3>${title}</h3>${rows.length ? `<ul>${rows.map(([key,value])=>`<li><div><span>${esc(label(key))}</span><b>${format(value)}</b></div><div class="bar"><i style="width:${Math.round(value/max*100)}%"></i></div></li>`).join('')}</ul>` : empty('Nenhum dado neste período.')}</section>`;
}
const finance = data => metrics([
  ['Previsto em atividades não entregues',money(data.forecast)],['Produzido no período',money(data.total)],
  ['Em período de liberação',money(data.waiting)],['Previsão de liberação atingida',money(data.reached)]
]);
const disclosure = '<p class="small muted">Previsão atingida indica apenas que a data prevista chegou. A liberação, o saque e o recebimento ainda dependem de confirmação.</p>';

export function dashboard(work, month, route) {
  const data = report(work,month);
  const filter = `<div class="mg-period">${periodFields(month,{dashboard:true})}</div>`;
  if (route === 'ganhos') return top('Ganhos e recebimentos','Acompanhe o valor líquido previsto e o produzido a partir das entregas reais.',filter)
    + finance(data) + `<section class="card mg-section">${disclosure}</section>`
    + barChart('Evolução mensal de ganhos',data.months,monthLabel,money);
  const goal = work.preferences.goal;
  return top('Visão geral do MeuGuru','Acompanhe prazos atuais e a produção do mês selecionado.',filter + btn('prefs','Preferências') + btn('new','Nova atividade','','pri'))
  + metrics([['A fazer',data.todo],['Em andamento',data.doing],['Atrasadas',data.late],['Entregas de hoje',data.today],
    ['Próximas 24 horas',data.soon],['Correções pendentes',data.pendingCorrections],['Finalizadas no mês',data.count],['Valor médio por atividade',money(data.average)]],'mg-metrics-primary')
  + finance(data)
  + `<section class="card mg-section"><h3>Meta mensal de produção</h3>${goal ? `<p>${money(data.total)} de ${money(goal)}</p><div class="bar"><i style="width:${Math.min(100,data.total/goal*100)}%"></i></div>` : '<p class="muted">Nenhuma meta configurada.</p>'}${disclosure}</section>`
  + `<div class="mg-charts">${barChart('Atividades finalizadas por dia',data.days,stamp)}
  ${barChart('Evolução mensal de ganhos',data.months,monthLabel,money)}
  ${barChart('Atividades por categoria',data.categories,id=>lookup(work.categories,id))}
  ${barChart('Atividades por ferramenta de IA',data.tools,id=>lookup(work.tools,id))}</div>`;
}

function activityLinks(item) {
  const links = [ ...(item.link ? [[item.link,'Abrir atividade']] : []),
    ...item.links.map((link,index)=>[link,item.links.length === 1 ? 'Abrir conversa ou projeto' : 'Conversa ou projeto ' + (index+1)]) ];
  return links.length ? `<div class="row mg-links">${links.map(([link,label])=>`<a class="quiet-link" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${label}</a>`).join('')}</div>` : '';
}

const statusSelect = item => `<select aria-label="Status de ${esc(item.title)}" data-mg="status" data-id="${item.id}">${picker(Object.entries(statuses),item.status)}</select>`;

function activityCard(work,item) {
  const deadline = urgency(item,work.preferences);
  const correctionCount = pendingCorrections(work,item.id).length;
  const steps = item.checklist.filter(step=>step.done).length;
  return `<article class="card mg-ticket" draggable="true" data-drag-id="${item.id}" data-urgency="${deadline.level}">
    <div class="row sb"><span class="tag">${esc(item.code || 'Sem código')}</span><span class="tag">${priorities[item.priority]}</span></div>
    <h3>${esc(item.title)}</h3><p class="small muted">${esc(lookup(work.categories,item.category))}</p>
    <b>${money(item.cents)}</b><p class="small">${stamp(item.due)} · <span class="mg-countdown" data-countdown="${item.id}">${deadline.text}</span></p>
    <p class="small muted">${esc(toolNames(work,item) || 'Sem ferramenta de IA')}${emails(work,item)?'<br>'+esc(emails(work,item)):''}</p>
    ${correctionCount?`<span class="tag warn">${correctionCount} correção(ões) pendente(s)</span>`:''}
    ${item.checklist.length?`<span class="small">Checklist: ${steps}/${item.checklist.length}</span><div class="bar"><i style="width:${100*steps/item.checklist.length}%"></i></div>`:''}
    <div class="row">${btn('details','Abrir',item.id)}${statusSelect(item)}</div>${activityLinks(item)}</article>`;
}
function listView(work,items) {
  return items.length ? `<div class="card overflow mg-table"><table><thead><tr>${['Código','Atividade','Categoria','Prazo','Status','Ferramentas','Contas','Valor','Entrega','Previsão','Ações'].map(label=>`<th>${label}</th>`).join('')}</tr></thead><tbody>${items.map(item=>`<tr>
    <td>${esc(item.code||'—')}</td><td>${esc(item.title)}${item.archived?' <span class="tag">Arquivada</span>':''}${pendingCorrections(work,item.id).length?' <span class="tag warn">Correção pendente</span>':''}</td><td>${esc(lookup(work.categories,item.category))}</td><td>${stamp(item.due)}<br><span data-countdown="${item.id}">${urgency(item,work.preferences).text}</span></td>
    <td>${statusSelect(item)}</td><td>${esc(toolNames(work,item)||'—')}</td><td>${esc(emails(work,item)||'—')}</td><td>${money(item.cents)}</td><td>${stamp(item.delivered)}</td><td>${stamp(item.release)}</td><td>${btn('details','Abrir',item.id)}${activityLinks(item)}</td>
  </tr>`).join('')}</tbody></table></div>` : `<div class="card">${empty('Nenhuma atividade para estes filtros.')}</div>`;
}

export function results(work, filters, history, nowMonth) {
  let items;
  try {
    items = filterActivities(work,{...filters,active:!history,history,period:filters.period || (history ? nowMonth : ''),hideOlderDone:!history && work.preferences.view==='kanban' && work.preferences.hideOlderDone ? localTime().slice(0,10) : ''});
  } catch(error) { return `<p class="mg-error" role="alert">${esc(error.message)}</p>`; }
  if (history || work.preferences.view==='list') return listView(work,items);
  return `<div class="mg-kanban">${Object.entries(statuses).map(([key,name])=>{
    const cards = items.filter(item=>item.status===key);
    return `<section class="mg-column" data-drop-status="${key}"><h3>${name} <span class="tag">${cards.length}</span></h3><p class="mg-column-total">Total da coluna <strong>${money(cards.reduce((total,item)=>total+item.cents,0))}</strong></p>
    ${cards.length ? cards.map(item=>activityCard(work,item)).join('') : empty('Nenhuma atividade nesta coluna.')}</section>`;
  }).join('')}</div>`;
}
export function activityPage(work, filters, history, month) {
  const period = filters.period ?? (history ? month : '');
  const fields = `<div class="mg-filters">
    ${field('Título','title',filters.title,'search')}${field('Código','code',filters.code,'search')}
    ${select('Categoria','category',choices(work.categories),filters.category,'Todas')}
    ${select('Status','status',Object.entries(statuses),filters.status,'Todos')}
    ${select('Ferramenta','tool',choices(work.tools),filters.tool,'Todas')}
    ${field('Conta de e-mail','email',filters.email,'search')}
    ${select('Prioridade','priority',Object.entries(priorities),filters.priority,'Todas')}
    ${periodFields(period,{optional:true,annual:true})}
    ${field('Valor mínimo (R$)','min',filters.min,'text','inputmode="decimal"')}
    ${field('Valor máximo (R$)','max',filters.max,'text','inputmode="decimal"')}
    ${select('Ordenar por','sort',[['due','Prazo'],['cents','Valor'],['created','Cadastro'],['delivered','Entrega']],filters.sort)}
    ${select('Ordem','direction',[['asc','Crescente'],['desc','Decrescente']],filters.direction)}
    <label><input type="checkbox" name="corrections"${filters.corrections?' checked':''}> Correções pendentes</label>
  </div>`;
  return top(history?'Histórico profissional':'Minhas atividades',
    history?'Consulte entregas anteriores, correções e atividades arquivadas.':'Organize as entregas por status e acompanhe os prazos.',
    history?btn('csv','Exportar CSV','','pri'):btn('new','Nova atividade','','pri') + btn('categories','Categorias') + btn('view',work.preferences.view==='kanban'?'Visualizar lista':'Visualizar Kanban'))
  + (history ? `<div id="mg-history-metrics">${historyMetrics(work,filters,month)}</div>` : '')
  + `<form class="card mg-section" id="mg-filters">
    <div class="mg-search">${field('Pesquisar por título ou código','query',filters.query,'search','placeholder="Título ou código"')}
    ${!history && work.preferences.view==='kanban' ? `<label><input type="checkbox" data-mg="hide-older"${work.preferences.hideOlderDone?' checked':''}> Ocultar finalizadas de dias anteriores</label>` : ''}</div>
    <details${Object.entries(filters).some(([key,value])=>key!=='query' && value && value!=='due' && value!=='asc')?' open':''}><summary>Filtros de atividades</summary>${fields}</details></form>
  <div id="mg-results">${results(work,filters,history,month)}</div>`
  + (history ? `<div id="mg-history-summary">${historySummary(work,filters,month)}</div>` : '');
}

export function historyMetrics(work,filters,month) {
  const data = report(work,filters.period || month);
  return metrics([['Cadastradas',data.created],['Finalizadas',data.count],['Valor produzido',money(data.total)],['Média por atividade',money(data.average)]]);
}

export function historySummary(work,filters,month) {
  const data = report(work,filters.period || month);
  const corrections = work.corrections.filter(item=>item.requested.startsWith(filters.period || month));
  return `<div class="mg-charts">${barChart('Categorias do período',data.categories,id=>lookup(work.categories,id))}
  ${barChart('Ferramentas mais utilizadas',data.tools,id=>lookup(work.tools,id))}
  ${barChart('Contas utilizadas',data.accounts,id=>work.accounts.find(account=>account.id===id)?.email || 'Conta')}
  <section class="card mg-section"><h3>Histórico de correções do período</h3>${corrections.length ? corrections.map(item=>`<p class="small">${stamp(item.requested)} · ${esc(item.description)} · ${item.status==='open'?'Pendente':'Concluída'} ${btn('details','Abrir atividade',item.activityId)}</p>`).join('') : empty('Nenhuma correção no período.')}</section></div>`;
}

export function accountsPage(work, expanded) {
  return top('Contas de IA','Organize ferramentas e e-mails usados nas atividades.',
    btn('tool','Nova ferramenta') + btn('account','Nova conta de IA','','pri'))
    + `<section class="card mg-section"><h3>Ferramentas</h3><div class="row">${work.tools.map(tool=>`<span class="tag">${esc(tool.name)}</span>`).join('')}</div></section>
    <div class="mg-account-groups">${work.accounts.length ? work.tools.filter(tool=>work.accounts.some(item=>item.toolId===tool.id)).map(tool=>{
      const accounts=work.accounts.filter(item=>item.toolId===tool.id);
      return `<details class="card mg-section mg-account-group" data-tool-group="${tool.id}"${expanded.has(tool.id)?' open':''}>
      <summary>${esc(tool.name)} <span class="tag">${accounts.length}</span></summary>
      <div class="mg-charts">${accounts.map(item=>{
        const history=work.activities.filter(activity=>activity.accountIds.includes(item.id));
        return `<section class="card mg-section"><div class="row sb"><h3>${esc(item.nickname || item.email)}</h3><span class="tag">${item.active?'Ativa':'Inativa'}</span></div>
          <p data-account-email>${esc(item.email)}</p>${item.notes?`<p class="muted small">${esc(item.notes)}</p>`:''}
          <div class="row">${btn('copy-email','Copiar e-mail',item.id)}${btn('account','Editar',item.id)}${btn('toggle-account',item.active?'Desativar':'Reativar',item.id)}</div>
          <details><summary>Atividades associadas (${history.length})</summary>${history.length ? history.map(activity=>`<div class="item">${esc(activity.title)} ${btn('details','Abrir',activity.id)}</div>`).join('') : empty('Nenhuma atividade associada.')}</details></section>`;
      }).join('')}</div></details>`;
    }).join('') : `<div class="card">${empty('Nenhuma conta cadastrada.')}</div>`}</div>`;
}

export function detailBody(work,item) {
  const corrections=work.corrections.filter(entry=>entry.activityId===item.id);
  const entries=work.history.filter(entry=>entry.activityId===item.id).slice().reverse();
  return `<div class="row">${btn('edit','Editar',item.id)}${btn('duplicate','Duplicar',item.id)}${btn('archive',item.archived?'Restaurar':'Arquivar',item.id)}
  ${btn('delete','Excluir',item.id,'sm danger')}${statusSelect(item)}</div>
  <p><b>${money(item.cents)}</b> · Prazo ${stamp(item.due)} · <span data-countdown="${item.id}">${urgency(item,work.preferences).text}</span></p>
  <p class="small">Cadastro: ${stamp(item.created)} · Início: ${stamp(item.started)} · Entrega: ${stamp(item.delivered)}</p>
  <p class="small">Liberação prevista: ${stamp(item.release)} ${item.release?btn('release','Ajustar previsão',item.id):''}</p>
  <p class="small">${esc(lookup(work.categories,item.category))} · ${esc(toolNames(work,item)||'Sem IA')}${emails(work,item)?' · '+esc(emails(work,item)):''}</p>
  ${item.notes?`<p class="mg-notes">${esc(item.notes)}</p>`:''}
  ${activityLinks(item)}
  ${item.checklist.length?`<h3>Checklist</h3>${item.checklist.map((entry,index)=>`<label><input type="checkbox" data-mg="checklist" data-id="${item.id}" data-index="${index}"${entry.done?' checked':''}> ${esc(entry.label)}</label>`).join('')}`:''}
  <div class="row sb"><h3>Correções</h3>${item.delivered?btn('correction','Registrar correção',item.id):''}</div>
  ${corrections.length?corrections.map(entry=>`<div class="item"><div class="t"><b>${esc(entry.description)}</b><p class="muted small">${entry.status==='open'?'Pendente':'Concluída'} · Solicitada: ${stamp(entry.requested)} · Prazo: ${stamp(entry.due)} · Conclusão: ${stamp(entry.done)}</p>${entry.notes?`<p class="mg-notes small">${esc(entry.notes)}</p>`:''}</div>${btn('edit-correction','Editar correção',entry.id)}</div>`).join(''):empty('Nenhuma correção registrada.')}
  <details><summary>Histórico de alterações (${entries.length})</summary>${entries.map(entry=>`<p class="small">${stamp(entry.at)} · ${esc(entry.action)}${entry.details?' · '+esc(entry.details.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/g,stamp)):''}</p>`).join('')}</details>`;
}

export const currentMonth = () => localTime().slice(0,7);
