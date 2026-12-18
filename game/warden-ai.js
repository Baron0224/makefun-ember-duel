// warden-ai.js — the three Wardens' shared brain: scores every playable card,
// plays the best line it can afford, leans into its own suit, turns ruthless
// in its enraged second phase, and telegraphs its intent so the player can
// read the coming move and counter it before ending their turn.

import { cardDefById } from "./cards.js";
import { canPlayCard, effectiveCost } from "./engine.js";

// How much the Warden values a card right now. Damage is king, lethal is
// priceless, healing matters when hurt, shield matters when the player is
// Kindled or loaded. Its own suit gets a small loyalty bonus, Momentum
// chains are priced in, and an enraged Warden values damage above all.
export function scoreCardForWarden(state, def, wardenSuit) {
  const ai = state.ai;
  const foe = state.player;
  const e = def.effect;
  let score = 0;
  let dmg = e.damage || 0;
  if (def.suit === "ember" && foe.kindled) dmg += 2;
  if (e.bonusIfKindled && foe.kindled) dmg += e.bonusIfKindled;
  if (e.bonusIfShielded && ai.shield > 0) dmg += e.bonusIfShielded;
  if (e.novaShield) dmg = Math.max(3, ai.shield);
  if (ai.lastSuit === def.suit) dmg += Math.min(3, ai.momentum + 1); // chain value
  if (state.wardenPhase === 2 && dmg > 0) dmg += 1;
  const effective = e.pierce ? dmg : Math.max(0, dmg - foe.shield) + Math.min(dmg, foe.shield) * 0.4;
  score += effective * 2;
  if (dmg >= foe.life + (e.pierce ? 0 : foe.shield) && dmg > 0) score += 100; // lethal: take it
  score += (e.burn || 0) * 2.2; // burn pays out over several turns, past shield
  if (e.kindle) score += foe.kindled ? 0.5 : 3.5;
  score += (e.shield || 0) * (ai.life <= 8 ? 1.1 : 0.7);
  score += (e.thorns || 0) * 1.3;
  score += Math.min(e.heal || 0, ai.maxLife - ai.life) * (ai.life <= 10 ? 1.6 : 0.5);
  if (e.cleanse && ai.burn >= 2) score += 4;
  score += (e.draw || 0) * 1.4;
  score += (e.energy || 0) * 1.2;
  score += (e.discount || 0) * 1.1;
  if (wardenSuit && def.suit === wardenSuit) score += 0.6; // suit loyalty
  if (state.wardenPhase === 2) score += dmg * 0.8; // enraged: finish it
  score -= effectiveCost(ai, def) * 0.35; // mild thrift: prefer efficient lines
  return score;
}

// The Warden's next move, announced to the player before their turn ends.
// Reading this intent is the counter-play: shield up against an attack, heal
// through burn, or race damage before a heal lands. In phase 2 the label
// says ENRAGED so the +1 damage is never a surprise.
export function readWardenIntent(state, wardenSuit) {
  const ai = state.ai;
  const enraged = state.wardenPhase === 2;
  // Forecast with next turn's energy (refilled, and grown by 1): the intent
  // is what the Warden will do on its coming turn, not what its leftover
  // energy from last turn could still buy.
  const forecastEnergy = ai.turnsTaken >= 1 ? Math.min(6, ai.maxEnergy + 1) : ai.maxEnergy;
  const playable = ai.hand
    .map((id, i) => ({ def: cardDefById(id), i }))
    .filter(({ def }) => effectiveCost(ai, def) <= forecastEnergy)
    .sort((a, b) => scoreCardForWarden(state, b.def, wardenSuit) - scoreCardForWarden(state, a.def, wardenSuit));
  if (playable.length === 0) return { kind: "wait", icon: "…", label: "Gathering strength", hint: "The Warden has nothing to play. Press your advantage!" };
  const top = playable[0].def;
  const e = top.effect;
  const rage = enraged ? "ENRAGED — " : "";
  if (e.damage || e.novaShield) {
    const lethal = (e.damage || 0) + (enraged ? 1 : 0) >= state.player.life + (e.pierce ? 0 : state.player.shield);
    return { kind: "attack", icon: "⚔", label: lethal ? `${rage}Lethal strike!` : `${rage}Attacking`, hint: lethal ? "Shield or heal now — that hit ends the duel." : "Raise Shield or heal to blunt the blow." };
  }
  if (e.burn || e.kindle) return { kind: "burn", icon: "🔥", label: `${rage}Kindling flame`, hint: "Burn is coming and it scorches past Shield. Save a cleanse or race the Warden down." };
  if (e.heal && state.ai.life <= 12) return { kind: "heal", icon: "✚", label: `${rage}Mending`, hint: "The Warden will heal. Burst damage now beats healing later." };
  if (e.shield || e.thorns) return { kind: "defend", icon: "🛡", label: `${rage}Raising shield`, hint: "Shield is coming — Burn scorches past it, and a Nova turns it back." };
  return { kind: "draw", icon: "◆", label: `${rage}Drawing deep`, hint: "The Warden is digging for answers. Hit hard while you can." };
}

// Picks the single best card for the Warden to play next, or -1 to pass.
// Called repeatedly by the UI so the Warden's turn animates card by card.
export function chooseWardenPlay(state, wardenSuit) {
  const ai = state.ai;
  let bestIndex = -1;
  let bestScore = 0.4; // pass rather than waste a card for almost nothing
  ai.hand.forEach((id, i) => {
    if (!canPlayCard(ai, i)) return;
    const s = scoreCardForWarden(state, cardDefById(id), wardenSuit);
    if (s > bestScore) { bestScore = s; bestIndex = i; }
  });
  return bestIndex;
}
