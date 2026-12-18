// engine.js — Ember Duel rules and state: turns, energy growth, Burn ticks,
// the Kindle mark, shield soaking, discount chains and win/loss checks.
// Pure logic: no DOM here, so the AI and the UI share one source of truth.

import { buildShuffledDeck, cardDefById } from "./cards.js";

export const STARTING_LIFE = 20;
export const STARTING_ENERGY = 3;
export const MAX_ENERGY_CAP = 6;
export const HAND_SIZE = 5;

// Deterministic rng (mulberry32) so a ?seed= game replays identically.
export function makeSeededRng(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeDuelist(name, rng) {
  return {
    name,
    life: STARTING_LIFE,
    shield: 0,
    burn: 0,
    kindled: false,
    maxEnergy: STARTING_ENERGY,
    energy: STARTING_ENERGY,
    discount: 0,
    deck: buildShuffledDeck(rng),
    hand: [],
    discard: [],
    turnsTaken: 0,
  };
}

export function createGame(seed) {
  const rng = makeSeededRng(seed);
  const state = {
    rng,
    player: makeDuelist("You", rng),
    ai: makeDuelist("Ember Warden", rng),
    active: "player",
    turnNumber: 1,
    over: false,
    winner: null,
    log: [],
  };
  drawUpToHandSize(state, state.player);
  drawUpToHandSize(state, state.ai);
  logEvent(state, "The duel begins. First to empty the other's 20 life wins.");
  return state;
}

export function logEvent(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}

export function drawCards(state, duelist, count) {
  for (let i = 0; i < count; i++) {
    if (duelist.deck.length === 0) {
      if (duelist.discard.length === 0) return;
      duelist.deck = duelist.discard.splice(0);
      // reshuffle the recycled discard pile
      for (let k = duelist.deck.length - 1; k > 0; k--) {
        const j = Math.floor(state.rng() * (k + 1));
        [duelist.deck[k], duelist.deck[j]] = [duelist.deck[j], duelist.deck[k]];
      }
      logEvent(state, `${duelist.name} reshuffles their discard pile into a new deck.`);
    }
    duelist.hand.push(duelist.deck.pop());
  }
}

export function drawUpToHandSize(state, duelist) {
  drawCards(state, duelist, Math.max(0, HAND_SIZE - duelist.hand.length));
}

// Damage soaks into Shield first; only the overflow touches life.
export function dealDamage(state, target, amount, sourceLabel) {
  if (amount <= 0 || state.over) return { soaked: 0, lifeLost: 0 };
  const soaked = Math.min(target.shield, amount);
  target.shield -= soaked;
  const lifeLost = amount - soaked;
  target.life -= lifeLost;
  logEvent(state, `${sourceLabel} hits ${target.name} for ${amount}${soaked ? ` (${soaked} soaked by Shield)` : ""}.`);
  checkForWinner(state);
  return { soaked, lifeLost };
}

export function healDuelist(state, duelist, amount) {
  const healed = Math.min(STARTING_LIFE - duelist.life, amount);
  duelist.life += healed;
  if (healed > 0) logEvent(state, `${duelist.name} heals ${healed}.`);
  return healed;
}

export function effectiveCost(duelist, def) {
  return Math.max(0, def.cost - duelist.discount);
}

export function canPlayCard(duelist, handIndex) {
  const def = cardDefById(duelist.hand[handIndex]);
  return def !== undefined && effectiveCost(duelist, def) <= duelist.energy;
}

// Plays hand[handIndex] for `side` ("player" | "ai"). Returns a summary the UI animates.
export function playCard(state, side, handIndex) {
  const actor = state[side];
  const foe = side === "player" ? state.ai : state.player;
  const def = cardDefById(actor.hand[handIndex]);
  if (!def || state.over) return null;
  const cost = effectiveCost(actor, def);
  if (cost > actor.energy) return null;
  actor.energy -= cost;
  actor.discount = 0;
  actor.hand.splice(handIndex, 1);
  actor.discard.push(def.id);
  const e = def.effect;
  const summary = { def, side, cost, damage: 0, healed: 0, shieldGained: 0, drew: 0, burnApplied: 0 };
  logEvent(state, `${actor.name} plays ${def.name} (${cost} energy).`);

  if (e.novaShield) {
    const nova = Math.max(3, actor.shield);
    actor.shield = Math.floor(actor.shield / 2);
    summary.damage = nova;
    dealDamage(state, foe, nova, def.name);
  }
  if (e.damage) {
    let dmg = e.damage;
    if (def.suit === "ember" && foe.kindled) dmg += 2; // the Kindle mark's standing bonus
    if (e.bonusIfKindled && foe.kindled) dmg += e.bonusIfKindled;
    if (e.bonusIfShielded && actor.shield > 0) dmg += e.bonusIfShielded;
    summary.damage += dmg;
    dealDamage(state, foe, dmg, def.name);
    if (e.consumeKindle && foe.kindled) { foe.kindled = false; logEvent(state, "The Kindle mark flares out."); }
  }
  if (e.kindle && !state.over) { foe.kindled = true; logEvent(state, `${foe.name} is Kindled — Ember cards deal +2 to them.`); }
  if (e.burn && !state.over) { foe.burn += e.burn; summary.burnApplied = e.burn; logEvent(state, `${foe.name} gains Burn ${e.burn} (now ${foe.burn}).`); }
  if (e.shield) { actor.shield += e.shield; summary.shieldGained = e.shield; logEvent(state, `${actor.name} gains ${e.shield} Shield (now ${actor.shield}).`); }
  if (e.heal) summary.healed = healDuelist(state, actor, e.heal);
  if (e.cleanse && actor.burn > 0) { actor.burn = 0; logEvent(state, `${actor.name}'s Burn is cleansed.`); }
  if (e.energy) { actor.energy += e.energy; logEvent(state, `${actor.name} gains ${e.energy} energy.`); }
  if (e.discount) { actor.discount += e.discount; logEvent(state, `${actor.name}'s next card costs ${e.discount} less.`); }
  if (e.draw) { const before = actor.hand.length; drawCards(state, actor, e.draw); summary.drew = actor.hand.length - before; }
  return summary;
}

// Start-of-turn upkeep: Burn ticks, energy refills and grows, hand refills.
export function beginTurn(state, side) {
  const duelist = state[side];
  state.active = side;
  duelist.turnsTaken += 1;
  if (duelist.turnsTaken > 1) duelist.maxEnergy = Math.min(MAX_ENERGY_CAP, duelist.maxEnergy + 1);
  duelist.energy = duelist.maxEnergy;
  duelist.discount = 0;
  let burnTick = 0;
  if (duelist.burn > 0 && !state.over) {
    burnTick = duelist.burn;
    duelist.burn = Math.max(0, duelist.burn - 1);
    logEvent(state, `Burn scorches ${duelist.name} for ${burnTick}.`);
    dealDamage(state, duelist, burnTick, "Burn");
  }
  if (!state.over) drawUpToHandSize(state, duelist);
  return { burnTick };
}

export function endTurn(state) {
  if (state.over) return;
  const next = state.active === "player" ? "ai" : "player";
  if (next === "player") state.turnNumber += 1;
  beginTurn(state, next);
}

export function checkForWinner(state) {
  if (state.over) return;
  if (state.ai.life <= 0 && state.player.life <= 0) { state.over = true; state.winner = "draw"; }
  else if (state.ai.life <= 0) { state.over = true; state.winner = "player"; logEvent(state, "The Ember Warden falls. You win the duel!"); }
  else if (state.player.life <= 0) { state.over = true; state.winner = "ai"; logEvent(state, "Your flame gutters out. The Warden wins."); }
}
