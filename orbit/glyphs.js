// Formula and code sheets that float behind each project. The lines come from
// the projects themselves: the measures they use, or this site's own source.
const sheets = {
  immersive: { math: ['λ [u v 1] = K [R | t] [X Y Z 1]', 'p → stone → p + n · d(p)', 'E = L · cosθ / r²'], code: ['projector.blend(left, right)', 'radar.track(point)', 'touch.wall.on("down")', 'light.calibrate(surface)', 'pose = mediapipe.detect(frame)', 'landmarks: 21 hand / 33 body', 'floor.trace(path, "lotus")'] },
  heritage: { math: ['y(z) = 7.08 − 2.5 · (|z| / 7.2)^0.68', 'x ∈ {−5.45, −1.92, 1.92, 5.45}', 'roof → brackets → frame'], code: ['export function createGeyuan(T) {', '  const halfW = 5.45, halfD = 5.2;', '  const columnTop = 3.82;', '  for (const x of xs) post(x, z);', '  bracket(D, x, 3.82, z, .69);', '  roof(R, {w: 15.2, d: 14.4,', '    rise: 2.5, ridge: 11.1});', '  layers: base walls frame'] },
  game: { math: ['fellow(t) = player(t − τ) + offset', 'state ∈ {formation, intercept, recover}'], code: ['if (fellow.requestedUntil >= t', '  && t >= fellow.assistReadyAt) {', '  fellow.assistReadyAt = t + 0.62;', '  round.assists += 1;', '  announce("assist",', '    "Covering fire");', '}', 'FELLOW: BALANCED'] },
  capstone: { math: ['P(fake) = σ(β₀ + Σ βᵢ xᵢ)', 'σ(z) = 1 / (1 + e^−z)', '45 / 51 errors ∈ disagreement'], code: ['branch.detection_first  → label', 'branch.evidence_first   → label', 'branch.cv_forensics → P(fake)', 'fusion.balanced_accuracy', '  849 / 900', '  0.9433', 'agree       6 / 625', 'disagree   45 / 275'] },
  boundaries: { math: ['suggest(x) if x · boundary = 0', 'A: (−2.6, −0.8)  B: (−0.8, 0.6)'], code: ["{ id: 'a', label: 'Panel A',", '  x: -2.6, z: -0.8 }', "{ id: 'b-layout', panelId: 'b',", "  title: 'Give Panel B more space',", '  to: { x: -0.35, z: 1.25 } }', 'boundary: null', "stage: 'arrange'", 'events: []'] },
  'signal-box': { math: ['SUS = 2.5 · Σ sᵢ', 'worry: 4.67 → 2.67', 'n = 3'], code: ['slip.write(situation)', 'button.press()', 'light.on(); sound.play()', 'card = facilitator.match(slip)', 'card.turn() → source', 'trust: 4.33 / 5', 'SUS: 76.7 / 100'] },
  mhealth: { math: ['I(X;Y) = Σ p(x,y) log p(x,y) / p(x)p(y)', 'T(X→Y) = I(Y₁ ; X₀ | Y₀)', 'Δ = −0.172   Δ = +0.075'], code: ['fs = 25 Hz', 'window = 50 s', 'participants = 8', 'lag = 40 ms', 'estimator: nearest-neighbour', 'estimator: gaussian', 'surrogate: phase-shifted', 'holm p = .164'] },
  'android-security': { math: ['sᵢ = (0x5DEECE66D · s + 0xB) mod 2^48', 'state → 16 characters'], code: ['import java.util.Random;', 'token.length() == 16', 'login() → generate() → store()', 'frida -U: read state', 'python: replay state', '16 / 16 characters', 'fix: new SecureRandom()'] },
  pathmnist: { math: ['F1 = 2PR / (P + R)', 'macro F1 = (1/9) · Σ F1ᵢ', 'x ∈ [0,1]^(28 × 28)'], code: ['train 25600  val 6400', 'test   8000', 'RandomForest', 'MLP', 'CNN  acc 0.7858', 'CNN  macro F1 0.7793', 'stroma F1 0.558', 'classes = 9'] },
  'electricity-replay': { math: ['356 facilities × 2016 steps', 'Δt = 5 min', 't₀ ≤ t₁ ≤ t₂'], code: ['topic: COMP5339/assignment2/', '       power_emissions', 'client.subscribe(topic, qos=1)', 'message = json.loads(decoded)', 'duckdb: facility JOIN reading', 'records 716454', 'batch <= 3000', 'sleep 0.1'] },
};

export function glyphs(id) {
  const c = document.createElement('canvas'), S = c.width = c.height = 1024, x = c.getContext('2d'), { math, code } = sheets[id];
  x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.textBaseline = 'top';
  const mono = 'ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace', serif = '"Orbit Math", "STIX Two Text", "Times New Roman", serif';
  const fit = (text, max, size, face) => { x.font = `${size}px ${face}`; const w = x.measureText(text).width; if (w > max) x.font = `${size * max / w}px ${face}`; };
  // Quarter 1: a listing. Quarter 2: formulas over a second listing. Lower half: large formulas.
  for (let i = 0; i < 24; i++) { const t = code[(i * 3 + (i >> 3)) % code.length]; x.globalAlpha = .4 + .6 * ((i * 7) % 5) / 4; x.fillStyle = '#fff'; fit(t, 430, 17, mono); x.fillText(String(i + 1).padStart(2, '0'), 8, 10 + i * 21); x.fillText(t, 46, 10 + i * 21); }
  x.globalAlpha = 1;
  math.forEach((t, i) => { fit(t, 470, 40, `italic ${serif}`.replace('italic ', '')); x.font = 'italic ' + x.font; x.fillText(t, 528, 14 + i * 62); });
  for (let i = 0; i < 13; i++) { const t = code[(i * 5 + 2) % code.length]; x.globalAlpha = .3 + .5 * ((i * 3) % 4) / 3; fit(t, 460, 16, mono); x.fillText(t, 540 + (i % 3) * 14, 226 + i * 21); }
  x.globalAlpha = 1;
  math.forEach((t, i) => { fit(t, 900, 74, serif); x.font = 'italic ' + x.font; x.fillText(t, 40 + i * 24, 540 + i * 112); });
  for (let i = 0; i < 5; i++) { x.globalAlpha = .55; fit(code[i % code.length], 440, 30, mono); x.fillText(code[i % code.length], 30 + (i % 2) * 500, 886 + (i >> 1) * 44); }
  return c;
}
