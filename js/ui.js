// Interface HTML: carrossel, card, painéis, menu, toast e botões. Não conhece o Three.js.
import { PROJECTS, PANELS, CONTACT_EMAIL } from './data.js';
import { setQuality } from './engine/quality.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const CLOSE = `<button class="x" aria-label="Fechar" data-closepanel><svg width="16" height="16" viewBox="0 0 18 18" stroke="#fff" stroke-width="1.8"><path d="M2 2l14 14M16 2L2 16"/></svg></button>`;

export function initUI(actions) {
  const ui = {};
  const overlay = $('#overlay'), panel = $('#panel'), drawer = $('#drawer');

  // carrossel
  const track = $('#track');
  track.innerHTML = PROJECTS.map((p, i) => `<button class="thumb" data-p="${i}" aria-label="${p.name}"><img src="${p.thumb}" alt="" loading="lazy" decoding="async" width="690" height="290"><span>${p.name}</span></button>`).join('');
  track.addEventListener('click', e => { const b = e.target.closest('.thumb'); if (b) actions.goToProject(+b.dataset.p); });
  $('#railNext').onclick = () => track.scrollBy({ left: track.clientWidth * .7 });

  // card
  ui.current = 0;
  ui.showCard = i => {
    const p = PROJECTS[i]; ui.current = i;
    $('#cImg').src = p.img; $('#cImg').alt = p.name;
    $('#cTitle').textContent = p.name; $('#cLoc').textContent = p.loc; $('#cDesc').textContent = p.desc;
    $('#card').classList.remove('hide');
    $$('.thumb').forEach((t, k) => t.classList.toggle('on', k === i));
  };
  $('[data-closecard]').onclick = () => $('#card').classList.add('hide');
  $('[data-detail]').onclick = () => ui.openProject(ui.current);

  // painéis
  ui.closeMenu = () => drawer.classList.remove('open');
  ui.openPanel = key => {
    ui.closeMenu();
    panel.innerHTML = CLOSE + (key === 'projetos'
      ? `<div class="eyebrow">Projetos</div><h2>Portfólio</h2><div class="grid">` + PROJECTS.map((p, i) => `<button data-go="${i}"><img src="${p.thumb}" alt="" loading="lazy"><div><b>${p.name}</b><small>${p.cat} · ${p.loc}</small></div></button>`).join('') + `</div>`
      : PANELS[key]);
    overlay.classList.add('open');
  };
  ui.openProject = i => {
    const p = PROJECTS[i];
    panel.innerHTML = CLOSE + `<div class="eyebrow">${p.cat} · ${p.loc}</div><h2>${p.name}</h2>
      <div class="bigimg"><img src="${p.img}" alt="${p.name}"></div><p>${p.desc}</p>
      <div class="specs">${p.specs.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>
      <button class="btn-white" data-panel="contato">Quero um projeto assim</button>`;
    overlay.classList.add('open');
  };
  ui.closePanel = () => overlay.classList.remove('open');
  ui.isPanelOpen = () => overlay.classList.contains('open');
  ui.isMenuOpen = () => drawer.classList.contains('open');
  ui.openMenu = () => drawer.classList.add('open');
  overlay.addEventListener('click', e => {
    if (e.target === overlay || e.target.closest('[data-closepanel]')) ui.closePanel();
    const g = e.target.closest('[data-go]'); if (g) { ui.closePanel(); actions.goToProject(+g.dataset.go); }
  });
  overlay.addEventListener('submit', e => {
    const f = e.target.closest('[data-contact]'); if (!f) return; e.preventDefault();
    location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Contato pelo site')}&body=${encodeURIComponent(f.msg.value + '\n\n' + f.nome.value + ' — ' + f.email.value)}`;
  });
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-panel]'); if (a) { e.preventDefault(); ui.openPanel(a.dataset.panel); }
    if (e.target.closest('[data-explore]')) { e.preventDefault(); ui.closeMenu(); actions.enterExplore(); }
    if (e.target.closest('[data-exit]')) actions.exitExplore();
  });
  $('[data-menu]').onclick = ui.openMenu;
  $('[data-closemenu]').onclick = ui.closeMenu;

  // passos 01/02/03
  const bar = $('.steps .bar'), fill = bar.querySelector('i'), stepBtns = $$('.steps button');
  stepBtns.forEach(b => b.onclick = () => actions.step(+b.dataset.step));
  ui.setStep = i => { stepBtns.forEach((b, k) => b.classList.toggle('on', k === i)); stepBtns[i].after(bar); };
  let lastP = -1;
  ui.setProgress = p => { const q = Math.round(p * 200) / 200; if (q !== lastP) { fill.style.transform = `scaleX(${q})`; lastP = q; } };

  // modo
  ui.setMode = m => document.body.classList.toggle('exploring', m === 'explore');

  // toast
  let tt;
  ui.toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 3600); };

  // ferramentas
  // qualidade gráfica (escolha do visitante; recarrega a página para aplicar)
  const qBtn = $('#bQual'), qMenu = $('#qmenu');
  const qOpen = v => { qMenu.hidden = !v; qBtn.setAttribute('aria-expanded', v); qBtn.classList.toggle('on', v); document.body.classList.toggle('qopen', v); };
  qBtn.onclick = e => { e.stopPropagation(); qOpen(qMenu.hidden); };
  qMenu.onclick = e => { const b = e.target.closest('[data-q]'); if (!b) return; if (b.classList.contains('on')) return qOpen(false);
    ui.toast('Aplicando qualidade ' + b.firstChild.textContent.trim().toLowerCase() + '…'); setQuality(b.dataset.q); };
  document.addEventListener('click', e => { if (!qMenu.hidden && !e.target.closest('.qwrap')) qOpen(false); });
  ui.setQuality = name => qMenu.querySelectorAll('[data-q]').forEach(b => { const on = b.dataset.q === name; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });

  $('#bSun').onclick = () => ui.toast(actions.toggleSun() === 'day' ? 'Luz do dia' : 'Fim de tarde');
  $('#bSound').onclick = () => $('#bSound').classList.toggle('on', actions.toggleSound());
  $('#bFull').onclick = () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); };
  document.addEventListener('fullscreenchange', () => $('#bFull').classList.toggle('on', !!document.fullscreenElement));

  // teclado global
  addEventListener('keydown', e => {
    if (e.target.closest?.('input,textarea')) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') {
      if (ui.isPanelOpen()) ui.closePanel(); else if (ui.isMenuOpen()) ui.closeMenu();
      else if (document.body.classList.contains('exploring')) actions.exitExplore(); else ui.openMenu();
    }
    if (k === 'm') actions.toggleMap();
  });

  ui.ready = () => { $('#loader').classList.add('done'); $('.fallback-bg')?.remove(); };
  return ui;
}
