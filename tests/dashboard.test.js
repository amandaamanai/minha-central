import { academicAgenda, migrateAcademics } from '../js/modules/universidade/academic.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState } from '../js/core/state.js';
import { createStorage, exportBackup, importBackup, STORAGE_KEY } from '../js/core/storage.js';
import { academicEvents, academicIndicators, selectDate, selectMission, weekDates } from '../js/modules/dashboard/data.js';
import { defaultDashboard, moveCard, normalizeDashboard, shiftCard, visibleCards } from '../js/modules/dashboard/preferences.js';

const today = '2026-12-01';
const subject = { id: 'calculo', area: 'uni', name: 'Cálculo', color: '#abcdef', topics: [], links: [], exam: '2026-12-04', period: 'manha' };

test('preserva preferências, nome e menu após gravação, recarga e backup', () => {
  const data = new Map();
  const backend = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const writer = createStorage(backend);
  const state = writer.load();
  state.sidebarCollapsed = true;
  state.settings.displayName = 'Nome de teste';
  state.dashboard = shiftCard(state.dashboard, 'uni', 1);
  const card = state.dashboard.cards.find(item => item.id === 'uni');
  Object.assign(card, { visible: false, size: 'wide', highlight: false });
  state.dashboard.modules.trabalho = false;
  writer.save(state);
  assert.equal(JSON.parse(data.get(STORAGE_KEY)).v, 8);
  assert.deepEqual(createStorage(backend).load(), state);
  assert.deepEqual(importBackup(exportBackup(state)), state);
});

test('ordena dentro da região e preserva os limites', () => {
  const layout = defaultDashboard();
  assert.deepEqual(shiftCard(layout, 'uni', 1).cards.slice(0, 2).map(({ id }) => id), ['con', 'uni']);
  assert.equal(shiftCard(layout, 'uni', -1), layout);
  assert.equal(moveCard(layout, 'uni', 'agenda'), layout);
  assert.equal(moveCard(layout, 'agenda', 'mission').cards.findIndex(card => card.id === 'agenda'), 7);
  assert.equal(moveCard(layout, 'inexistente', 'uni'), layout);
});

test('filtra cartões e módulos sem remover suas preferências e restaura o padrão', () => {
  const layout = defaultDashboard('complete');
  layout.cards.find(card => card.id === 'uni').visible = false;
  layout.modules.trabalho = false;
  assert.deepEqual(visibleCards(layout, 'indicators').map(({ id }) => id), ['con', 'finance', 'training', 'habits']);
  layout.modules.trabalho = true;
  assert.ok(visibleCards(layout, 'indicators').some(card => card.id === 'work'));
  assert.ok(visibleCards(defaultDashboard(), 'indicators').some(card => card.id === 'uni'));
  assert.deepEqual(normalizeDashboard(), defaultDashboard());
  assert.deepEqual(normalizeDashboard({ cards: [{ id: 'uni', size: 'arbitrario' }, { id: 'uni' }] }).cards, defaultDashboard().cards);
});

test('migra uma gravação da Fase 1 sem perder registros e sem escrever na primeira leitura', () => {
  const { dashboard, sidebarCollapsed, ...state } = emptyState();
  delete state.settings.displayName;
  state.v = 2;
  state.subjects.push(subject);
  state.sessions.push({ id: 'tempo', date: today, area: 'uni', subj: subject.id, min: 30 });
  const raw = JSON.stringify(state);
  const storage = createStorage({
    getItem: key => key === STORAGE_KEY ? raw : null,
    setItem: () => assert.fail('A leitura não deve gravar')
  });
  const loaded = storage.load();
  assert.equal(loaded.v, 8);
  assert.deepEqual(loaded.subjects, state.subjects);
  assert.deepEqual(loaded.sessions, state.sessions);
  assert.deepEqual(loaded.dashboard, defaultDashboard());
  assert.equal(loaded.settings.displayName, '');
  assert.deepEqual(importBackup(raw), loaded);
  assert.throws(() => importBackup(JSON.stringify({ ...state, subjects: undefined })), /subjects/);
});

