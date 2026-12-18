// main.js — boot and input: runs the Verdict Court campaign (three Wardens,
// a draft pick after each duel won), routes mouse and keyboard play, runs
// the Warden's animated turn, and raises the draft, victory and defeat
// screens — the defeat screen naming the blow that ended the run. A
// ?seed= link replays a run; ?autostart=1 jumps into duel 1.

import { createGame, playCard, endTurn, canPlayCard, dealDamage } from "./engine.js";
import { chooseWardenPlay, readWardenIntent } from "./warden-ai.js";
import { cardDefById } from "./cards.js";
import { WARDENS, createRun, currentWarden, wardenDeckIds, draftOffers, applyDraftPick, runScore, playerLifeForDuel } from "./campaign.js";
import { renderTable, renderCampaignLadder, renderDraftOffers, renderLossCause, buildWardenPortrait, showScreen } from "./ui.js";
import { showTurnBanner, popDamageNumber, shakePanelOnHit, flipPlayedCardToStage, wardenPhaseTransformFlash, victoryEmberFlourish, playCardSound, playHitSound, playHealSound, playShieldSound, playVictoryFanfare, playDefeatTone } from "./fx.js";

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed")) || (Date.now() % 2147483647);

let run = null;
let state = null;
let selected = -1;
let busy = false;
let justDealt = false;
let offers = [];

function currentView() {
  return {
    intent: readWardenIntent(state, currentWarden(run).suit),
    inputEnabled: !busy && !state.over && state.active === "player",
    selected,
    justDealt,
    duelNumber: run.duelIndex + 1,
    onCardClick: handleCardClick,
  };
}

function refresh() {
  renderTable(state, currentView());
  justDealt = false;
}

function startRun() {
  run = createRun(seed);
  startDuel();
}

