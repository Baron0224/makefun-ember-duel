# makefun-ember-duel

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/Baron0224/makefun-ember-duel/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/Baron0224/makefun-ember-duel/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

Kindled Court — an original card campaign built on one hook: **the Warden's next move is telegraphed before you end your turn — then you counter it.** The intent banner forecasts the coming play (attack, kindling burn, mending, shield, or draw), flags a lethal strike and the ENRAGED +1 before they land, and prints the counter beside it, so every hand is a read-and-answer decision: Guard the coming hit, heal through the Burn, spend Shield as a Nova, or chain same-suit cards into Momentum (damage grows with each pip; peaking draws a card).

Climb four Wardens in a row — Candle (19), Tide (22), Thorn (25), and the Ash Regent (28), who heals through plain burst and must be out-burned. Every Warden ENRAGES at half life. After each duel won you draft twice: one card of three into your growing deck, then one of nine permanent relics (a Burn that bites harder, a sixth opening card, a once-per-duel refusal to die…) — no two climbs carry the same shelf, and the draft offers lean toward the suit that answers the next Warden.

32 cards across four suits told apart by colour and shape: Ember ◆ burns past Shield and punishes a Kindled foe, Tide ● draws and discounts the next card, Thorn ▲ builds Shield and Thorns and spends Shield as damage, Star ★ heals, pierces Shield and cleanses. Energy grows from 3 to 6; your max life grows +2 per duel won. Lose once and the run ends with your score.

Pure HTML/CSS/JS with synthesized WebAudio sound, no libraries, no network — open it and play with mouse or keyboard (1–5 select, Enter plays, E ends turn, 1–3 drafts).

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# then serve game/ with any static server and open it in a desktop browser, e.g.:
python3 -m http.server 8080 --directory game
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
