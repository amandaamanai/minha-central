import { validTime } from './model.js';

export const stamp = value => value ? value.slice(0,10).split('-').reverse().join('/') + (value.length > 10 ? ' às ' + value.slice(11) : '') : '—';
export const dateInput = value => value ? stamp(value).replace(' às ', ' ') : '';
export function parseDateInput(value) {
  const text = value.trim();
  if (!text) return '';
  const match = /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})$/.exec(text);
  const date = match ? `${match[3]}-${match[2]}-${match[1]}T${match[4]}:${match[5]}` : '';
  if (!validTime(date)) throw new Error('Use uma data e um horário válidos no formato DD/MM/AAAA HH:MM (24 horas).');
  return date;
}

const formatMonth = new Intl.DateTimeFormat('pt-BR',{month:'long',timeZone:'UTC'});
export const months = Array.from({length:12},(_,i)=>[String(i+1).padStart(2,'0'),formatMonth.format(new Date(Date.UTC(new Date().getUTCFullYear(),i,1)))]);
export function monthLabel(value) {
  const [year, month] = value.split('-');
  return month ? months[Number(month)-1][1] + ' de ' + year : year;
}
