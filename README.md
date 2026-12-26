# Rage Room

Walk into a living room, an office or an antiques gallery and take it apart. Everything has weight, breaks where you hit it and stays where it lands.

**[Play it](https://sideops-waleed.github.io/rage-room/)** in the browser, on a computer or a phone held sideways. Type a name and swing.

![A sledgehammer in the antiques gallery](docs/antiques.jpg)

- **Ranked Sprint:** three rooms, 60 seconds each, one worldwide board.
- **Daily Demolition:** three twists that change every day and are the same for everyone.
- **Free Rage:** no clock. Lifetime damage unlocks a giant mallet, a bowling cannon and low gravity.

You see your own best and your worldwide rank, and never anybody else's name or score.

## Controls

| | Computer | Phone |
|---|---|---|
| Move, look | WASD, mouse | left thumb, right thumb |
| Swing | hold the left button, flick, let go | hold Swing, flick, let go |
| Open, pick up, throw | E or right button | Grab |
| Run, jump, crouch | Shift, Space, C | push further, Jump, Crouch |
| Kick, change tool | F, 1 to 6 | Kick, Tool |
| Rage (slow motion, double pay) | R | Rage |

## How it works

- `tools/fracture.ts` cuts every model into pieces before publishing. `src/destruction.ts` holds them together with bonds, and a hit breaks the bonds its energy reaches.
- Glass, mirrors and plaster (`src/panes.ts`) crack live from the point of impact.
- [Rapier](https://rapier.rs) runs the physics at a fixed step, and tools are swept through the air so fast swings don't pass through things.
- `src/scoring.ts` has no drawing or sound in it. The page scores a run with it, and the scoreboard (`worker/board.ts`) replays the same list of breaks to check the total.
- The scoreboard is a Cloudflare Worker with a D1 database. It stops casual cheating, not a determined programmer.

## Run it

Needs Node 26.

```bash
npm ci
npm run worker:schema   # once: creates the local scoreboard
npm run worker:dev      # models, music and scoreboard on port 8787
npm run dev             # the game on http://localhost:5173
```

`npm test` checks the cutting, the scoring, the music and the scoreboard.

To put up your own copy, create a D1 database, set its id in `worker/wrangler.toml`, set your page's address in `PAGES` in `worker/board.ts` and the worker's address in `.env.production`. Then load the tables with `npm run worker:schema -- --remote` and deploy with `npx wrangler deploy --config worker/wrangler.toml`. Pushing to `main` publishes the page.

The models are already built in `worker/assets`. To rebuild them, run `npm run assets:fetch` and `npm run assets:build`.

## Licence

The code is [MIT](LICENSE). Models, textures and sound are listed in [CREDITS.md](CREDITS.md).
