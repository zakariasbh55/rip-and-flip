# Rip & Flip (v4.3)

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

- **Persistent Registry (v4.2):** Once a player is pulled from a pack, bought as a single, or received in a trade, they stay permanently checked off in your Registry and count toward Milestones even after you sell or trade the card away. Added a **Collected** vs. **In Binder** filter split in the Registry (with a `Sold / Traded — still counted` indicator for past pulls). Existing saves migrate everything currently in your binder (and any revealed cards in an open pack) automatically.

- **Daily Cash Allowance, $15 Grading & Monthly Mega Card Show (v4.3):**
  - **+$5 Daily Cash Fixed:** Every **Next Day (+$5) →** click now adds `$5` directly to your cash (with a floating `+$5` indicator over Cash, toast notice, and lifetime `Daily cash` tracking in Registry stats).
  - **$15 Grading:** Standard PSA grading lowered to **`$15`** (`$10` at Rank 6 *Grading Shark*), with a **`$10` / 1-day** (`$8` at Rank 6+) On-Site Express Grading special during Monthly Shows.
  - **Once-a-Month Card Show "In Town" (Days 28–30 of every 30-day month):** Free admission with live header calendar (`M# • D#/30`), countdown banner, and pulsing `SHOW!` pill on Shops:
    - **20% Off All 9 Sealed Packs & Boxes** (`$4`–`$240`) with **`2×` numbered parallel odds**, `1.35×` Autos, and `1.5×` Game-Used Relic & `1/1` Ohtani odds (*Show Hot Packs*).
    - **Raw & Ungraded Buyer Tables:** Sells *all* raw commons (even under `$20`) at **82% comp**, raw parallels/Autos/Relics at **92%**, slabs at **90%**, plus **two stacked 120%–135% bounties** and a one-click **Sell Raw Commons** bulk button.
    - **Show Attractions:** **Free Door Prize Raffle** (1×/month), **Mystery Grab Bag** (`$20`, 3×/show, guaranteed Refractor+/Relic/Slab), **Pack War Booth** (`$15`, 1×/show day, head-to-head card rip—winner keeps both cards!), and **8 expanded dealer showcase singles** (`66%–80%` comp).
    - Local pop-up shows still open every 3rd day between monthly mega shows.

## Push Update to GitHub

```bash
unzip -o ~/Downloads/rip-and-flip-v4.3.zip -d ~/Documents/rip-and-flip
cd ~/Documents/rip-and-flip
git add index.html style.css players.js app.js README.md assets/
git commit -m "Rip & Flip v4.3: +$5 daily cash, $15 grading, monthly Mega Card Show"
git push
```
