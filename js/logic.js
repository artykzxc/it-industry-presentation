
import Reveal from 'reveal.js';
import 'reveal.js/reset.css';
import 'reveal.js/reveal.css';
import '../css/style.css';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const action = name => $(`[data-action="${name}"]`);
const pressed = (el, value) => el?.setAttribute('aria-pressed', String(value));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const storage = {
get(key) { try { return localStorage.getItem(`it-industry:${key}`); } catch { return null; } },
set(key, value) { try { localStorage.setItem(`it-industry:${key}`, String(value)); } catch {} }
};

// IT Industry — controller v3.0
// Audio is opt-in; no external assets or autoplay.
class SoundEngine {
  enabled = false;
  context = null;
  master = null;
  volume = Math.max(0, Math.min(1, Number(storage.get('volume') ?? 35) / 100 || 0));
  lastPlayed = -Infinity;
  async unlock() {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      if (!this.context) {
        this.context = new Audio();
        this.master = this.context.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.context.destination);
        this.lastPlayed = -Infinity;
      }
      await this.context.resume();
      return this.context.state === 'running';
    } catch { return false; }
  }
  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, value));
    storage.set('volume', Math.round(this.volume * 100));
    this.updateGain();
  }
  updateGain() {
    if (this.context?.state === 'running' && this.master) {
      this.master.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.context.currentTime, .015);
    }
  }
  play(kind = 'click') {
    if (!this.enabled || !this.volume || document.hidden || this.context?.state !== 'running') return;
    const ctx = this.context, now = ctx.currentTime;
    if (now - this.lastPlayed < .09) return;
    this.lastPlayed = now;
    const presets = {
      click: [[520], .075, .045], slide: [[330,495], .12,.055],
      chapter: [[262,392,523], .19,.05], step: [[392,587],.11,.045],
      success: [[440,554,659],.18,.055], feedback: [[440,392],.13,.045],
      toggle: [[660],.1,.045]
    };
    const [notes,duration,level] = presets[kind] ?? presets.click;
    notes.forEach((frequency,i) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      const start = now + i * .055;
      osc.type = 'sine'; osc.frequency.value = frequency;
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.exponentialRampToValueAtTime(level,start+.018);
      gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
      osc.connect(gain).connect(this.master);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); };
      osc.start(start); osc.stop(start+duration+.01);
    });
  }
}
const sound = new SoundEngine();
let soundRequested = false;
let soundRevision = 0;
async function toggleSound() {
  const revision = ++soundRevision;
  soundRequested = !soundRequested;
  if (soundRequested) {
action('sound')?.setAttribute('aria-busy', 'true');
    const ready = await sound.unlock();
    if (revision !== soundRevision) return;
    sound.enabled = ready && soundRequested;
    if (!ready) { soundRequested = false; action('sound')?.setAttribute('title', 'Звук недоступен в этом браузере'); }
    else action('sound')?.removeAttribute('title');
  } else sound.enabled = false;
pressed(action('sound'), sound.enabled);
action('sound')?.removeAttribute('aria-busy');
  sound.updateGain();
  sound.play('toggle');
}

// Presentation settings and elapsed-time clock.
let eco = storage.get('eco') === 'true';
function applyEco() {
  document.body.classList.toggle('eco-mode', eco);
pressed(action('eco'), eco);
  storage.set('eco', eco);
  if (Reveal.isReady()) Reveal.configure({ transition: eco || reduced.matches ? 'none' : 'fade' });
}
let elapsed = 0, started = null, clock = null;
let lastClockText = '';
function renderClock() {
  const seconds = Math.floor((elapsed + (started === null ? 0 : performance.now() - started)) / 1000);
  const display = $('#timer-display');
  if (!display) return;
  const text = `${String(Math.floor(seconds / 60)).padStart(2,'0')}:${String(seconds % 60).padStart(2,'0')}`;
  if (text !== lastClockText) { display.textContent = text; lastClockText = text; }
}
function toggleTimer() {
  if (started === null) {
    started = performance.now(); clock = setInterval(renderClock, 250);
  } else {
    elapsed += performance.now() - started; started = null; clearInterval(clock); clock = null;
  }
pressed(action('timer'), started !== null); renderClock();
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (error) {
action('fullscreen')?.setAttribute('title', 'Полноэкранный режим недоступен');
    console.warn('Fullscreen unavailable:', error);
  }
}

