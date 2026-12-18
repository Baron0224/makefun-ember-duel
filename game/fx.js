// fx.js — feel and polish: the dealt hand cascades in with weight, played
// cards flip into the centre of the table, damage numbers pop and panels
// shake on a hit, the Warden's enrage flashes the table red, a win lands
// with an ember flourish, and every action has a small synthesized sound
// (WebAudio, no audio files).

import { buildCardFace } from "./ui.js";

const el = (id) => document.getElementById(id);

// ---------- synthesized sound: tiny WebAudio voices, created on first use ----------
let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { audioCtx = null; }
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function playTone(freq, seconds, type = "triangle", gainValue = 0.08, when = 0) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(gainValue, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + seconds + 0.02);
}

export function playCardSound() { playTone(520, 0.09, "triangle", 0.06); playTone(780, 0.07, "sine", 0.04, 0.03); }
export function playHitSound(big) { playTone(big ? 140 : 190, 0.16, "sawtooth", big ? 0.1 : 0.06); }
export function playHealSound() { playTone(660, 0.12, "sine", 0.05); playTone(880, 0.14, "sine", 0.05, 0.07); }
export function playShieldSound() { playTone(340, 0.1, "square", 0.035); }
export function playEnrageSound() { playTone(110, 0.3, "sawtooth", 0.1); playTone(165, 0.3, "sawtooth", 0.08, 0.05); }
export function playVictoryFanfare() { [523, 659, 784, 1047].forEach((f, i) => playTone(f, 0.22, "triangle", 0.07, i * 0.11)); }
export function playDefeatTone() { [392, 330, 262].forEach((f, i) => playTone(f, 0.26, "sine", 0.06, i * 0.14)); }

// ---------- table motion ----------
export function showTurnBanner(text) {
  const banner = el("banner");
  banner.textContent = text;
  banner.classList.remove("show");
  void banner.offsetWidth; // restart the CSS animation
  banner.classList.add("show");
}

export function popDamageNumber(targetId, text, kind) {
  const host = el(targetId);
  const node = document.createElement("div");
  node.className = `float-num float-${kind}`;
  node.textContent = text;
  node.style.left = `${38 + Math.random() * 24}%`;
  host.appendChild(node);
  setTimeout(() => node.remove(), 1300);
}

export function shakePanelOnHit(targetId) {
  const node = el(targetId);
  node.classList.remove("shake");
  void node.offsetWidth;
  node.classList.add("shake");
}

// Animates a played card flipping into the centre of the table and snapping
// flat, so every play reads at a glance.
export function flipPlayedCardToStage(def, fromAi) {
  const stage = el("play-stage");
  const node = buildCardFace(def, { mini: false });
  node.classList.add("played-card", fromAi ? "from-ai" : "from-player");
  stage.appendChild(node);
  setTimeout(() => node.remove(), 1050);
}

// The moment a Warden crosses half life: the table flashes, the portrait
// flares, and the banner names the enrage so the +1 damage is no surprise.
export function wardenPhaseTransformFlash(wardenName) {
  const panel = el("ai-panel");
  panel.classList.remove("enrage-flash");
  void panel.offsetWidth;
  panel.classList.add("enrage-flash");
  showTurnBanner(`${wardenName} ENRAGES!`);
  playEnrageSound();
}

// Ember particles for the win flourish (plain canvas, no assets).
export function victoryEmberFlourish() {
  const canvas = el("embers");
  const ctx = canvas.getContext("2d");
  canvas.width = innerWidth; canvas.height = innerHeight;
  const parts = Array.from({ length: 170 }, () => ({
    x: Math.random() * canvas.width, y: canvas.height + Math.random() * 80,
    r: 2 + Math.random() * 5, vy: -(1.5 + Math.random() * 3.5), vx: (Math.random() - 0.5) * 1.6,
    hue: 18 + Math.random() * 30, life: 1,
  }));
  const started = performance.now();
  (function frame(now) {
    const t = (now - started) / 1000;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.life = Math.max(0, 1 - t / 3.2);
      ctx.beginPath();
      ctx.fillStyle = `hsla(${p.hue}, 100%, ${55 + p.r * 4}%, ${p.life})`;
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (t < 3.4) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  })(started);
}
