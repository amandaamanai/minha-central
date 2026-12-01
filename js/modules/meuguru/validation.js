import { validTime, emailOK, publicLink, priorities, statuses } from './model.js';

const str = value => typeof value === 'string';
const nonempty = value => str(value) && Boolean(value.trim());
const id = value => str(value) && /^[a-z0-9_-]{1,128}$/i.test(value);
const bool = value => typeof value === 'boolean';
const number = value => Number.isSafeInteger(value) && value >= 0;
const optionalTime = value => value === '' || validTime(value);
const record = (value, shape) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.entries(shape).every(([key, validate]) => validate(value[key]));
const list = (value, validate) => Array.isArray(value) && value.every(validate);
const link = value => { try { return typeof value === 'string' && Boolean(publicLink(value)); } catch { return false; } };
const keys = set => value => list(value, item => set.has(item)) && new Set(value).size === value.length;
const ids = items => new Set(items.map(item => item.id));
const entities = (items, validate) => list(items, validate) && ids(items).size === items.length;
const option = value => record(value, { id, name:nonempty });

export function validateWork(work) {
  const invalid = () => { throw new Error('O backup contém registros inválidos do MeuGuru.'); };
  if (!work || !entities(work.categories,option) || !entities(work.tools,option)) invalid();
  const tools = ids(work.tools), categories = ids(work.categories);
  if (!entities(work.accounts, item => record(item,{ id, email:emailOK, toolId:value=>tools.has(value), active:bool, nickname:str, notes:str }))) invalid();
  const accounts = ids(work.accounts);
  if (!entities(work.activities, item => record(item, {
    id, title:nonempty, due:validTime, code:str, category:value=>value === '' || categories.has(value),
    priority:value=>Object.hasOwn(priorities,value), status:value=>Object.hasOwn(statuses,value),
    cents:number, accountIds:keys(accounts), toolIds:keys(tools), notes:str, link:value=>value === '' || link(value),
    links:value=>list(value,link), checklist:value=>list(value,item=>record(item,{label:nonempty,done:bool})),
    created:validTime, started:optionalTime, delivered:optionalTime, release:optionalTime, archived:bool
  }) && (item.status === 'done' ? item.delivered && item.release >= item.delivered && (!item.started || item.started <= item.delivered) : !item.delivered && !item.release))) invalid();
  const activities = ids(work.activities);
  const activityId = value => activities.has(value);
  if (!entities(work.corrections, item => record(item, {
    id, activityId, description:nonempty, requested:validTime, due:validTime, done:optionalTime, notes:str,
    status:value=>['open','done'].includes(value)
  }) && (!item.due || item.due >= item.requested) && (item.status === 'done' ? item.done >= item.requested : !item.done))) invalid();
  if (!entities(work.history, item => record(item,{id,activityId,action:nonempty,at:validTime,details:str}))) invalid();
  const prefs = work.preferences;
  if (!record(prefs,{view:value=>['kanban','list'].includes(value),goal:number,attention:number,urgent:number})
    || prefs.urgent <= 0 || prefs.attention <= prefs.urgent) invalid();
  if (prefs.hideOlderDone !== undefined && !bool(prefs.hideOlderDone)) invalid();
  return { ...work, preferences: { hideOlderDone: false, ...prefs } };
}