// Lightweight, cancellable feedback without additional CSS.
const animations = new WeakMap();
function animateFeedback(element) {
  animations.get(element)?.cancel();
  if (eco || reduced.matches || !Reveal.isReady() || !element.animate) return;
  const animation = element.animate([{opacity: .75}, {opacity: 1}], {duration: 350, easing: 'ease-out'});
  animations.set(element, animation);
}

// Role explorer uses the existing HTML reference as its data source.
const roleButtons = $$('[data-role]');
const roleTerms = $$('#roles .reference-details dt');
const partners = {
  product:'Аналитик, дизайнер, разработчики', project:'Product Manager, Tech Lead, команда',
  analyst:'Product Manager, дизайнер, backend', designer:'Product Manager, аналитик, frontend',
  frontend:'Дизайнер, backend, QA', backend:'Frontend, аналитик, DevOps',
  qa:'Разработчики, аналитик, Product Manager', security:'Разработчики, QA, DevOps',
  devops:'Backend, Security Engineer, Tech Lead', data:'Аналитики, backend, ML-специалисты',
  lead:'Разработчики, Product Manager, Engineering Manager'
};
function selectRole(button) {
  if (!button) return;
  const term = roleTerms.find(t => t.dataset.roleKey === button.dataset.role)
    ?? roleTerms.find(t => t.textContent.trim() === button.textContent.trim());
  const detail = $('#role-detail');
  if (!term || !detail || term.nextElementSibling?.tagName !== 'DD') return;
  roleButtons.forEach(b => pressed(b, b === button));
  const title = document.createElement('h3'); title.textContent = term.textContent.trim();
  const description = document.createElement('p'); description.textContent = term.nextElementSibling.textContent.trim();
  const collaboration = document.createElement('p'); collaboration.textContent = `Взаимодействие: ${partners[button.dataset.role] ?? 'Зависит от проекта'}.`;
  detail.replaceChildren(title, description, collaboration);
animateFeedback(detail);
}
roleButtons.forEach(b => b.addEventListener('click', () => { selectRole(b); sound.play(); }));
selectRole(roleButtons.find(b => b.getAttribute('aria-pressed') === 'true') ?? roleButtons[0]);

// Illustrative team configurations, not staffing standards.
const teams = {
  2:['Команда из двух человек','A: продукт, дизайн, frontend.','B: backend, инфраструктура.','Качество — совместно.'],
  3:['Команда из трёх человек','A: продукт и дизайн.','B: frontend.','C: backend и инфраструктура.','Проверки — совместно.'],
  5:['Команда из 4–5 человек','Продукт и аналитика; дизайн; frontend; backend и инфраструктура.','При пяти участниках можно выделить QA.'],
  8:['Команда из 6–10 человек','Продукт, аналитика, дизайн, frontend, backend, QA, DevOps.','Техническое лидерство и безопасность распределяются по потребности.']
};
function selectTeam(button) {
  const config = teams[button?.dataset.team];
  const output = $('#team-output');
  if (!Array.isArray(config) || !output) return;
$$('[data-team]').forEach(b => pressed(b, b === button));
  const [heading, ...lines] = config;
  const title = document.createElement('h3'); title.textContent = heading;
  const paragraphs = lines.map(line => { const p = document.createElement('p'); p.textContent = line; return p; });
  output.replaceChildren(title, ...paragraphs);
animateFeedback(output);
}
$$('[data-team]').forEach(b => b.addEventListener('click', () => { selectTeam(b); sound.play(); }));
selectTeam($('[data-team][aria-pressed="true"]') ?? $('[data-team]'));
const solo = $$('[data-solo]');
let soloComplete = false;
function updateSolo() {
  const count = solo.filter(el => el.checked).length;
  const meter = $('#solo-meter');
  const progress = $('#solo-progress');
  if (!meter || !progress || !solo.length) return;
  meter.max = solo.length;
  meter.value = count;
  progress.textContent = `${count} / ${solo.length} зон ответственности${count === solo.length ? ' — все отмечены' : ''}`;
  if (count === solo.length && !soloComplete) sound.play('success');
  soloComplete = count === solo.length;
}
solo.forEach(el => el.addEventListener('change', updateSolo)); updateSolo();

