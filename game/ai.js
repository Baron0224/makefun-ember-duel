// ai.js — the Ember Warden opponent: scores every playable card, plays the best
// line it can afford, and telegraphs its intent so the player can read and counter it.

import { cardDefById } from "./cards.js";
import { canPlayCard, effectiveCost } from "./engine.js";

// How much the Warden values a card right now. Damage is king, lethal is priceless,
// healing matters when hurt, shield matters when the player is Kindled or loaded.
export function scoreCardForAi(state, def) {
  const ai = state.ai;
  const foe = state.player;
  const e = def.effect;
  let score = 0;
  let dmg = e.damage || 0;
  if (def.suit === "ember" && foe.kindled) dmg += 2;
  if (e.bonusIfKindled && foe.kindled) dmg += e.bonusIfKindled;
  if (e.bonusIfShielded && ai.shield > 0) dmg += e.bonusIfShielded;
  if (e.novaShield) dmg = Math.max(3, ai.shield);
  score += dmg * 2;
  if (dmg >= foe.life + foe.shield && dmg > 0) score += 100; // lethal: take it
  score += (e.burn || 0) * 2.2; // burn pays out over several turns
  if (e.kindle) score += foe.kindled ? 0.5 : 3.5;
  score += (e.shield || 0) * (ai.life <= 8 ? 1.1 : 0.7);
  score += Math.min(e.heal || 0, 20 - ai.life) * (ai.life <= 10 ? 1.6 : 0.5);
  if (e.cleanse && ai.burn >= 2) score += 4;
  score += (e.draw || 0) * 1.4;
  score += (e.energy || 0) * 1.2;
  score += (e.discount || 0) * 1.1;
  score -= effectiveCost(ai, def) * 0.35; // mild thrift: prefer efficient lines
  return score;
}

// The Warden's next move, announced to the player before their turn ends.
// Reading this intent is the counter-play: shield up against an attack, heal
// through burn, or race damage before a heal lands.
export function readAiIntent(state) {
  const ai = state.ai;
  // Forecast with next turn's energy (refilled, and grown by 1): the intent
  // is what the Warden will do on its coming turn, not what its leftover
  // energy from last turn could still buy.
  const forecastEnergy = ai.turnsTaken >= 1 ? Math.min(6, ai.maxEnergy + 1) : ai.maxEnergy;
  const playable = ai.hand
    .map((id, i) => ({ def: cardDefById(id), i }))
    .filter(({ def }) => effectiveCost(ai, def) <= forecastEnergy)
    .sort((a, b) => scoreCardForAi(state, b.def) - scoreCardForAi(state, a.def));
  if (playable.length === 0) return { kind: "wait", icon: "…", label: "Gathering strength", hint: "The Warden has nothing to play. Press your advantage!" };
  const top = playable[0].def;
  const e = top.effect;
  if (e.damage || e.novaShield) {
    const lethal = (e.damage || 0) >= state.player.life + state.player.shield;
    return { kind: "attack", icon: "⚔", label: lethal ? "Lethal strike!" : "Attacking", hint: lethal ? "Shield or heal now — that hit ends the duel." : "Raise Shield or heal to blunt the blow." };
  }
  if (e.burn || e.kindle) return { kind: "burn", icon: "🔥", label: "Kindling flame", hint: "Burn is coming. Save a cleanse or race the Warden down." };
  if (e.heal && state.ai.life <= 12) return { kind: "heal", icon: "✚", label: "Mending", hint: "The Warden will heal. Burst damage now beats healing later." };
  if (e.shield) return { kind: "defend", icon: "🛡", label: "Raising shield", hint: "Shield is coming — Burn ignores the race, Nova turns it back." };
  return { kind: "draw", icon: "◆", label: "Drawing deep", hint: "The Warden is digging for answers. Hit hard while you can." };
}

// Picks the single best card for the Warden to play next, or -1 to pass.
// Called repeatedly by the UI so the Warden's turn animates card by card.
export function chooseAiPlay(state) {
  const ai = state.ai;
  let bestIndex = -1;
  let bestScore = 0.4; // pass rather than waste a card for almost nothing
  ai.hand.forEach((id, i) => {
    if (!canPlayCard(ai, i)) return;
    const s = scoreCardForAi(state, cardDefById(id));
    if (s > bestScore) { bestScore = s; bestIndex = i; }
  });
  return bestIndex;
}
