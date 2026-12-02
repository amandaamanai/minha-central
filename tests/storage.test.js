import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState } from '../js/core/state.js';
import { createStorage, exportBackup, importBackup, LEGACY_KEY, STORAGE_KEY } from '../js/core/storage.js';

const legacy = {
  v: 1,
  settings: { uniGoal: 75 },
  subjects: [{
    id: 'disciplina', area: 'uni', name: 'Cálculo', color: '#111111', links: [],
    topics: [{ id: 'conteudo', name: 'Limites', studied: '2026-10-10', rev: null }],
    grades: [{ id: 'prova', name: 'Prova', weight: 1, score: 8.5 }]
  }]
};
const backend = entries => {
  const map = new Map(entries);
  return {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value)
  };
};

test('migra o protótipo, mantém a entrada original e prioriza a versão nova', () => {
  const original = JSON.stringify(legacy);
  const driver = backend([[LEGACY_KEY, original]]);
  const storage = createStorage(driver);
  const migrated = storage.load();
  assert.equal(migrated.v, 6);
  assert.equal(migrated.settings.uniGoal, 75);
  assert.equal(migrated.settings.brk, 5);
  assert.deepEqual(migrated.subjects, legacy.subjects);
  assert.equal(driver.getItem(STORAGE_KEY), null);
  migrated.settings.uniGoal = 90;
  storage.save(migrated);
  assert.equal(driver.getItem(LEGACY_KEY), original);
  assert.equal(createStorage(driver).load().settings.uniGoal, 90);
});

test('valida backups serializados, versões, valores e estruturas aninhadas', () => {
  const state = emptyState();
  assert.deepEqual(importBackup(exportBackup(state)), state);
  assert.throws(() => importBackup('{'), /JSON/);
  for (const invalid of [null, [], {}, { ...state, v: 99 }, { ...state, tasks: {} }, { ...state, subjects: [null] }]) {
    assert.throws(() => importBackup(JSON.stringify(invalid)));
  }
  for (const subject of [
    { ...legacy.subjects[0], id: '" onclick="' },
    { ...legacy.subjects[0], topics: [{ id: 'teste', name: 'Assunto', url: 'javascript:alert(1)' }] },
    { ...legacy.subjects[0], exam: '2026-02-30' }
  ]) {
    assert.throws(() => importBackup(JSON.stringify({ ...state, subjects: [subject] })), /subjects/);
  }
});

test('protege registros ilegíveis até uma restauração explícita', () => {
  const driver = backend([[STORAGE_KEY, '{']]);
  const storage = createStorage(driver);
  assert.throws(() => storage.load(), /JSON/);
  assert.throws(() => storage.save(emptyState()), /carregados/);
  assert.equal(driver.getItem(STORAGE_KEY), '{');
  storage.restore(importBackup(JSON.stringify(legacy)));
  assert.equal(storage.load().subjects.length, 1);
});

test('propaga erro de gravação e protege mudanças já gravadas por outra aba', () => {
  const driver = backend();
  const storage = createStorage(driver);
  const state = storage.load();
  const write = driver.setItem;
  driver.setItem = () => { throw new Error('QuotaExceeded'); };
  assert.throws(() => storage.save(state), /QuotaExceeded/);
  assert.equal(driver.getItem(STORAGE_KEY), null);
  driver.setItem = write;
  storage.save(state);
  const second = createStorage(driver);
  state.settings.focus = 15;
  second.load();
  second.save(state);
  assert.throws(() => storage.save(emptyState()), /mudaram/);
});