// Lifecycle animation only runs while its slide is active.
let cycle = null;
const nodes = $$('#lifecycle .flow-node');
function stopCycle(message) {
clearTimeout(cycle); cycle = null;
  nodes.forEach(node => node.classList.remove('is-active'));
  const button = action('lifecycle-play');
  if (button) button.textContent = 'Показать цикл';
pressed(button, false);
  const status = $('#lifecycle-status');
  if (status) status.textContent = message ?? 'Идея → запуск → обратная связь → улучшение';
}
function playCycle() {
  if (cycle !== null) { stopCycle('Цикл остановлен'); return; }
  const button = action('lifecycle-play');
  const status = $('#lifecycle-status');
  if (!button || !status || !nodes.length || Reveal.getCurrentSlide()?.id !== 'lifecycle') return;
  let index = 0;
  button.textContent = 'Остановить';
pressed(button, true);
  function step() {
    if (Reveal.getCurrentSlide()?.id !== 'lifecycle') { stopCycle(); return; }
    nodes.forEach(node => node.classList.remove('is-active'));
    if (index >= nodes.length) {
stopCycle('Обратная связь → новые гипотезы → улучшение'); return;
    }
    const node = nodes[index];
    const fragmentIndex = Number(node.getAttribute('data-fragment-index') ?? index);
    Reveal.slide(Reveal.getIndices().h, 0, fragmentIndex);
    node.classList.add('is-active');
    status.textContent = `${index + 1} / ${nodes.length} · ${$('h3', node)?.textContent.trim() ?? ''}`;
    sound.play('step');
    index++;
    cycle = setTimeout(step, eco || reduced.matches ? 800 : 1250);
  }
step();
}
action('lifecycle-play')?.addEventListener('click', playCycle);

// Knowledge check with native form validation and accessible feedback.
const quiz = $('#knowledge-quiz');
function clearQuiz() {
  if (!quiz) return;
$$('.is-correct,.is-incorrect', quiz).forEach(el => el.classList.remove('is-correct','is-incorrect'));
$$('.quiz-explanation', quiz).forEach(el => el.hidden = true);
  const result = $('#quiz-result');
  if (result) result.textContent = '';
  if (Reveal.isReady()) Reveal.layout();
}
quiz?.addEventListener('submit', event => {
  event.preventDefault(); clearQuiz();
  const questions = $$('[data-correct]', quiz);
  const result = $('#quiz-result');
  if (!questions.length || !result) return;
  let score = 0;
  questions.forEach(q => {
    const selected = $('input:checked', q);
    if (selected?.value === q.dataset.correct) score++;
$$('input', q).forEach(input => {
      if (input.value === q.dataset.correct) input.closest('label')?.classList.add('is-correct');
      else if (input.checked) input.closest('label')?.classList.add('is-incorrect');
    });
    const explanation = $('.quiz-explanation', q);
    if (explanation) explanation.hidden = false;
  });
  result.textContent = `Результат: ${score} из ${questions.length} (${Math.round(score / questions.length * 100)}%).`;
  sound.play(score === questions.length ? 'success' : 'feedback');
animateFeedback(result);
Reveal.layout();
});
quiz?.addEventListener('reset', clearQuiz);
quiz?.addEventListener('change', clearQuiz);

