import { linkReceipt } from '../pessoal/model.js';
import { esc, today, addDays, uid } from '../../core/utils.js';
import { dateField, dialog, field, notify, readPeriod, select } from '../meuguru/forms.js';
import { parseDateInput, stamp } from '../meuguru/dates.js';
import { localTime, money, toCents } from '../meuguru/model.js';
import { activityBalance, adjustForecast, cancelWithdrawal, confirmReceipt, confirmReleases, copyPreviousGoals, goalKinds, monthStart, nextMonth, recordDivergence, recordWithdrawal, reverseReceipt, reverseRelease, saveGoals, shortcutRange, sum, validDay, withdrawalBalance } from './model.js';
import { ledger, queryLedger, types } from './report.js';
import { agendaTypes } from './validation.js';
import { dayField, financeTabs, financeView, withdrawalDetail } from './view.js';

const value = (form,key) => String(form.get(key) || '');
const decimal = cents => (cents/100).toFixed(2).replace('.',',');
const day = (input,optional=false) => {
  if (!input && optional) return '';
  const parts=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input.trim());
  const output=parts?`${parts[3]}-${parts[2]}-${parts[1]}`:'';
  if (!validDay(output)) throw new Error('Informe uma data válida no formato DD/MM/AAAA.');
  return output;
};
const moneyField = (label,name,cents,required=true) => field(label,name,cents===undefined?'':decimal(cents),'text','inputmode="decimal"'+(required?' required':''));
const comment = (label,name,required=false) => `<label>${label}<textarea name="${name}"${required?' required':''}></textarea></label>`;
const rangeOf = date => ({ start:monthStart(date), end:addDays(nextMonth(date),-1) });

