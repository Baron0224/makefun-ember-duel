// campaign.js — the Kindled Court run, v3: four Wardens in a row, each
// guarding one suit, and after every duel won a double draft — one card
// from three, then one relic from three. Relics are permanent run-wide
// powers (9 to collect); your deck and your relic shelf both grow as
// you climb. Lose once and the run ends with your score.

import { baseDeckIds, cardDefById, COUNTER_SUIT, DRAFT_POOL } from "./cards.js";
import { makeSeededRng } from "./engine.js";

export const WARDENS = [
  {
    name: "Candle Warden",
    suit: "ember",
    life: 19,
    portrait: "candle",
    title: "Keeper of the First Flame",
    blurb: "Burns and Kindles. Star cards cleanse its fire.",
    signature: ["kindle-spark", "ember-bolt"],
  },
  {
    name: "Tide Warden",
    suit: "tide",
    life: 22,
    portrait: "tide",
    title: "Keeper of the Drowned Bell",
    blurb: "Draws deep and chains discounts. Thorn outlasts it.",
    signature: ["deep-current", "tidal-crash"],
  },
  {
    name: "Thorn Warden",
    suit: "thorn",
    life: 25,
    portrait: "thorn",
    title: "Keeper of the Worldroot",
    blurb: "Walls of Shield spent as Novas. Ember burn scorches past it.",
    signature: ["barkskin", "thorn-nova"],
  },
  {
    name: "Ash Regent",
    suit: "star",
    life: 28,
    portrait: "ash",
    title: "Sovereign of the Cold Court",
    blurb: "Heals through your burst and answers with Starfall. Ember burn outpaces its mending.",
    signature: ["starfall", "dawn-chorus"],
  },
];

// The nine relics of the court. Each is a permanent, visible power:
// the engine reads state.relics, the duel header shows the icons, and
// the draft screen explains the pick before you take it. One relic is
// drafted after each of the first three duels, so a winning run holds
// three of the nine — no two climbs carry the same shelf.
export const RELICS = [
  { id: "emberheart-charm", name: "Emberheart Charm", icon: "◆", suit: "ember", text: "Your Burn applies +1 stack. Fire, fed." },
  { id: "kindle-crown", name: "Kindle Crown", icon: "♜", suit: "ember", text: "Your Ember cards deal +3 (not +2) to a Kindled foe." },
  { id: "tideglass-lens", name: "Tideglass Lens", icon: "●", suit: "tide", text: "Start each duel with 6 cards in hand." },
  { id: "energy-siphon", name: "Energy Siphon", icon: "↯", suit: "tide", text: "Start each duel with +1 energy on turn 1." },
  { id: "thornwall-sigil", name: "Thornwall Sigil", icon: "▲", suit: "thorn", text: "Start each duel with 4 Shield." },
  { id: "aegis-seed", name: "Aegis Seed", icon: "✿", suit: "thorn", text: "Start each duel with Thorns 1. Attackers bleed." },
  { id: "starlit-vial", name: "Starlit Vial", icon: "★", suit: "star", text: "+3 max life in every duel." },
  { id: "momentum-band", name: "Momentum Band", icon: "≋", suit: "star", text: "Momentum caps at 4: chains hit harder before they peak." },
  { id: "second-wind", name: "Second Wind", icon: "☀", suit: "star", text: "Once per duel, lethal damage leaves you at 5 life instead." },
];

export function relicById(id) {
  return RELICS.find((r) => r.id === id);
}

// A Warden's deck: the 24 base cards plus one extra copy of its first
// signature card, so its suit shows up a little more often than the others.
export function wardenDeckIds(warden) {
  return baseDeckIds().concat(warden.signature[0]);
}

// A fresh run: duel 0, the plain 24-card deck, an empty relic shelf.
export function createRun(seed) {
  return {
    seed,
    duelIndex: 0,
    playerDeckIds: baseDeckIds(),
    drafted: [],
    relics: [],
    totalTurns: 0,
    over: false,
    won: false,
  };
}

export function currentWarden(run) {
  return WARDENS[Math.min(run.duelIndex, WARDENS.length - 1)];
}

// The three cards offered after a duel won: always one court rare, one card
// of the suit that counters the NEXT Warden, and one more from the pool.
// Deterministic per run seed + duel, so a seeded run replays identically.
export function draftOffers(run) {
  const rng = makeSeededRng(run.seed * 31 + run.duelIndex * 101 + 7);
  const next = WARDENS[run.duelIndex + 1];
  const pool = DRAFT_POOL.slice();
  const pickFrom = (ids) => ids[Math.floor(rng() * ids.length)];
  const rares = pool.filter((id) => cardDefById(id).rare);
  const offers = [];
  offers.push(pickFrom(rares));
  if (next) {
    const counters = pool.filter((id) => cardDefById(id).suit === COUNTER_SUIT[next.suit] && !offers.includes(id));
    if (counters.length) offers.push(pickFrom(counters));
  }
  while (offers.length < 3) {
    const id = pickFrom(pool);
    if (!offers.includes(id)) offers.push(id);
  }
  return offers.map((id) => cardDefById(id));
}

// The three relics offered after the card draft: three distinct relics
// the run does not already hold, deterministic per seed + duel.
export function relicOffers(run) {
  const rng = makeSeededRng(run.seed * 57 + run.duelIndex * 131 + 11);
  const pool = RELICS.filter((r) => !run.relics.includes(r.id)).map((r) => r.id);
  const offers = [];
  while (offers.length < 3 && pool.length > 0) {
    const id = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    offers.push(relicById(id));
  }
  return offers;
}

// Take a drafted card into the deck. The duel advances only after the
// relic pick, so the draft screen can show both choices in sequence.
export function applyDraftPick(run, cardId) {
  run.playerDeckIds.push(cardId);
  run.drafted.push(cardId);
}

// Take a relic onto the shelf and advance to the next Warden.
export function applyRelicPick(run, relicId) {
  run.relics.push(relicId);
  run.duelIndex += 1;
}

// The court blesses a climbing challenger: +2 max life per duel won, so
// the later Wardens' bigger life totals meet a hardier player. The
// Starlit Vial adds its +3 on top, in every duel.
export function playerLifeForDuel(run) {
  return 20 + run.duelIndex * 2 + (run.relics.includes("starlit-vial") ? 3 : 0);
}

// Run score shown on the end screens: duels won dominate, leftover life and
// a short climb break ties. Relics held add a small court favour bonus.
export function runScore(run, lastDuel) {
  const duelsWon = run.won ? WARDENS.length : run.duelIndex;
  const lifeLeft = lastDuel ? Math.max(0, lastDuel.player.life) : 0;
  return duelsWon * 1000 + lifeLeft * 25 + run.relics.length * 50 - run.totalTurns * 5;
}