test('seleciona dias em uma semana de segunda a domingo inclusive na virada de mês', () => {
  assert.deepEqual(weekDates(today), ['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05','2026-12-06']);
  assert.equal(selectDate(today, '2026-12-06', today), '2026-12-06');
  assert.equal(selectDate(today, '2026-02-30', today), today);
  assert.equal(selectDate(today, 'previous', today), '2026-11-24');
  assert.equal(selectDate(today, 'next', today), '2026-12-08');
  assert.equal(selectDate('2026-11-01', 'today', today), today);
});

test('calcula indicadores acadêmicos com dados reais e usa o mesmo modelo de eventos na agenda', () => {
  const state = emptyState();
  state.subjects.push(subject, { id: 'con', area: 'con', topics: [{ id: 'topico', studied: today, rev: { next: today } }, { id: 'outro' }] });
  state.tasks.push({ id: 'tarefa', area: 'uni', subj: subject.id, title: 'Lista', due: today, done: false });
  state.sessions.push(
    { area: 'uni', date: today, min: 30 }, { area: 'uni', date: '2026-11-30', min: 120 }, { area: 'con', date: today, min: 200 }
  );
  state.academics=migrateAcademics(state.subjects);
  const events = [...academicEvents(state, t => t.rev?.next),...academicAgenda(state,today,today)];
  const review = events.find(event => event.kind === 'rev');
  const task = events.find(event => event.kind === 'task');
  assert.equal(task.period, 'manha');
  assert.equal(task.time, undefined);
  const result = academicIndicators(state, events, [review], today);
  assert.deepEqual(result.uni, { subjects: 1, questions: 0, minutes: 30, goal: 120, progress: 25, tasks: 1, exams: 1, reviews: 0, topics: 0 });
  assert.deepEqual(result.con, { subjects: 1, questions: 0, minutes: 200, goal: 180, progress: 100, tasks: 0, exams: 0, reviews: 1, topics: 50 });
});

test('prioriza atraso, prazo próximo, revisão e estudo e ignora itens concluídos', () => {
  const backlog = { kind: 'task', date: '2026-11-20' };
  const overdue = { kind: 'task', date: '2026-11-30' };
  const soon = { kind: 'task', date: '2026-12-03' };
  const far = { kind: 'task', date: '2026-12-31' };
  const review = { kind: 'rev', date: today };
  const study = { kind: 'study', date: today };
  const done = { ...backlog, done: true };
  assert.equal(selectMission([study, review, soon, overdue, backlog], today), backlog);
  assert.equal(selectMission([study, review, far, soon, done], today), soon);
  assert.equal(selectMission([study, review, far, done], today), review);
  assert.equal(selectMission([study, done], today), study);
  assert.equal(selectMission([far, done], today), null);
});

test('oculta os cartões de módulos futuros em todas as regiões e preserva escolhas individuais', () => {
  const state = emptyState();
  const work = state.dashboard.cards.find(card => card.id === 'work');
  const savings = state.dashboard.cards.find(card => card.id === 'future-finance');
  work.visible = false;
  savings.visible = true;
  state.dashboard.showFutureCards = false;
  const restored = importBackup(exportBackup(state));
  const { dashboard } = restored;
  assert.equal(dashboard.showFutureCards, false);
  assert.deepEqual(visibleCards(dashboard, 'indicators').map(({ id }) => id), ['uni', 'con']);
  assert.ok(visibleCards(dashboard, 'side').some(card => card.id === savings.id));
  dashboard.showFutureCards = true;
  assert.ok(!visibleCards(dashboard, 'indicators').some(card => card.id === work.id));
  assert.ok(visibleCards(dashboard, 'side').some(card => card.id === savings.id));
  assert.equal(normalizeDashboard({}).showFutureCards, true);
});
