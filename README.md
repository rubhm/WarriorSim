# ClassicSim

A webapp to simulate how WoW Forever DPS Warrior performs with different gear, buffs, rotations, and talents.

Live version here:
https://guybrushgit.github.io/ForeverSim/

## Self-hosting and Contributing

[See here.](CONTRIBUTING.md)

## WarriorSim fork

This repository is migrated from the older WarriorSim to GuybrushGit/ForeverSim,
upstream revision `cede9ca888a4f1bb0606821aa5a77599b86bc607`.

Run locally with Node.js 22.18+:

```sh
npm ci
npm test
npm run lint
npm run dev
npm run build
```

The app is rooted at `/WarriorSim/` for this repository's GitHub Pages URL.
To deploy, enable GitHub Pages with GitHub Actions as its source and manually run
the Build and Deploy workflow on master. Cloud share links are optional: set
`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for your own Supabase
project and configured shared_profiles table. Simulations and local profiles
work without these variables.

### Simulation fixes and limitations

- Choose Creature Type on each target. Wyrmhide Spaulders (12082) provide 12
  general AP and 18 additional AP only against Dragonkin, including mixed
  encounters. The conditional AP contributes to target-specific weapon and
  AP-scaled ability damage; it is not shown as unconditional AP. The
  item generator now retains melee-AP-versus-creature effects when available.
- Normalized dagger speed is 1.7 seconds; other one-handed weapons remain 2.4
  and two-handed weapons 3.3. Actual auto-attack speed is unchanged.
- Gear comparisons select the exact random suffix and don't combine a
  two-handed weapon with an offhand.
- Simulation completion waits for every active worker, preserves iteration
  remainders, and ignores stale worker messages.
- PPM conversion uses a fractional probability instead of rounding it down.
  When an item has no measured or supplied rate, its existing 1 PPM
  assumption is now labeled. This is not a measurement of the live server.
- Unverified proc rates (including Thrash Blade, Lord General's Sword, and
  Lifeforce Dirk) and other unsupported item effects still need combat-log
  validation. Do not treat all gear rankings as server-verified.

Regression tests exercise the engine and worker coordination.
