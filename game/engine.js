// engine.js — Verdict Court duel rules and state: turns, energy growth,
// Burn that scorches past Shield, the Kindle mark, Momentum suit chains,
// Thorns that bite attackers back, pierce damage, the Warden's enraged
// second phase at half life, the Court's face-up Decrees, a record of the
// hit that hurt the player most (so a defeat can name its cause), and
// win/loss checks. Pure logic, no DOM: the Warden AI and the UI share
// this one source of truth.

import { buildShuffledDeck, cardDefById } from "./cards.js";
import { rollDecree, shieldThatSoaks, decreeDamageAdjust } from "./decrees.js";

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

// opts: { playerDeckIds, warden: { name, life, deckIds } } — a campaign duel
// hands the player their drafted deck and the Warden its own suit-biased one.
export function createGame(seed, opts = {}) {
  const rng = makeSeededRng(seed);
  const warden = opts.warden || { name: "Candle Warden", life: STARTING_LIFE };
  const state = {
    rng,
    player: makeDuelist("You", rng, { deckIds: opts.playerDeckIds, life: opts.playerLife }),
    ai: makeDuelist(warden.name, rng, { life: warden.life, deckIds: warden.deckIds, energyCap: 5 }),
    active: "player",
    turnNumber: 1,
    over: false,
    winner: null,
    wardenPhase: 1,
    log: [],
    // The Decree governing the Warden's coming turn, rolled face-up before
    // the player's turn so it can be answered; activeDecree is the ruling
    // in force during the Warden's current turn.
    nextDecree: rollDecree(rng),
    activeDecree: null,
    // The last hit that took the player's life, and the last Burn tick:
    // a defeat screen reads these to name exactly what killed you.
    lastHitOnPlayer: null,
    lastBurnTickOnPlayer: 0,
  };
  drawUpToHandSize(state, state.player);
  drawUpToHandSize(state, state.ai);
  logEvent(state, `The duel begins. Empty the ${warden.name}'s ${warden.life} life before yours runs out.`);
  return state;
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
// damage skips Shield entirely. The Shatter Decree cracks 2 points of the
// player's Shield away against Warden attacks, and Mercy softens them by
// 1 — both announced face-up before the Warden's turn, never a surprise.
// Thorns bite the attacker back (card damage only, never Burn), and the
// bite can end the duel. Every hit on the player is recorded, so a defeat
// can name the blow that ended the run.
export function dealDamage(state, target, amount, sourceLabel, opts = {}) {
  if (amount <= 0 || state.over) return { soaked: 0, lifeLost: 0, thornsDealt: 0 };
  const attackerIsWarden = opts.attacker === state.ai;
  amount = Math.max(1, amount + decreeDamageAdjust(state.activeDecree, attackerIsWarden));
  const shieldBefore = target.shield;
  const soaks = opts.pierce ? 0 : shieldThatSoaks(state.activeDecree, target.shield, attackerIsWarden);
  const soaked = Math.min(soaks, amount);
  target.shield -= soaked;
  const lifeLost = amount - soaked;
  target.life -= lifeLost;
  if (target === state.player && lifeLost > 0) {
    const guard = state.player.hand.map(cardDefById).find((d) => d && d.effect.shield);
    state.lastHitOnPlayer = {
      source: sourceLabel,
      amount,
      soaked,
      lifeLost,
      shieldBefore,
      guardHeld: guard ? guard.name : null,
      enraged: state.wardenPhase === 2,
      decree: state.activeDecree ? state.activeDecree.name : null,
    };
  }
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
  // turn builds Momentum (max 3). Damage cards deal +Momentum, and reaching
  // 3 draws a card and resets — hands reward planning a suit line.
  const chained = actor.lastSuit === def.suit;
  actor.momentum = chained ? Math.min(3, actor.momentum + 1) : 0;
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
    if (def.suit === "ember" && foe.kindled) dmg += 2; // the Kindle mark's standing bonus
    if (e.bonusIfKindled && foe.kindled) dmg += e.bonusIfKindled;
    if (e.bonusIfShielded && actor.shield > 0) dmg += e.bonusIfShielded;
    if (side === "ai" && state.wardenPhase === 2) dmg += 1; // enraged Warden hits harder
    summary.damage += dmg;
    dealDamage(state, foe, dmg, def.name, { pierce: !!e.pierce, attacker: actor });
    if (e.consumeKindle && foe.kindled) { foe.kindled = false; logEvent(state, "The Kindle mark flares out."); }
  }
  if (actor.momentum >= 3 && !state.over) {
    actor.momentum = 0;
    drawCards(state, actor, 1);
    logEvent(state, `${actor.name}'s Momentum peaks — draw 1!`);
    summary.drew += 1;
  }
  if (e.thorns && !state.over) { actor.thorns += e.thorns; logEvent(state, `${actor.name} grows Thorns ${e.thorns} (now ${actor.thorns}) — attackers take it back.`); }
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

// Start-of-turn upkeep: Burn ticks straight past Shield (that is what makes
// Ember the answer to a shielded Warden), energy refills and grows, the
// Momentum chain resets, and the hand refills. The Warden's turn opens by
// enacting the Decree that was face-up during the player's turn — Swift
// Court grants its energy, Tithe its heal — and the Kindle Tax adds 1 to
// the player's next Burn tick, exactly as announced.
export function beginTurn(state, side) {
  const duelist = state[side];
  state.active = side;
  duelist.turnsTaken += 1;
  if (duelist.turnsTaken > 1) duelist.maxEnergy = Math.min(duelist.energyCap, duelist.maxEnergy + 1);
  duelist.energy = duelist.maxEnergy;
  duelist.discount = 0;
  duelist.momentum = 0;
  duelist.lastSuit = null;
  if (side === "ai") {
    state.activeDecree = state.nextDecree;
    if (state.activeDecree) {
      logEvent(state, `Decree enacted: ${state.activeDecree.name} — ${state.activeDecree.text}`);
      if (state.activeDecree.id === "swift") duelist.energy += 1;
      if (state.activeDecree.id === "tithe") healDuelist(state, duelist, 1);
    }
  }
  let burnTick = 0;
  if (duelist.burn > 0 && !state.over) {
    burnTick = duelist.burn;
    if (side === "player" && state.activeDecree && state.activeDecree.id === "kindle-tax") burnTick += 1;
    duelist.burn = Math.max(0, duelist.burn - 1);
    logEvent(state, `Burn scorches ${duelist.name} for ${burnTick}, past any Shield.`);
    duelist.life -= burnTick;
    if (side === "player") state.lastBurnTickOnPlayer = burnTick;
    checkForWinner(state);
    if (side === "player" && state.over && state.winner === "ai") state.diedToBurn = true;
    updateWardenPhase(state);
  }
  if (!state.over) drawUpToHandSize(state, duelist);
  return { burnTick };
}

export function endTurn(state) {
  if (state.over) return;
  const next = state.active === "player" ? "ai" : "player";
  if (next === "player") {
    state.turnNumber += 1;
    // The Warden's turn is done: roll the next Decree face-up now, so the
    // player plans the whole coming turn against a known ruling.
    state.nextDecree = rollDecree(state.rng);
    logEvent(state, `Next Decree announced: ${state.nextDecree.name} — ${state.nextDecree.text}`);
  }
  beginTurn(state, next);
}

// Names the cause of a defeat from the recorded final hit: the blow, how
// much Shield soaked, whether a Guard sat unplayed, and one short tip
// that answers that exact mistake. A loss screen shows this, nothing else.
export function describeLossCause(state) {
  const hit = state.lastHitOnPlayer;
  if (state.diedToBurn) {
    return {
      cause: `Burn finished you: ${state.lastBurnTickOnPlayer} damage scorched straight past your Shield at turn start.`,
      tip: "Tip: Burn ignores Shield — cleanse it with a Star card, or race the Warden down first.",
    };
  }
  if (!hit) {
    return {
      cause: `The ${state.ai.name} outlasted you.`,
      tip: "Tip: read the intent banner every turn — it names the Warden's next move and its size.",
    };
  }
  const parts = [`The killing blow: ${hit.source} hit for ${hit.amount}`];
  if (hit.soaked > 0) parts.push(`your Shield ${hit.shieldBefore} soaked ${hit.soaked}, ${hit.lifeLost} got through`);
  else if (hit.shieldBefore > 0) parts.push(`your Shield ${hit.shieldBefore} soaked nothing under the ${hit.decree || "Decree"}, ${hit.lifeLost} got through`);
  else parts.push(`you had no Shield up, all ${hit.lifeLost} landed`);
  if (hit.guardHeld) parts.push(`and ${hit.guardHeld} sat unplayed in your hand`);
  let tip;
  if (hit.guardHeld) tip = `Tip: against an announced attack, spend ${hit.guardHeld} before ending your turn.`;
  else if (hit.enraged) tip = "Tip: below half life the Warden hits 1 harder — finish it fast, or heal through the enrage.";
  else if (hit.decree === "Shatter") tip = "Tip: under Shatter, Shield blocks 2 less — heal or race instead of shielding.";
  else tip = "Tip: the intent banner names the incoming hit size — Guard or heal to cover exactly that much.";
  return { cause: `${parts.join(", ")}.`, tip };
}

export function checkForWinner(state) {
  if (state.over) return;
  if (state.ai.life <= 0 && state.player.life <= 0) { state.over = true; state.winner = "draw"; }
  else if (state.ai.life <= 0) { state.over = true; state.winner = "player"; logEvent(state, `The ${state.ai.name} falls. You win the duel!`); }
  else if (state.player.life <= 0) { state.over = true; state.winner = "ai"; logEvent(state, `Your flame gutters out. The ${state.ai.name} wins.`); }
}
