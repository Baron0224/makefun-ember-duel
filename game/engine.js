// engine.js — Kindled Court duel rules and state, v3: turns, energy
// growth, Burn that scorches past Shield, the Kindle mark, Momentum
// suit chains, Thorns that bite attackers back, pierce damage, the
// Warden's enraged second phase at half life, win/loss checks, and
// the player's drafted relics (state.relics) bending each of those
// rules in one named way. Pure logic, no DOM: the Warden AI and the
// UI share this one source of truth.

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

function makeDuelist(name, rng, opts = {}) {
  return {
    name,
    life: opts.life || STARTING_LIFE,
    maxLife: opts.life || STARTING_LIFE,
    shield: 0,
    burn: 0,
    kindled: false,
    thorns: 0,
    momentum: 0,
    momentumCap: opts.momentumCap || 3,
    lastSuit: null,
    maxEnergy: STARTING_ENERGY,
    energyCap: opts.energyCap || MAX_ENERGY_CAP,
    energy: STARTING_ENERGY,
    discount: 0,
    deck: buildShuffledDeck(rng, opts.deckIds),
    hand: [],
    discard: [],
    turnsTaken: 0,
  };
}

// opts: { playerDeckIds, playerLife, relics, warden: { name, life, deckIds } }
// — a campaign duel hands the player their drafted deck and relic shelf,
// and the Warden its own suit-biased deck.
export function createGame(seed, opts = {}) {
  const rng = makeSeededRng(seed);
  const warden = opts.warden || { name: "Candle Warden", life: STARTING_LIFE };
  const relics = opts.relics || [];
  const state = {
    rng,
    relics,
    secondWindUsed: false,
    player: makeDuelist("You", rng, {
      deckIds: opts.playerDeckIds,
      life: opts.playerLife,
      momentumCap: relics.includes("momentum-band") ? 4 : 3,
    }),
    ai: makeDuelist(warden.name, rng, { life: warden.life, deckIds: warden.deckIds, energyCap: 5 }),
    active: "player",
    turnNumber: 1,
    over: false,
    winner: null,
    wardenPhase: 1,
    log: [],
  };
  // Relic openers: the shelf speaks before the first card is played.
  if (relics.includes("thornwall-sigil")) state.player.shield = 4;
  if (relics.includes("aegis-seed")) state.player.thorns = 1;
  if (relics.includes("energy-siphon")) state.player.energy += 1;
  drawUpToHandSize(state, state.player);
  if (relics.includes("tideglass-lens")) drawCards(state, state.player, 1);
  drawUpToHandSize(state, state.ai);
  logEvent(state, `The duel begins. Empty the ${warden.name}'s ${warden.life} life before yours runs out.`);
  if (relics.length) logEvent(state, `Your relics stir: ${relics.length} court power${relics.length > 1 ? "s" : ""} at your side.`);
  return state;
}

// Does the player hold this relic? One place reads the shelf.
export function hasRelic(state, relicId) {
  return (state.relics || []).includes(relicId);
}

