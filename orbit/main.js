import { Orbit, smooth, clamp01 } from './scene.js';
import { initLab } from './lab.js';
import { shape } from './shapes.js';
import * as T from '../vendor/three.module.js';

const $ = s => document.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const small = matchMedia('(max-width: 760px)').matches;
let paused = reduced.matches, dirty = true, time = 14, last = performance.now(), holding = false;

let sky = null;
try { sky = new Orbit($('#sky'), { small }); }
catch { $('#hold-hint').hidden = true; } // Without WebGL the CSS night sky remains and every section still reads.

// Where the page is decides which sky is shown.
const zones = [...document.querySelectorAll('[data-station]')], works = [...document.querySelectorAll('.work')];
let marks = [];
function measure() {
  const at = el => { const r = el.getBoundingClientRect(); return { top: r.top + scrollY, mid: r.top + scrollY + r.height / 2, bottom: r.bottom + scrollY }; };
  marks = { zones: zones.map(el => ({ ...at(el), station: +el.dataset.station, ring: +el.dataset.ring })), works: works.map(el => ({ ...at(el), id: el.dataset.project })) };
  dirty = true;
}
function locate() {
  const h = innerHeight, y = scrollY + h * .5, z = marks.zones, w = marks.works;
  let i = 0; while (i < z.length - 1 && y > z[i + 1].top - h * .35) i++;
  const next = z[Math.min(i + 1, z.length - 1)], t = next === z[i] ? 0 : smooth(next.top - h * .35, next.top + h * .35, y);
  // Blend from the previous zone while its border crosses the middle of the screen.
  const from = z[Math.max(0, i - 1)], here = z[i], k = i === 0 ? 1 : smooth(here.top - h * .35, here.top + h * .5, y);
  const work = smooth(w[0].top - h * .1, w[0].top + h * .38, y) * (1 - smooth(w.at(-1).bottom - h * .3, w.at(-1).bottom + h * .12, y));
  sky.state.work = work;
  sky.state.ring = (from.ring + (here.ring - from.ring) * k) * (1 - smooth(w[0].top - h * .45, w[0].top + h * .1, y) * (1 - smooth(w.at(-1).bottom - h * .05, w.at(-1).bottom + h * .4, y)));
  sky.state.views = [from.station, here.station, from.station === here.station ? 0 : k];
  if (work > 0) {
    let a = 0; while (a < w.length - 1 && y > w[a + 1].mid) a++;
    const b = Math.min(a + 1, w.length - 1), f = a === b ? 0 : clamp01((y - w[a].mid) / (w[b].mid - w[a].mid));
    sky.setProject(w[a].id, w[b].id, smooth(.3, .74, f));
    sky.spin = (f - .5) * .5 * (a === b ? 0 : 1);
  }
}

const motion = $('#motion-toggle');
function showMotion() { motion.textContent = paused ? 'Resume motion' : 'Pause motion'; motion.setAttribute('aria-pressed', String(paused)); dirty = true; }
motion.addEventListener('click', () => { paused = !paused; showMotion(); });
reduced.addEventListener('change', e => { paused = e.matches; showMotion(); });
showMotion();

const opening = $('#opening'), release = () => { holding = false; };
opening.addEventListener('pointerdown', e => { if (!e.target.closest('a,button')) holding = true; });
for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, release);
addEventListener('pointermove', e => { if (sky && e.pointerType === 'mouse' && !paused) { sky.pointer.x = e.clientX / innerWidth * 2 - 1; sky.pointer.y = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
addEventListener('scroll', () => { dirty = true; }, { passive: true });
addEventListener('resize', () => { sky?.resize(); measure(); });
new ResizeObserver(measure).observe(document.body);
measure();

const lab = initLab({ isPaused: () => paused });

// Build the clouds between frames so the first scroll does not wait for them.
if (sky) {
  const queue = works.map(el => el.dataset.project), idle = window.requestIdleCallback || (f => setTimeout(f, 60));
  const step = () => { const id = queue.shift(); if (!id) return; shape(id, sky.count, T); sky.sheetFor(id); idle(step); };
  document.fonts.load('italic 40px "Orbit Math"').catch(() => {}).finally(() => idle(step));
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (document.hidden) return;
  if (!paused) time += dt;
  lab.frame(now, dt);
  if (!sky) return;
  const goal = holding ? 1 : 0, moving = Math.abs(goal - sky.gather) > .002;
  if (moving) sky.gather += (goal - sky.gather) * (1 - Math.exp(-dt * (holding ? 2.4 : 3.6)));
  if (paused && !dirty && !moving) return;
  dirty = false; locate(); sky.render(time);
}
requestAnimationFrame(frame);