// Reveal navigation and HUD.
function syncHud() {
  const slide = Reveal.getCurrentSlide();
  if (!slide) return;
  const index = Reveal.getIndices().h + 1;
  const routes = Reveal.availableRoutes();
  const fragments = Reveal.availableFragments();
  if (action('prev')) action('prev').disabled = !routes.left && !routes.up && !fragments.prev;
  if (action('next')) action('next').disabled = !routes.right && !routes.down && !fragments.next;
  const counter = $('#slide-counter');
  if (counter) counter.textContent = `${String(index).padStart(2,'0')} / ${Reveal.getTotalSlides()}`;
$$('.slide-navigation a').forEach(link => {
    const active = link.getAttribute('href') === `#/${slide.id}`;
link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
  });
}
const controls = { prev:()=>Reveal.prev(), next:()=>Reveal.next(), sound:toggleSound,
eco:()=>{ eco = !eco; applyEco(); }, timer:toggleTimer,
overview:()=>Reveal.toggleOverview(), fullscreen };
Object.entries(controls).forEach(([name, handler]) => action(name)?.addEventListener('click', handler));
Reveal.on('ready', syncHud);
Reveal.on('slidechanged', event => {
  stopCycle(); syncHud();
  const chapter = slide => ['intro','roles','teams','practice'].find(name => slide?.classList.contains('slide--'+name));
  sound.play(chapter(event.previousSlide) !== chapter(event.currentSlide) ? 'chapter' : 'slide');
});
Reveal.on('fragmentshown', () => { syncHud(); if (cycle === null) sound.play(); });
Reveal.on('fragmenthidden', syncHud);
Reveal.on('overviewshown', () => { stopCycle(); pressed(action('overview'), true); });
Reveal.on('overviewhidden', () => pressed(action('overview'), false));
document.addEventListener('fullscreenchange', () => pressed(action('fullscreen'), Boolean(document.fullscreenElement)));
reduced.addEventListener('change', applyEco);
document.addEventListener('keydown', event => {
  if (!Reveal.isReady() || event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.target?.closest?.('input,textarea,select,[contenteditable]')) return;
  const handler = {m:toggleSound,t:toggleTimer,e:controls.eco}[event.key.toLowerCase()];
  if (handler) { event.preventDefault(); handler(); }
});

window.addEventListener('pagehide', event => {
stopCycle();
  if (started !== null) toggleTimer();
  ++soundRevision;
  soundRequested = false;
  sound.enabled = false;
pressed(action('sound'), false);
action('sound')?.removeAttribute('aria-busy');
  if (sound.context) {
    const context = sound.context;
    sound.context = null;
    context.close().catch(() => {});
  }
});

// Keep the actual HUD height in sync with the available viewport.
const hud = $('.presentation-hud');
let layoutFrame = 0, lastHudHeight = 0;
function scheduleLayout() {
  if (layoutFrame) return;
  layoutFrame = requestAnimationFrame(() => {
    layoutFrame = 0;
    if (hud) {
      const height = Math.ceil(hud.getBoundingClientRect().height);
      if (height > 0 && height !== lastHudHeight) { lastHudHeight = height; document.body.style.setProperty('--hud-space', `${height}px`); }
    }
    if (Reveal.isReady()) Reveal.layout();
  });
}
if (hud && typeof ResizeObserver !== 'undefined') new ResizeObserver(scheduleLayout).observe(hud);
window.addEventListener('resize', scheduleLayout, {passive: true});
window.addEventListener('pageshow', scheduleLayout);


try {
  await Reveal.initialize({
    width: 1280,
    height: 720,
    margin: 0.12,

    hash: true,
    controls: false,
    progress: true,
    slideNumber: false,
    center: false,

    transition: 'fade',
    transitionSpeed: 'default',

keyboardCondition: event => {
      const target = event.target;

// Сохраняем стандартное управление полями ввода.
      if (target?.closest?.(
        'input, textarea, select, [contenteditable]'
      )) {
        return false;
      }

// Разрешаем навигацию после нажатия кнопок.
      if ([
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown'
      ].includes(event.key)) {
        return true;
      }

// Сохраняем управление кнопками через Enter и Space.
      return !target?.closest?.('button, summary, a');
    }
  });

applyEco();
syncHud();
scheduleLayout();

} catch (error) {
  console.error('Presentation initialization failed:', error);

  const counter = $('#slide-counter');

  if (counter) {
    counter.textContent = 'Ошибка запуска';
  }
}

