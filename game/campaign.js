// campaign.js — the Verdict Court run: three Wardens in a row, each guarding
// one suit, and a draft pick of one card from three after every duel won.
// Your deck grows as you climb; lose once and the run ends with your score.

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
];

// A Warden's deck: the 24 base cards plus one extra copy of its first
// signature card, so its suit shows up a little more often than the others.
export function wardenDeckIds(warden) {
  return baseDeckIds().concat(warden.signature[0]);
}

// A fresh run: duel 0, the plain 24-card deck, nothing drafted yet.
export function createRun(seed) {
  return {
    seed,
    duelIndex: 0,
    playerDeckIds: baseDeckIds(),
    drafted: [],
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

// Take a drafted card into the deck and advance to the next Warden.
export function applyDraftPick(run, cardId) {
  run.playerDeckIds.push(cardId);
  run.drafted.push(cardId);
  run.duelIndex += 1;
}

// The court blesses a climbing challenger: +2 max life per duel won, so
// the later Wardens' bigger life totals meet a hardier player.
export function playerLifeForDuel(run) {
  return 20 + run.duelIndex * 2;
}

// Run score shown on the end screens: duels won dominate, leftover life and
// a short climb break ties.
export function runScore(run, lastDuel) {
  const duelsWon = run.won ? WARDENS.length : run.duelIndex;
  const lifeLeft = lastDuel ? Math.max(0, lastDuel.player.life) : 0;
  return duelsWon * 100 + lifeLeft * 2 + Math.max(0, 40 - run.totalTurns);
}
