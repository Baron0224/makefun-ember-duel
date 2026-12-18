// main.js — boot and input: starts the duel, routes mouse and keyboard play,
// runs the Warden's animated turn, and raises the win/loss screens.

import { createGame, playCard, endTurn, canPlayCard } from "./engine.js";
import { chooseAiPlay, readAiIntent } from "./ai.js";
import { renderTable, showTurnBanner, floatNumber, shakePanel, animatePlayedCard, burstEmbers, showScreen } from "./ui.js";

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed")) || (Date.now() % 2147483647);

let state = null;
let selected = -1;
let busy = false;
let justDealt = false;

function currentView() {
  return {
    intent: readAiIntent(state),
    inputEnabled: !busy && !state.over && state.active === "player",
    selected,
    justDealt,
    onCardClick: handleCardClick,
  };
}

function refresh() {
  renderTable(state, currentView());
  justDealt = false;
}

function startDuel() {
  state = createGame(seed);
  selected = -1;
  busy = false;
  justDealt = true;
  showScreen(null);
  showTurnBanner("Your move — read the Warden's intent!");
  refresh();
}

function handleCardClick(index) {
  if (busy || state.over || state.active !== "player") return;
  if (!canPlayCard(state.player, index)) {
    selected = index;
    refresh();
    return;
  }
  playPlayerCard(index);
}

function playPlayerCard(index) {
  const summary = playCard(state, "player", index);
  if (!summary) return;
  selected = -1;
  animatePlayedCard(summary.def, false);
  if (summary.damage > 0) { floatNumber("ai-panel", `-${summary.damage}`, "damage"); shakePanel("ai-panel"); }
  if (summary.burnApplied > 0) floatNumber("ai-panel", `🔥+${summary.burnApplied}`, "burn");
  if (summary.healed > 0) floatNumber("player-panel", `+${summary.healed}`, "heal");
  if (summary.shieldGained > 0) floatNumber("player-panel", `🛡+${summary.shieldGained}`, "shield");
  refresh();
  if (state.over) finishDuel();
}

function finishDuel() {
  busy = true;
  refresh();
  setTimeout(() => {
    if (state.winner === "player") {
      document.getElementById("win-detail").textContent = `You won in ${state.turnNumber} turns with ${Math.max(0, state.player.life)} life to spare.`;
      showScreen("win-screen");
      burstEmbers();
    } else {
      document.getElementById("loss-detail").textContent = `The Warden kept ${Math.max(0, state.ai.life)} life after ${state.turnNumber} turns. Counter the intent, chain Tide discounts, and spend Thorn shield with a Nova.`;
      showScreen("loss-screen");
    }
  }, 900);
}

function runAiTurn() {
  busy = true;
  showTurnBanner("The Ember Warden moves…");
  refresh();
  const step = () => {
    if (state.over) { finishDuel(); return; }
    const pick = chooseAiPlay(state);
    if (pick < 0) {
      endTurn(state); // hands back to the player; Burn ticks inside beginTurn
      busy = false;
      justDealt = true;
      if (state.over) { finishDuel(); return; }
      showTurnBanner("Your move");
      refresh();
      return;
    }
    const summary = playCard(state, "ai", pick);
    if (summary) {
      animatePlayedCard(summary.def, true);
      if (summary.damage > 0) { floatNumber("player-panel", `-${summary.damage}`, "damage"); shakePanel("player-panel"); }
      if (summary.burnApplied > 0) floatNumber("player-panel", `🔥+${summary.burnApplied}`, "burn");
      if (summary.healed > 0) floatNumber("ai-panel", `+${summary.healed}`, "heal");
      if (summary.shieldGained > 0) floatNumber("ai-panel", `🛡+${summary.shieldGained}`, "shield");
    }
    refresh();
    setTimeout(step, 850);
  };
  setTimeout(step, 650);
}

function handleEndTurn() {
  if (busy || state.over || state.active !== "player") return;
  selected = -1;
  endTurn(state); // Warden's turn begins (its Burn ticks now)
  if (state.over) { finishDuel(); return; }
  runAiTurn();
}

document.addEventListener("keydown", (event) => {
  if (!state || state.over || busy || state.active !== "player") return;
  if (event.key >= "1" && event.key <= "5") {
    const index = Number(event.key) - 1;
    if (index < state.player.hand.length) { selected = index; refresh(); }
  } else if (event.key === "Enter" && selected >= 0) {
    if (canPlayCard(state.player, selected)) playPlayerCard(selected);
  } else if (event.key === "e" || event.key === "E") {
    handleEndTurn();
  }
});

document.getElementById("start-button").addEventListener("click", startDuel);
document.getElementById("rematch-win").addEventListener("click", startDuel);
document.getElementById("rematch-loss").addEventListener("click", startDuel);
document.getElementById("end-turn").addEventListener("click", handleEndTurn);
document.getElementById("howto-button").addEventListener("click", () => {
  document.getElementById("howto").classList.toggle("hidden");
});

// Boot on the title screen; a ?autostart=1 link (used by screenshot runs) jumps in.
showScreen("title-screen");
if (params.get("autostart") === "1") startDuel();
