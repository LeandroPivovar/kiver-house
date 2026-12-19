import { ROOMS, TOUR } from './rooms.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const LEVEL = { site: 'Exterior', ground: 'Térreo', upper: 'Superior' };

// Navegação: fica sólida depois do hero
const nav = $('#nav');
const onScroll = () => nav.classList.toggle('solid', scrollY > innerHeight * 0.6);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// Faixa animada abaixo do hero, com as imagens dos ambientes
const REEL = [
  ['salao', 'Salão', 'salao'],
  ['cozinha', 'Cozinha e ilha', 'cozinha'],
  ['escritorio', 'Escritório', 'escritorio'],
  ['suite', 'Suíte', 'suite'],
  ['closet', 'Closet', 'closet'],
  ['escritorio-canto', 'Canto de hóspedes', 'escritorio'],
  ['banho', 'Banho 2', 'escritorio'],
];
const card = ([img, name, room]) => `
  <div class="reel-card">
    <img src="assets/web/${img}.webp" width="720" height="540" alt="${name}" loading="lazy" decoding="async">
    <span>${name}</span>
  </div>`;
// a lista vai duplicada para o laço ficar contínuo (a animação anda exatamente metade da faixa)
const reelHtml = REEL.map(card).join('');
$('#reel').innerHTML = reelHtml + reelHtml;

// Um dia na casa
const track = $('#day-track');
track.innerHTML = TOUR.map((s, i) => `
  <div class="moment">
    <div class="m-img"><img src="assets/web/tour-${i}.webp" width="800" height="533" alt="${s.title}" loading="lazy" decoding="async"></div>
    <div class="m-body">
      <span class="m-time ${s.night ? 'night' : 'day'}">${s.t}</span>
      <h3>${s.title}</h3>
      <p>${s.text}</p>
    </div>
  </div>`).join('');
$$('[data-scroll]').forEach((b) => b.addEventListener('click', () => {
  const card = $('.moment', track);
  track.scrollBy({ left: (card.offsetWidth + 20) * Number(b.dataset.scroll), behavior: 'smooth' });
}));

// Ambientes
const grid = $('#room-grid');
grid.innerHTML = ROOMS.map((r) => `
  <div class="room reveal" data-level="${r.level}">
    <div class="r-img"><img src="assets/web/room-${r.id}.webp" width="800" height="533" alt="${r.name} em 3D" loading="lazy" decoding="async"><span class="r-n">${r.n}</span></div>
    <div class="r-body">
      <small>${LEVEL[r.level]} · ${r.tag.split('·').pop().trim()}</small>
      <h3>${r.name}</h3>
      <p>${r.lead}</p>
      <div class="r-dots">${r.palette.map(([n, c]) => `<i title="${n}" style="background:${c}"></i>`).join('')}</div>
    </div>
  </div>`).join('');
$$('[data-filter]').forEach((b) => b.addEventListener('click', () => {
  const f = b.dataset.filter;
  $$('[data-filter]').forEach((x) => x.classList.toggle('on', x === b));
  $$('.room', grid).forEach((el) => { el.hidden = f !== 'all' && el.dataset.level !== f; });
}));

// Materiais (paleta do Room Book)
const SW = [
  ['Greige', '#d9d0c1', 'Paredes de todos os ambientes'],
  ['Branco gelo', '#ecebe6', 'Fachada em ACM e forros'],
  ['Lâmina clara', '#c99a66', 'Marcenaria, ilha, estantes e cabeceira'],
  ['Cedro escuro', '#5c2f22', 'Parede da cozinha, grill e lavanderia'],
  ['Copaíba', '#8a5230', 'Forro do escritório'],
  ['Réguas escuras', '#4a2c20', 'Forro do salão'],
  ['Lastra travertino', '#dccbb0', 'Parede do fogo, bancadas e nichos'],
  ['Piso de madeira', '#c08a57', 'Piso do térreo'],
  ['Azul-tinta', '#1f2d55', 'Daybed do escritório'],
  ['Latão escovado', '#b08a46', 'Linhas da porta, mesa tambor, detalhes'],
  ['Preto fosco', '#1d1d1f', 'Caixilhos, acesso em epóxi, metais'],
  ['Bouclé', '#ece6dc', 'Sofá curvo, poltrona e banquetas'],
];
$('#swatches').innerHTML = SW.map(([n, c, u]) => `
  <div class="sw reveal"><i style="background:${c}"></i><b>${n}</b><span>${u}</span><code>${c}</code></div>`).join('');

