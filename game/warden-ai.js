// warden-ai.js — the three Wardens' shared brain: scores every playable card,
// plays the best line it can afford, leans into its own suit, turns ruthless
// in its enraged second phase, prices the Court's Decree into its lines, and
// telegraphs its intent with exact numbers — the card, the damage, what
// your Shield will soak — so the player can read the coming move and
// counter it before ending their turn. Seeing the next move and answering
// it is the game.

import { cardDefById } from "./cards.js";
import { canPlayCard, effectiveCost } from "./engine.js";
import { shieldThatSoaks, decreeDamageAdjust } from "./decrees.js";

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
  if (dmg > 0) dmg = Math.max(1, dmg + decreeDamageAdjust(state.activeDecree, true));
  const soaks = e.pierce ? 0 : shieldThatSoaks(state.activeDecree, foe.shield, true);
  const effective = e.pierce ? dmg : Math.max(0, dmg - soaks) + Math.min(dmg, soaks) * 0.4;
  score += effective * 2;
  if (dmg >= foe.life + (e.pierce ? 0 : soaks) && dmg > 0) score += 100; // lethal: take it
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

// The damage a card will actually deal if the Warden plays it next turn:
// base, the Kindle mark, shield bonuses, a same-suit Momentum chain, the
// enrage +1, and the coming Decree — the same arithmetic the engine will
// run, so the announced number is the number that lands.
export function forecastWardenDamage(state, def) {
  const ai = state.ai;
  const foe = state.player;
  const e = def.effect;
  let dmg = e.novaShield ? Math.max(3, ai.shield) : e.damage || 0;
  if (dmg <= 0) return 0;
  if (def.suit === "ember" && foe.kindled) dmg += 2;
  if (e.bonusIfKindled && foe.kindled) dmg += e.bonusIfKindled;
  if (e.bonusIfShielded && ai.shield > 0) dmg += e.bonusIfShielded;
  if (ai.lastSuit === def.suit) dmg += Math.min(3, ai.momentum + 1);
  if (state.wardenPhase === 2) dmg += 1;
  dmg = Math.max(1, dmg + decreeDamageAdjust(state.nextDecree, true));
  return dmg;
}

// The Warden's next move, announced to the player before their turn ends,
// with exact numbers: the card it will lead with, the damage that lands,
// and what the player's current Shield will soak. Reading this intent is
// the counter-play — Guard or heal to cover the named hit, cleanse before
// Burn, burst before a heal — and the face-up Decree beside it names the
// twist. In phase 2 the label says ENRAGED so the +1 is never a surprise.
export function readWardenIntent(state, wardenSuit) {
  const ai = state.ai;
  const player = state.player;
  const enraged = state.wardenPhase === 2;
  const decree = state.nextDecree;
  // Forecast with next turn's energy (refilled, grown by 1, plus Swift
  // Court's +1): the intent is what the Warden will do on its coming
  // turn, not what its leftover energy from last turn could still buy.
  let forecastEnergy = ai.turnsTaken >= 1 ? Math.min(ai.energyCap, ai.maxEnergy + 1) : ai.maxEnergy;
  if (decree && decree.id === "swift") forecastEnergy += 1;
  const playable = ai.hand
    .map((id, i) => ({ def: cardDefById(id), i }))
    .filter(({ def }) => effectiveCost(ai, def) <= forecastEnergy)
    .sort((a, b) => scoreCardForWarden(state, b.def, wardenSuit) - scoreCardForWarden(state, a.def, wardenSuit));
  if (playable.length === 0) {
    return { kind: "wait", icon: "…", label: "Gathering strength", detail: "No playable card next turn.", hint: "Press your advantage — this turn is free." };
  }
  const top = playable[0].def;
  const e = top.effect;
  const rage = enraged ? "ENRAGED · " : "";
  if (e.damage || e.novaShield) {
    const dmg = forecastWardenDamage(state, top);
    const soaks = e.pierce ? 0 : shieldThatSoaks(decree, player.shield, true);
    const through = Math.max(0, dmg - soaks);
    const lethal = through >= player.life;
    const shieldLine = e.pierce
      ? `${top.name} pierces Shield`
      : player.shield > 0
        ? `your Shield ${player.shield} soaks ${Math.min(soaks, dmg)}${decree && decree.id === "shatter" ? " (Shatter cracks 2)" : ""}`
        : "you have no Shield up";
    return {
      kind: "attack",
      icon: "⚔",
      label: lethal ? `${rage}LETHAL — will attack for ${dmg}` : `${rage}Will attack for ${dmg}`,
      detail: `${top.name}: ${shieldLine} → you take ${through}.`,
      hint: lethal ? "Guard, heal, or kill the Warden this turn — that hit ends the duel." : `Cover ${through} with Shield or healing, or race the Warden down.`,
    };
  }
  if (e.burn || e.kindle) {
    const burn = e.burn || 0;
    return {
      kind: "burn",
      icon: "🔥",
      label: `${rage}Will kindle Burn${burn ? ` ${burn}` : ""}`,
      detail: `${top.name} is coming. Burn scorches past Shield every turn.${decree && decree.id === "kindle-tax" ? " Kindle Tax adds +1." : ""}`,
      hint: "Cleanse with a Star card, or race the Warden down before Burn stacks.",
    };
  }
  if (e.heal && state.ai.life <= 12) {
    return {
      kind: "heal",
      icon: "✚",
      label: `${rage}Will heal ${e.heal}`,
      detail: `${top.name} mends the Warden.${decree && decree.id === "tithe" ? " Tithe adds +2 more." : ""}`,
      hint: "Burst damage now beats healing later.",
    };
  }
  if (e.shield || e.thorns) {
    return {
      kind: "defend",
      icon: "🛡",
      label: `${rage}Will gain Shield ${e.shield || 0}`,
      detail: `${top.name} walls up${e.thorns ? ` with Thorns ${e.thorns}` : ""}.`,
      hint: "Burn scorches past Shield; a Thorn Nova spends your Shield back as damage.",
    };
  }
  return {
    kind: "draw",
    icon: "◆",
    label: `${rage}Will draw deep`,
    detail: `${top.name} digs for answers.`,
    hint: "Hit hard while the Warden is digging.",
  };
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
