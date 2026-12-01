# KIN

A first-person xenobiology survey, built on three.js. You are dropped into the
jungle of an alien moon with a scanner and no field guide. Catalogue what lives
there, then work out how it fits together.

Everything is procedural: models, animation, sky, sound. There are no asset
files in this repository.

## Run

```bash
npm install
```

```bash
npm run dev
```

`npm run build` writes a static site to `dist/`.

## Controls

| Key | Action |
| --- | --- |
| `W A S D` | walk |
| `Shift` | run |
| `Space` | jump (gravity is 0.62 g); press again in the air and hold to fire the thruster pack |
| hold click / `E` | scan what you are aiming at |
| `Q` | emitter: a flash at the wavelength the forest glows in. Things answer it |
| `G` | grab a Drifter's tendrils when one is overhead, and ride it. `Space` lets go |
| `Tab` / `C` | survey log: field notes and the ecosystem web |
| right mouse / `Z` | zoom in to inspect |
| `F` | lamp |
| `T` (hold) | pass time quickly |
| `M` | mute |

If the browser refuses pointer lock (embedded frames), drag to look and scan
with `E`.

## How it plays

Scanning an organism records a note. Most organisms have further notes that only
unlock when you scan them **doing something** or **at a particular time**: at
night, in the eclipse, while feeding, while hunting. The survey log shows what
is still unrecorded as a hint, never as an answer.

Notes combine into hypotheses. Each confirmed hypothesis draws links in the
ecosystem web. There are seven, and a conclusion. Progress saves to
`localStorage`.

## The world (no spoilers)

The setting is meant to hold up to the kind of scrutiny a hard-SF novel gets.

- **Senn** is a tidally locked moon of the ringed gas giant **Oro**, orbiting an
  orange K-dwarf. Oro never moves in the sky. The star does, once per orbit
  (12 minutes of play), and passes behind Oro every morning: a total eclipse,
  daily, to the minute.
- Oro's phase is computed from the same geometry. It is new at the eclipse and
  full at midnight, so the nights are lit by planetshine.
- **0.62 g and 1.9 bar.** Low weight and dense air are why trees reach sixty
  metres, why balloon animals work, and why a fifty-metre walker is just
  possible.
- Foliage is near-black because it is tuned to absorb a K-dwarf's whole output.
- Everything alive shares a three-fold radial body plan. The animals have no
  front, so they never turn round; they just leave in another direction.
- Bioluminescence here has a job. Finding out what it is for is most of the game.

## Engine layout

```
src/
  engine/
    Engine.js     renderer, HDR bloom chain, update loop, event bus
    Input.js      keyboard + pointer lock with a drag-look fallback
    Tripod.js     procedural three-legged gait: planted feet + two-bone IK
    geo.js        geometry helpers (displace, paint, merge, tubes) and shader patches:
                  wind sway and procedural surface detail (bark, plates, veins, gills)
    math.js       seeded RNG, simplex noise, fbm
    Audio.js      synthesised soundscape (WebAudio, no samples): one tuning, one
                  reverb, voices placed in stereo at the things that make them
  world/
    Terrain.js    heightfield, pools, water shader
    Sky.js        orbit, eclipse, Oro + rings, lights, fog
    models.js     every model, built from code: geometry grouped by material slot
    Flora.js      placement and behaviour of everything rooted; Spire level-of-detail
    Fauna.js      Drifters, Trivets, Lurchers, Colossi and their behaviour
    Particles.js  spore plumes, pollinator swarms, drifting dust
    paths.js      Colossus circuits
  game/
    species.js    all field notes, hypotheses and the web layout (data only)
    Codex.js      survey state and unlock rules
    Scanner.js    aim-and-hold targeting
    Player.js     first-person controller
    UI.js         HUD, toasts, survey log
```

Systems are plain objects with `update(dt, t)`, registered in order in
`src/main.js`. They share one context object (`ctx`), also exposed as
`window.kin` for poking at things from the console, e.g. `kin.sky.u = 0.08`
jumps to the eclipse.

### Adding an organism

1. Build it in `Flora.js` or `Fauna.js` and push an entity onto `ctx.entities`:

   ```js
   ctx.entities.push({
     species: 'myid', position: vec3, radius: 1, range: 40,
     tags: () => (isFeeding ? ['feeding'] : []),
   });
   ```

2. Add an entry to `SPECIES` in `src/game/species.js`. A note with
   `when: 'feeding'` unlocks only while the entity reports that tag. The sky
   adds `day`, `night` or `eclipse` to every scan.
3. Optionally add an `INSIGHTS` entry listing the notes it needs and the edges
   it draws.

Any animal can use `Tripod`: move `rig.pos`, set `rig.vel`, call
`rig.update(dt)`, and it walks.

## Notes

- Rendering uses soft shadows, MSAA and bloom. Append `?lowfx` to the URL to
  turn those off on weak GPUs.
- `?u=0.5` starts at a chosen orbit phase (0 sunrise, ~0.08 eclipse, 0.5 sunset).
