import { uid, ymd, pad, addDays } from '../../core/utils.js';

export const statuses = { todo: 'A fazer', doing: 'Fazendo', done: 'Finalizado' };
export const priorities = { normal: 'Normal', high: 'Alta', low: 'Baixa' };
const categories = ['Relatório de estágio','Projeto de extensão','Aula prática','Engenharia','Cálculos','Apresentação','TCC','Artigo científico','Revisão','Outros'];
const tools = ['ChatGPT','Claude','Gemini','Perplexity','DeepSeek','Copilot','Outras'];
const options = names => names.map((name, index) => ({ id: 'preset-' + index, name }));
export const emptyWork = () => ({
  activities: [], categories: options(categories), tools: options(tools), accounts: [], corrections: [], history: [],
  preferences: { view: 'kanban', hideOlderDone: false, goal: 0, attention: 24, urgent: 6 }
});

export const localTime = (date = new Date()) => ymd(date) + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes());
export const validTime = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)
  && Number.isFinite(+new Date(value)) && localTime(new Date(value)) === value;
export const releaseDate = delivered => addDays(delivered.slice(0,10), 7) + delivered.slice(10);
export const money = cents => new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents / 100);
export function toCents(value) {
  const match = String(value).trim().match(/^(\d+)(?:[,.](\d{1,2}))?$/);
  const cents = match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2,'0')) : NaN;
  if (!Number.isSafeInteger(cents)) throw new Error('Informe um valor não negativo com até duas casas decimais.');
  return cents;
}

const own = (obj,key) => Object.hasOwn(obj,key);
const required = (value, message) => { if (!value) throw new Error(message); };
export const emailOK = value => typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export function publicLink(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Informe um link completo com HTTP ou HTTPS.'); }
  required(['http:','https:'].includes(url.protocol) && !url.username && !url.password, 'Use links HTTP ou HTTPS sem credenciais.');
  required(![...url.searchParams.keys()].some(key=>/^(access[_-]?token|api[_-]?key|password|token|secret)$/i.test(key)),
    'Remova credenciais dos parâmetros do link.');
  return url.href;
}
const log = (work, activityId, action, at, details = '') => work.history.push({ id: uid(), activityId, action, at, details });

export function saveActivity(work, input, id, at = localTime()) {
  const previous = id && work.activities.find(activity => activity.id === id);
  required(!id || previous, 'A atividade não foi encontrada.');
  const title = input.title.trim();
  required(title && validTime(input.due), 'Informe o título e um prazo válido.');
  required(own(priorities,input.priority), 'Prioridade inválida.');
  const accountIds = [...new Set(input.accountIds || [])];
  required(accountIds.every(id => work.accounts.some(account => account.id === id && (account.active || previous?.accountIds.includes(id)))), 'Escolha contas ativas ou já associadas.');
  const toolIds = [...new Set(input.toolIds || [])];
  required(toolIds.every(id => work.tools.some(tool => tool.id === id)), 'Ferramenta inválida.');
  required(!input.category || work.categories.some(item => item.id === input.category), 'Categoria inválida.');
  const checklist = (input.checklist || []).filter(Boolean).map(line => {
    const label = line.trim();
    return { label, done: previous?.checklist.find(item => item.label === label)?.done || false };
  }).filter(item => item.label);
  const activity = {
    ...(previous || { id:uid(), created:at, status:'todo', started:'', delivered:'', release:'', archived:false }),
    title, due: input.due, cents: toCents(input.value), code: input.code.trim(), category:input.category,
    priority:input.priority, accountIds, toolIds, link: input.link ? publicLink(input.link) : '',
    links: (input.links || []).map(publicLink), notes:input.notes, checklist
  };
  if (previous) {
    const changes = Object.keys(activity).filter(key => JSON.stringify(previous[key]) !== JSON.stringify(activity[key]));
    if (!changes.length) return previous;
    Object.assign(previous,activity);
    const labels = { title:'título', due:'prazo', cents:'valor', code:'código', category:'categoria', priority:'prioridade', accountIds:'contas', toolIds:'ferramentas', link:'link da atividade', links:'links de IA', notes:'observações', checklist:'checklist' };
    log(work,activity.id,'Atividade editada',at,changes.map(key => labels[key]).filter(Boolean).join(', '));
  } else {
    work.activities.push(activity);
    log(work,activity.id,'Atividade cadastrada',at);
  }
  return previous || activity;
}