function startDuel() {
  const warden = currentWarden(run);
  state = createGame(seed + run.duelIndex * 7919, {
    playerDeckIds: run.playerDeckIds,
    playerLife: playerLifeForDuel(run),
    warden: { name: warden.name, life: warden.life, deckIds: wardenDeckIds(warden) },
  });
  selected = -1;
  busy = false;
  justDealt = true;
  const nameEl = document.getElementById("ai-name");
  nameEl.innerHTML = "";
  nameEl.appendChild(buildWardenPortrait(warden.portrait));
  const label = document.createElement("span");
  label.textContent = `${warden.name} — ${warden.title}`;
  nameEl.appendChild(label);
  showScreen(null);
  showTurnBanner(`Duel ${run.duelIndex + 1}: the ${warden.name} — read its intent!`);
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

function animateSummary(summary, fromAi) {
  flipPlayedCardToStage(summary.def, fromAi);
  playCardSound();
  const foePanel = fromAi ? "player-panel" : "ai-panel";
  const ownPanel = fromAi ? "ai-panel" : "player-panel";
  if (summary.damage > 0) { popDamageNumber(foePanel, `-${summary.damage}`, "damage"); shakePanelOnHit(foePanel); playHitSound(summary.damage >= 6); }
  if (summary.burnApplied > 0) popDamageNumber(foePanel, `🔥+${summary.burnApplied}`, "burn");
  if (summary.healed > 0) { popDamageNumber(ownPanel, `+${summary.healed}`, "heal"); playHealSound(); }
  if (summary.shieldGained > 0) { popDamageNumber(ownPanel, `🛡+${summary.shieldGained}`, "shield"); playShieldSound(); }
  if (summary.momentum > 0) popDamageNumber(ownPanel, `◆ Momentum ${summary.momentum}`, "momentum");
}

function playPlayerCard(index) {
  const phaseBefore = state.wardenPhase;
  const summary = playCard(state, "player", index);
  if (!summary) return;
  selected = -1;
  animateSummary(summary, false);
  if (phaseBefore === 1 && state.wardenPhase === 2) wardenPhaseTransformFlash(state.ai.name);
  refresh();
  if (state.over) finishDuel();
}

function finishDuel() {
  busy = true;
  run.totalTurns += state.turnNumber;
  refresh();
  setTimeout(() => {
    if (state.winner === "player") {
      if (run.duelIndex >= WARDENS.length - 1) {
        run.won = true;
        run.over = true;
        document.getElementById("win-detail").textContent =
          `You outlasted all three Wardens in ${run.totalTurns} turns, drafting ${run.drafted.length} court cards on the climb. Run score: ${runScore(run, state)}.`;
        showScreen("win-screen");
        victoryEmberFlourish();
        playVictoryFanfare();
      } else {
        offers = draftOffers(run);
        document.getElementById("draft-detail").textContent =
          `The ${state.ai.name} falls with ${Math.max(0, state.player.life)} of your life to spare. Draft one card into your deck (${run.playerDeckIds.length} cards) before the next duel.`;
        renderDraftOffers(offers, WARDENS[run.duelIndex + 1], handleDraftPick);
        showScreen("draft-screen");
        victoryEmberFlourish();
        playVictoryFanfare();
      }
    } else {
      run.over = true;
      renderLossCause(state);
      document.getElementById("loss-detail").textContent =
        `The ${state.ai.name} kept ${Math.max(0, state.ai.life)} life after ${state.turnNumber} turns. Duels won: ${run.duelIndex} of 3 · Run score: ${runScore(run, state)}.`;
      showScreen("loss-screen");
      playDefeatTone();
    }
  }, 900);
}

function handleDraftPick(cardId) {
  applyDraftPick(run, cardId);
  startDuel();
}

function runAiTurn() {
  busy = true;
  showTurnBanner(`The ${state.ai.name} moves…`);
  refresh();
  const step = () => {
    if (state.over) { finishDuel(); return; }
    const pick = chooseWardenPlay(state, currentWarden(run).suit);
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
    if (summary) animateSummary(summary, true);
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
  if (!state) return;
  if (!document.getElementById("draft-screen").classList.contains("hidden")) {
    if (event.key >= "1" && event.key <= "3") {
      const offer = offers[Number(event.key) - 1];
      if (offer) handleDraftPick(offer.id);
    }
    return;
  }
  if (state.over || busy || state.active !== "player") return;
  if (event.key >= "1" && event.key <= "5") {
    const index = Number(event.key) - 1;
    if (index < state.player.hand.length) { selected = index; refresh(); }
  } else if (event.key === "Enter" && selected >= 0) {
    if (canPlayCard(state.player, selected)) playPlayerCard(selected);
  } else if (event.key === "e" || event.key === "E") {
    handleEndTurn();
  }
});

document.getElementById("start-button").addEventListener("click", startRun);
document.getElementById("rematch-win").addEventListener("click", startRun);
document.getElementById("rematch-loss").addEventListener("click", startRun);
document.getElementById("end-turn").addEventListener("click", handleEndTurn);
document.getElementById("howto-button").addEventListener("click", () => {
  document.getElementById("howto").classList.toggle("hidden");
});

// A read-only window onto the live duel for seed-link replays and the
// maker's screenshot runs: the game itself never reads it back.
window.verdictCourt = { state: () => state, run: () => run };

// One greedy player turn for screenshot runs: real plays through the real
// engine — guard the announced hit, heal when low, otherwise hit hard and
// chain suits — then the Warden answers through its own AI. The cover
// screenshot is a genuine mid-duel position reached this way.
function playGreedyTurnForScreenshot() {
  let guard = 0;
  while (!state.over && state.active === "player" && guard++ < 12) {
    const intent = readWardenIntent(state, currentWarden(run).suit);
    let best = -1;
    let bestScore = 0.4;
    state.player.hand.forEach((id, i) => {
      if (!canPlayCard(state.player, i)) return;
      const def = cardDefById(id);
      const e = def.effect;
      let score = (e.damage || 0) * 2 + (e.burn || 0) * 2 + (e.draw || 0) * 1.2 + (e.energy || 0);
      if (intent.kind === "attack") score += (e.shield || 0) * 1.6;
      if (state.player.life <= 10) score += (e.heal || 0) * 1.8;
      if (e.damage && e.damage >= state.ai.life + state.ai.shield) score += 100;
      if (score > bestScore) { bestScore = score; best = i; }
    });
    if (best < 0) break;
    playCard(state, "player", best);
  }
  if (state.over) return;
  endTurn(state);
  let steps = 0;
  while (!state.over && state.active === "ai" && steps++ < 12) {
    const pick = chooseWardenPlay(state, currentWarden(run).suit);
    if (pick < 0) { endTurn(state); break; }
    playCard(state, "ai", pick);
  }
}

// Boot on the title screen; screenshot runs use ?autostart=1 (duel 1),
// ?duel=2|3 (start mid-campaign with a drafted deck), ?shot=cover (play
// real greedy turns into duel 2 until the Warden enrages), and
// ?screen=draft|loss (through the real finish flow; the loss lands a
// real killing blow so its cause line is genuine) to capture each screen.
renderCampaignLadder(WARDENS);
showScreen("title-screen");
const duelParam = Number(params.get("duel"));
if (params.get("shot") === "cover") {
  run = createRun(seed);
  applyDraftPick(run, draftOffers(run)[0].id);
  startDuel();
  let turns = 0;
  while (!state.over && turns++ < 9 && !(state.wardenPhase === 2 && state.turnNumber >= 4 && state.active === "player")) {
    playGreedyTurnForScreenshot();
  }
  if (state.over) { startDuel(); playGreedyTurnForScreenshot(); playGreedyTurnForScreenshot(); }
  // Light the Momentum chain with two real same-suit plays, so the cover
  // shows the chain mid-turn exactly as a player would leave it.
  if (!state.over && state.active === "player") {
    const bySuit = {};
    state.player.hand.forEach((id, i) => {
      const suit = cardDefById(id).suit;
      (bySuit[suit] = bySuit[suit] || []).push(i);
    });
    const pair = Object.values(bySuit).find((idxs) => idxs.length >= 2);
    if (pair) {
      const first = pair[0];
      if (canPlayCard(state.player, first)) {
        playCard(state, "player", first);
        const second = state.player.hand.findIndex((id, i) => cardDefById(id).suit === state.player.lastSuit && canPlayCard(state.player, i));
        if (second >= 0 && !state.over) playCard(state, "player", second);
      }
    }
  }
  refresh();
} else if (duelParam >= 2 && duelParam <= 3) {
  run = createRun(seed);
  for (let i = 1; i < duelParam; i++) applyDraftPick(run, draftOffers(run)[0].id);
  startDuel();
} else if (params.get("screen") === "draft" || params.get("screen") === "loss") {
  run = createRun(seed);
  startDuel();
  if (params.get("screen") === "draft") { state.ai.life = 0; state.over = true; state.winner = "player"; }
  else {
    // A real defeat: low life, a Guard unplayed, and the Warden's killing
    // blow through the engine's own damage path, so the cause is genuine.
    state.player.life = 3;
    state.player.shield = 2;
    state.player.hand = ["barkskin", "ripple", "kindle-spark"];
    state.ai.energy = 6;
    state.ai.hand = ["cinder-wave"];
    playCard(state, "ai", 0);
  }
  finishDuel();
} else if (params.get("autostart") === "1") {
  startRun();
}