export function createFinance({state,commit,render,refresh}) {
  const ui={tab:'overview',shortcut:'month',mode:'month',range:rangeOf(today()),calendar:{month:monthStart(today()),day:today(),span:0,kinds:[...agendaTypes]},goalDate:today(),filters:{}};
  const finance=()=>state().finance;
  function update(operation,message='Alteração registrada neste navegador.') {
    const snapshot={finance:structuredClone(finance()),work:structuredClone(state().work),personal:structuredClone(state().personal)};
    operation(snapshot.finance,snapshot.work,snapshot.personal);
    const saved=commit(snapshot);
    render();
    refresh();
    for (const panel of document.querySelectorAll('dialog[data-withdrawal-detail]')) {
      panel.querySelector('.mg-dialog-body').innerHTML = withdrawalDetail(state(),withdrawal(finance(),panel.dataset.withdrawalDetail));
    }
    notify(saved===false?'Alteração temporária na demonstração.':message);
  }
  const activity=(work,id)=>work.activities.find(item=>item.id===id);
  const withdrawal=(f,id)=>f.withdrawals.find(item=>item.id===id);
  const receipt=(f,id)=>f.receipts.find(item=>item.id===id);

  function releases(id) {
    const candidates=state().work.activities.filter(item=>item.status==='done' && !activityBalance(finance(),item).release && (!id||item.id===id));
    if (!candidates.length) return notify('Nenhuma entrega aguardando confirmação.');
    const form=dialog(id?'Confirmar liberação':'Confirmar liberações em lote',
      dateField('Liberação efetiva','at',localTime(),true)+
      `<p class="small muted">Use uma data efetiva comum. Em caso de diferença, informe o valor confirmado e a justificativa da respectiva entrega.</p>
      ${id?'':'<label><input type="checkbox" data-select-all> Selecionar todas</label>'}
      ${candidates.map(item=>`<fieldset class="mg-checks"><legend>${esc(item.title)} · ${money(item.cents)}</legend>
        <label><input type="checkbox" name="activities" value="${item.id}"${id?' checked':''}> Confirmar esta entrega</label>
        ${moneyField('Valor confirmado (R$)','value-'+item.id,item.cents,false)}${field('Justificativa de diferença','reason-'+item.id)}</fieldset>`).join('')}`,
      values=>update((f,work)=>confirmReleases(f,work,values.getAll('activities').map(activityId=>({
        activityId,cents:toCents(value(values,'value-'+activityId)),reason:value(values,'reason-'+activityId)
      })),value(values,'at')),'Liberação registrada.'),'Confirmar');
    selectAll(form);
  }

  function selectAll(panel) {
    const all=panel.querySelector('[data-select-all]');
    if (!all) return;
    all.addEventListener('change',()=> {
      for (const checkbox of panel.querySelectorAll('[name=activities]')) checkbox.checked=all.checked;
      panel.dispatchEvent(new Event('input'));
    });
  }

  function openWithdrawal(integral=false) {
    const entries=state().work.activities.map(item=>({item,cents:activityBalance(finance(),item).available})).filter(line=>line.cents>0);
    if (!entries.length) return notify('Nenhum valor disponível para saque. Confirme a liberação primeiro.');
    const operationId=uid();
    const form=dialog(integral?'Registrar saque integral':'Registrar saque',`<p>Disponível agora <strong>${money(sum(entries))}</strong></p>
      <div class="mg-form-grid">${dateField('Data e horário da solicitação','at',localTime(),true)}${dayField('Recebimento previsto','expected',today(),true)}
      ${field('Destino (descrição opcional)','destination')}</div>
      <label><input type="checkbox" data-select-all${integral?' checked':''}> Selecionar todas as atividades</label>
      <p class="small muted">Edite o valor por atividade para registrar um saque parcial.</p>
      ${entries.map(({item,cents})=>`<fieldset class="mg-checks"><legend>${esc(item.title)} · ${money(cents)} disponíveis</legend>
       <label><input type="checkbox" name="activities" value="${item.id}"${integral?' checked':''}> Incluir no saque</label>
       ${moneyField('Valor a solicitar desta atividade (R$)','value-'+item.id,cents,false)}</fieldset>`).join('')}
      <p>Total a solicitar <output data-fin-total>${money(integral?sum(entries):0)}</output></p>
      ${comment('Observações','notes')}`,values=>update((f,work)=>recordWithdrawal(f,work,{
        operationId,at:value(values,'at'),expected:day(value(values,'expected')),destination:value(values,'destination'),notes:value(values,'notes'),
        allocations:values.getAll('activities').map(activityId=>({activityId,cents:toCents(value(values,'value-'+activityId))}))
      }),'Saque registrado.'),'Registrar saque');
    selectAll(form);
    const request=form.querySelector('[name=at]'), expected=form.querySelector('[name=expected]');
    let expectedEdited=false;
    expected.addEventListener('input',()=>{expectedEdited=true;});
    request.addEventListener('change',()=> {
      if (expectedEdited) return;
      try { expected.value=stamp(parseDateInput(request.value).slice(0,10)); } catch { /* validation on submit */ }
    });
    form.addEventListener('input',()=>{
      const selected=[...form.querySelectorAll('[name=activities]:checked')];
      const output=form.querySelector('[data-fin-total]');
      try { output.textContent=money(sum(selected,item=>toCents(form.querySelector('[name=value-'+item.value+']').value))); }
      catch { output.textContent='Confira os valores'; }
    });
  }

  function openReceipt(id) {
    const pending=finance().withdrawals.filter(item=>withdrawalBalance(finance(),item).pending>0 && (!id||item.id===id));
    if (!pending.length) return notify('Nenhum saque aguarda recebimento.');
    const operationId=uid();
    const selected=pending[0];
    const amounts=new Map(pending.map(item=>[item.id,withdrawalBalance(finance(),item).pending]));
    const form=dialog('Confirmar recebimento',`<div class="mg-form-grid">
      ${select('Saque','withdrawal',pending.map(item=>[item.id,stamp(item.at)+' · '+money(amounts.get(item.id))+' pendente']),selected.id)}
      ${dayField('Data efetiva','received',today(),true)}${field('Horário (HH:MM, opcional)','hour','','text','placeholder="14:30"')}
      ${moneyField('Valor efetivamente recebido (R$)','cents',amounts.get(selected.id))}
      ${field('Destino do recebimento','destination',selected.destination)}
      ${select('Conta bancária para conciliar','bankAccount',state().personal.accounts.filter(item=>!item.archived).map(item=>[item.id,item.name]),'','Conciliar mais tarde')}</div>
      <p class="small muted">Parciais mantêm o restante pendente. Informe o horário se precisar registrar a ordem dos eventos no mesmo dia. Diferenças acima do saldo exigem observações e ficam em conferência.</p>${comment('Observações ou divergência','notes')}`,
      values=>update((f,_,personal)=>{
        const date=day(value(values,'received'));
        const hour=value(values,'hour').trim();
        const at=hour ? parseDateInput(stamp(date)+' '+hour) : date;
        const record=confirmReceipt(f,withdrawal(f,value(values,'withdrawal')),{operationId,at,cents:toCents(value(values,'cents')),destination:value(values,'destination'),notes:value(values,'notes')});
        const bank=value(values,'bankAccount');
        if(bank)linkReceipt(personal,f,record.id,{account:bank});
      },'Recebimento confirmado.'),'Confirmar recebimento');
    form.querySelector('[name=withdrawal]').addEventListener('change',({target})=>{
      form.querySelector('[name=cents]').value=decimal(amounts.get(target.value));
      form.querySelector('[name=destination]').value=pending.find(item=>item.id===target.value).destination;
    });
  }

  function confirmReason(title,help,operation) {
    dialog(title,`<p>${help}</p>${comment('Justificativa','reason',true)}`,
      form=>update((f,work)=>operation(f,work,value(form,'reason'))),'Confirmar');
  }

  function csv(kind) {
    const selected={activities:['delivery','forecast','release'],withdrawals:['withdrawal','cancel'],receipts:['receipt','reverse-receipt']}[kind];
    const records=queryLedger(ledger(state().work,finance()), ui.filters).filter(item=>!selected||selected.includes(item.type));
    const cell = value => {
      const text=String(value);
      return '"'+(/^[\s]*[=+\-@\t\r\n]/.test(text)?"'":'')+text.replaceAll('"','""')+'"';
    };
    const rows=[['Data','Evento','Código','Atividade','Valor (BRL)','Status','Observações','Identificador']];
    for (const item of records) rows.push([stamp(item.at),types[item.type],item.code,item.title,decimal(item.cents),item.status,item.notes,item.id]);
    const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(row=>row.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url; link.download='meuguru-financeiro-'+kind+'.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  document.addEventListener('click',event=>{
    const target=event.target.closest('button[data-fin]');
    if (!target) return;
    document.querySelector('#quickMenu').open=false;
    const {fin,id}=target.dataset;
    if (document.querySelector('dialog[open]') && !target.closest('dialog[open]')) return;
    try {
      switch(fin) {
        case 'tab': if(Object.hasOwn(financeTabs,id)) { ui.tab=id; render(); } break;
        case 'confirm-release': releases(id); break;
        case 'confirm-batch': releases(); break;
        case 'withdraw': openWithdrawal(); break;
        case 'withdraw-all': openWithdrawal(true); break;
        case 'receive-any': case 'receive': openReceipt(id); break;
        case 'withdrawal-detail': {
          const panel = dialog('Histórico do saque',withdrawalDetail(state(),withdrawal(finance(),id)),()=>{},'Fechar');
          panel.dataset.withdrawalDetail=id;
          break;
        }
        case 'receipt-detail': {
          const item=receipt(finance(),id);
          dialog('Recebimento confirmado',`<p>${stamp(item.at)} · ${money(item.cents)} · ${item.reversedAt?'Estornado':'Confirmado'}</p><p>${esc(item.destination)} ${esc(item.notes)}</p>
            <button type="button" class="sm" data-fin="withdrawal-detail" data-id="${item.withdrawalId}">Consultar saque e atividades</button>`,()=>{},'Fechar');
          break;
        }
        case 'cancel': confirmReason('Cancelar saldo pendente','O saldo ainda não recebido voltará a ficar disponível. O histórico e o valor já recebido serão preservados.',
          (f,_,reason)=>cancelWithdrawal(f,withdrawal(f,id),reason)); break;
        case 'reverse-receipt': confirmReason('Estornar recebimento','O recebimento sairá do total confirmado. O registro original permanecerá no histórico.',
          (f,_,reason)=>reverseReceipt(f,receipt(f,id),reason)); break;
        case 'reverse-release': confirmReason('Estornar liberação','Valores já reservados ou recebidos precisam ser regularizados antes do estorno.',
          (f,_,reason)=>reverseRelease(f,f.releases.find(item=>item.id===id),reason)); break;
        case 'divergence': case 'resolve':
          confirmReason(fin==='resolve'?'Resolver divergência':'Registrar divergência','A justificativa aparecerá no histórico financeiro.',
            (f,work,reason)=>recordDivergence(f,activity(work,id),reason,fin==='resolve')); break;
        case 'forecast':
          dialog('Ajustar previsão de liberação',dateField('Nova previsão','date',activity(state().work,id).release,true)+comment('Justificativa','reason',true),
            values=>update((f,work)=>adjustForecast(f,activity(work,id),value(values,'date'),value(values,'reason')))); break;
        case 'calendar-link':
          ui.tab='calendar';
          ui.calendar.day=id; ui.calendar.month=monthStart(id); ui.calendar.span=0; ui.calendar.focus='';
          if (location.hash==='#ganhos') render();
          else location.hash='#ganhos';
          break;
        case 'period-shortcut':
          ui.shortcut=id;
          if (id==='custom') ui.mode='custom';
          else {
            ui.range=shortcutRange(id,today());
            ui.mode=id==='year'?'year':id==='month'||id==='previous'?'month':'custom';
          }
          render(); break;
        case 'calendar-summary': {
          const [window,filter]=id.split('-');
          ui.calendar.span=Number(window);
          ui.calendar.focus=filter;
          const type=filter==='release'?'forecast':'pending';
          if (!ui.calendar.kinds.includes(type)) ui.calendar.kinds=[...ui.calendar.kinds,type];
          render(); break;
        }
        case 'copy-goals':
          dialog('Copiar metas do mês anterior','<p>Os valores e dias de trabalho do mês anterior substituirão a configuração deste mês.</p>',
            ()=>update(f=>copyPreviousGoals(f,ui.goalDate),'Metas copiadas.'),'Copiar metas');
          break;
        case 'day': ui.calendar.day=id; ui.calendar.span=0; ui.calendar.focus=''; render(); break;
        case 'month': ui.calendar.month=nextMonth(ui.calendar.month,Number(id)); ui.calendar.day=ui.calendar.month; ui.calendar.span=0; ui.calendar.focus=''; render(); break;
        case 'today': ui.calendar.month=monthStart(today()); ui.calendar.day=today(); ui.calendar.span=0; ui.calendar.focus=''; render(); break;
        case 'span': ui.calendar.focus=''; ui.calendar.span=Number(id); render(); break;
        case 'goal-month': ui.goalDate=id+'-01'; render(); break;
        case 'csv': csv(id); break;
      }
    } catch(error) { notify(error.message); }
  });
  document.addEventListener('change',({target})=>{
    try {
      if (target.dataset.fin==='kind') {
        ui.calendar.kinds=agendaTypes.filter(type=>type===target.value?target.checked:ui.calendar.kinds.includes(type));
        render();
      }
      if (target.dataset.fin==='agenda') update(f=>{
        f.preferences.agenda=agendaTypes.filter(type=>type===target.value?target.checked:f.preferences.agenda.includes(type));
      });
      if (target.name==='mode' && target.form?.id==='fin-period') {
        ui.mode=target.value; ui.shortcut='custom'; render();
      }
    } catch(error) { notify(error.message); }
  });
  document.addEventListener('submit',event=>{
    const form=event.target;
    if (!['fin-period','fin-history','fin-goals','fin-goals-select'].includes(form.id)) return;
    event.preventDefault();
    const data=new FormData(form);
    try {
      if (form.id==='fin-period') {
        const mode=value(data,'mode');
        let range;
        if (mode==='custom') range={start:day(value(data,'start')),end:day(value(data,'end'))};
        else if (mode==='year') {
          const year=value(data,'periodYear');
          if (!/^[1-9]\d{3}$/.test(year)) throw new Error('Informe um ano válido.');
          range={start:year+'-01-01',end:year+'-12-31'};
        } else {
          const month=readPeriod(data);
          if (!month) throw new Error('Informe mês e ano válidos.');
          range=rangeOf(month+'-01');
        }
        if (range.start>range.end) throw new Error('O fim do período deve ser igual ou posterior ao início.');
        ui.range=range; ui.mode=mode; ui.shortcut='custom'; render();
      } else if(form.id==='fin-history') {
        const filters={query:value(data,'query'),start:day(value(data,'start'),true),end:day(value(data,'end'),true),type:value(data,'type'),status:value(data,'status'),minText:value(data,'min'),maxText:value(data,'max')};
        if(filters.minText) filters.min=toCents(filters.minText);
        if(filters.maxText) filters.max=toCents(filters.maxText);
        if(filters.min>filters.max || (filters.end && filters.start>filters.end)) throw new Error('Confira a ordem das datas e dos valores informados.');
        ui.filters=filters; render();
      } else if(form.id==='fin-goals-select') {
        ui.goalDate=day(value(data,'date')); render();
      } else {
        const goals=Object.fromEntries(Object.keys(goalKinds).map(key=>[key,value(data,key).trim()?toCents(value(data,key)):0]));
        update(f=>saveGoals(f,ui.goalDate.slice(0,7),goals,data.getAll('weekdays').map(Number)),'Metas salvas.');
      }
    } catch(error) { form.querySelector('.fin-form-error').textContent=error.message; }
  });
  return { view:()=>financeView(state(),ui) };
}
