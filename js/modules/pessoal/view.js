import { esc,today,addDays,parse } from '../../core/utils.js';
import { icon } from '../../components/icons.js';
import { money } from '../meuguru/model.js';
import { stamp,monthLabel } from '../meuguru/dates.js';
import { field,select } from '../meuguru/forms.js';
import { dayField } from '../ganhos/view.js';
import { totals as professionalTotals } from '../ganhos/report.js';
import { confirmedReceiptEntries,sum } from '../ganhos/model.js';
import { balance,boxBalance,daysUntil,debtPosition,debtSchedule,endMonth,frequencies,invoices,methods,occurrences } from './model.js';
import { calendarRows,overview,projection,searchEntries,stateLabel } from './report.js';

export const routes={financeiro:'Visão financeira',transacoes:'Receitas e despesas',contas:'Contas bancárias',cartoes:'Cartões e faturas',recorrencias:'Contas recorrentes',dividas:'Dívidas','metas-financeiras':'Caixinhas e metas','calendario-financeiro':'Calendário financeiro'};
export const kinds={income:'Receita',expense:'Despesa',invoice:'Fatura',debt:'Dívida',transfer:'Transferência',adjustment:'Ajuste',credit:'Compra no crédito'};
export const button=(action,label,id='',style='sm')=>`<button type="button" class="${style}" data-pf="${action}" data-id="${esc(id)}">${label}</button>`;
const card=(title,body)=>`<section class="card mg-section"><h3>${title}</h3>${body}</section>`;
const empty=label=>`<p class="muted small">${label}</p>`;
const tag=value=>`<span class="tag">${esc(value)}</span>`;
export const row=(...cells)=>'<tr>'+cells.map(value=>'<td>'+value+'</td>').join('')+'</tr>';
export const table=(headers,rows)=>rows.length?`<div class="overflow pf-table"><table><thead><tr>${headers.map(title=>`<th scope="col">${title}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`:empty('Nenhum registro neste recorte.');
const meter=(value,max)=>`<progress value="${Math.min(max,Math.max(0,value))}" max="${max}" aria-label="Progresso"></progress>`;
const lookup=(items,id)=>items.find(item=>item.id===id)?.name||'—';
const details=(label,body)=>`<details><summary>${label}</summary><div class="mg-section">${body}</div></details>`;
const latest=items=>items.slice().sort((a,b)=>(b.paid||b.date).localeCompare(a.paid||a.date));
const actions=buttons=>`<div class="row">${buttons}</div>`;
const metrics=items=>`<div class="pf-metrics">${items.map(([name,value,tone])=>`<div class="tile ${value<0?'pf-red':tone||''}"><span>${name}</span><strong>${money(value)}</strong></div>`).join('')}</div>`;
function chart(label,rows){
  const max=Math.max(1,...rows.map(([,value])=>Math.abs(value)));
  return card(label,rows.length?`<div class="pf-chart">${rows.map(([key,value])=>`<div><span>${esc(key)}</span><strong>${money(value)}</strong>${meter(Math.abs(value),max)}</div>`).join('')}</div>`:empty('Sem dados no período.'));
}
function budgetCard(month,totals){
  const {budget,used,projectedBudget}=totals;
  const pct=budget?Math.round(used/budget.cents*100):0;
  return card('Orçamento geral mensal',`<p>${monthLabel(month)} · ${budget?money(used)+' de '+money(budget.cents)+' · '+pct+'%':'Configure um limite mensal'}</p>
  ${budget?meter(used,budget.cents)+`<p class="small">Restante ${money(Math.max(0,budget.cents-used))} · Compromissos recorrentes adicionais ${money(projectedBudget-used)}</p>`:''}
  ${pct>=80?`<p class="pf-warning">${pct>100?'Orçamento ultrapassado':pct>=100?'Limite atingido':'Atenção: 80% do orçamento utilizado'}</p>`:''}
  <p class="muted small">Despesas por competência e parcelas no mês da fatura. O pagamento da fatura aparece nas saídas de caixa.</p>
  ${actions(button('budget','Definir orçamento',month)+button('copy-budget','Copiar do mês anterior',month))}`);
}
function entryRows(p,items,editable=false){
  return table(['Descrição','Tipo','Conta','Data / vencimento','Valor','Status',...(editable?['Ações']:[])],items.map(item=>row(
    esc(item.title)+(item.category?`<br><small>${esc(item.category)}</small>`:''),kinds[item.kind]||'Recorrência',esc(lookup(p.accounts,item.account))+(item.destination?' → '+esc(lookup(p.accounts,item.destination)):''),
    stamp(item.paid||item.due),money(item.cents),tag(stateLabel(item)),...(editable?[
      item.occurrence&&!p.entries.some(entry=>entry.id===item.id)?button('occurrence','Registrar ocorrência',item.id):
      ['income','expense'].includes(item.kind)&&!item.sourceId?actions(button('edit-entry','Editar',item.id)+
      (!['settled','cancelled'].includes(item.status)?button('settle',item.kind==='income'?'Registrar recebimento':'Marcar como paga',item.id)+button('cancel-entry','Cancelar',item.id):'')):'—'
    ]:[]))));
}
const interval=(id,start,end,label='Aplicar')=>`<form id="${id}" class="pf-fields">${dayField('De','start',start,true)}${dayField('Até','end',end,true)}<button type="submit" class="sm">${label}</button><p class="mg-error"></p></form>`;
function overviewPage(state,ui){
  const p=state.personal,date=today(),month=date.slice(0,7),data=overview(p,ui.start,ui.end,date);
  const months=[...new Set([month,...p.entries.map(item=>(item.paid||item.date).slice(0,7)),...invoices(p).map(item=>item.month)])].sort().slice(-12);
  const series=months.map(key=>[key,overview(p,key+'-01',endMonth(key),date)]);
  const professional=professionalTotals(state.work,state.finance,ui.start,ui.end);
  const forecasts=[['7 dias',addDays(date,6)],['15 dias',addDays(date,14)],['30 dias',addDays(date,29)],['Fim do mês',endMonth(month)]];
  return (!p.prefs.setup?card('Configuração opcional',`<p>Configure PicPay, cartão, orçamento e auxílio no seu ritmo.</p>${actions(button('setup','Configurar agora','','pri')+button('skip','Agora não'))}`):'')+
    `<form id="pf-period" class="card pf-fields">${select('Período','mode',[['month','Mês atual'],['year','Ano'],['custom','Personalizado']],ui.mode)}
    ${dayField('De','start',ui.start,true)}${dayField('Até','end',ui.end,true)}<button class="sm" type="submit">Aplicar período</button><p class="mg-error"></p></form>`+
    card('Movimentações do período',metrics([['Receitas recebidas',data.income,'pf-green'],['Despesas por competência',data.spending,'pf-red'],['Saídas efetivas de caixa',data.cashOut,'pf-red']]))+
    card('Posição atual',metrics([['Saldo total nas contas',data.assets,'pf-green'],['Saldo livre',data.free,'pf-green'],['Contas a pagar',data.bills,'pf-red'],['Faturas pendentes',data.invoices,'pf-yellow'],['Dívidas em aberto',data.debts,'pf-red'],['Reservado em caixinhas',data.reserved,'pf-purple'],['Saldo projetado no fim do mês',data.project.amount,'pf-green'],['Orçamento utilizado',data.used,'pf-yellow']])+'<p class="small muted">Saldos atuais e obrigações independem do filtro de movimentações.</p>')+
    `<div class="mg-charts">${budgetCard(month,data)}
    ${card('Projeção conservadora',table(['Horizonte','Saldo livre projetado','Alerta'],forecasts.map(([label,end])=>{
      const result=projection(p,end,date);return row(label,money(result.amount),result.warning?'Saldo insuficiente em '+stamp(result.warning):'—');
    }))+'<p class="small muted">A estimativa considera receitas futuras confirmadas.</p>')}
    ${card('Valores profissionais do MeuGuru',metrics([['Produção prevista',professional.forecast,'pf-purple'],['Aguardando liberação',professional.waiting+professional.reached,'pf-yellow'],['Disponível para saque',professional.available,'pf-green'],['Saque solicitado',professional.pending,'pf-purple']])+'<p class="small muted">Acompanhe a conciliação em <a href="#ganhos">Ganhos e recebimentos</a>. Esses valores ficam fora da projeção pessoal.</p>')}
    ${chart('Receitas e despesas por mês',series.flatMap(([key,item])=>[[monthLabel(key)+' · Receitas',item.income],[monthLabel(key)+' · Despesas',item.spending]]))}
    ${chart('Despesas por categoria',data.spendingByCategory)}
    ${chart('Evolução do saldo',months.map(key=>[monthLabel(key),sum(p.accounts,item=>balance(p,item.id,key===month?date:endMonth(key)))]))}
    ${chart('Fluxo de caixa projetado',data.project.points.map(item=>[stamp(item.date),item.amount]))}
    ${card('Resumo das contas',p.accounts.map(item=>`<div class="row sb"><span>${esc(item.name)}</span><strong>${money(balance(p,item.id))}</strong></div>`).join('')||empty('Nenhuma conta cadastrada.'))}
    ${card('Progresso das caixinhas',p.boxes.filter(item=>!item.archived).map(item=>`<div><b>${esc(item.name)}</b> · ${money(boxBalance(p,item.id))} de ${money(item.target)}${meter(boxBalance(p,item.id),item.target)}</div>`).join('')||empty('Nenhuma caixinha ativa.'))}</div>`+
    card('Próximos vencimentos',entryRows(p,data.upcoming.slice(0,6))+(data.reminders.length?`<p class="pf-warning">${data.reminders.length} lembrete(s) de vencimento ativo(s).</p>`:''))+
    card('Movimentações recentes',entryRows(p,data.recent))+
    card('Exportar relatórios',`<form id="pf-export" class="pf-fields">${select('Relatório','kind',[['income','Receitas'],['expense','Despesas'],['bank','Movimentações bancárias'],['credit','Compras no cartão'],['invoice','Faturas'],['debt','Dívidas'],['boxes','Caixinhas'],['annual','Resumo mensal']])}
    ${dayField('De','start',ui.start,true)}${dayField('Até','end',ui.end,true)}${select('Categoria ou fonte','category',[...new Set([...p.categories,...p.sources])].map(value=>[value,value]),'','Todas')}
    <button type="submit" class="sm">Baixar CSV</button><p class="mg-error"></p></form>`);
}
function transactions(p,ui){
  return card('Lançamentos',actions(button('income','Nova receita','','pri')+button('expense','Nova despesa')+button('transfer','Transferir')+button('categories','Editar categorias')+button('sources','Editar fontes'))+
    `<form id="pf-entries" class="pf-fields">${field('Descrição','query',ui.filters.query,'search')}${select('Categoria ou fonte','category',[...new Set([...p.categories,...p.sources])].map(value=>[value,value]),ui.filters.category,'Todas')}
    ${dayField('De','start',ui.filters.start)}${dayField('Até','end',ui.filters.end)}${field('Valor mínimo (R$)','min',ui.filters.minText)}${field('Valor máximo (R$)','max',ui.filters.maxText)}
    ${select('Forma de pagamento','method',methods.map(value=>[value,value]),ui.filters.method,'Todas')}
    ${select('Status','status',['Prevista','Confirmada','Recebida','Paga','Pendente','Realizada','Atrasada','Cancelada'].map(value=>[value,value]),ui.filters.status,'Todos')}
    <button type="submit" class="sm">Filtrar</button><p class="mg-error"></p></form>`+entryRows(p,latest(searchEntries(p,ui.filters)),true));
}
function accounts(state){
  const p=state.personal,pending=confirmedReceiptEntries(state.finance).filter(item=>!p.links.some(link=>link.sourceId===item.sourceId));
  return card('Contas e carteiras',actions(button('account','Nova conta','','pri')+button('picpay','Configurar PicPay')+button('transfer','Nova transferência'))+
    (p.accounts.length?`<div class="mg-charts">${p.accounts.map(item=>`<article class="card mg-section"><div class="row sb"><h4><span class="dot" style="background:${esc(item.color)}"></span>${esc(item.name)}</h4>${tag(item.archived?'Arquivada':'Ativa')}</div>
    <span>${esc(item.institution)} · ${{bank:'Conta bancária',wallet:'Carteira digital',cash:'Dinheiro'}[item.type]}</span><strong>${money(balance(p,item.id))}</strong>
    <p class="small">Abertura em ${stamp(item.opened)} · ${money(item.opening)}</p><p class="small muted">${esc(item.notes)}</p>
    ${actions(button('edit-account','Editar',item.id)+button('archive-account',item.archived?'Reativar':'Arquivar',item.id)+(!item.archived?button('adjust','Conciliar saldo',item.id):''))}
    ${details('Ver extrato',entryRows(p,latest(searchEntries(p,{account:item.id}))))}</article>`).join('')}</div>`:empty('Nenhuma conta cadastrada.')))+
    card('Conciliação de recebimentos do MeuGuru',`<p class="small muted">Concilie como receita nova, receita existente ou valor já incluído no saldo inicial.</p>`+
      table(['Data','Valor conciliável','Ações'],pending.map(item=>row(stamp(item.date),money(item.cents),button('reconcile','Conciliar',item.sourceId))))+
      details('Vínculos registrados',table(['Origem','Conta','Método','Situação'],p.links.map(link=>row(esc(link.sourceId),esc(lookup(p.accounts,link.account)),({opening:'Saldo inicial',existing:'Receita existente',new:'Receita gerada'})[link.mode],link.reversed?'Estornado':'Conciliado')))));
}
function cardsPage(p){
  const records=invoices(p),month=today().slice(0,7);
  return card('Cartões de crédito',actions(button('card','Novo cartão','','pri')+button('purchase','Compra no cartão')+button('opening-invoice','Informar fatura de abertura'))+
    (p.cards.length?p.cards.map(item=>{
      const group=records.filter(invoice=>invoice.card===item.id),committed=sum(group,invoice=>invoice.pending);
      const current=group.find(invoice=>invoice.month===month),next=group.find(invoice=>invoice.month>month);
      return `<article class="card mg-section"><div class="row sb"><h4><span class="dot" style="background:${esc(item.color)}"></span>${esc(item.name)} · ${esc(item.institution)}</h4>${tag(item.archived?'Arquivado':'Ativo')}</div>
      ${metrics([['Limite total',item.limit,'pf-yellow'],['Comprometido',committed,'pf-red'],['Disponível estimado',item.limit-committed,'pf-green']])}
      <p class="small muted">Estimativa dos registros manuais. Fechamento dia ${item.close}, vencimento dia ${item.due}. Fatura do mês ${money(current?.pending||0)} · Próxima ${next?monthLabel(next.month)+' · '+money(next.pending):'—'}.</p>
      ${actions(button('edit-card','Editar',item.id)+button('archive-card',item.archived?'Reativar':'Arquivar',item.id))}
      ${details('Faturas e histórico',table(['Mês','Vencimento','Total','Pago','Pendente','Ações'],group.map(invoice=>row(monthLabel(invoice.month),stamp(invoice.due),money(invoice.total),money(invoice.paid),money(invoice.pending),button('invoice','Consultar fatura',invoice.id)))))}</article>`;
    }).join(''):empty('Cadastre um cartão para gerar faturas.')))+
    card('Compras e parcelas',table(['Compra','Cartão','Valor','Parcelas','Ações'],p.purchases.map(item=>row(esc(item.title)+(item.cancelled?' · Cancelada':''),esc(lookup(p.cards,item.card)),money(item.cents),
      item.parts.map(part=>monthLabel(part.month)+' · '+money(part.cents)).join('<br>'),item.cancelled?'—':actions(button('edit-purchase','Editar',item.id)+button('advance','Antecipar',item.id)+button('refund','Estornar',item.id)+button('cancel-purchase','Cancelar',item.id))))));
}
export function invoiceDetails(p,invoice){
  const payments=p.entries.filter(item=>item.kind==='invoice'&&item.reference===invoice.id);
  return `<p>Vencimento ${stamp(invoice.due)} · Total ${money(invoice.total)} · Pendente ${money(invoice.pending)} · Crédito para faturas seguintes ${money(invoice.credit)}</p>
  ${invoice.pending>0?button('pay-invoice','Registrar pagamento',invoice.id,'pri'):''}
  ${table(['Compra','Parcela','Valor'],invoice.items.map(item=>row(esc(item.title),item.part?item.part+'/'+item.count:'Estorno',money(item.cents))))}
  <h3>Histórico de pagamentos</h3>${table(['Data','Conta','Principal','Encargos'],payments.map(item=>row(stamp(item.paid),esc(lookup(p.accounts,item.account)),money(item.principal),money(item.cents-item.principal))))}`;
}
function recurring(p,ui){
  const rows=occurrences(p,ui.recStart,ui.recEnd);
  return card('Contas recorrentes e assinaturas',actions(button('rule','Nova recorrência','','pri')+button('reminders','Configurar lembretes'))+
    table(['Descrição','Tipo','Frequência','Valor','Estado','Ações'],p.rules.map(rule=>{
      const version=rule.versions.at(-1);
      return row(esc(version.title),kinds[version.kind],frequencies[version.frequency],money(version.cents),version.paused?'Pausada':version.end&&version.end<today()?'Encerrada':'Ativa',
        actions(button('edit-rule','Editar futuras',rule.id)+button('pause-rule',version.paused?'Retomar':'Pausar',rule.id)+button('end-rule','Encerrar',rule.id)));
    })))+
    card('Ocorrências',interval('pf-recurrence-period',ui.recStart,ui.recEnd)+
      '<p class="small muted">Registre uma ocorrência para ajustar seus dados sem alterar as outras.</p>'+entryRows(p,rows,true));
}
function debtsPage(p){
  return card('Dívidas e empréstimos',button('debt','Nova dívida','','pri')+(p.debts.length?`<div class="mg-charts">${p.debts.map(item=>{
    const data=debtPosition(p,item);
    const next=debtSchedule(p,item,'9999-12-31')[0];
    return `<article class="card mg-section"><h4>${esc(item.name)} · ${esc(item.creditor)}</h4>
    <p>${tag(item.archived?'Arquivada':data.pending?'Em aberto':'Quitada')}</p>
    <p>Original ${money(item.original)} · Principal pago ${money(data.paid)} · Saldo ${money(data.pending)}</p>
    ${meter(data.paid,Math.max(1,item.opening))}
    <p class="small">Contratada em ${stamp(item.date)} · ${next?'Próximo vencimento '+stamp(next.due)+' · ':''}${data.installments} parcela(s) restante(s) · ${esc(item.interest||'Juros a informar')}</p>
    <p class="small">${esc(item.notes)}</p>${actions(button('edit-debt','Editar',item.id)+button('archive-debt',item.archived?'Reativar':'Arquivar',item.id)+
      (data.pending>0?button('pay-debt','Registrar pagamento',item.id):''))}
    ${details('Histórico',table(['Data','Principal','Encargos','Total'],data.rows.map(entry=>row(stamp(entry.paid),money(entry.principal),money(entry.cents-entry.principal),money(entry.cents)))))}</article>`;
  }).join('')}</div>`:empty('Nenhuma dívida cadastrada.')));
}
function boxesPage(p){
  return card('Caixinhas e metas de economia',button('box','Nova caixinha','','pri')+(p.boxes.length?`<div class="mg-charts">${p.boxes.map(item=>{
    const amount=boxBalance(p,item.id),missing=Math.max(0,item.target-amount),days=daysUntil(item.due);
    return `<article class="card mg-section"><h4><span class="dot" style="background:${esc(item.color)}"></span>${esc(item.icon)} ${esc(item.name)}</h4>
    <p>${money(amount)} de ${money(item.target)} · ${Math.round(amount/item.target*100)}%</p>${meter(amount,item.target)}
    <p class="small">Faltam ${money(missing)}${item.due?' · Prazo '+stamp(item.due):''}${days?' · '+money(Math.ceil(missing/days))+' / dia':''}</p>
    <p class="small muted">Reserva virtual · ${item.account?esc(lookup(p.accounts,item.account)):'Patrimônio geral'}. Use Transferência para movimentar dinheiro entre contas.</p>
    <p class="small">${esc(item.notes)}</p>${actions(button('edit-box','Editar',item.id)+button('archive-box',item.archived?'Reativar':'Arquivar',item.id)+
      (!item.archived?button('reserve','Depositar ou retirar',item.id)+button('move-box','Transferir reserva',item.id):''))}
    ${details('Histórico da reserva',table(['Data','Movimento','Observações'],p.reservations.filter(entry=>entry.box===item.id).map(entry=>row(stamp(entry.date),money(entry.cents),esc(entry.notes)))))}</article>`;
  }).join('')}</div>`:empty('Crie uma caixinha para acompanhar seus objetivos.')));
}
function calendar(p,ui){
  const first=ui.calendar+'-01',last=endMonth(ui.calendar);
  const events=calendarRows(p,first,last).filter(item=>(!ui.calendarKind||item.kind===ui.calendarKind)&&(!ui.calendarStatus||stateLabel(item)===ui.calendarStatus)&&
    (ui.showPlanned||item.kind!=='income'||item.status!=='planned'));
  const types=[['income','Receitas','fin-receipt'],['expense','Despesas','fin-pending'],['invoice','Faturas','fin-withdrawal'],['debt','Dívidas','fin-forecast']];
  const boxes=[];
  for(let date=first;date<=last;date=addDays(date,1)){
    const list=events.filter(item=>item.due===date);
    boxes.push(`<button type="button" data-pf="calendar-day" data-id="${date}" aria-pressed="${ui.calendarDay===date}" aria-label="${stamp(date)}">
      <b>${Number(date.slice(-2))}</b>${types.map(([kind,label,tone])=>{
        const count=list.filter(item=>item.kind===kind).length;
        return count?`<span class="fin-event ${tone}">${count} · ${label}</span>`:'';
      }).join('')}</button>`);
  }
  return card(monthLabel(ui.calendar),actions(button('calendar-month','Anterior','-1')+button('calendar-today','Hoje')+button('calendar-month','Próximo','1'))+
    `<form id="pf-calendar-filters" class="pf-fields">
    ${select('Tipo','kind',Object.entries(kinds),ui.calendarKind,'Todos')}
    ${select('Status','status',['Prevista','Confirmada','Recebida','Paga','Atrasada','Pendente','Realizada'].map(value=>[value,value]),ui.calendarStatus,'Todos')}
    <label><input type="checkbox" name="planned"${ui.showPlanned?' checked':''}> Incluir receitas previstas</label>
    <label><input type="checkbox" name="agenda"${p.prefs.agenda?' checked':''}> Mostrar na Agenda integrada</label><button class="sm" type="submit">Aplicar filtros</button><p class="mg-error"></p></form>
    <div class="row">${types.map(([,label,tone])=>`<span class="fin-event ${tone}">${label}</span>`).join('')}</div>
    <div class="fin-calendar"><div class="fin-calendar-grid">${['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(value=>`<span>${value}</span>`).join('')}${'<span></span>'.repeat((parse(first).getDay()+6)%7)}${boxes.join('')}</div></div>`)+
    card('Eventos de '+stamp(ui.calendarDay),entryRows(p,events.filter(item=>item.due===ui.calendarDay)));
}
export function personalView(state,route,ui){
  const p=state.personal;
  const render={financeiro:()=>overviewPage(state,ui),transacoes:()=>transactions(p,ui),contas:()=>accounts(state),cartoes:()=>cardsPage(p),recorrencias:()=>recurring(p,ui),
    dividas:()=>debtsPage(p),'metas-financeiras':()=>boxesPage(p),'calendario-financeiro':()=>calendar(p,ui)};
  return `<div class="mg pf"><header class="card mg-head theme-finance"><div><span class="dash-icon">${icon('wallet',20)}</span><h2>${routes[route]}</h2>
    <p class="muted">Finanças pessoais · lançamentos manuais</p></div><nav class="row" aria-label="Finanças pessoais">${Object.entries(routes).map(([id,label])=>`<a class="btn sm" href="#${id}"${id===route?' aria-current="page"':''}>${label}</a>`).join('')}</nav></header>${render[route]()}</div>`;
}
