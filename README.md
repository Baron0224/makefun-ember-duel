# makefun-ember-duel

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/Baron0224/makefun-ember-duel/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/Baron0224/makefun-ember-duel/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

Verdict Court — an original card campaign for the browser built on one hook: you always see the Warden's next move, in exact numbers, before you end your turn. The intent banner names the coming card, its damage, and what your Shield will soak; a face-up Decree (Shatter, Swift Court, Kindle Tax, Tithe, Mercy) announces each turn's twist with its answer printed beside it. Outlast three Wardens in a row (Candle, Tide and Thorn, 19/22/25 life; your own max life grows +2 per duel won), drafting one card of three into your growing deck after every duel won. Energy grows from 3 to 6; 30 cards across four suits told apart by colour and shape, each with bold effect numbers readable at a glance: Ember ◆ burns past Shield and punishes a Kindled foe, Tide ● draws and discounts the next card, Thorn ▲ builds Shield and Thorns and spends Shield as damage, Star ★ heals, pierces Shield and cleanses. Chain same-suit cards to build Momentum — damage grows with each pip and the third draws a card. Each Warden ENRAGES at half life, so every hand is a decision: Guard the named hit, heal through Burn, burst before the heal, or draft the suit that answers the next Warden. Lose, and the defeat screen names the exact blow that ended the run and the one answer to it. Pure HTML/CSS/JS with synthesized WebAudio sound, no libraries, no network — open it and play with mouse or keyboard (1–5 select, Enter plays, E ends turn, 1–3 drafts).

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# then serve game/ with any static server and open it in a desktop browser, e.g.:
python3 -m http.server 8080 --directory game
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