// Cinematic Motion Engine — independent, optional visual effects.
(() => {
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const enabled = () => Reveal.isReady() && !eco && !reduced.matches && !document.hidden && !Reveal.isOverview();
  const canvas = document.createElement('canvas');
  canvas.id = 'fx-particle-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  const ctx = canvas.getContext('2d');
  if (ctx) document.body.prepend(canvas);
  let w = 0, h = 0, points = [], frame = 0, last = 0, pixelRatio = 0, resizeFrame = 0;
  const modest = (navigator.hardwareConcurrency || 8) <= 4;
  const fps = modest ? 24 : 30;
  let panel = null, pointerFrame = 0, px = 0, py = 0;
  let scanTimer = 0, scanFrame = 0;
  const clamp = n => Math.max(0, Math.min(1, n));
  function resize() {
    if (!ctx) return;
    const dpr = Math.min(devicePixelRatio || 1, modest ? 1 : 1.25);
    if (w === innerWidth && h === innerHeight && pixelRatio === dpr) return;
    w = innerWidth; h = innerHeight; pixelRatio = dpr;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    points = Array.from({length: w < 768 ? 16 : modest ? 28 : 40}, () => ({x: Math.random()*w, y: Math.random()*h, vx: (Math.random()-.5)*24, vy: (Math.random()-.5)*24, r: .7+Math.random()}));
  }
  function tick(now) {
    frame = 0;
    if (!enabled() || !ctx) { sync(); return; }
    frame = requestAnimationFrame(tick);
    if (now-last < 1000/fps - 1) return;
    const dt = Math.min((now-last)/1000, .06); last = now;
    ctx.clearRect(0,0,w,h);
    for (const p of points) {
      p.x += p.vx*dt; p.y += p.vy*dt;
      if (p.x<0 || p.x>w) {p.vx *= -1; p.x = Math.max(0,Math.min(w,p.x));}
      if (p.y<0 || p.y>h) {p.vy *= -1; p.y = Math.max(0,Math.min(h,p.y));}
    }
    for (let i=0;i<points.length;i++) {
      const a=points[i];
      for(let j=i+1;j<points.length;j++) {
        const b=points[j], dx=a.x-b.x, dy=a.y-b.y, squared=dx*dx+dy*dy;
        if(squared>=13225) continue;
        const d=Math.sqrt(squared);
        ctx.strokeStyle=`rgba(129,140,248,${.18*(1-d/115)})`;
        ctx.lineWidth=.7; ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
      }
      ctx.fillStyle='rgba(165,180,252,.65)'; ctx.beginPath(); ctx.arc(a.x,a.y,a.r,0,Math.PI*2); ctx.fill();
    }
  }
  function clearPointer() {
    cancelAnimationFrame(pointerFrame); pointerFrame=0;
    if(panel) {
      panel.classList.remove('fx-tilt-active');
      for(const key of ['--spot-x','--spot-y','--tilt-x','--tilt-y']) panel.style.removeProperty(key);
    }
    panel=null;
  }
  function clearScan() {
    clearTimeout(scanTimer); cancelAnimationFrame(scanFrame);
    document.querySelector('#role-detail')?.classList.remove('fx-scanning');
  }
  function sync() {
    const paused=document.hidden;
    if(document.body.classList.contains('fx-paused')!==paused) document.body.classList.toggle('fx-paused',paused);
    const on=enabled();
    canvas.hidden=!on;
    if(on && ctx && !frame) {last=performance.now(); frame=requestAnimationFrame(tick);}
    if(!on) {cancelAnimationFrame(frame); frame=0; clearPointer(); clearScan(); document.querySelectorAll('.fx-ripple').forEach(el=>el.remove());}
  }
  document.addEventListener('pointermove', e=>{
    const next=e.target?.closest?.('.glass-card,.role-detail,.interactive-panel');
    if(!enabled() || !fine.matches || e.pointerType==='touch' || !next || !Reveal.getCurrentSlide()?.contains(next)) {clearPointer();return;}
    if(next!==panel) {clearPointer();panel=next;}
    px=e.clientX; py=e.clientY;
    if(pointerFrame) return;
    pointerFrame=requestAnimationFrame(()=>{
      pointerFrame=0; if(!panel || !enabled()) return;
      const r=panel.getBoundingClientRect(); if(!r.width || !r.height) return;
      const x=clamp((px-r.left)/r.width), y=clamp((py-r.top)/r.height);
      panel.style.setProperty('--spot-x',`${x*100}%`); panel.style.setProperty('--spot-y',`${y*100}%`);
      // No geometry changes: preserve stable cards and connectors.
    });
  },{passive:true});
  document.documentElement.addEventListener('pointerleave',clearPointer);
  window.addEventListener('blur',clearPointer);
  fine.addEventListener('change',clearPointer);
  document.addEventListener('click',e=>{
    if(!enabled()) return;
    const button=e.target?.closest?.('.reveal button,.presentation-hud button');
    if(button && !button.disabled) {
      const r=button.getBoundingClientRect();
      if(r.width && r.height) {
        button.querySelectorAll('.fx-ripple').forEach(el=>el.remove());
        const el=document.createElement('span'); el.className='fx-ripple'; el.setAttribute('aria-hidden','true');
        el.style.setProperty('--ripple-x',`${e.detail?clamp((e.clientX-r.left)/r.width)*100:50}%`);
        el.style.setProperty('--ripple-y',`${e.detail?clamp((e.clientY-r.top)/r.height)*100:50}%`);
        el.style.setProperty('--ripple-size',`${2*Math.hypot(button.offsetWidth,button.offsetHeight)}px`);
        button.append(el); el.addEventListener('animationend',()=>el.remove(),{once:true}); setTimeout(()=>el.remove(),800);
      }
    }
    if(e.target?.closest?.('[data-role]')) {
      clearScan(); const detail=document.querySelector('#role-detail');
      if(detail) scanFrame=requestAnimationFrame(()=>{scanFrame=requestAnimationFrame(()=>{if(!enabled())return;detail.classList.add('fx-scanning');scanTimer=setTimeout(()=>detail.classList.remove('fx-scanning'),900);});});
    }
  });
  resize();
  window.addEventListener('resize',()=>{if(resizeFrame)return; resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;resize();sync();});},{passive:true});
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',sync);
  new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']});
  Reveal.on('slidechanged',()=>{clearPointer();clearScan();sync();});
  Reveal.on('overviewshown',sync); Reveal.on('overviewhidden',sync); Reveal.on('ready',sync);
  window.addEventListener('pagehide',()=>{cancelAnimationFrame(frame);cancelAnimationFrame(resizeFrame);frame=resizeFrame=0;clearPointer();clearScan();});
  window.addEventListener('pageshow',sync);
  sync();
})();


