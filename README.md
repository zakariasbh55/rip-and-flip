# Rip & Flip (v4.1)

Rip & Flip is a baseball card hobby simulator featuring **202 real MLB stars, 2026 rookies, Bowman Chrome prospects, and Hall of Famers**, **9 sealed pack tiers ($5–$300)**, numbered parallels, authentic Game-Used Memorabilia relics, the once-per-game **1/1 Shohei Ohtani Logoman Auto**, PSA grading, daily trades, three shops—including Raw Deal Card Shack—and 10 escalating Milestones.

## What's New in v4

- **Fixed Card Border Layout Bug:** Replaced `padding: 2.8cqw` (which resolved against the viewport width on the container element itself, creating thick empty borders on desktop) with a crisp `3px` rim so player photos fill the card frame cleanly across desktop and mobile. Also tightened team monogram / name clearance and introduced the cyan `1ST` prospect shield.
- **9 Pack Tiers ($5 to $300):** Kept the exact names and descriptions for `$15` (*2026 Heritage Blaster Pack*), `$40` (*2026 Topps Chrome Hobby Pack*), `$110` (*2026 Chrome Jumbo Pack*), and `$300` (*Cooperstown & Vault Hit Box*), and added five authentic new tiers:
  - `$5` — **2026 Opening Day Value Pack** (3 cards)
  - `$10` — **2026 Stadium Club Pack** (4 cards)
  - `$25` — **2026 Bowman Chrome Pack** (5 cards, prospect-heavy)
  - `$75` — **2026 Bowman's Best Pack** (5 cards)
  - `$200` — **2026 Cosmic & Pristine Mini Box** (3 cards, no filler commons)
- **202-Player Expanded Roster:** Preserved all 138 v3.1 players (IDs `1–138`), enriched 7 existing legends/stars with Museum Collection and Bowman Chrome card numbers, and added **64 new players** from `topps_2026_players_expanded.json` (17 stars/veterans, 14 Bowman Chrome Prospects with a new `1ST` badge/filter/bounty/*Bowman Ben* trader, and 33 HOF/Legends). Added `OAK` (*Oakland Athletics*) palette.
- **Slightly Easier (Still Challenging) Odds & Economy:**
  - Base common rate dropped `73.5%` → `66.5%` on Chrome (boosting Refractors, color, Autos, Red `/5`, and Superfractor `1/1`s).
  - Relic drop rates roughly doubled across sealed tiers (with `22%` on the `$300` Vault Hit Box at Rank 9) and slightly richer rare-swatch mix.
  - `1/1` Shohei Ohtani Logoman Auto odds brought down to ~1 in 125,000 (`$5`) up to ~1 in 2,222 (`$300` Vault Hit Box), still strictly capped at **one copy per save**.
  - Starting cash `$175`, PSA grading `$30` (`$18` at Rank 6) with kinder grade odds (`25%` PSA 10 @ `2.6x`), Raw Deal `62%/70%`, Museum Vault `83%/86%/90%`, Card Show `$20` entry & `72%–86%` singles, and NPC trade ask `103%–110%` (`96%` when want matched).

- **Simplified New Game Reset (v4.1):** Removed the summary panel, checkboxes, and typed `RESET` gate—clicking **New Game** now opens a single confirmation modal with **Cancel** and **Start New Game** buttons (keeping cached player portraits intact).

## Push Update to GitHub

```bash
unzip -o ~/Downloads/rip-and-flip-v4.1.zip -d ~/Documents/rip-and-flip
cd ~/Documents/rip-and-flip
git add index.html style.css players.js app.js README.md assets/
git commit -m "Rip & Flip v4.1: simplify New Game reset confirmation modal"
git push
```
