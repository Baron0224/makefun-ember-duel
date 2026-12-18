// ui.js — rendering: card faces with suit-patterned art panels, big effect
// numbers readable at thumbnail size and rare frames; the three Wardens'
// SVG portraits; the table with its face-up intent banner (the Warden's
// next move in exact numbers) and Decree chip; Momentum pips and phase
// state; the campaign ladder; the between-duel draft; and a defeat screen
// that names the blow that ended the run.

import { SUITS, cardDefById } from "./cards.js";
import { effectiveCost, describeLossCause } from "./engine.js";

const el = (id) => document.getElementById(id);

// The card's effect as big glanceable chips — ⚔ damage, 🔥 Burn, 🛡 Shield,
// ✚ heal, ◌ draw — so a hand reads at a glance, even shrunk to a thumbnail.
export function effectChips(def) {
  const e = def.effect;
  const chips = [];
  if (e.novaShield) chips.push(`⚔ =🛡`);
  if (e.damage) chips.push(`⚔${e.damage}${e.pierce ? " pierce" : ""}`);
  if (e.burn) chips.push(`🔥${e.burn}`);
  if (e.kindle) chips.push(`◆Kindle`);
  if (e.shield) chips.push(`🛡${e.shield}`);
  if (e.thorns) chips.push(`▲${e.thorns}`);
  if (e.heal) chips.push(`✚${e.heal}`);
  if (e.draw) chips.push(`◌${e.draw}`);
  if (e.energy) chips.push(`↯+${e.energy}`);
  if (e.discount) chips.push(`●−${e.discount}`);
  if (e.cleanse) chips.push(`☀cleanse`);
  return chips.join(" · ");
}

export function buildCardFace(def, opts = {}) {
  const suit = SUITS[def.suit];
  const card = document.createElement("div");
  card.className = `card suit-${def.suit}${def.rare ? " rare" : ""}${opts.playable ? " playable" : ""}${opts.selected ? " selected" : ""}${opts.mini ? " mini" : ""}`;
  card.style.setProperty("--suit", suit.color);
  card.style.setProperty("--suit-dark", suit.dark);
  const cost = opts.cost !== undefined ? opts.cost : def.cost;
  card.innerHTML = `
    <div class="card-top"><span class="cost-badge" title="Energy cost">${cost}</span><span class="suit-shape">${suit.shape}</span></div>
    <div class="card-art art-${def.suit}"><span class="art-glyph">${def.art}</span>${def.rare ? `<span class="rare-tag">RARE</span>` : ""}</div>
    <div class="card-name">${def.name}</div>
    <div class="card-effects">${effectChips(def)}</div>
    <div class="card-text">${def.text}</div>`;
  return card;
}

export function buildCardBack() {
  const back = document.createElement("div");
  back.className = "card card-back";
  back.innerHTML = `<div class="back-flame">⚖</div><div class="back-title">VERDICT<br>COURT</div>`;
  return back;
}

// Original SVG portraits: a candle flame, a drowned bell, a thorn root —
// drawn in code, told apart by colour and shape like the suits.
export function buildWardenPortrait(kind) {
  const art = {
    candle: `<svg viewBox="0 0 100 100"><rect x="38" y="52" width="24" height="38" rx="3" fill="#f3e2c2"/><path d="M50 8 C60 24 62 34 50 46 C38 34 40 24 50 8Z" fill="#ff7a2f"/><path d="M50 24 C55 31 55 37 50 42 C45 37 45 31 50 24Z" fill="#ffd84d"/><circle cx="50" cy="68" r="4" fill="#8a3405"/></svg>`,
    tide: `<svg viewBox="0 0 100 100"><path d="M50 10 L66 44 Q50 54 34 44Z" fill="#c9a24d"/><rect x="30" y="44" width="40" height="7" rx="3" fill="#8a6408"/><path d="M8 66 Q24 56 40 66 T72 66 T104 66" stroke="#38b6ff" stroke-width="6" fill="none"/><path d="M8 82 Q24 72 40 82 T72 82 T104 82" stroke="#07557f" stroke-width="6" fill="none"/></svg>`,
    thorn: `<svg viewBox="0 0 100 100"><path d="M50 92 C46 64 40 44 22 30 M50 92 C52 60 60 40 78 26 M50 92 C50 66 50 40 50 14" stroke="#57d977" stroke-width="7" fill="none"/><path d="M22 30 l-8 -12 l16 2Z M78 26 l10 -10 l-2 16Z M50 14 l-6 -12 l14 4Z" fill="#145c26"/><circle cx="50" cy="60" r="5" fill="#c9ffd6"/></svg>`,
  };
  const wrap = document.createElement("span");
  wrap.className = "warden-portrait";
  wrap.innerHTML = art[kind] || art.candle;
  return wrap;
}

function statusPills(duelist) {
  const pills = [];
  if (duelist.shield > 0) pills.push(`<span class="pill pill-shield">🛡 Shield ${duelist.shield}</span>`);
  if (duelist.burn > 0) pills.push(`<span class="pill pill-burn">🔥 Burn ${duelist.burn}</span>`);
  if (duelist.kindled) pills.push(`<span class="pill pill-kindle">◆ Kindled +2</span>`);
  if (duelist.thorns > 0) pills.push(`<span class="pill pill-thorns">▲ Thorns ${duelist.thorns}</span>`);
  if (duelist.discount > 0) pills.push(`<span class="pill pill-tide">● Next −${duelist.discount}</span>`);
  return pills.join(" ") || `<span class="pill pill-none">no effects</span>`;
}