/* Cinematic Motion v4.2 — isolated chapter lighting */
(() => {
  const layer = document.createElement('div');
  layer.className = 'fx-chapter-transition';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  let previous = null;
  let pending = 0;
  const allowed = new Set(['intro','roles','teams','practice']);
  function stop() {
    cancelAnimationFrame(pending);
    pending = 0;
    layer.classList.remove('is-playing');
  }
  function enabled() {
    return Reveal.isReady() && !eco && !reduced.matches && !document.hidden && !Reveal.isOverview();
  }
  function update() {
    const chapter = Reveal.getCurrentSlide()?.dataset.chapter;
    if (!allowed.has(chapter)) return;
    const changed = previous !== null && previous !== chapter;
    previous = chapter;
    document.body.dataset.fxChapter = chapter;
    stop();
    if (!changed || !enabled()) return;
    pending = requestAnimationFrame(() => {
      pending = requestAnimationFrame(() => {
        pending = 0;
        if (enabled()) layer.classList.add('is-playing');
      });
    });
  }
  layer.addEventListener('animationend', stop);
  Reveal.on('slidechanged', update);
  Reveal.on('ready', update);
  Reveal.on('overviewshown', stop);
  Reveal.on('overviewhidden', update);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  reduced.addEventListener('change', stop);
  new MutationObserver(() => { if (!enabled()) stop(); }).observe(document.body, {attributes:true,attributeFilter:['class']});
  window.addEventListener('pagehide', stop);
  if (Reveal.isReady()) update();
})();

