import {emptyLife} from '../modules/vida/model.js';
import {emptyRoutine} from '../modules/rotina/model.js';
import { emptyAcademics } from '../modules/universidade/academic.js';
import { emptyPersonal } from '../modules/pessoal/model.js';
import { emptyFinance } from '../modules/ganhos/model.js';
import { emptyWork } from '../modules/meuguru/model.js';
import { defaultDashboard } from '../modules/dashboard/preferences.js';
export const VERSION = 8;
export const collections = ['subjects', 'tasks', 'sessions', 'questions', 'errors', 'mocks'];

export function emptyState() {
  return {
    v: VERSION, academics: emptyAcademics(), routine: emptyRoutine(), life: emptyLife(), previousDashboard: null, personal: emptyPersonal(), finance: emptyFinance(), work: emptyWork(), dashboard: defaultDashboard(), sidebarCollapsed: false, achievementDates: {}, demo: false, cycleStart: '', backupPrefs: {last:'', reminder:'off'},
    settings: { privacy: 'off', setup: 'open', displayName: '', uniGoal: 120, conGoal: 180, focus: 25, brk: 5, i1: 1, i2: 3, maxI: 120, conName: 'Concurso', conDate: '', cycleMin: 600 },
    subjects: [], tasks: [], sessions: [], questions: [], errors: [], mocks: []
  };
}