// Experiência 3D: nada do 3D é baixado até a pessoa clicar. Ao clicar, abre em tela cheia sobre a página.
let v3d = null, lastFocus = null;
function open3d(e) {
  e?.preventDefault();
  if (v3d) return;
  lastFocus = document.activeElement;
  v3d = document.createElement('div');
  v3d.className = 'v3d'; v3d.setAttribute('role', 'dialog'); v3d.setAttribute('aria-modal', 'true'); v3d.setAttribute('aria-label', 'Residência Kiver em 3D');
  v3d.innerHTML = '<p class="v3d-load"><span></span>Carregando a casa em 3D…</p><div class="v3d-top">' + (document.querySelector('.wa-float')?.outerHTML.replace('wa-float', 'v3d-wa') || '') + '<button class="v3d-close" type="button" aria-label="Fechar o 3D">Fechar <b aria-hidden="true">✕</b></button></div>';
  const f = document.createElement('iframe');
  f.src = 'experiencia.html'; f.title = 'Residência Kiver em 3D';
  f.allow = 'fullscreen; accelerometer; gyroscope';
  f.addEventListener('load', () => { v3d?.classList.add('live'); f.focus(); });
  v3d.prepend(f);
  $('.v3d-close', v3d).addEventListener('click', () => fechar3d());
  document.body.append(v3d);
  document.documentElement.classList.add('v3d-open');
  // Tela cheia de verdade (esconde a barra do navegador) onde o aparelho permite; no iPhone, que não permite,
  // a camada já cobre a tela inteira. Precisa ser chamado aqui, direto no clique.
  const req = v3d.requestFullscreen || v3d.webkitRequestFullscreen;
  if (req) { try { const p = req.call(v3d, { navigationUI: 'hide' }); p?.catch?.(() => {}); } catch { /* sem tela cheia: segue na camada */ } }
  history.pushState({ v3d: 1 }, '', '#3d');
}
function close3d() {
  if (!v3d) return;
  if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
  v3d.remove(); v3d = null; // tirar o iframe libera a placa de vídeo e a memória
  document.documentElement.classList.remove('v3d-open');
  if (location.hash === '#3d') history.replaceState(null, '', location.pathname + location.search);
  lastFocus?.focus?.({ preventScroll: true });
}
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
const fechar3d = () => (history.state?.v3d ? history.back() : close3d());
// Se a pessoa sair da tela cheia (Esc), o 3D continua aberto na janela; fecha só pelo botão Fechar
$$('[data-open3d]').forEach((b) => b.addEventListener('click', open3d));
addEventListener('popstate', () => { if (v3d) close3d(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && v3d) fechar3d(); });
addEventListener('message', (e) => { if (e.origin === location.origin && e.data === 'kiver:fechar' && v3d) fechar3d(); });
if (location.hash === '#3d') history.replaceState(null, '', location.pathname + location.search);

// Botão flutuante do WhatsApp: aparece depois do hero (lá já tem o botão) e some perto da seção de visita
const waf = $('.wa-float');
const wio = new IntersectionObserver((entries) => entries.forEach((e) => { waf.dataset[e.target.id === 'visita' ? 'v' : 'h'] = e.isIntersecting ? '1' : ''; waf.classList.toggle('show', !waf.dataset.h && !waf.dataset.v); }));
[$('#hero'), $('#visita')].forEach((el) => wio.observe(el));

// Animações contínuas (faixa e hero) só rodam quando estão na tela
const pio = new IntersectionObserver((entries) => entries.forEach((e) => e.target.classList.toggle('off', !e.isIntersecting)));
$$('.reel, .hero').forEach((el) => pio.observe(el));

// Revelar ao rolar
const io = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}), { rootMargin: '0px 0px -8% 0px' });
$$('.reveal').forEach((el) => io.observe(el));
