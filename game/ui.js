// ui.js — rendering and feel: builds the card faces, paints the table,
// floats damage numbers, banners each turn and throws embers on a win.

import { SUITS, cardDefById } from "./cards.js";
import { effectiveCost } from "./engine.js";

const el = (id) => document.getElementById(id);

export function buildCardFace(def, opts = {}) {
  const suit = SUITS[def.suit];
  const card = document.createElement("div");
  card.className = `card suit-${def.suit}${opts.playable ? " playable" : ""}${opts.selected ? " selected" : ""}${opts.mini ? " mini" : ""}`;
  card.style.setProperty("--suit", suit.color);
  card.style.setProperty("--suit-dark", suit.dark);
  const cost = opts.cost !== undefined ? opts.cost : def.cost;
  card.innerHTML = `
    <div class="card-top"><span class="cost-badge" title="Energy cost">${cost}</span><span class="suit-shape">${suit.shape}</span></div>
    <div class="card-art">${def.art}</div>
    <div class="card-name">${def.name}</div>
    <div class="card-suitline">${suit.shape} ${suit.name}</div>
    <div class="card-text">${def.text}</div>`;
  return card;
}

export function buildCardBack() {
  const back = document.createElement("div");
  back.className = "card card-back";
  back.innerHTML = `<div class="back-flame">◆</div><div class="back-title">EMBER<br>DUEL</div>`;
  return back;
}

function statusPills(duelist) {
  const pills = [];
  if (duelist.shield > 0) pills.push(`<span class="pill pill-shield">🛡 Shield ${duelist.shield}</span>`);
  if (duelist.burn > 0) pills.push(`<span class="pill pill-burn">🔥 Burn ${duelist.burn}</span>`);
  if (duelist.kindled) pills.push(`<span class="pill pill-kindle">◆ Kindled +2</span>`);
  if (duelist.discount > 0) pills.push(`<span class="pill pill-tide">● Next −${duelist.discount}</span>`);
  return pills.join(" ") || `<span class="pill pill-none">no effects</span>`;
}

function energyPips(duelist) {
  let pips = "";
  for (let i = 0; i < duelist.maxEnergy; i++) pips += `<span class="pip${i < duelist.energy ? " full" : ""}">●</span>`;
  return pips;
}

export function renderTable(state, view) {
  const { player, ai } = state;
  el("ai-life").textContent = Math.max(0, ai.life);
  el("player-life").textContent = Math.max(0, player.life);
  el("ai-life-bar").style.width = `${Math.max(0, ai.life) * 5}%`;
  el("player-life-bar").style.width = `${Math.max(0, player.life) * 5}%`;
  el("ai-status").innerHTML = statusPills(ai);
  el("player-status").innerHTML = statusPills(player);
  el("ai-energy").innerHTML = energyPips(ai);
  el("player-energy").innerHTML = energyPips(player);
  el("ai-deck-count").textContent = ai.deck.length;
  el("player-deck-count").textContent = player.deck.length;
  el("turn-label").textContent = `Turn ${state.turnNumber} — ${state.over ? "Duel over" : state.active === "player" ? "Your move" : "Warden's move"}`;

  const intent = view.intent;
  el("intent-icon").textContent = intent.icon;
  el("intent-label").textContent = `Warden intent: ${intent.label}`;
  el("intent-hint").textContent = intent.hint;

  const aiHand = el("ai-hand");
  aiHand.innerHTML = "";
  ai.hand.forEach(() => aiHand.appendChild(buildCardBack()));

  const hand = el("player-hand");
  hand.innerHTML = "";
  player.hand.forEach((id, i) => {
    const def = cardDefById(id);
    const cost = effectiveCost(player, def);
    const playable = view.inputEnabled && cost <= player.energy;
    const node = buildCardFace(def, { playable, selected: view.selected === i, cost });
    node.dataset.index = i;
    node.title = playable ? `Play ${def.name} (${cost} energy) — or press ${i + 1} then Enter` : `${def.name} needs ${cost} energy`;
    if (view.justDealt) node.classList.add("dealt");
    node.style.animationDelay = `${i * 70}ms`;
    node.addEventListener("click", () => view.onCardClick(i));
    hand.appendChild(node);
  });

  el("end-turn").disabled = !view.inputEnabled;
  el("end-turn").textContent = state.active === "player" && !state.over ? "End Turn (E)" : "…";
  el("log").innerHTML = state.log.slice(-6).map((line) => `<div class="log-line">${line}</div>`).join("");
}

export function showTurnBanner(text) {
  const banner = el("banner");
  banner.textContent = text;
  banner.classList.remove("show");
  void banner.offsetWidth; // restart the CSS animation
  banner.classList.add("show");
}

export function floatNumber(targetId, text, kind) {
  const host = el(targetId);
  const node = document.createElement("div");
  node.className = `float-num float-${kind}`;
  node.textContent = text;
  node.style.left = `${38 + Math.random() * 24}%`;
  host.appendChild(node);
  setTimeout(() => node.remove(), 1300);
}

export function shakePanel(targetId) {
  const node = el(targetId);
  node.classList.remove("shake");
  void node.offsetWidth;
  node.classList.add("shake");
}

// Animates a played card flipping into the centre of the table.
export function animatePlayedCard(def, fromAi) {
  const stage = el("play-stage");
  const node = buildCardFace(def, { mini: false });
  node.classList.add("played-card", fromAi ? "from-ai" : "from-player");
  stage.appendChild(node);
  setTimeout(() => node.remove(), 1050);
}

// Ember particles for the win flourish (plain canvas, no assets).
export function burstEmbers() {
  const canvas = el("embers");
  const ctx = canvas.getContext("2d");
  canvas.width = innerWidth; canvas.height = innerHeight;
  const parts = Array.from({ length: 140 }, () => ({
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

export function showScreen(id) {
  for (const s of ["title-screen", "win-screen", "loss-screen"]) el(s).classList.toggle("hidden", s !== id);
  el("table").classList.toggle("hidden", id !== null);
}