function energyPips(duelist) {
  let pips = "";
  for (let i = 0; i < duelist.maxEnergy; i++) pips += `<span class="pip${i < duelist.energy ? " full" : ""}">●</span>`;
  return pips;
}

// Momentum pips: chain same-suit cards to light them; damage grows with
// each lit pip and the third draws a card.
function momentumPips(duelist) {
  let pips = "";
  for (let i = 0; i < 3; i++) pips += `<span class="mpip${i < duelist.momentum ? " lit" : ""}">◆</span>`;
  const label = duelist.momentum > 0 ? `Momentum ${duelist.momentum} (+${duelist.momentum} dmg)` : "Momentum: chain suits";
  return `<span class="momentum" title="${label}">${pips}<span class="momentum-label">${label}</span></span>`;
}

export function renderTable(state, view) {
  const { player, ai } = state;
  el("ai-life").textContent = Math.max(0, ai.life);
  el("player-life").textContent = Math.max(0, player.life);
  el("ai-life-bar").style.width = `${Math.max(0, ai.life) / ai.maxLife * 100}%`;
  el("player-life-bar").style.width = `${Math.max(0, player.life) / player.maxLife * 100}%`;
  el("ai-status").innerHTML = statusPills(ai);
  el("player-status").innerHTML = statusPills(player);
  el("ai-energy").innerHTML = energyPips(ai);
  el("player-energy").innerHTML = energyPips(player);
  el("ai-deck-count").textContent = ai.deck.length;
  el("player-deck-count").textContent = player.deck.length;
  el("player-momentum").innerHTML = momentumPips(player);
  el("ai-panel").classList.toggle("phase-2", state.wardenPhase === 2);
  el("phase-label").textContent = state.wardenPhase === 2 ? "ENRAGED — attacks +1" : "";
  el("turn-label").textContent = `Duel ${view.duelNumber} of 3 · Turn ${state.turnNumber} — ${state.over ? "Duel over" : state.active === "player" ? "Your move" : "Warden's move"}`;

  const intent = view.intent;
  el("intent-icon").textContent = intent.icon;
  el("intent-label").textContent = intent.label;
  el("intent-detail").textContent = intent.detail || "";
  el("intent-hint").textContent = intent.hint;
  el("intent-banner").className = `intent-banner intent-${intent.kind}`;
  const decree = state.nextDecree;
  el("decree-chip").innerHTML = decree
    ? `<span class="decree-icon">${decree.icon}</span> <b>Decree: ${decree.name}</b> — ${decree.text} <span class="decree-answer">${decree.answer}</span>`
    : "";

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
  el("log").innerHTML = state.log.slice(-4).map((line) => `<div class="log-line">${line}</div>`).join("");
}

// The title screen's ladder: the three Wardens you must outlast, in order.
export function renderCampaignLadder(wardens) {
  const host = el("campaign-ladder");
  host.innerHTML = "";
  wardens.forEach((w, i) => {
    const step = document.createElement("div");
    step.className = "ladder-step";
    step.appendChild(buildWardenPortrait(w.portrait));
    const text = document.createElement("div");
    text.innerHTML = `<b>${i + 1}. ${w.name}</b> · ${w.life} life<br><span>${w.blurb}</span>`;
    step.appendChild(text);
    host.appendChild(step);
    if (i < wardens.length - 1) {
      const arrow = document.createElement("div");
      arrow.className = "ladder-arrow";
      arrow.textContent = "▼ draft 1 of 3 ▼";
      host.appendChild(arrow);
    }
  });
}

// Between duels: pick one of three drafted cards to add to your deck.
export function renderDraftOffers(offers, nextWarden, onPick) {
  el("draft-next").textContent = nextWarden
    ? `Next: the ${nextWarden.name} (${nextWarden.life} life) — ${nextWarden.blurb}`
    : "";
  const host = el("draft-offers");
  host.innerHTML = "";
  offers.forEach((def, i) => {
    const node = buildCardFace(def, { playable: true });
    node.classList.add("draft-card");
    node.title = `Draft ${def.name} — or press ${i + 1}`;
    node.addEventListener("click", () => onPick(def.id));
    const wrap = document.createElement("div");
    wrap.className = "draft-slot";
    wrap.appendChild(node);
    const key = document.createElement("div");
    key.className = "draft-key";
    key.textContent = `Press ${i + 1}`;
    wrap.appendChild(key);
    host.appendChild(wrap);
  });
}

// The defeat screen's one job: name the blow that ended the run and the
// single answer to it — the key mistake highlighted, one short tip under
// the title, nothing else competing for attention.
export function renderLossCause(state) {
  const { cause, tip } = describeLossCause(state);
  el("loss-cause").textContent = cause;
  el("loss-tip").textContent = tip;
}

export function showScreen(id) {
  for (const s of ["title-screen", "draft-screen", "win-screen", "loss-screen"]) el(s).classList.toggle("hidden", s !== id);
  el("table").classList.toggle("hidden", id !== null);
}