// At half life the Warden enrages: phase 2, its attacks hit 1 harder and
// its intent turns aggressive. Announced once, the moment it crosses.
export function updateWardenPhase(state) {
  const phase = state.ai.life <= Math.floor(state.ai.maxLife / 2) ? 2 : 1;
  if (phase === 2 && state.wardenPhase === 1 && !state.over) {
    state.wardenPhase = 2;
    logEvent(state, `The ${state.ai.name} ENRAGES at half life — its attacks now hit 1 harder!`);
    return true;
  }
  state.wardenPhase = phase;
  return false;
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

// Damage soaks into Shield first; only the overflow touches life. Pierce
// damage skips Shield entirely. Thorns bite the attacker back (card damage
// only, never Burn), and the bite can end the duel.
export function dealDamage(state, target, amount, sourceLabel, opts = {}) {
  if (amount <= 0 || state.over) return { soaked: 0, lifeLost: 0, thornsDealt: 0 };
  const soaked = opts.pierce ? 0 : Math.min(target.shield, amount);
  target.shield -= soaked;
  const lifeLost = amount - soaked;
  target.life -= lifeLost;
  logEvent(state, `${sourceLabel} hits ${target.name} for ${amount}${soaked ? ` (${soaked} soaked by Shield)` : ""}${opts.pierce && target.shield > 0 ? " (piercing past Shield)" : ""}.`);
  let thornsDealt = 0;
  const attacker = opts.attacker;
  if (attacker && target.thorns > 0 && !state.over) {
    thornsDealt = target.thorns;
    attacker.life -= thornsDealt;
    logEvent(state, `${target.name}'s Thorns bite ${attacker.name} for ${thornsDealt}.`);
  }
  checkForWinner(state);
  updateWardenPhase(state);
  return { soaked, lifeLost, thornsDealt };
}

export function healDuelist(state, duelist, amount) {
  const healed = Math.min(duelist.maxLife - duelist.life, amount);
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
  const summary = { def, side, cost, damage: 0, healed: 0, shieldGained: 0, drew: 0, burnApplied: 0, momentum: 0, phaseChanged: false };
  // Momentum: chaining a card of the same suit as your previous card this
  // turn builds Momentum (max 3, or 4 under the Momentum Band). Damage
  // cards deal +Momentum, and peaking draws a card and resets — hands
  // reward planning a suit line.
  const chained = actor.lastSuit === def.suit;
  actor.momentum = chained ? Math.min(actor.momentumCap, actor.momentum + 1) : 0;
  actor.lastSuit = def.suit;
  summary.momentum = actor.momentum;
  logEvent(state, `${actor.name} plays ${def.name} (${cost} energy)${actor.momentum > 0 ? ` — Momentum ${actor.momentum}!` : ""}.`);

  if (e.novaShield) {
    const nova = Math.max(3, actor.shield) + actor.momentum;
    actor.shield = Math.floor(actor.shield / 2);
    summary.damage = nova;
    dealDamage(state, foe, nova, def.name, { attacker: actor });
  }
  if (e.damage) {
    let dmg = e.damage + actor.momentum;
    // the Kindle mark's standing bonus — the Kindle Crown raises the
    // player's to +3; the Warden's stays +2.
    if (def.suit === "ember" && foe.kindled) dmg += (side === "player" && hasRelic(state, "kindle-crown")) ? 3 : 2;
    if (e.bonusIfKindled && foe.kindled) dmg += e.bonusIfKindled;
    if (e.bonusIfShielded && actor.shield > 0) dmg += e.bonusIfShielded;
    if (side === "ai" && state.wardenPhase === 2) dmg += 1; // enraged Warden hits harder
    summary.damage += dmg;
    dealDamage(state, foe, dmg, def.name, { pierce: !!e.pierce, attacker: actor });
    if (e.consumeKindle && foe.kindled) { foe.kindled = false; logEvent(state, "The Kindle mark flares out."); }
  }
  if (actor.momentum >= actor.momentumCap && !state.over) {
    actor.momentum = 0;
    drawCards(state, actor, 1);
    logEvent(state, `${actor.name}'s Momentum peaks — draw 1!`);
    summary.drew += 1;
  }
  if (e.thorns && !state.over) { actor.thorns += e.thorns; logEvent(state, `${actor.name} grows Thorns ${e.thorns} (now ${actor.thorns}) — attackers take it back.`); }
  if (e.kindle && !state.over) { foe.kindled = true; logEvent(state, `${foe.name} is Kindled — Ember cards deal +2 to them.`); }
  if (e.burn && !state.over) {
    // The Emberheart Charm feeds the player's fire: +1 stack on every
    // Burn the player applies. The Warden's Burn is never charmed.
    const stacks = e.burn + ((side === "player" && hasRelic(state, "emberheart-charm")) ? 1 : 0);
    foe.burn += stacks; summary.burnApplied = stacks;
    logEvent(state, `${foe.name} gains Burn ${stacks} (now ${foe.burn}).`);
  }
  if (e.shield) { actor.shield += e.shield; summary.shieldGained = e.shield; logEvent(state, `${actor.name} gains ${e.shield} Shield (now ${actor.shield}).`); }
  if (e.heal) summary.healed = healDuelist(state, actor, e.heal);
  if (e.cleanse && actor.burn > 0) { actor.burn = 0; logEvent(state, `${actor.name}'s Burn is cleansed.`); }
  if (e.energy) { actor.energy += e.energy; logEvent(state, `${actor.name} gains ${e.energy} energy.`); }
  if (e.discount) { actor.discount += e.discount; logEvent(state, `${actor.name}'s next card costs ${e.discount} less.`); }
  if (e.draw) { const before = actor.hand.length; drawCards(state, actor, e.draw); summary.drew = actor.hand.length - before; }
  return summary;
}

// Start-of-turn upkeep: Burn ticks straight past Shield (that is what makes
// Ember the answer to a shielded Warden), energy refills and grows, the
// Momentum chain resets, and the hand refills.
export function beginTurn(state, side) {
  const duelist = state[side];
  state.active = side;
  duelist.turnsTaken += 1;
  if (duelist.turnsTaken > 1) duelist.maxEnergy = Math.min(duelist.energyCap, duelist.maxEnergy + 1);
  duelist.energy = duelist.maxEnergy;
  duelist.discount = 0;
  duelist.momentum = 0;
  duelist.lastSuit = null;
  let burnTick = 0;
  if (duelist.burn > 0 && !state.over) {
    burnTick = duelist.burn;
    duelist.burn = Math.max(0, duelist.burn - 1);
    logEvent(state, `Burn scorches ${duelist.name} for ${burnTick}, past any Shield.`);
    duelist.life -= burnTick;
    checkForWinner(state);
    updateWardenPhase(state);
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
  // Second Wind: once per duel, lethal damage leaves the player at 5
  // life instead of ending the run — but it cannot steal a mutual kill
  // from a Warden already falling.
  if (state.player.life <= 0 && state.ai.life > 0 && hasRelic(state, "second-wind") && !state.secondWindUsed) {
    state.secondWindUsed = true;
    state.player.life = 5;
    logEvent(state, "Second Wind! The court's dawn catches you — you stand at 5 life.");
    return;
  }
  if (state.ai.life <= 0 && state.player.life <= 0) { state.over = true; state.winner = "draw"; }
  else if (state.ai.life <= 0) { state.over = true; state.winner = "player"; logEvent(state, `The ${state.ai.name} falls. You win the duel!`); }
  else if (state.player.life <= 0) { state.over = true; state.winner = "ai"; logEvent(state, `Your flame gutters out. The ${state.ai.name} wins.`); }
}