/* Theme Engine v4.3 — native accessible selector, no HTML changes */
(() => {
  const themes = {
    midnight: ['Midnight Aurora', null],
    matrix: ['Cyber Matrix', ['#050e0b','#10251d','#10b981','#84cc16','#a7f3d0','#19382b','#0b1b14','#123c2b','#263b19','#24503a','#315744']],
    ocean: ['Deep Ocean', ['#04101e','#10283b','#0284c7','#38bdf8','#22d3ee','#17374e','#091c2c','#103e61','#12354c','#20516b','#30536a']],
    solar: ['Solar Flare', ['#170d0b','#30201b','#f97316','#ef4444','#fbbf24','#483026','#211512','#542c18','#47231d','#69402a','#654539']],
    arctic: ['Arctic Frost', ['#0d1724','#202d3d','#94a3b8','#bae6fd','#f1f5f9','#344457','#172333','#35485d','#273c50','#40566e','#53667c']],
    violet: ['Neon Violet', ['#10091e','#25183b','#a78bfa','#d946ef','#c4b5fd','#392451','#1b102c','#38205c','#4b2057','#50336b','#59436e']]
  };
  const keys = ['bg','panel','blue','violet','cyan','surface','deep','ambient','ambient2','selected','line'];
  const hud = document.querySelector('.hud-controls');
  if (!hud) return;
  const label = document.createElement('label'); label.className = 'theme-picker';
  const caption = document.createElement('span'); caption.textContent = 'Тема';
  const select = document.createElement('select'); select.setAttribute('aria-label','Цветовая тема');
  for (const [id,[name]] of Object.entries(themes)) { const option = document.createElement('option'); option.value=id; option.textContent=name; select.append(option); }
  label.append(caption,select); hud.append(label);
  function apply(id) {
    if (!Object.hasOwn(themes,id)) id='midnight';
    const palette=themes[id][1];
    keys.forEach((key,i)=> { if(palette) document.body.style.setProperty('--theme-'+key,palette[i]); else document.body.style.removeProperty('--theme-'+key); });
    // Root variables are resolved at root, so override their inherited values on body as well.
    for (const key of ['bg','panel','blue','violet','cyan','line']) { if(palette) document.body.style.setProperty('--'+key, 'var(--theme-'+key+')'); else document.body.style.removeProperty('--'+key); }
    for (const key of ['blue','violet','cyan']) { if(palette) document.body.style.setProperty('--fx-'+key,'var(--theme-'+key+')'); else document.body.style.removeProperty('--fx-'+key); }
    document.body.dataset.theme=id; select.value=id; storage.set('theme',id); scheduleLayout();
  }
  select.addEventListener('change',()=>apply(select.value));
  apply(storage.get('theme') || 'midnight');
})();

/* HUD 2.0 — additive controls, existing navigation preserved */
(() => {
  const footer = document.querySelector('.presentation-hud');
  const controls = footer?.querySelector('.hud-controls');
  if (!controls || footer.querySelector('.hud44-status')) return;
  const status = document.createElement('div'); status.className = 'hud44-status';
  const heading = document.createElement('span'); heading.className = 'hud44-title';
  const meter = document.createElement('progress'); meter.className = 'hud44-meter'; meter.setAttribute('aria-label','Прогресс презентации');
  status.append(heading,meter); footer.prepend(status);
  const focus = document.createElement('button'); focus.type='button'; focus.textContent='Фокус'; focus.setAttribute('aria-pressed','false'); focus.title='Скрыть список слайдов (Shift+F)'; controls.append(focus);
  const help = document.createElement('button'); help.type='button'; help.textContent='?'; help.setAttribute('aria-label','Горячие клавиши'); help.title='Горячие клавиши'; controls.append(help);
  const dialog = document.createElement('dialog'); dialog.className='hud44-help'; dialog.setAttribute('aria-label','Горячие клавиши');
  const title = document.createElement('h2'); title.textContent='Горячие клавиши'; dialog.append(title);
  const list = document.createElement('dl');
  for(const [key,desc] of [['← / →','Навигация'],['M','Звук'],['T','Таймер'],['E','ECO'],['Shift+F','Фокус'],['Esc','Закрыть справку']]) { const dt=document.createElement('dt'),dd=document.createElement('dd'); dt.textContent=key; dd.textContent=desc; list.append(dt,dd); }
  const close=document.createElement('button'); close.type='button'; close.textContent='Закрыть'; dialog.append(list,close); document.body.append(dialog);
  help.addEventListener('click',()=>{if(!dialog.open) dialog.showModal();}); close.addEventListener('click',()=>dialog.close()); dialog.addEventListener('close',()=>help.focus());
  function toggleFocus(){ const active=footer.classList.toggle('hud44-focus'); focus.setAttribute('aria-pressed',String(active)); scheduleLayout(); }
  focus.addEventListener('click',toggleFocus);
  document.addEventListener('keydown',e=>{if(e.defaultPrevented||e.repeat||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||dialog.open||e.target?.closest?.('input,textarea,select,[contenteditable]'))return; if(e.shiftKey&&e.key.toLowerCase()==='f'){e.preventDefault();e.stopImmediatePropagation();toggleFocus();}},true);
  for(const [name,tip] of Object.entries({prev:'Предыдущий слайд',next:'Следующий слайд',sound:'Звук (M)',eco:'Экономичный режим (E)',timer:'Таймер (T)',overview:'Обзор слайдов',fullscreen:'Полноэкранный режим'})){const b=controls.querySelector(`[data-action="${name}"]`);if(b&&!b.title)b.title=tip;}
  function update(){if(!Reveal.isReady())return; const slide=Reveal.getCurrentSlide(); if(!slide)return; const link=[...footer.querySelectorAll('.slide-navigation a')].find(a=>a.getAttribute('href')===`#/${slide.id}`); heading.textContent=link?.getAttribute('aria-label')||slide.querySelector('h1,h2')?.textContent||'IT Industry'; meter.max=Math.max(1,Reveal.getTotalSlides()); meter.value=Math.min(meter.max,Reveal.getIndices().h+1); scheduleLayout();}
  Reveal.on('ready',update); Reveal.on('slidechanged',update); update();
})();