export function changeStatus(work, activity, status, { delivered = '', confirmed = false, at = localTime() } = {}) {
  required(own(statuses,status), 'Escolha um status válido.');
  if (status === activity.status) return;
  const previous = activity.status;
  if (previous === 'done') {
    required(confirmed, 'Confirme a reabertura da entrega.');
    log(work,activity.id,'Entrega reaberta',at,'Entrega anterior: ' + activity.delivered + ' · previsão anterior: ' + activity.release);
    activity.delivered = '';
    activity.release = '';
  }
  if (status === 'doing') activity.started ||= at;
  if (status === 'done') {
    required(validTime(delivered) && delivered <= at && (!activity.started || delivered >= activity.started), 'Informe uma entrega válida, entre o início registrado e o momento atual.');
    activity.delivered = delivered;
    activity.release = releaseDate(delivered);
  }
  activity.status = status;
  log(work,activity.id,statuses[previous] + ' → ' + statuses[status],at,activity.delivered);
}

export function correction(work, activity, input, id, at = localTime()) {
  const previous = id && work.corrections.find(item => item.id === id && item.activityId === activity.id);
  required(!id || previous, 'Correção não encontrada.');
  required(previous || activity.delivered, 'Registre a entrega antes de solicitar uma correção.');
  required(input.description.trim() && validTime(input.requested) && validTime(input.due) && input.due >= input.requested, 'Informe descrição, solicitação e prazo válidos.');
  required(['open','done'].includes(input.status), 'Status de correção inválido.');
  const done = input.status === 'done' ? input.done || at : '';
  required(!done || validTime(done) && done >= input.requested && done <= at, 'Informe uma conclusão entre a solicitação e o momento atual.');
  const item = { id:previous?.id || uid(),activityId:activity.id, description:input.description.trim(),
    requested:input.requested,due:input.due,status:input.status,done,notes:input.notes };
  if (previous) Object.assign(previous,item);
  else work.corrections.push(item);
  log(work,activity.id,previous ? 'Correção atualizada' : 'Correção registrada',at,item.description + (done ? ' · concluída em ' + done : ''));
  return item;
}

export function reviseRelease(work, activity, release, at = localTime()) {
  required(activity.delivered && validTime(release) && release >= activity.delivered,'Informe uma previsão posterior à entrega.');
  log(work,activity.id,'Previsão ajustada',at,activity.release + ' → ' + release);
  activity.release = release;
}

export function saveAccount(work, input, id) {
  const previous = id && work.accounts.find(item => item.id === id);
  required(!id || previous, 'Conta não encontrada.');
  const email = input.email.trim();
  required(emailOK(email) && work.tools.some(tool => tool.id === input.toolId),'Informe uma ferramenta e um e-mail válido.');
  required(!work.accounts.some(item => item.id !== id && item.toolId === input.toolId && item.email.toLowerCase() === email.toLowerCase()), 'Esse e-mail já está cadastrado para a ferramenta.');
  const account = { id:previous?.id || uid(), email, toolId:input.toolId, nickname:input.nickname.trim(), notes:input.notes, active:input.active };
  if (previous) Object.assign(previous,account);
  else work.accounts.push(account);
  return account;
}

export function addOption(list, value) {
  const name = value.trim();
  required(name && !list.some(item => item.name.toLowerCase() === name.toLowerCase()),'Informe um nome novo.');
  const item = { id:uid(), name };
  list.push(item);
  return item;
}

export function archiveActivity(work, activity, at = localTime()) {
  activity.archived = !activity.archived;
  log(work,activity.id,activity.archived ? 'Atividade arquivada' : 'Atividade restaurada',at);
}

export function saveChecklist(work, activity, index, checked, at = localTime()) {
  const item = activity.checklist[index];
  if (!item || item.done === checked) return;
  item.done = checked;
  log(work,activity.id,checked ? 'Etapa concluída' : 'Etapa reaberta',at,item.label);
}

export function removeActivity(work, id) {
  work.activities = work.activities.filter(item => item.id !== id);
  for (const key of ['corrections','history']) work[key] = work[key].filter(item => item.activityId !== id);
}

export function urgency(activity, preferences, now = new Date()) {
  if (activity.status === 'done') return { level:'done', text:'Entregue' };
  const remaining = +new Date(activity.due) - +now;
  const minutes = Math.ceil(remaining / 60000);
  if (remaining <= 0) return { level:'late', text:'Prazo encerrado' };
  const level = remaining < preferences.urgent * 3600000 ? 'urgent' : remaining <= preferences.attention * 3600000 ? 'attention' : 'normal';
  const quantity = minutes >= 1440 ? [Math.floor(minutes / 1440), 'dia', 'dias'] : minutes >= 60 ? [Math.floor(minutes / 60),'hora','horas'] : [minutes,'minuto','minutos'];
  const [count, single, plural] = quantity;
  return { level,text: (count === 1 ? 'Falta ' : 'Faltam ') + count + ' ' + (count === 1 ? single : plural) };
}
