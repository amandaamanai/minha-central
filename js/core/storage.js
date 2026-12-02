import { emptyState } from './state.js';
import { migrate } from './migrations.js';

export const LEGACY_KEY = 'painel-estudos-v1';
export const STORAGE_KEY = 'minha-central-v2';

export function importBackup(json) {
  let data;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('O arquivo não contém JSON válido.');
  }
  if(data&&typeof data==='object')delete data.backupInfo;
  return migrate(data);
}

export function exportBackup(state, createdAt) {
  const next=migrate(state);
  if(createdAt)next.backupInfo={createdAt};
  return JSON.stringify(next, null, 2);
}

export function createStorage(backend) {
  let baseline;
  const read = () => backend.getItem(STORAGE_KEY) ?? backend.getItem(LEGACY_KEY);
  function write(state, restoring) {
    if ((!restoring && baseline === undefined) || (baseline !== undefined && read() !== baseline)) {
      throw new Error('Os dados locais mudaram ou não puderam ser carregados. Recarregue a página.');
    }
    const raw = JSON.stringify(migrate(state));
    backend.setItem(STORAGE_KEY, raw);
    baseline = raw;
  }
  return {
    load() {
      const raw = read();
      baseline = raw;
      try {
        return raw === null ? emptyState() : importBackup(raw);
      } catch (error) {
        // Ordinary writes require a valid initial state.
        baseline = undefined;
        throw error;
      }
    },
    save: state => write(state, false),
    restore: state => write(state, true)
  };
}
