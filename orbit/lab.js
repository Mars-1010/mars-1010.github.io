// The playground: turn a cloud, open it, or steer it with one hand.
import * as T from '../vendor/three.module.js';
import { shape } from './shapes.js';

export function initLab({ isPaused }) {
  const $ = s => document.querySelector(s), canvas = $('#lab-canvas'), c = canvas.getContext('2d'), COUNT = 15000;
  const drift = Float32Array.from({ length: COUNT * 3 }, () => Math.random() - .5);
  const view = { id: 'heritage', angle: -.45, pitch: .16, spread: 0, seen: false, dirty: true, w: 1, h: 1, d: 1 };
  let colours = [], cloud = null;
  function choose(id) {
    view.id = id; cloud = null; view.dirty = true;
    document.querySelectorAll('[data-scene]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scene === id)));
  }
  function load() {
    cloud = shape(view.id, COUNT, T);
    const tone = v => Math.round(255 * Math.min(1, Math.pow(Math.max(0, v * 1.3), .6)));
    colours = Array.from({ length: COUNT }, (_, i) => `rgb(${tone(cloud.c[i * 3])},${tone(cloud.c[i * 3 + 1])},${tone(cloud.c[i * 3 + 2])})`);
  }
  function resize() {
    view.w = canvas.clientWidth; view.h = canvas.clientHeight; view.d = Math.min(devicePixelRatio || 1, 1.75);
    canvas.width = Math.max(1, view.w * view.d); canvas.height = Math.max(1, view.h * view.d); view.dirty = true;
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(e => { view.seen = e[0].isIntersecting; }, { rootMargin: '100px' }).observe(canvas);

  function draw() {
    if (!cloud) load();
    const { w, h, d, spread } = view, p = cloud.p, scale = Math.min(w * .2, h * .3), ca = Math.cos(view.angle), sa = Math.sin(view.angle), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
    c.setTransform(d, 0, 0, d, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillStyle = '#050507'; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < COUNT; i++) {
      const k = i * 3, x = p[k] + drift[k] * spread * 5, y = p[k + 1] - 1.1 + drift[k + 1] * spread * 4, z = p[k + 2] + drift[k + 2] * spread * 5;
      const x1 = x * ca - z * sa, z1 = x * sa + z * ca, y1 = y * cp - z1 * sp, z2 = y * sp + z1 * cp, f = 6 / (6 - z2);
      if (f < 0) continue;
      const s = Math.max(1.1, 1.75 * f * scale / 170);
      c.globalAlpha = Math.max(.16, Math.min(1, .72 + z2 * .3)); c.fillStyle = colours[i]; c.fillRect(w / 2 + x1 * scale * f, h / 2 - y1 * scale * f, s, s);
    }
    view.dirty = false;
  }

  function setSpread(n) { view.spread = Math.max(0, Math.min(1, n)); $('#dispersion').value = String(Math.round(view.spread * 100)); $('#dispersion-value').value = `${Math.round(view.spread * 100)}%`; view.dirty = true; }
  document.querySelectorAll('[data-scene]').forEach(b => b.addEventListener('click', () => choose(b.dataset.scene)));
  $('#dispersion').addEventListener('input', e => setSpread(e.target.value / 100));
  $('#reset-lab').addEventListener('click', () => { view.angle = -.45; view.pitch = .16; setSpread(0); });
  let drag = null;
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag) return; view.angle -= (e.clientX - drag.x) * .008; view.pitch = Math.max(-1, Math.min(1, view.pitch + (e.clientY - drag.y) * .005)); drag = { x: e.clientX, y: e.clientY }; view.dirty = true; });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { drag = null; });
  $('.lab-stage').addEventListener('keydown', e => {
    const turn = { ArrowRight: -.15, ArrowLeft: .15 }[e.key], open = { ArrowUp: .05, ArrowDown: -.05 }[e.key];
    if (turn) { e.preventDefault(); view.angle += turn; view.dirty = true; } else if (open) { e.preventDefault(); setSpread(view.spread + open); }
  });

  // The camera starts only from a visitor action. Frames never leave this page.
  let stream = null, detector = null, starting = false, active = false, generation = 0, lastVideo = -1, lastLook = 0;
  const button = $('#camera-toggle'), status = $('#camera-status'), video = $('#camera-preview');
  function stop(message = 'Camera off. Pointer and keyboard are ready.') {
    generation++; active = starting = false; stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; video.hidden = true; detector?.close(); detector = null; button.textContent = 'Use my hand'; status.textContent = message;
  }
  async function timed(promise) { let timer; try { return await Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error('Loading timeout')), 30000); })]); } finally { clearTimeout(timer); } }
  async function start() {
    if (starting || active) { stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia) { status.textContent = 'The camera needs HTTPS and a supported browser. Pointer controls are ready.'; return; }
    starting = true; const mine = ++generation; button.textContent = 'Cancel'; status.textContent = 'Requesting camera access…';
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 360, facingMode: 'user' }, audio: false });
      if (mine !== generation) { next.getTracks().forEach(t => t.stop()); return; }
      stream = next; status.textContent = 'Loading the hand tracking model…';
      const { HandLandmarker, FilesetResolver } = await timed(import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/vision_bundle.mjs'));
      if (mine !== generation) return;
      const vision = await timed(FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm'));
      if (mine !== generation) return;
      const made = await timed(HandLandmarker.createFromOptions(vision, { baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: .6, minTrackingConfidence: .6 }).then(d => { if (mine !== generation) { d.close(); return null; } return d; }));
      if (!made) return;
      detector = made; video.srcObject = stream; await video.play();
      if (mine !== generation) return;
      video.hidden = false; active = true; lastVideo = -1; button.textContent = 'Stop camera'; status.textContent = 'Ready. Hold one hand in view.';
    } catch (error) {
      if (mine === generation) stop(error?.name === 'NotAllowedError' ? 'Camera permission was not granted. You can still use the pointer.' : error?.name === 'NotFoundError' ? 'No camera found. You can still use the pointer.' : 'Hand tracking could not load. Check your connection or use the pointer.');
    } finally { if (mine === generation) starting = false; }
  }
  button.addEventListener('click', start);
  function track(now) {
    if (!active || !detector || video.readyState < 2 || now - lastLook < 80 || lastVideo === video.currentTime) return;
    lastVideo = video.currentTime; lastLook = now;
    try {
      const hand = detector.detectForVideo(video, now).landmarks[0];
      if (!hand) { status.textContent = 'Looking for one hand. Keep your palm in view.'; return; }
      const palm = hand[9]; view.angle += ((palm.x - .5) * 4 - view.angle) * .12; view.pitch += ((palm.y - .5) * 1.8 - view.pitch) * .12;
      const pinch = Math.hypot(hand[4].x - hand[8].x, hand[4].y - hand[8].y), width = Math.hypot(hand[5].x - hand[17].x, hand[5].y - hand[17].y);
      setSpread(view.spread * .75 + Math.max(0, Math.min(.85, (pinch / Math.max(.02, width) - .12) * .55)) * .25);
      status.textContent = 'Hand found. Move to rotate, pinch to gather.';
    } catch { stop('Tracking stopped. Pointer controls are ready.'); }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && (active || starting)) stop('The camera stopped while the page was hidden. Start it again when ready.'); });
  addEventListener('pagehide', () => stop());

  return {
    frame(now, dt) {
      track(now);
      if (!view.seen) return;
      if (!isPaused() && !drag && !active) { view.angle += dt * .12; view.dirty = true; }
      if (view.dirty) draw();
    },
  };
}
