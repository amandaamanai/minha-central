export function createRouter(tabs, onChange) {
  const route = () => {
    const hash = window.location.hash.slice(1);
    return tabs.some(([id]) => id === hash) ? hash : 'hoje';
  };
  window.addEventListener('hashchange', () => onChange(route()));
  return route();
}
