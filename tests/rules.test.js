import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState } from '../js/core/state.js';
import { capReview, reviewDate, reviewIsDue, scheduleReview } from '../js/modules/revisoes/schedule.js';
import { allocateCycle } from '../js/modules/concurso/cycle.js';
import { distributeTopics, studyDays } from '../js/modules/universidade/planning.js';
import { attendance, gradeSum } from '../js/modules/universidade/records.js';

const date = '2026-12-01';
const { settings } = emptyState();

test('aplica as quatro avaliações no modo sem edital', () => {
  const initial = [0, 1, 2, 3].map(rating => scheduleReview(null, rating, settings, date));
  assert.deepEqual(initial.map(review => review.it), [1, 1, 3, 5]);
  assert.deepEqual(initial.map(review => review.ease), [2.1, 2.15, 2.3, 2.4]);
  assert.deepEqual(initial.map(review => review.n), [0, 1, 1, 1]);
  const later = [0, 1, 2, 3].map(rating => scheduleReview({ n: 3, interval: 10, ease: 2.3 }, rating, settings, date));
  assert.deepEqual(later.map(review => review.it), [1, 12, 23, 30]);
  assert.equal(capReview(500, settings, date, '').it, 120);
});

test('dá preferência ao último dia antes da prova e evita repetição na mesma sessão', () => {
  assert.deepEqual(capReview(20, settings, date, '2026-12-04'), { it: 2, next: '2026-12-03' });
  assert.deepEqual(capReview(20, settings, date, '2026-12-02'), { it: 0, next: date });
  for (const exam of [date, '2026-11-30']) {
    assert.deepEqual(capReview(20, settings, date, exam), { it: 0, next: null });
    assert.equal(reviewIsDue({ rev: { next: date } }, date, exam), false);
  }
  const rescheduled = { studied: '2026-11-29', rev: { next: '2026-12-10' } };
  assert.equal(reviewDate(rescheduled, '2026-12-02'), date);
  assert.equal(reviewIsDue(rescheduled, date, '2026-12-02'), true);
  const topic = { rev: { next: date } };
  assert.equal(reviewIsDue(topic, date, '2026-12-02'), true);
  assert.equal(reviewIsDue({ ...topic, revs: [{ date, r: 3 }] }, date, '2026-12-02'), false);
});

test('arredonda o ciclo mantendo exatamente a duração configurada', () => {
  assert.deepEqual(allocateCycle([5, 3, 4], 600), [250, 150, 200]);
  assert.deepEqual(allocateCycle([1, 1, 1], 11), [4, 4, 3]);
  assert.deepEqual(allocateCycle([1, 1, 1], 1), [1, 0, 0]);
  assert.deepEqual(allocateCycle([], 600), []);
  for (let minutes = 1; minutes < 200; minutes++) {
    const shares = allocateCycle([1, 2, 5, 4, 2], minutes);
    assert.equal(shares.reduce((sum, value) => sum + value, 0), minutes);
  }
});

test('distribui somente os conteúdos pendentes e preserva dias livres quando possível', () => {
  const topics = ['A', 'B', 'C', 'D', 'E'].map(name => ({ name }));
  const subject = { area: 'uni', exam: '2026-12-06', topics: [...topics, { studied: date }] };
  const schedule = distributeTopics([subject, { ...subject, area: 'con' }], date);
  assert.deepEqual(Object.keys(schedule), [date, '2026-12-02', '2026-12-03']);
  assert.deepEqual(Object.values(schedule).flat().map(entry => entry.t), topics);
  assert.equal(distributeTopics([{ ...subject, exam: '2026-12-02' }], date)[date].length, 5);
  for (const exam of ['', date, '2026-11-30']) {
    assert.equal(studyDays(exam, date), 0);
    assert.deepEqual(distributeTopics([{ ...subject, exam }], date), {});
  }
});

test('calcula a média ponderada e a nota necessária, incluindo zero e nota impossível', () => {
  const grades = [{ weight: 2, score: 8 }, { weight: 1, score: 5 }, { weight: 1, score: null }];
  assert.equal(gradeSum({ grades }).cur, 7);
  assert.equal(gradeSum({ grades }).need, 7);
  assert.equal(gradeSum({ grades: [{ weight: 2, score: 0 }, grades[2]] }).need, 21);
  assert.equal(gradeSum({ grades: [{ weight: 3, score: 10 }, grades[2]] }).need, 0);
  assert.equal(gradeSum({ grades: grades.slice(0, 2) }).need, null);
  assert.equal(gradeSum({}).cur, null);
});

test('calcula faltas restantes, limite atingido, excesso e ausência de limite', () => {
  assert.deepEqual(attendance({}), { ab: 0, lim: 0, rest: null });
  assert.equal(attendance({ absences: 4, absLimit: 5 }).rest, 1);
  assert.equal(attendance({ absences: 5, absLimit: 5 }).rest, 0);
  assert.equal(attendance({ absences: 6, absLimit: 5 }).rest, -1);
});