/* Interactive Visualization v4.5 — derived from existing content */
(() => {
  const role = document.querySelector('#role-detail');
  const team = document.querySelector('#team-output');
  function decorate(panel, type) {
    if (!panel) return;
    const paragraphs = [...panel.querySelectorAll(':scope > p')];
    paragraphs.forEach((p,i) => { p.classList.add('viz45-row'); p.dataset.vizIndex=String(i+1).padStart(2,'0'); });
    panel.dataset.vizPanel=type;
  }
  for (const [panel,type] of [[role,'role'],[team,'team']]) {
    if (!panel) continue;
    decorate(panel,type);
    new MutationObserver(() => decorate(panel,type)).observe(panel,{childList:true});
  }
  const hero = document.querySelector('.hero-network');
  if(hero && !hero.querySelector('.viz45-links')) {
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('class','viz45-links'); svg.setAttribute('aria-hidden','true'); svg.setAttribute('focusable','false');
    hero.prepend(svg);
    let geometryKey = "";
    function draw(){
      const core=hero.querySelector('.network-core'); if(!core||!hero.clientWidth||!hero.clientHeight)return;
      const nodes = [...hero.querySelectorAll('span:not(.network-core)')];
      const key = [hero.clientWidth,hero.clientHeight,...[core,...nodes].flatMap(n=>[n.offsetLeft,n.offsetTop,n.offsetWidth,n.offsetHeight])].join(',');
      if(key===geometryKey)return; geometryKey=key;
      svg.setAttribute('viewBox',`0 0 ${hero.clientWidth} ${hero.clientHeight}`);
      svg.replaceChildren();
      for(const node of nodes){
        const line=document.createElementNS(svg.namespaceURI,'path');
        const x=core.offsetLeft+core.offsetWidth/2,y=core.offsetTop+core.offsetHeight;
        const nx=node.offsetLeft+node.offsetWidth/2,ny=node.offsetTop+node.offsetHeight/2;
        line.setAttribute('d',`M ${x} ${y} C ${x} ${ny}, ${nx} ${y}, ${nx} ${ny}`); svg.append(line);
      }
    }
    new ResizeObserver(draw).observe(hero); Reveal.on('slidechanged',draw); Reveal.on('ready',draw); draw();
  }
  const soloMeter=document.querySelector('#solo-meter');
  if(soloMeter){const strip=document.createElement('div');strip.className='viz45-segments';strip.setAttribute('aria-hidden','true');soloMeter.after(strip);
    function update(){const max=soloMeter.max; if(strip.children.length!==max){strip.replaceChildren();for(let i=0;i<max;i++)strip.append(document.createElement('span'));} [...strip.children].forEach((s,i)=>s.classList.toggle('is-filled',i<soloMeter.value));}
    new MutationObserver(update).observe(soloMeter,{attributes:true,attributeFilter:['value','max']});update();
  }
})();

/* Sound Engine v4.6 — volume control, opt-in playback */
(() => {
  const controls = document.querySelector('.hud-controls');
  if (!controls) return;
  const label = document.createElement('label'); label.className = 'sound46-volume';
  const caption = document.createElement('span'); caption.textContent = 'Громкость';
  const slider = document.createElement('input'); slider.type = 'range'; slider.min = '0'; slider.max = '100'; slider.step = '5'; slider.value = String(Math.round(sound.volume * 100)); slider.setAttribute('aria-label','Громкость эффектов');
  const output = document.createElement('output');
  const update = () => { sound.setVolume(Number(slider.value)/100); output.textContent = slider.value + '%'; };
  slider.addEventListener('input', update);
  slider.addEventListener('change', () => sound.play('click'));
  label.append(caption,slider,output); controls.append(label); update(); scheduleLayout();
})();
