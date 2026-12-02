import { addDays, diff, parse, pct } from '../../core/utils.js';

export function weekDates(selected) {
  const monday = addDays(selected, -((parse(selected).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

export function selectDate(selected, action, today) {
  if (action === 'today') return today;
  if (action === 'previous') return addDays(selected, -7);
  if (action === 'next') return addDays(selected, 7);
  return /^\d{4}-\d{2}-\d{2}$/.test(action)
    && addDays(action, 0) === action ? action : selected;
}

// Providers share a date, category, optional time/period and completion status.
export function academicEvents(state, nextReview) {
  const subjects = new Map(state.subjects.map(subject => [subject.id, subject]));
  return [
    ...state.tasks.filter(k=>k.status!=='Cancelada').map(k => ({
      id: k.id, kind: 'task', area: k.area, date: k.due, title: k.title, k,
      s: subjects.get(k.subj), time:k.time, period: k.time ? (k.time<'12:00'?'manha':k.time<'18:00'?'tarde':'noite') : k.period || subjects.get(k.subj)?.period, done: k.done
    })),
    ...state.subjects.flatMap(s => [
      ...(s.exam && (s.area!=='uni'||!state.academics) ? [{ id: 'exam-' + s.id, kind: 'exam', area: s.area, date: s.exam, title: 'Prova de ' + s.name, s }] : []),
      ...s.topics.flatMap(t => {
        const date = nextReview(t, s);
        return date ? [{ id: t.id, kind: 'rev', area: s.area, date, title: t.name, s, t, period: s.period,
          done: t.revs?.some(review => review.date === date) ?? false }] : [];
      })
    ]),
    ...(state.settings.conDate ? [{ id: 'contest-exam', kind: 'exam', area: 'con', date: state.settings.conDate,
      title: 'Prova · ' + state.settings.conName }] : [])
  ];
}

export function academicIndicators(state, events, reviews, date) {
  const report = area => {
    const minutes = state.sessions.filter(session => session.area === area && session.date === date)
      .reduce((sum, session) => sum + session.min, 0);
    const goal = area === 'uni' ? state.settings.uniGoal : state.settings.conGoal;
    const topics = state.subjects.filter(subject => subject.area === area).flatMap(subject => subject.topics);
    return {
      subjects: state.subjects.filter(item=>item.area===area && (area!=='uni'||!state.academics?.active||item.semesterId===state.academics.active)).length,
      questions: state.questions.filter(item=>item.area===area).reduce((sum,item)=>sum+item.total,0),
      minutes, goal, progress: Math.min(100, pct(minutes, goal)),
      tasks: events.filter(event => event.kind === 'task' && event.area === area && !event.done).length,
      exams: events.filter(event => event.kind === 'exam' && event.area === area && !event.done && event.date >= date && (area!=='uni'||!state.academics?.active||event.s?.semesterId===state.academics.active)).length,
      reviews: reviews.filter(({ s }) => s.area === area).length,
      topics: pct(topics.filter(topic => topic.studied).length, topics.length)
    };
  };
  return { uni: report('uni'), con: report('con') };
}

export function selectMission(events, date) {
  const priority = { rev: 2, study: 3, cycle: 4 };
  const importance = item => (item.k?.priority==='Alta'?4:0)+(item.s?.weight||0)+(item.t?.weight||0);
  const ranks = event => ['task','work','correction'].includes(event.kind)
    ? (event.date < date ? 0 : diff(event.date, date) <= 7 ? 1 : Infinity)
    : (priority[event.kind] ?? Infinity);
  return events.filter(event => !event.done && ranks(event) < Infinity)
    .sort((a, b) => ranks(a) - ranks(b) || (a.date || date).localeCompare(b.date || date) || (a.time || '23:59').localeCompare(b.time || '23:59') || importance(b)-importance(a))[0] || null;
}
