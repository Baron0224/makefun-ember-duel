// decrees.js — the Court's Decrees: one ruling is announced before every
// Warden turn, face-up beside the intent, so the player always knows the
// twist coming and can answer it — Guard against Shatter, burst before a
// Tithe heals, cleanse before a Kindle Tax. A Decree is telegraphed, never
// a surprise: that readability is the game's whole hook.

export const DECREES = [
  {
    id: "shatter",
    name: "Shatter",
    icon: "✦",
    weight: 3,
    text: "Your Shield blocks 2 less against the Warden this turn.",
    answer: "Heal instead of shielding, or kill the Warden first.",
  },
  {
    id: "swift",
    name: "Swift Court",
    icon: "↯",
    weight: 3,
    text: "The Warden gains +1 energy this turn.",
    answer: "Expect a longer combo — keep Shield up.",
  },
  {
    id: "kindle-tax",
    name: "Kindle Tax",
    icon: "🔥",
    weight: 2,
    text: "Burn on you ticks +1 at your next turn start.",
    answer: "Cleanse your Burn now, or race the Warden down.",
  },
  {
    id: "tithe",
    name: "Tithe",
    icon: "✚",
    weight: 2,
    text: "The Warden heals 1 as its turn begins.",
    answer: "Burst damage now beats healing later.",
  },
  {
    id: "mercy",
    name: "Mercy",
    icon: "☀",
    weight: 2,
    text: "The Warden's attacks deal 1 less this turn.",
    answer: "A soft turn — spend it on damage and draw.",
  },
];

// Rolls the next Decree with the duel's seeded rng, weighted so the
// punishing rulings come up more often than Mercy. The roll happens when
// the Warden's turn ends, so the ruling is face-up for the player's whole
// turn — announced, readable, answerable.
export function rollDecree(rng) {
  const total = DECREES.reduce((sum, d) => sum + d.weight, 0);
  let roll = rng() * total;
  for (const decree of DECREES) {
    roll -= decree.weight;
    if (roll < 0) return decree;
  }
  return DECREES[0];
}

export function decreeById(id) {
  return DECREES.find((d) => d.id === id) || null;
}

// How much of a target's Shield actually soaks an incoming hit under a
// Decree: Shatter cracks 2 points of Shield away for Warden attacks.
export function shieldThatSoaks(decree, shield, attackerIsWarden) {
  if (attackerIsWarden && decree && decree.id === "shatter") {
    return Math.max(0, shield - 2);
  }
  return shield;
}

// The Warden's damage adjustment under a Decree: Mercy softens every
// Warden attack by 1 (never below 1, so a hit still lands).
export function decreeDamageAdjust(decree, attackerIsWarden) {
  if (attackerIsWarden && decree && decree.id === "mercy") return -1;
  return 0;
}
