// cards.js — the Ember Duel card set: four suits told apart by colour AND shape,
// and the 24 original cards (6 per suit) with their costs and effects.

export const SUITS = {
  ember: { id: "ember", name: "Ember", shape: "◆", color: "#ff7a2f", dark: "#8a3405", blurb: "Burns over time; hits harder on a Kindled foe." },
  tide: { id: "tide", name: "Tide", shape: "●", color: "#38b6ff", dark: "#07557f", blurb: "Draws cards and bends energy; chains make the next card cheaper." },
  thorn: { id: "thorn", name: "Thorn", shape: "▲", color: "#57d977", dark: "#145c26", blurb: "Builds shield, then spends that shield as damage." },
  star: { id: "star", name: "Star", shape: "★", color: "#ffd84d", dark: "#8a6408", blurb: "Heals and sets tempo; cleanses Burn." },
};

// effect fields the engine understands: damage, burn, kindle, shield, novaShield,
// draw, energy, heal, discount, cleanse, bonusIfKindled, bonusIfShielded.
export const CARD_DEFS = [
  // ---- Ember ◆ : burn-over-time and the Kindle mark ----
  { id: "kindle-spark", suit: "ember", name: "Kindle Spark", cost: 1, art: "✦", text: "Deal 2. Mark foe Kindled: your Ember cards deal +2 to them.", effect: { damage: 2, kindle: true } },
  { id: "ember-bolt", suit: "ember", name: "Ember Bolt", cost: 2, art: "➶", text: "Deal 4. Apply Burn 1 (Burn deals its stacks each turn, then fades).", effect: { damage: 4, burn: 1 } },
  { id: "smolder", suit: "ember", name: "Smolder", cost: 1, art: "♨", text: "Apply Burn 3. Cheap now, painful for turns.", effect: { burn: 3 } },
  { id: "pyre-lance", suit: "ember", name: "Pyre Lance", cost: 3, art: "⚔", text: "Deal 4. If foe is Kindled, deal 7 instead and consume the mark.", effect: { damage: 4, bonusIfKindled: 3, consumeKindle: true } },
  { id: "cinder-wave", suit: "ember", name: "Cinder Wave", cost: 3, art: "≋", text: "Deal 5. Apply Burn 2.", effect: { damage: 5, burn: 2 } },
  { id: "inferno-heart", suit: "ember", name: "Inferno Heart", cost: 4, art: "♥", text: "Deal 6. Apply Burn 3. If foe is Kindled, deal +3.", effect: { damage: 6, burn: 3, bonusIfKindled: 3 } },

  // ---- Tide ● : draw, energy and discount chains ----
  { id: "ripple", suit: "tide", name: "Ripple", cost: 1, art: "◌", text: "Draw 2 cards. Small ripples, big hands.", effect: { draw: 2 } },
  { id: "surge", suit: "tide", name: "Surge", cost: 1, art: "↯", text: "Gain 2 energy this turn. Draw 1.", effect: { energy: 2, draw: 1 } },
  { id: "undertow", suit: "tide", name: "Undertow", cost: 2, art: "↺", text: "Deal 3. Your next card this turn costs 1 less.", effect: { damage: 3, discount: 1 } },
  { id: "deep-current", suit: "tide", name: "Deep Current", cost: 2, art: "≋", text: "Draw 2. Your next card this turn costs 2 less.", effect: { draw: 2, discount: 2 } },
  { id: "tidal-crash", suit: "tide", name: "Tidal Crash", cost: 3, art: "🌊", text: "Deal 5. Draw 1. The wave always brings something back.", effect: { damage: 5, draw: 1 } },
  { id: "moonpool", suit: "tide", name: "Moonpool", cost: 3, art: "☾", text: "Heal 4. Draw 2.", effect: { heal: 4, draw: 2 } },

  // ---- Thorn ▲ : shield that can be spent as damage ----
  { id: "bramble", suit: "thorn", name: "Bramble", cost: 1, art: "✿", text: "Gain 4 Shield. Shield soaks damage before life does.", effect: { shield: 4 } },
  { id: "thorn-jab", suit: "thorn", name: "Thorn Jab", cost: 1, art: "➹", text: "Deal 2. Gain 2 Shield.", effect: { damage: 2, shield: 2 } },
  { id: "barkskin", suit: "thorn", name: "Barkskin", cost: 2, art: "♣", text: "Gain 7 Shield.", effect: { shield: 7 } },
  { id: "vine-lash", suit: "thorn", name: "Vine Lash", cost: 2, art: "∿", text: "Deal 4. If you have Shield, deal +2.", effect: { damage: 4, bonusIfShielded: 2 } },
  { id: "thorn-nova", suit: "thorn", name: "Thorn Nova", cost: 3, art: "✳", text: "Deal damage equal to your Shield (at least 3), then lose half your Shield.", effect: { novaShield: true } },
  { id: "elder-grove", suit: "thorn", name: "Elder Grove", cost: 4, art: "♠", text: "Gain 8 Shield. Heal 3.", effect: { shield: 8, heal: 3 } },

  // ---- Star ★ : heal and tempo ----
  { id: "starlight", suit: "star", name: "Starlight", cost: 1, art: "✧", text: "Heal 4.", effect: { heal: 4 } },
  { id: "guiding-star", suit: "star", name: "Guiding Star", cost: 2, art: "☆", text: "Heal 3. Draw 1. Gain 1 energy this turn.", effect: { heal: 3, draw: 1, energy: 1 } },
  { id: "comet", suit: "star", name: "Comet", cost: 2, art: "☄", text: "Deal 4. Heal 2.", effect: { damage: 4, heal: 2 } },
  { id: "nova-bloom", suit: "star", name: "Nova Bloom", cost: 3, art: "❀", text: "Deal 3. Heal 5.", effect: { damage: 3, heal: 5 } },
  { id: "dawn-chorus", suit: "star", name: "Dawn Chorus", cost: 3, art: "☀", text: "Heal 6. Cleanse your Burn. Draw 1.", effect: { heal: 6, cleanse: true, draw: 1 } },
  { id: "starfall", suit: "star", name: "Starfall", cost: 4, art: "★", text: "Deal 8. The sky, delivered.", effect: { damage: 8 } },
];

export function cardDefById(id) {
  return CARD_DEFS.find((c) => c.id === id);
}

// A fresh 24-card deck: one of each card, shuffled with the supplied rng.
export function buildShuffledDeck(rng) {
  const deck = CARD_DEFS.map((c) => c.id);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
