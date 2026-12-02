import './style.css';

const loader = document.querySelector('#loader');
const field = document.querySelector('#loader-field');
const count = document.querySelector('#loader-count');
const experience = document.querySelector('#experience');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const startedAt = performance.now();
const source = ('/'.repeat(30) + '\n').repeat(16);
const colors = ['#86cfd1', '#ace6e8', '#77c4d9'];
let target = .025, progress = 0, lastTime = startedAt, lastField = 0, lastCount = 0;
let complete = false, finishAt = 0, frame;

function renderLoader(time) {
  const dt = Math.min(64, time - lastTime);lastTime = time;
  progress += (target - progress) * (1 - Math.exp(-dt / (complete ? 85 : 160)));
  if(complete && progress > .998)progress = 1;
  const percent = Math.round(progress * 100);
  if(time - lastField >= (reducedMotion ? 250 : 1000 / 12)) {
    const characters = source.slice(0, Math.round(progress * source.length)).split('');
    const digits = String(percent);
    if(!reducedMotion)for(let i = 0;i < 30;i++) {
      const position = Math.floor(Math.random() * characters.length);
      if(characters[position] && characters[position] !== '\n')characters[position] = digits[Math.floor(Math.random() * digits.length)];
    }
    field.textContent = characters.join('');lastField = time;
  }
  if(time - lastCount >= 1000 / 24) {
    count.textContent = percent >= 100 ? '>>>' : percent < 10 ? `//${percent}` : `/${percent}`;
    if(!reducedMotion)count.style.color = colors[Math.floor(Math.random() * colors.length)];
    loader.setAttribute('aria-valuenow', String(percent));lastCount = time;
  }
  if(complete && progress === 1) {
    if(!finishAt)finishAt = time;
    if(time - finishAt > (reducedMotion ? 0 : 160)) { reveal();return; }
  }
  frame = requestAnimationFrame(renderLoader);
}
frame = requestAnimationFrame(renderLoader);

function report(value) { target = Math.max(target, Math.min(.9, value * .9)); }
const nextPaint = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

async function reveal() {
  experience.inert = false;
  document.body.classList.remove('is-loading');
  document.body.classList.add('is-revealing');
  document.documentElement.dataset.loading = 'complete';
  window.dispatchEvent(new Event('experience:reveal'));
  loader.classList.add('is-complete');
  loader.setAttribute('aria-hidden', 'true');
  await new Promise(resolve => setTimeout(resolve, reducedMotion ? 0 : 850));
  loader.remove();
  document.body.classList.remove('is-revealing');
}

async function start() {
 try {
  // The scene module, the brand contours and shader compilation are real loading milestones.
  const fonts = document.fonts.load('13px Architekt').then(() => report(.16));
  const module = await import('./main.js');report(.28);
  await nextPaint();
  await module.initializeExperience(report);report(.96);
  await fonts;
  await nextPaint();
  const minimum = reducedMotion ? 0 : 1500;
  await new Promise(resolve => setTimeout(resolve, Math.max(0, minimum - (performance.now() - startedAt))));
  complete = true;target = 1;
 } catch(error) {
  cancelAnimationFrame(frame);
  console.error('Experience failed to load:', error);
  field.hidden = true;count.hidden = true;
  document.querySelector('#loader-error').hidden = false;
  loader.setAttribute('role','alert');
  loader.removeAttribute('aria-valuenow');
  document.documentElement.dataset.loading = 'error';
 }
}
start();
