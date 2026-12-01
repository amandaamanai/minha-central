import { dateInput, months, parseDateInput } from './dates.js';
import { esc } from '../../core/utils.js';
import { priorities, localTime } from './model.js';

export function picker(options, selected = '', empty = '') {
  return (empty ? `<option value="">${esc(empty)}</option>` : '') + options.map(([value,label]) =>
    `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`).join('');
}
export const choices = items => items.map(({id,name})=>[id,name]);
export const field = (label, name, value = '', type = 'text', options = '') =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${options}></label>`;
export const select = (label,name,options,selected,empty) =>
  `<label>${label}<select name="${name}">${picker(options,selected,empty)}</select></label>`;
export const dateField = (label,name,value,required=false) =>
  field(label + ' (DD/MM/AAAA HH:MM)',name,dateInput(value),'text',
    'data-local-date placeholder="DD/MM/AAAA HH:MM"' + (required ? ' required' : ''));

export function periodFields(value, { optional=false, annual=false, dashboard=false } = {}) {
  const [year,month] = value.split('-');
  const attrs = dashboard ? 'data-mg="period"' : '';
  return `<label>Mês<select name="periodMonth" ${attrs}>${picker(months,month,optional || annual ? 'Todos os meses' : '')}</select></label>
    ${field('Ano','periodYear',year,'number',`min="1000" max="9999" step="1" ${attrs}`) }`;
}

export function readPeriod(form, { annual=false, fallback='' } = {}) {
  const year = form.get('periodYear') || '';
  const month = form.get('periodMonth') || '';
  if (!/^\d{4}$/.test(year) || Number(year)<1000) return fallback;
  if (!month && annual) return year;
  return months.some(([id])=>id===month) ? year+'-'+month : fallback;
}

const textarea = (label,name,value='') => `<label>${label}<textarea name="${name}">${esc(value)}</textarea></label>`;
const checks = (label,name,items,selected) => `<fieldset class="mg-checks"><legend>${label}</legend>${items.length ? items.map(([id,text])=>`<label><input type="checkbox" name="${name}" value="${esc(id)}"${selected.includes(id)?' checked':''}> ${esc(text)}</label>`).join('') : '<p class="muted small">Nenhum registro disponível.</p>'}</fieldset>`;

let toastTimer, toast, dialogIndex = 0;
export function notify(message) {
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'mg-toast';
    toast.setAttribute('role','status');
    document.body.append(toast);
  }
  clearTimeout(toastTimer);
  toast.textContent = message;
  toastTimer = setTimeout(()=>{ toast.textContent = ''; },3500);
}

export function dialog(title, content, submit, label = 'Salvar') {
  const panel = document.createElement('dialog');
  panel.className = 'mg-dialog';
  const titleId = 'mg-dialog-title-' + ++dialogIndex;
  panel.setAttribute('aria-labelledby',titleId);
  panel.innerHTML = `<form><header><h2 id="${titleId}">${esc(title)}</h2><button type="button" data-close class="sm">Fechar</button></header>
  <div class="mg-dialog-body">${content}<p class="mg-error" role="alert"></p></div><footer><button class="pri" type="submit">${label}</button></footer></form>`;
  const focus = document.activeElement;
  panel.querySelector('[data-close]').onclick = () => panel.close();
  panel.addEventListener('input',()=>{ panel.querySelector('.mg-error').textContent=''; });
  let submitting = false;
  panel.querySelector('form').onsubmit = event => {
    event.preventDefault();
    if (submitting || !panel.open) return;
    submitting = true;
    const button = panel.querySelector('[type=submit]');
    button.disabled = true;
    try {
      const data = new FormData(event.currentTarget);
      for (const field of event.currentTarget.querySelectorAll('[data-local-date]')) data.set(field.name,parseDateInput(field.value));
      submit(data);
      panel.close();
    } catch (error) {
      submitting = false;
      button.disabled = false;
      panel.querySelector('.mg-error').textContent = error.message;
    }
  };
  panel.addEventListener('close',()=>{ panel.remove(); if (focus?.isConnected) focus.focus(); });
  document.body.append(panel);
  panel.showModal();
  return panel;
}

export function activityForm(work, item, duplicate, submit) {
  const data = item || {};
  const accounts = work.accounts.filter(account=>account.active || (!duplicate && data.accountIds?.includes(account.id)));
  const title = duplicate ? 'Duplicar atividade' : item ? 'Editar atividade' : 'Nova atividade MeuGuru';
  const toolName = id => work.tools.find(tool=>tool.id===id)?.name || '';
  const panel = dialog(title,`<div class="mg-form-grid">
    ${field('Título','title',data.title,'text','required maxlength="200"')}
    ${dateField('Prazo de entrega','due',data.due,true)}
    ${field('Valor líquido (R$)','value',item ? (item.cents/100).toFixed(2).replace('.',',') : '', 'text','inputmode="decimal" required placeholder="0,00"')}
  </div>
  <details${item && !duplicate?' open':''}><summary>Mais detalhes</summary><div class="mg-form-grid">
    ${field('Código','code',duplicate?'':data.code)}
    ${select('Categoria','category',choices(work.categories),data.category,'Sem categoria')}
    ${select('Prioridade','priority',Object.entries(priorities),data.priority || 'normal')}
    ${field('Link da atividade','link',data.link,'url')}
  </div>
  ${checks('Ferramentas de IA','toolIds',choices(work.tools),data.toolIds || [])}
  ${checks('Contas de IA','accountIds',accounts.map(account=>[account.id,toolName(account.toolId)+' · '+account.email+(account.active?'':' (inativa)')]),data.accountIds || [])}
  ${textarea('Links de conversas ou projetos (um por linha)','links',data.links?.join('\n'))}
  ${textarea('Checklist (uma etapa por linha)','checklist',data.checklist?.map(entry=>entry.label).join('\n'))}
  ${textarea('Observações','notes',data.notes)}
  </details>`, form=>{
    const value = Object.fromEntries(form);
    for (const name of ['accountIds','toolIds']) value[name] = form.getAll(name);
    for (const name of ['links','checklist']) value[name] = value[name].split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
    submit(value);
  });
  panel.querySelector('[name="title"]').focus();
}

export function accountForm(work, item, submit) {
  dialog(item?'Editar conta de IA':'Nova conta de IA', `<div class="mg-form-grid">
  ${select('Ferramenta','toolId',choices(work.tools),item?.toolId)}
  ${field('E-mail','email',item?.email,'email','required')}
  ${field('Apelido','nickname',item?.nickname)}
  ${select('Status','active',[['true','Ativa'],['false','Inativa']],String(item?.active ?? true))}
  </div>${textarea('Observações','notes',item?.notes)}<p class="small muted">Guarde apenas informações de organização. Senhas e chaves ficam fora da Minha Central.</p>`, form=>{
    const input = Object.fromEntries(form);
    input.active = input.active === 'true';
    submit(input);
  });
}

export function correctionForm(item, submit) {
  dialog(item?'Editar correção':'Registrar correção', `<div class="mg-form-grid">
    ${field('Descrição','description',item?.description,'text','required')}
    ${dateField('Solicitada em','requested',item?.requested || localTime(),true)}
    ${dateField('Prazo','due',item?.due,true)}
    ${select('Status','status',[['open','Pendente'],['done','Concluída']],item?.status || 'open')}
    ${dateField('Concluída em (opcional)','done',item?.done)}
  </div>${textarea('Observações','notes',item?.notes)}`,form=>submit(Object.fromEntries(form)));
}
