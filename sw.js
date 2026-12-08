const prefix = 'minha-central:' + self.registration.scope + ':';
const cacheName = prefix + '12';
const assets = [
  './', './index.html', './manifest.webmanifest',
  './assets/icons/central.svg', './assets/icons/central-192.png', './assets/icons/central-512.png',
  './assets/fonts/manrope-latin.woff2',
  './css/variables.css', './css/base.css', './css/layout.css', './css/components.css', './css/responsive.css',
  './js/app.js', './js/core/utils.js', './js/core/router.js', './js/core/state.js',
  './js/core/storage.js', './js/core/migrations.js', './js/components/icons.js', './js/components/dialog.js',
  './js/modules/concurso/cycle.js', './js/modules/concurso/edital.js', './js/modules/revisoes/schedule.js',
  './js/modules/vida/model.js', './js/modules/vida/view.js',
  './js/modules/rotina/model.js', './js/modules/rotina/view.js', './css/rotina.css',
  './js/modules/universidade/academic.js', './js/modules/universidade/pages.js', './css/academico.css',
  './js/modules/universidade/planning.js', './js/modules/universidade/records.js',
  './js/modules/calendario/view.js', './js/modules/progresso/view.js',
  './js/modules/conquistas/view.js', './js/modules/configuracoes/view.js',
  './css/dashboard.css', './css/painel.css', './js/modules/dashboard/painel.js', './js/components/navigation.js', './js/modules/dashboard/preferences.js',
  './js/modules/dashboard/data.js', './js/modules/dashboard/view.js', './js/modules/dashboard/customize.js',
  './js/modules/dashboard/future.js', './css/meuguru.css',
  './js/modules/meuguru/model.js', './js/modules/meuguru/report.js', './js/modules/meuguru/validation.js',
  './js/modules/meuguru/dates.js', './js/modules/meuguru/forms.js', './js/modules/meuguru/view.js', './js/modules/meuguru/controller.js',
  './js/modules/ganhos/model.js', './js/modules/ganhos/report.js', './js/modules/ganhos/validation.js',
  './js/modules/ganhos/view.js', './js/modules/ganhos/controller.js',
  './css/pessoal.css', './js/modules/pessoal/model.js', './js/modules/pessoal/report.js',
  './js/modules/pessoal/validation.js', './js/modules/pessoal/view.js', './js/modules/pessoal/controller.js'
].map(path => new URL(path, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(
    assets.map(url => new Request(url, { cache: 'reload' }))
  )));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('message', event => {
  if(event.data==='ACTIVATE_UPDATE')event.waitUntil(self.skipWaiting());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  url.hash = '';
  const key = url.href;
  if (request.method !== 'GET' || !assets.includes(key)) return;
  event.respondWith(caches.open(cacheName).then(async cache=>{
    const cached=await cache.match(key);
    return cached||fetch(request);
  }));
});
