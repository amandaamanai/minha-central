export const VERSION = 2;
export const collections = ['subjects', 'tasks', 'sessions', 'questions', 'errors', 'mocks'];

export function emptyState() {
  return {
    v: VERSION, demo: false, cycleStart: '',
    settings: { uniGoal: 120, conGoal: 180, focus: 25, brk: 5, i1: 1, i2: 3, maxI: 120, conName: 'Concurso', conDate: '', cycleMin: 600 },
    subjects: [], tasks: [], sessions: [], questions: [], errors: [], mocks: []
  };
}
