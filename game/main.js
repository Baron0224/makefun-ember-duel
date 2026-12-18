// main.js — boot and input, v3: runs the Kindled Court campaign (four
// Wardens, a card draft and a relic draft after each duel won), routes
// mouse and keyboard play, runs the Warden's animated turn, and raises
// the draft, relic, victory and defeat screens. A ?seed= link replays
// a run; ?autostart=1 jumps into duel 1.

import { createGame, playCard, endTurn, canPlayCard } from "./engine.js";
import { chooseWardenPlay, readWardenIntent } from "./warden-ai.js";
import { WARDENS, createRun, currentWarden, wardenDeckIds, draftOffers, applyDraftPick, relicOffers, applyRelicPick, relicById, runScore, playerLifeForDuel } from "./campaign.js";
import { renderTable, renderCampaignLadder, renderDraftOffers, renderRelicOffers, buildWardenPortrait, showScreen } from "./ui.js";
import { showTurnBanner, popDamageNumber, shakePanelOnHit, flipPlayedCardToStage, wardenPhaseTransformFlash, victoryEmberFlourish, playCardSound, playHitSound, playHealSound, playShieldSound, playVictoryFanfare, playDefeatTone } from "./fx.js";

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed")) || (Date.now() % 2147483647);

let run = null;
let state = null;
let selected = -1;
let busy = false;
let justDealt = false;
let offers = [];
let relicChoices = [];

function currentView() {
  return {
    intent: readWardenIntent(state, currentWarden(run).suit),
    inputEnabled: !busy && !state.over && state.active === "player",
    selected,
    justDealt,
    duelNumber: run.duelIndex + 1,
    relics: run.relics.map(relicById),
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
    relics: run.relics.slice(),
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
          `You outlasted all four Wardens in ${run.totalTurns} turns, drafting ${run.drafted.length} court cards and ${run.relics.length} relics on the climb. Run score: ${runScore(run, state)}.`;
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
      document.getElementById("loss-detail").textContent =
        `The ${state.ai.name} kept ${Math.max(0, state.ai.life)} life after ${state.turnNumber} turns. Duels won: ${run.duelIndex} of 4 · Run score: ${runScore(run, state)}. Counter the intent, chain Momentum, and draft the suit and relic that answer the next Warden.`;
      showScreen("loss-screen");
      playDefeatTone();
    }
  }, 900);
}

// The double draft: card first, then the relic shelf. The duel only
// advances on the relic pick, so both choices are made facing the
// next Warden's blurb.
function handleDraftPick(cardId) {
  applyDraftPick(run, cardId);
  relicChoices = relicOffers(run);
  const drafted = offers.find((d) => d.id === cardId);
  document.getElementById("relic-detail").textContent =
    `${drafted.name} joins your deck (${run.playerDeckIds.length} cards). Now choose one relic — it stays with you for the rest of the climb.`;
  renderRelicOffers(relicChoices, WARDENS[run.duelIndex + 1], handleRelicPick);
  showScreen("relic-screen");
}

function handleRelicPick(relicId) {
  applyRelicPick(run, relicId);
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
  if (!document.getElementById("relic-screen").classList.contains("hidden")) {
    if (event.key >= "1" && event.key <= "3") {
      const choice = relicChoices[Number(event.key) - 1];
      if (choice) handleRelicPick(choice.id);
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
window.kindledCourt = { state: () => state, run: () => run };

// Boot on the title screen; screenshot runs use ?autostart=1 (duel 1),
// ?duel=2|3|4 (start mid-campaign with drafted cards and relics),
// ?screen=draft|relic|loss|win (jump through the real finish flow) to
// capture each screen.
renderCampaignLadder(WARDENS);
showScreen("title-screen");
const duelParam = Number(params.get("duel"));
if (duelParam >= 2 && duelParam <= 4) {
  run = createRun(seed);
  for (let i = 1; i < duelParam; i++) {
    applyDraftPick(run, draftOffers(run)[0].id);
    applyRelicPick(run, relicOffers(run)[0].id);
  }
  startDuel();
} else if (["draft", "relic", "loss", "win"].includes(params.get("screen"))) {
  run = createRun(seed);
  startDuel();
  if (params.get("screen") === "win") {
    // Stage a completed climb: three drafts taken, a realistic turn
    // count, so the victory screen reports a run that could happen.
    for (let i = 1; i < 4; i++) {
      applyDraftPick(run, draftOffers(run)[0].id);
      applyRelicPick(run, relicOffers(run)[0].id);
    }
    run.totalTurns = 31;
    state.turnNumber = 8;
    state.ai.life = 0; state.over = true; state.winner = "player";
  } else if (params.get("screen") === "loss") {
    state.player.life = 0; state.over = true; state.winner = "ai";
  } else {
    state.ai.life = 0; state.over = true; state.winner = "player";
  }
  finishDuel();
  if (params.get("screen") === "relic") {
    setTimeout(() => handleDraftPick(draftOffers(run)[0].id), 1000);
  }
} else if (params.get("shot") === "ash") {
  // Screenshot staging: a real, reachable late-duel state against the
  // Ash Regent — enraged at 9 life, Burn ticking, relics on the shelf,
  // a Momentum chain lit. Every value here occurs in ordinary play;
  // the param only skips the turns that lead to it.
  run = createRun(seed);
  for (let i = 1; i < 4; i++) {
    applyDraftPick(run, draftOffers(run)[0].id);
    applyRelicPick(run, relicOffers(run)[0].id);
  }
  startDuel();
  state.turnNumber = 6;
  state.ai.life = 9;
  state.ai.burn = 4;
  state.ai.shield = 2;
  state.player.life = 14;
  state.player.shield = 3;
  state.player.momentum = 2;
  state.player.lastSuit = "ember";
  state.wardenPhase = 2;
  state.log = [
    "You play Cinder Serpent (3 energy) — Momentum 2!",
    "Cinder Serpent hits Ash Regent for 5 (2 soaked by Shield).",
    "Ash Regent gains Burn 3 (now 4).",
    "The Ash Regent ENRAGES at half life — its attacks now hit 1 harder!",
  ];
  refresh();
} else if (params.get("autostart") === "1") {
  startRun();
}
