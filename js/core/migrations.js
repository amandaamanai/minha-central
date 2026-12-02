import {validateLife} from '../modules/vida/model.js';
import {validateRoutine} from '../modules/rotina/model.js';
import { migrateAcademics, validateAcademics } from '../modules/universidade/academic.js';
import { validatePersonal } from '../modules/pessoal/validation.js';
import { validateFinance } from '../modules/ganhos/validation.js';
import { validateWork } from '../modules/meuguru/validation.js';
import { normalizeDashboard } from '../modules/dashboard/preferences.js';
import { collections, emptyState, VERSION } from './state.js';
import { parse, ymd } from './utils.js';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const str = value => typeof value === 'string';
const finite = value => Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER;
const num = value => finite(value) && value >= 0;
const int = value => num(value) && Number.isInteger(value);
const pos = value => int(value) && value > 0;
const area = value => value === 'uni' || value === 'con';
const id = value => str(value) && /^[a-z0-9_-]{1,128}$/i.test(value);
const bool = value => typeof value === 'boolean';
const date = value => str(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) && ymd(parse(value)) === value;
const optDate = value => value === '' || date(value);
const nullable = check => value => value == null || check(value);
const array = check => value => Array.isArray(value) && value.every(check);
const optional = check => value => value === undefined || check(value);
const record = fields => value => object(value) && Object.entries(fields).every(([key, check]) => check(value[key]));
const period = optional(value => ['', 'manha', 'tarde', 'noite'].includes(value));
const weight = optional(value => pos(value) && value <= 5);
const url = value => {
  if (value === '') return true;
  if (!str(value) || !/^https?:\/\//i.test(value)) return false;
  return URL.canParse(value);
};
const mark = optional(record({ kind: k => ['video', 'page', 'list'].includes(k), at: int, total: pos }));
const review = nullable(record({ n: int, ease: num, interval: int, next: nullable(date) }));
const topic = record({
  id, name: str, url: optional(url), studied: nullable(date), rev: review, weight, mark, estimate:optional(pos), parent:optional(value=>value===''||id(value)), difficulty:optional(str),
  revs: optional(array(record({ date, r: rating => int(rating) && rating <= 3 })))
});
const grade = record({ id, name: str, weight: n => num(n) && n >= 1, score: nullable(finite) });
const subject = record({
  id, area, name: str, color: c => str(c) && /^#[a-f\d]{6}$/i.test(c), period, weight,
  topics: array(topic), links: array(record({ id, title: str, url, kind: str })),
  exam: optional(optDate), semesterId: optional(id), grades: optional(array(grade)), absences: optional(int), absLimit: optional(int), avgMin: optional(num)
});
const score = { id, date, total: pos, correct: int, banca: optional(str) };
const decimalInput = value => str(value)&&(value===''||num(Number(value)));
const subjectScore = record({subject:id,total:pos,correct:int});
const validators = {
  subjects: subject,
  tasks: record({ id, area, title: str, due: date, done: bool, subj: str, notes: optional(str), period, doneAt: nullable(date), mark, time: optional(value=>value===''||/^([01]\d|2[0-3]):[0-5]\d$/.test(value)),
    status:optional(value=>['A fazer','Fazendo','Concluída','Entregue','Cancelada'].includes(value)), requested:optional(optDate) }),
  sessions: record({ id, area, date, subj: str, min: pos, topic:optional(str) }),
  questions: value => record({ ...score, area, subj: id, topic:optional(str), source:optional(str), time:optional(num), notes:optional(str) })(value) && value.correct <= value.total,
  errors: record({ id, area, date, subj: str, what: str, why: str, resolved: bool, topic: optional(str), fix: optional(str), explanation:optional(str), board:optional(str), link:optional(url), review:optional(optDate) }),
  mocks: value => record({ ...score, name: str, minutes: int, limit: int, blank:optional(int), breakdown:optional(array(subjectScore)),
      correctPoints:optional(decimalInput),penalty:optional(decimalInput),notes:optional(str),rule:optional(str),contest:optional(str),score:optional(str) })(value)
    && value.correct+(value.blank||0)<=value.total && (value.breakdown||[]).every(item=>item.correct<=item.total)
};

export function migrate(data) {
  if (!object(data) || ![1, 2, 3, 4, 5, 6, 7, VERSION].includes(data.v) || !object(data.settings)) {
    throw new Error('Formato ou versão do backup incompatível.');
  }
  const defaults = emptyState();
  const settings = { ...defaults.settings, ...data.settings };
  if(data.v<8&&data.settings.setup===undefined)settings.setup='closed';
  if(!['off','on'].includes(settings.privacy)||!['open','closed'].includes(settings.setup))throw new Error('Preferências de interface inválidas.');
  for (const [key, initial] of Object.entries(defaults.settings)) {
    const check = key === 'conDate' ? optDate : typeof initial === 'number' ? pos : str;
    if (!check(settings[key])) throw new Error('Configuração inválida: ' + key + '.');
  }
  for (const key of collections) {
    if ((data.v >= 2 || data[key] !== undefined) && !array(validators[key])(data[key])) {
      throw new Error('Registros inválidos em ' + key + '.');
    }
  }
  if (!optional(bool)(data.demo) || !optional(optDate)(data.cycleStart)) {
    throw new Error('Metadados do backup inválidos.');
  }
  const achievementDates = object(data.achievementDates)
    ? Object.fromEntries(Object.entries(data.achievementDates).filter(([, timestamp]) => pos(timestamp))) : {};
  const work = data.v >= 4 || data.work !== undefined ? validateWork(data.work) : defaults.work;
  const finance = data.v >= 5 || data.finance !== undefined ? validateFinance(data.finance,work) : defaults.finance;
  const personal = data.v >= 6 || data.personal !== undefined ? validatePersonal(data.personal,finance) : defaults.personal;
  const backupPrefs=data.backupPrefs??defaults.backupPrefs;
  if(!record({last:optDate,reminder:value=>['off','weekly','monthly'].includes(value)})(backupPrefs))throw new Error('Preferências de backup inválidas.');
  const life=data.v>=8?validateLife(data.life):defaults.life;
  const routine=data.v>=8?validateRoutine(data.routine):defaults.routine;
  const subjects=(data.subjects||[]).map(subject=>{
    if(data.v>=7||!subject.semesterId)return subject;
    const {semesterId,...rest}=subject;
    return {...rest,legacySemesterId:semesterId};
  });
  if(!subjects.every(subject=>subject.topics.every(item=>!item.parent||subject.topics.some(parent=>parent.id===item.parent&&!parent.parent&&parent.id!==item.id)))){
    throw new Error('Hierarquia de conteúdos inválida.');
  }
  const academics=validateAcademics(data.v>=7?data.academics:migrateAcademics(subjects),subjects);
  const previousDashboard=data.v>=7?(data.previousDashboard?normalizeDashboard(data.previousDashboard):null):
    data.dashboard?normalizeDashboard(data.dashboard):null;
  return {
    ...defaults, ...data, v: VERSION, settings, achievementDates, work, finance, personal, academics, routine, life, subjects, previousDashboard, backupPrefs,
    dashboard: data.v>=7?normalizeDashboard(data.dashboard):defaults.dashboard, sidebarCollapsed: data.sidebarCollapsed === true
  };
}
