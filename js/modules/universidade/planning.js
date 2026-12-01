import { addDays, diff } from '../../core/utils.js';

export function studyDays(exam, date) {
  return exam && exam > date ? Math.max(1, diff(exam, date) - 2) : 0;
}

export function distributeTopics(subjects, date) {
  const schedule = {};
  for (const subject of subjects) {
    if (subject.area !== 'uni') continue;
    const days = studyDays(subject.exam, date);
    if (!days) continue;
    const pending = subject.topics.filter(topic => !topic.studied);
    pending.forEach((topic, index) => {
      const day = addDays(date, Math.floor(index * days / pending.length));
      (schedule[day] ||= []).push({ t: topic, s: subject });
    });
  }
  return schedule;
}
