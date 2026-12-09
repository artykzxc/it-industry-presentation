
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

// IT Industry — reviewed controller v2.0
// Audio is opt-in; no external assets or autoplay.
class SoundEngine {
  enabled = false;
  context = null;
  async unlock() {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      this.context ??= new Audio();
      await this.context.resume();
      return this.context.state === 'running';
    } catch { return false; }
  }
  play(kind = 'click') {
    if (!this.enabled || this.context?.state !== 'running') return;
    const ctx = this.context;
    const now = ctx.currentTime;
    const notes = kind === 'success' ? [440, 660, 880] : kind === 'slide' ? [330, 495] : [520];
    notes.forEach((frequency, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + i * 0.055;
      osc.type = 'sine';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.045, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.13);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start); osc.stop(start + 0.14);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); };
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
    const ready = await sound.unlock();
    if (revision !== soundRevision) return;
    sound.enabled = ready && soundRequested;
    if (!ready) soundRequested = false;
  } else sound.enabled = false;
  pressed(action('sound'), sound.enabled);
  sound.play();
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
function renderClock() {
  const seconds = Math.floor((elapsed + (started === null ? 0 : performance.now() - started)) / 1000);
  const display = $('#timer-display');
  if (!display) return;
  display.textContent = `${String(Math.floor(seconds / 60)).padStart(2,'0')}:${String(seconds % 60).padStart(2,'0')}`;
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
    Reveal.slide(Reveal.getIndices().h, 0, index);
    node.classList.add('is-active');
    status.textContent = `${index + 1} / ${nodes.length} · ${$('h3', node)?.textContent.trim() ?? ''}`;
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
  sound.play(score === questions.length ? 'success' : 'click');
  Reveal.layout();
});
quiz?.addEventListener('reset', clearQuiz);
quiz?.addEventListener('change', clearQuiz);

// Reveal navigation and HUD.
function syncHud() {
  const slide = Reveal.getCurrentSlide();
  if (!slide) return;
  const index = Reveal.getIndices().h + 1;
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
Reveal.on('slidechanged', () => { stopCycle(); syncHud(); sound.play('slide'); });
Reveal.on('fragmentshown', () => sound.play());
Reveal.on('overviewshown', () => { stopCycle(); pressed(action('overview'), true); });
Reveal.on('overviewhidden', () => pressed(action('overview'), false));
document.addEventListener('fullscreenchange', () => pressed(action('fullscreen'), Boolean(document.fullscreenElement)));
reduced.addEventListener('change', applyEco);
document.addEventListener('keydown', event => {
  if (!Reveal.isReady() || event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.target?.closest?.('input,textarea,select,button,[contenteditable],summary,a')) return;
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
  if (sound.context) {
    const context = sound.context;
    sound.context = null;
    context.close().catch(() => {});
  }
});

try {
  await Reveal.initialize({ width: 1280, height: 720, margin: 0.12,
    hash: true, controls: false, progress: true, slideNumber: false,
    center: false, transition: 'fade', transitionSpeed: 'fast',
    keyboardCondition: event => !event.target?.closest?.('input,textarea,select,button,summary,a,[contenteditable]') });
  applyEco(); syncHud();
} catch (error) {
  console.error('Presentation initialization failed:', error);
  const counter = $('#slide-counter');
  if (counter) counter.textContent = 'Ошибка запуска';
}
