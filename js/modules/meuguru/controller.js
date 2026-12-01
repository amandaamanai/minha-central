import { esc } from '../../core/utils.js';
import { activityForm, accountForm, correctionForm, dateField, dialog, field, readPeriod } from './forms.js';
import { accountsPage, activityPage, currentMonth, dashboard, detailBody, historyMetrics, historySummary, results } from './view.js';
import { addOption, archiveActivity, changeStatus, correction, localTime, removeActivity, reviseRelease, saveAccount, saveActivity, saveChecklist, statuses, toCents, urgency } from './model.js';
import { csv, filterActivities } from './report.js';

export const workRoutes = ['meuguru','meuguru-atividades','ia','historico-meuguru','ganhos'];

export function createWork({ state, commit, route, render }) {
  const work = () => state().work;
  const history = () => route() === 'historico-meuguru';
  let filters = {}, archiveFilters = {}, month = currentMonth(), selected = '', dragged = '', toastTimer;
  const expanded = new Set();
  const toast = document.createElement('div');
  toast.className = 'mg-toast';
  toast.setAttribute('role','status');
  document.body.append(toast);
  function notify(message) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    toastTimer = setTimeout(()=>{ toast.textContent = ''; },3500);
  }
  const activeFilters = () => history() ? archiveFilters : filters;
  const find = (data,id) => data.activities.find(item=>item.id===id);
  const panel = () => document.querySelector('#mg-detail');
  function update(operation, feedback = 'Alteração salva neste navegador.') {
    const next = structuredClone(work());
    operation(next);
    const saved = commit(next);
    render();
    notify(saved === false ? 'Alteração temporária na demonstração.' : feedback);
    const detail = panel();
    const activity = selected && find(work(),selected);
    if (detail && activity) detail.querySelector('.mg-dialog-body').innerHTML = detailBody(work(),activity);
  }
  function confirm(title,copy,operation,label='Confirmar') {
    dialog(title,`<p>${esc(copy)}</p>`,operation,label);
  }
  function openDetails(id) {
    const item = find(work(),id);
    if (!item) return;
    panel()?.close();
    selected = id;
    const detail = document.createElement('dialog');
    detail.className = 'mg-dialog';
    detail.id = 'mg-detail';
    detail.setAttribute('aria-label',item.title);
    detail.innerHTML = `<header><h2>${esc(item.title)}</h2><button type="button" class="sm" data-mg="close-detail">Fechar</button></header><div class="mg-dialog-body">${detailBody(work(),item)}</div>`;
    detail.addEventListener('close',()=>{ detail.remove(); if (!panel()) selected = ''; });
    document.body.append(detail);
    detail.showModal();
  }
  function setStatus(id,status) {
    const item = find(work(),id);
    if (!item || status === item.status) return;
    const apply = options => update(data=>changeStatus(data,find(data,id),status,options));
    if (status === 'done') {
      dialog('Confirmar entrega',dateField('Data e horário da entrega efetiva','delivered',localTime(),true),
        form=>apply({delivered:form.get('delivered')}),'Finalizar');
    } else if (item.status === 'done') {
      confirm('Reabrir entrega','O valor deixará de contar como produzido e a previsão de liberação será removida. A entrega anterior permanece no histórico.',
        ()=>apply({confirmed:true}),'Reabrir');
    } else apply();
  }
  function openActivity(action,id) {
    const item = id && find(work(),id);
    activityForm(work(),item,action==='duplicate',input=>update(data=>saveActivity(data,input,action==='edit'?id:undefined),'Atividade salva neste navegador.'));
  }
  function openCorrection(id, edit) {
    const entry = edit && work().corrections.find(item=>item.id===id);
    const activityId = edit ? entry?.activityId : id;
    if (!activityId) return;
    correctionForm(entry,input=>update(data=>correction(data,find(data,activityId),input,entry?.id)));
  }
  function exportCSV() {
    const items = filterActivities(work(),{...activeFilters(),period:activeFilters().period || currentMonth(),history:true});
    const url = URL.createObjectURL(new Blob([csv(work(),items)],{type:'text/csv;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'meuguru-' + (activeFilters().period || currentMonth()).replace(/[^0-9-]/g,'') + '.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function handle(action,id) {
    const item = id && find(work(),id);
    switch (action) {
      case 'new': case 'edit': case 'duplicate': openActivity(action,id); break;
      case 'details': openDetails(id); break;
      case 'close-detail': panel()?.close(); break;
      case 'archive':
        update(data=>archiveActivity(data,find(data,id)),item.archived?'Atividade restaurada.':'Atividade arquivada.'); break;
      case 'delete':
        confirm('Excluir atividade','A atividade, as correções e o histórico serão excluídos do navegador.',
          ()=>{ update(data=>removeActivity(data,id),'Atividade excluída.'); panel()?.close(); },'Excluir'); break;
      case 'categories': {
        const content=work().categories.map(item=>field('Categoria','category-'+item.id,item.name,'text','required')).join('');
        dialog('Categorias do MeuGuru',content+field('Nova categoria','new'),form=>update(data=>{
          const names=new Set();
          for (const category of data.categories) {
            const name=form.get('category-'+category.id).trim();
            const key=name.toLocaleLowerCase('pt-BR');
            if (!name || names.has(key)) throw new Error('Cada categoria precisa de um nome diferente.');
            names.add(key);
            category.name=name;
          }
          if (form.get('new').trim()) addOption(data.categories,form.get('new'));
        })); break;
      }
      case 'tool':
        dialog('Nova ferramenta',field('Nome','name','','text','required'),
          form=>update(data=>addOption(data.tools,form.get('name')))); break;
      case 'account':
        accountForm(work(),id && work().accounts.find(account=>account.id===id),
          input=>{ expanded.add(input.toolId); update(data=>saveAccount(data,input,id || undefined),'Conta salva neste navegador.'); }); break;
      case 'toggle-account':
        update(data=>{const account=data.accounts.find(account=>account.id===id);account.active=!account.active;}); break;
      case 'correction': case 'edit-correction': openCorrection(id,action==='edit-correction'); break;
      case 'release':
        dialog('Ajustar previsão de liberação',dateField('Previsão','release',item.release,true),
          form=>update(data=>reviseRelease(data,find(data,id),form.get('release')))); break;
      case 'view':
        update(data=>{data.preferences.view=data.preferences.view==='kanban'?'list':'kanban';}); break;
      case 'prefs': {
        const p=work().preferences;
        dialog('Preferências do MeuGuru',field('Meta mensal (R$; zero desativa)','goal',(p.goal/100).toFixed(2),'text','inputmode="decimal" required')
          + field('Atenção (horas)','attention',p.attention,'number','min="2" required')
          + field('Urgência (horas)','urgent',p.urgent,'number','min="1" required'),form=>{
          const attention=Number(form.get('attention')),urgent=Number(form.get('urgent'));
          if (!Number.isSafeInteger(attention)||!Number.isSafeInteger(urgent)||urgent<1||attention<=urgent) throw new Error('A atenção deve ser maior que a urgência.');
          update(data=>Object.assign(data.preferences,{goal:toCents(form.get('goal')),attention,urgent}));
        }); break;
      }
      case 'csv': exportCSV(); break;
    }
  }
  function feedback(error) {
    notify(error.message);
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-mg]');
    if (!button) return;
    document.querySelector('#quickMenu').open=false;
    if (button.dataset.mg==='copy-email') {
      const account=work().accounts.find(item=>item.id===button.dataset.id);
      if (!account) return;
      Promise.resolve().then(()=>navigator.clipboard.writeText(account.email))
        .then(()=>notify('E-mail copiado.'))
        .catch(()=>{
          const email=button.closest('section').querySelector('[data-account-email]');
          const selection=window.getSelection();
          const range=document.createRange();
          range.selectNodeContents(email);
          selection.removeAllRanges();
          selection.addRange(range);
          notify('E-mail selecionado. Copie pelo teclado ou pelo menu de contexto.');
        });
      return;
    }
    try { handle(button.dataset.mg,button.dataset.id); } catch(error) { feedback(error); }
  });
  document.addEventListener('change',({target})=>{
    const {mg,id,index}=target.dataset;
    try {
      if (mg==='status') {
        const status=target.value;
        target.value=find(work(),id).status;
        setStatus(id,status);
      }
      if (mg==='period') {
        const values=new FormData();
        for (const field of target.closest('.mg-period').querySelectorAll('[data-mg="period"]')) values.set(field.name,field.value);
        const next=readPeriod(values);
        if (next) { month=next; render(); }
      }
      if (mg==='hide-older') update(data=>{data.preferences.hideOlderDone=target.checked;});
      if (mg==='checklist') update(data=>saveChecklist(data,find(data,id),Number(index),target.checked));
    } catch(error) { feedback(error); }
  });
  document.addEventListener('input',({target})=>{
    const form=target.closest('#mg-filters');
    if (!form) return;
    const data=new FormData(form);
    const options=Object.fromEntries(data);
    options.period=readPeriod(data,{annual:true});
    delete options.periodMonth;
    delete options.periodYear;
    if (history()) archiveFilters=options;
    else filters=options;
    document.querySelector('#mg-results').innerHTML=results(work(),options,history(),currentMonth());
    if (history()) {
      document.querySelector('#mg-history-summary').innerHTML=historySummary(work(),options,currentMonth());
      document.querySelector('#mg-history-metrics').innerHTML=historyMetrics(work(),options,currentMonth());
    }
  });
  document.addEventListener('toggle',({target})=>{
    const group=target.dataset?.toolGroup;
    if (!group || !target.isConnected) return;
    if (target.open) expanded.add(group);
    else expanded.delete(group);
  },true);
  document.addEventListener('submit',event=>{ if (event.target.id==='mg-filters') event.preventDefault(); });
  document.addEventListener('dragstart',event=>{
    const card=event.target.closest('[data-drag-id]');
    if (!card) return;
    dragged=card.dataset.dragId;
    event.dataTransfer.setData('text/plain',dragged);
    event.dataTransfer.effectAllowed='move';
  });
  document.addEventListener('dragover',event=>{
    if (dragged && event.target.closest('[data-drop-status]')) event.preventDefault();
  });
  document.addEventListener('drop',event=>{
    const column=event.target.closest('[data-drop-status]');
    if (!dragged || !column) return;
    event.preventDefault();
    try { setStatus(dragged,column.dataset.dropStatus); } catch(error) { feedback(error); }
    dragged='';
  });
  document.addEventListener('dragend',()=>{ dragged=''; });
  setInterval(()=>{
    for (const node of document.querySelectorAll('[data-countdown]')) {
      const item=find(work(),node.dataset.countdown);
      if (!item) continue;
      const deadline=urgency(item,work().preferences);
      node.textContent=deadline.text;
      const card=node.closest('[data-urgency]');
      if (card) card.dataset.urgency=deadline.level;
    }
  },15000);
  return {
    view: page => `<div class="mg">${
      page==='ia' ? accountsPage(work(),expanded) : page==='meuguru-atividades'||page==='historico-meuguru'
      ? activityPage(work(),activeFilters(),history(),currentMonth()) : dashboard(work(),month,page)
    }</div>`,
    openDetails
  };
}
