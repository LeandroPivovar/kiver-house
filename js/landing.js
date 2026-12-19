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
    <img src="assets/real/${img}.jpg" alt="${name}" loading="lazy" decoding="async">
    <span>${name}</span>
  </div>`;
// a lista vai duplicada para o laço ficar contínuo (a animação anda exatamente metade da faixa)
const reelHtml = REEL.map(card).join('');
$('#reel').innerHTML = reelHtml + reelHtml;

// Um dia na casa
const track = $('#day-track');
track.innerHTML = TOUR.map((s, i) => `
  <div class="moment">
    <div class="m-img"><img src="assets/shots/tour-${i}.jpg" alt="${s.title}" loading="lazy"></div>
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
    <div class="r-img"><img src="assets/shots/room-${r.id}.jpg" alt="${r.name} em 3D" loading="lazy"><span class="r-n">${r.n}</span></div>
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

// A experiência 3D roda dentro da página: carrega sozinha quando a seção se aproxima da tela
const embed = $('#embed');
const eio = new IntersectionObserver((entries) => {
  if (!entries.some((e) => e.isIntersecting)) return;
  eio.disconnect();
  const f = document.createElement('iframe');
  f.src = 'experiencia.html'; f.title = 'Residência Kiver em 3D';
  f.allow = 'fullscreen; accelerometer; gyroscope';
  f.addEventListener('load', () => embed.classList.add('live'));
  embed.appendChild(f);
}, { rootMargin: '300px 0px' });
eio.observe(embed);

// Revelar ao rolar
const io = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}), { rootMargin: '0px 0px -8% 0px' });
$$('.reveal').forEach((el) => io.observe(el));
