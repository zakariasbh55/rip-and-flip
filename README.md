# Rip & Flip (v3.1)

Rip & Flip is a baseball card hobby simulator featuring 138 real MLB stars, 2026 rookies, and Hall of Famers, sealed pack ripping, numbered parallels, authentic Game-Used Memorabilia relics, the once-per-game **1/1 Shohei Ohtani Logoman Auto**, PSA grading, daily trades, three shops—including Raw Deal Card Shack—and 10 escalating Milestones.

## What's New in v3

- **3-Step Onboarding Guide:** Opens automatically on new saves (and anytime via `?` in the header), explaining the core loop, all three Bay Area shops, how to climb the 10 Milestones, and teasing the **1/1 Shohei Ohtani Logoman Auto**.
- **10 Milestones (Added #6–#10):** Scales from *Card Show Regular* (`$600` NW) through *Grading Shark* (`$200k`), *Vault Partner* (`$450k`), *Show Floor Mogul* (`$900k`), *Cooperstown Archivist* (`$1.75M`), and *Immortal Curator* (`$3M` NW, 138/138 registry, 25 PSA 10s, and a 1/1)—with live perks (cheaper/faster/larger PSA grading, 88% Museum Vault payouts, 6 Card Show singles, 14% Vault Box relic odds, and a Platinum Holographic binder theme).
- **1/1 Shohei Ohtani Logoman Auto:** Royal-flush rarity in sealed packs (1 in ~40,000 Heritage, ~16,667 Chrome Hobby, ~5,556 Chrome Jumbo, ~8,333 Vault Hit Boxes) and strictly capped at **one copy per save**. Auto-locked in your PC with a dedicated pull celebration modal. Includes the bundled horizontal **Topps Dynasty Black** card photo at `assets/ohtani-logoman-auto.jpg` (998×716), displayed in landscape framing across the intro teaser, pull celebration modal, Card Inspector, Binder, and horizontal PSA slabs.
- **High-Friction New Game / Reset:** Available from both the header (`↺ New Game`) and the Registry Danger Zone card. Displays a summary of what will be deleted (plus an extra alert for the 1/1 Ohtani, PSA 10s, and Relics) and requires both a confirmation checkbox and typing `RESET` to wipe and restart.

## Files Included

- `index.html` — App shell, tabs, onboarding modal, grail celebration modal, high-friction reset modal, and HUD.
- `style.css` — Responsive dark/light UI, 2026 vertical-rail card design, Game-Used Relic swatches, 1/1 Logoman Auto frame, and Platinum theme.
- `players.js` — 138-player database, 32 team palettes, parallels, Game-Used Relics, 1/1 Ohtani config, pack odds, shops, traders, and 10 Milestones.
- `app.js` — Core simulation (migrates v1/v2 saves), once-per-game 1/1 Ohtani guard, dynamic perk hooks, onboarding, reset friction, and 2-stage Wikipedia portrait caching.
- `assets/ohtani-logoman-auto.jpg` — Bundled 1/1 Shohei Ohtani Topps Dynasty Black Logoman Auto image (plus `assets/README.txt`).

## Push Update to GitHub

```bash
unzip -o ~/Downloads/rip-and-flip-v3.1.zip -d ~/Documents/rip-and-flip
cd ~/Documents/rip-and-flip
git add index.html style.css players.js app.js README.md assets/
git commit -m "Rip & Flip v3.1: bundle 1/1 Ohtani Logoman Auto image + landscape frame"
git push
```
