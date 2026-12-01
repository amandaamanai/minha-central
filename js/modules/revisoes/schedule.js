import { addDays, diff } from '../../core/utils.js';

export function capReview(days, settings, date, exam = '') {
  const limit = exam ? Math.max(0, diff(exam, date) - 1) : Infinity;
  if (exam && exam <= date) return { it: 0, next: null };
  const it = Math.min(limit, Math.max(1, Math.min(settings.maxI, days)));
  return { it, next: addDays(date, it) };
}

export function scheduleReview(review, rating, settings, date, exam) {
  const { i1, i2 } = settings;
  let { n = 0, ease = 2.3, interval = i1 } = review || {};
  const current = interval || i1;
  let days;

  if (rating === 0) {
    days = i1;
    ease = Math.max(1.3, ease - 0.2);
  } else if (rating === 1) {
    days = Math.max(i1, Math.round(current * 1.2));
    ease = Math.max(1.3, ease - 0.15);
  } else if (rating === 2) {
    days = n === 0 ? i2 : Math.round(current * ease);
  } else {
    days = n === 0 ? Math.round(i2 * 1.6) : Math.round(current * ease * 1.3);
    ease += 0.1;
  }

  return { ...capReview(days, settings, date, exam), ease: Math.round(ease * 100) / 100, n: rating === 0 ? n : n + 1 };
}

export function reviewDate(topic, exam = '') {
  const next = topic.rev?.next;
  if (!next || !exam || next < exam) return next;
  if (topic.studied && topic.studied >= exam) return null;
  return addDays(exam, -1);
}

export function reviewIsDue(topic, date, exam = '') {
  const next = reviewDate(topic, exam);
  return (!exam || exam > date) && Boolean(next && next <= date)
    && !topic.revs?.some(review => review.date === date);
}
