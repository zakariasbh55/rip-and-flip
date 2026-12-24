(() => {
  "use strict";

  const D = window.RF_DATA;
  const SAVE_KEY = "rip_and_flip_v1";
  const IMG_CACHE_KEY = "rip_and_flip_img_cache_v1";
  const GRADE_FEE = 35;
  const GRADE_DAYS = 2;
  const SHOW_FEE = 25;

  // Lookup maps
  const PLAYER_MAP = {};
  D.PLAYERS.forEach(r => {
    PLAYER_MAP[r[0]] = {
      id: r[0], name: r[1], team: r[2], pos: r[3],
      tier: r[4], baseVal: r[5], note: r[6], slug: r[7]
    };
  });
  const PLAYERS = Object.values(PLAYER_MAP);
  const PAR_MAP = {};
  D.PARALLELS.forEach(p => { PAR_MAP[p.key] = p; });

  // Runtime state
  let state = null;
  let imgCache = loadImgCache();
  let activeTab = "shops";
  let filterTag = "all";
  let searchQuery = "";
  let sortBy = "val_desc";
  let inspectorCardId = null;
  let activePickerTradeId = null;

  // ---------- Helpers ----------
  const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
  const fmt = n => "$" + Math.round(n).toLocaleString();
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const randInt = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
  const getPlayer = pid => PLAYER_MAP[pid];
  const getPar = key => PAR_MAP[key] || PAR_MAP.base;
  const hasPerk = id => state.unlocked.includes(id);
  const isShowOpen = () => state.day % 3 === 0;
  const showUnlockedToday = () => isShowOpen() && (hasPerk(4) || state.showPaidDay === state.day);

  function loadImgCache() {
    try {
      const raw = JSON.parse(localStorage.getItem(IMG_CACHE_KEY) || "{}");
      if (raw.ts && Date.now() - raw.ts < 7 * 864e5 && raw.urls) return raw.urls;
    } catch (_) {}
    return {};
  }

  function saveImgCache() {
    try {
      localStorage.setItem(IMG_CACHE_KEY, JSON.stringify({ ts: Date.now(), urls: imgCache }));
    } catch (_) {}
  }

  function safeSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (_) {}
  }

  function safeLoad() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.cash === "number" && Array.isArray(parsed.binder)) {
          return parsed;
        }
      }
    } catch (_) {}
    return null;
  }

  function rollWeighted(list, weightKey = "odd") {
    const total = list.reduce((s, x) => s + x[weightKey], 0);
    let r = Math.random() * total;
    for (const item of list) {
      r -= item[weightKey];
      if (r <= 0) return item;
    }
    return list[0];
  }

  function initials(name) {
    const parts = name.split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] || "") + (parts[parts.length - 1]?.[0] || "")).toUpperCase();
  }

  function matchesTag(card, tag) {
    const p = getPlayer(card.pid);
    if (tag === "rc") return p.tier === "rc";
    if (tag === "hof") return p.tier === "hof";
    if (tag === "pitch") return p.pos.includes("P");
    if (tag === "graded") return Boolean(card.grade);
    return p.team === tag;
  }

  function cardSetMult(setName) {
    return (D.SETS[setName] || D.SETS["2026 Topps Chrome"]).mult;
  }

  function getTrend(pid) {
    return state.trends[pid] || { mult: 1, hist: Array(10).fill(1) };
  }

  function getCardValue(card) {
    const p = getPlayer(card.pid);
    const par = getPar(card.parallel);
    const tr = getTrend(card.pid);
    const gObj = card.grade ? D.GRADES.find(g => g.grade === card.grade) : null;
    const gMult = gObj ? gObj.mult : 1;
    return Math.max(1, Math.round(p.baseVal * cardSetMult(card.set) * tr.mult * par.mult * gMult));
  }

  function isInGrading(cardId) {
    return state.grading.some(g => g.cardId === cardId);
  }

  function getShopOffer(card, shopId = state.shop) {
    if (card.locked) return { ok: false, reason: "PC Locked", amount: 0 };
    if (isInGrading(card.id)) return { ok: false, reason: "At PSA", amount: 0 };
    const val = getCardValue(card);
    const p = getPlayer(card.pid);

    if (shopId === "rawdeal") {
      const pct = (card.parallel === "base" && !card.grade) ? 0.58 : 0.66;
      return { ok: true, amount: Math.max(1, Math.round(val * pct)), pct };
    }
    if (shopId === "vault") {
      const eligible = val >= 20 && (
        Boolean(card.grade) ||
        ["blue", "gold", "auto", "red", "super"].includes(card.parallel) ||
        p.tier === "hof"
      );
      if (!eligible) {
        return { ok: false, reason: val < 20 ? "Under $20" : "Raw Common", amount: 0 };
      }
      const pct = hasPerk(2) ? 0.84 : 0.80;
      return { ok: true, amount: Math.round(val * pct), pct };
    }
    if (shopId === "show") {
      if (!isShowOpen()) return { ok: false, reason: "Opens Day " + (state.day + (3 - (state.day % 3))), amount: 0 };
      if (!showUnlockedToday()) return { ok: false, reason: "Pay $25 Entry", amount: 0 };
      const bountyHit = state.showBounty && matchesTag(card, state.showBounty.key);
      const pct = bountyHit ? state.showBounty.pct : 0.72;
      return { ok: true, amount: Math.max(1, Math.round(val * pct)), pct, bounty: bountyHit };
    }
    return { ok: false, reason: "Closed", amount: 0 };
  }

  function getNetWorth() {
    return state.cash + state.binder.reduce((s, c) => s + getCardValue(c), 0);
  }

  function getUniquePlayerIds() {
    return new Set(state.binder.map(c => c.pid));
  }

  // ---------- Card Generation ----------
  function makeCard(pid, set, parallelKey, grade = null, acquiredPrice = 0) {
    const par = getPar(parallelKey);
    const serial = par.pop ? (par.pop === 1 ? "1/1" : `${randInt(1, par.pop)}/${par.pop}`) : "";
    return {
      id: state.nextCardId++,
      pid,
      set,
      parallel: par.key,
      serial,
      grade,
      cert: grade ? String(randInt(10000000, 99999999)) : "",
      locked: false,
      acquiredPrice,
      acquiredDay: state.day
    };
  }

  function pickPackPlayer(packId) {
    if (packId === "heritage") {
      const r = Math.random();
      if (r < 0.14) return pick(PLAYERS.filter(p => p.tier === "hof"));
      if (r < 0.26) return pick(PLAYERS.filter(p => p.tier === "rc"));
      const low = PLAYERS.filter(p => p.tier === "star" && p.baseVal <= 12);
      return r < 0.80 ? pick(low) : pick(PLAYERS.filter(p => p.tier === "star"));
    }
    if (packId === "chrome" || packId === "jumbo") {
      const r = Math.random();
      if (r < 0.30) return pick(PLAYERS.filter(p => p.tier === "rc"));
      if (r < 0.44) return pick(PLAYERS.filter(p => p.tier === "hof"));
      return pick(PLAYERS.filter(p => p.tier === "star"));
    }
    // vaultbox: heavy HOF or top star/RC
    const r = Math.random();
    if (r < 0.62) return pick(PLAYERS.filter(p => p.tier === "hof"));
    if (r < 0.82) return pick(PLAYERS.filter(p => p.tier === "rc"));
    return pick(PLAYERS.filter(p => p.tier === "star"));
  }

  function pickPackParallel(packId, player) {
    if (packId === "heritage") {
      const odds = [
        { key: "base", odd: 86.0 }, { key: "refractor", odd: 9.0 },
        { key: "prism", odd: 2.8 }, { key: "blue", odd: 1.2 },
        { key: "gold", odd: 0.55 }, { key: "auto", odd: 0.30 },
        { key: "red", odd: 0.12 }, { key: "super", odd: 0.03 }
      ];
      return rollWeighted(odds).key;
    }
    if (packId === "chrome") {
      return rollWeighted(D.PARALLELS).key;
    }
    if (packId === "jumbo") {
      const odds = [
        { key: "base", odd: 63.0 }, { key: "refractor", odd: 18.0 },
        { key: "prism", odd: 8.5 }, { key: "blue", odd: 5.0 },
        { key: "gold", odd: 2.8 }, { key: "auto", odd: 1.9 },
        { key: "red", odd: 0.65 }, { key: "super", odd: 0.15 }
      ];
      return rollWeighted(odds).key;
    }
    // vaultbox: guaranteed hit if not HOF, otherwise high numbered/auto/HOF floor
    if (player.tier === "hof") {
      const odds = [
        { key: "blue", odd: 42 }, { key: "gold", odd: 28 },
        { key: "auto", odd: 19 }, { key: "red", odd: 9 }, { key: "super", odd: 2 }
      ];
      return rollWeighted(odds).key;
    }
    const odds = [
      { key: "blue", odd: 34 }, { key: "gold", odd: 32 },
      { key: "auto", odd: 22 }, { key: "red", odd: 10 }, { key: "super", odd: 2 }
    ];
    return rollWeighted(odds).key;
  }

  // ---------- Daily Generators ----------
  function initTrends() {
    const t = {};
    PLAYERS.forEach(p => {
      const hist = [];
      let m = 1 + (Math.random() - 0.5) * 0.18;
      for (let i = 0; i < 10; i++) {
        m = Math.max(0.70, Math.min(1.45, m + (Math.random() - 0.5) * 0.08));
        hist.push(Number(m.toFixed(3)));
      }
      t[p.id] = { mult: hist[hist.length - 1], hist };
    });
    return t;
  }

  function stepTrends() {
    PLAYERS.forEach(p => {
      const tr = state.trends[p.id] || { mult: 1, hist: Array(10).fill(1) };
      const drift = (1 - tr.mult) * 0.12;
      const shock = (Math.random() - 0.5) * 0.18;
      const next = Number(Math.max(0.65, Math.min(1.65, tr.mult + drift + shock)).toFixed(3));
      tr.hist = [...tr.hist.slice(1), next];
      tr.mult = next;
      state.trends[p.id] = tr;
    });
  }

  function rollShowContent() {
    const b = pick(D.BOUNTIES);
    state.showBounty = { key: b.key, label: b.label, pct: Number((1.10 + Math.random() * 0.15).toFixed(2)) };
    const singles = [];
    for (let i = 0; i < 4; i++) {
      const pl = pick(PLAYERS);
      const setName = Math.random() < 0.25 && pl.tier === "hof" ? "Vault Relic" : "2026 Topps Chrome";
      const parOdds = setName === "Vault Relic"
        ? [{ key: "refractor", odd: 40 }, { key: "prism", odd: 30 }, { key: "blue", odd: 20 }, { key: "gold", odd: 10 }]
        : [{ key: "base", odd: 35 }, { key: "refractor", odd: 30 }, { key: "prism", odd: 20 }, { key: "blue", odd: 10 }, { key: "gold", odd: 5 }];
      const parKey = rollWeighted(parOdds).key;
      const grade = Math.random() < 0.3 ? pick([8, 9]) : null;
      const card = makeCard(pl.id, setName, parKey, grade, 0);
      const comp = getCardValue(card);
      const price = Math.max(5, Math.round(comp * (0.76 + Math.random() * 0.14)));
      singles.push({ card, price, sold: false });
    }
    state.showSingles = singles;
  }

  function rollTrades() {
    const traders = [...D.TRADERS].sort(() => Math.random() - 0.5).slice(0, 3);
    state.trades = traders.map((t, idx) => {
      const count = Math.random() < 0.35 ? 2 : 1;
      const offerCards = [];
      for (let i = 0; i < count; i++) {
        const pl = pick(PLAYERS);
        const setName = Math.random() < 0.2 ? "Vault Relic" : "2026 Topps Chrome";
        const parKey = rollWeighted([
          { key: "base", odd: 36 }, { key: "refractor", odd: 28 },
          { key: "prism", odd: 18 }, { key: "blue", odd: 10 },
          { key: "gold", odd: 5 }, { key: "auto", odd: 3 }
        ]).key;
        const grade = Math.random() < 0.25 ? pick([8, 9, 10]) : null;
        offerCards.push(makeCard(pl.id, setName, parKey, grade, 0));
      }
      const offerVal = offerCards.reduce((s, c) => s + getCardValue(c), 0);
      return {
        id: `t_${state.day}_${idx}`,
        trader: t.name,
        want: t.want,
        wantLabel: t.label,
        greed: Number((1.05 + Math.random() * 0.10).toFixed(2)),
        maxCashOut: Math.min(120, Math.round(offerVal * 0.45)),
        offerCards,
        pickedIds: [],
        cashDelta: 0, // + = player pays NPC, - = NPC pays player
        done: false
      };
    });
  }

  function freshState() {
    const s = {
      day: 1,
      cash: 150,
      shop: "rawdeal",
      showPaidDay: 0,
      theme: "dark",
      nextCardId: 1,
      binder: [],
      grading: [],
      gradeLog: [],
      pendingPack: null,
      trends: initTrends(),
      showBounty: null,
      showSingles: [],
      trades: [],
      unlocked: [],
      stats: { packs: 0, sold: 0, trades: 0, bestPull: 0 }
    };
    state = s;
    rollShowContent();
    rollTrades();
    safeSave();
  }

  // ---------- Milestones ----------
  function getMilestoneChecks() {
    const nw = getNetWorth();
    const uniq = getUniquePlayerIds().size;
    const psa10 = state.binder.filter(c => c.grade === 10).length;
    const maxVal = state.binder.reduce((m, c) => Math.max(m, getCardValue(c)), 0);
    const gradedHof = state.binder.filter(c => c.grade && getPlayer(c.pid).tier === "hof").length;
    const redOrSuper = state.binder.some(c => c.parallel === "red" || c.parallel === "super");
    return [
      { id: 1, ok: nw >= 600 && uniq >= 12, pct: Math.min(100, Math.round((Math.min(nw / 600, 1) + Math.min(uniq / 12, 1)) * 50)), prog: `${fmt(nw)} / $600 NW • ${uniq}/12 players` },
      { id: 2, ok: nw >= 2500 && psa10 >= 1, pct: Math.min(100, Math.round((Math.min(nw / 2500, 1) + Math.min(psa10 / 1, 1)) * 50)), prog: `${fmt(nw)} / $2,500 NW • ${psa10}/1 PSA 10` },
      { id: 3, ok: nw >= 12000 && maxVal >= 1000, pct: Math.min(100, Math.round((Math.min(nw / 12000, 1) + Math.min(maxVal / 1000, 1)) * 50)), prog: `${fmt(nw)} / $12,000 NW • Top card ${fmt(maxVal)} / $1,000` },
      { id: 4, ok: nw >= 40000 && uniq >= 35 && gradedHof >= 3, pct: Math.min(100, Math.round(((Math.min(nw / 40000, 1) + Math.min(uniq / 35, 1) + Math.min(gradedHof / 3, 1)) / 3) * 100)), prog: `${fmt(nw)} / $40k • ${uniq}/35 players • ${gradedHof}/3 Graded HOF` },
      { id: 5, ok: nw >= 100000 && uniq >= 50 && redOrSuper, pct: Math.min(100, Math.round(((Math.min(nw / 100000, 1) + Math.min(uniq / 50, 1) + (redOrSuper ? 1 : 0)) / 3) * 100)), prog: `${fmt(nw)} / $100k • ${uniq}/50 players • Red/Super: ${redOrSuper ? "Yes" : "No"}` }
    ];
  }

  function checkMilestones() {
    let gained = false;
    getMilestoneChecks().forEach(chk => {
      if (chk.ok && !state.unlocked.includes(chk.id)) {
        state.unlocked.push(chk.id);
        const m = D.MILESTONES.find(x => x.id === chk.id);
        toast(`Milestone Unlocked: ${m.title}! (${m.perk})`, "good");
        fireConfetti(70);
        gained = true;
      }
    });
    if (gained) safeSave();
  }

  function currentRankTitle() {
    if (hasPerk(5)) return "👑 Hobby Icon";
    if (hasPerk(4)) return "Bay Area Whale";
    if (hasPerk(3)) return "High-Roller Breaker";
    if (hasPerk(2)) return "Slab Sniper";
    if (hasPerk(1)) return "Card Show Regular";
    return "Hobby Newcomer";
  }

  // ---------- Wikimedia Image Fetching ----------
  async function fetchWikiImages() {
    const missing = PLAYERS.filter(p => !imgCache[p.slug]);
    if (!missing.length) return;

    const batches = [];
    for (let i = 0; i < missing.length; i += 25) {
      batches.push(missing.slice(i, i + 25));
    }

    for (const batch of batches) {
      try {
        const titles = encodeURIComponent(batch.map(p => p.slug).join("|"));
        const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${titles}&prop=pageimages&piprop=thumbnail&pithumbsize=320&pilimit=25&redirects=1&format=json&origin=*`;
        const res = await fetch(url);
        if (!res.ok) continue;
        const data = await res.json();
        const q = data.query;
        if (!q || !q.pages) continue;

        // Map normalized & redirected titles back to original slug
        const norm = {};
        (q.normalized || []).forEach(n => { norm[n.from] = n.to; });
        const redir = {};
        (q.redirects || []).forEach(r => { redir[r.from] = r.to; });
        const resolve = title => {
          let t = title.replace(/_/g, " ");
          if (norm[t]) t = norm[t];
          if (redir[t]) t = redir[t];
          return t;
        };

        const titleToThumb = {};
        Object.values(q.pages).forEach(pg => {
          if (pg.thumbnail && pg.thumbnail.source) {
            titleToThumb[pg.title] = pg.thumbnail.source;
          }
        });

        let updated = false;
        batch.forEach(p => {
          const src = titleToThumb[resolve(p.slug)];
          if (src) {
            imgCache[p.slug] = src;
            updated = true;
          }
        });

        if (updated) {
          saveImgCache();
          // Hydrate any mounted images immediately
          document.querySelectorAll("img[data-slug]").forEach(img => {
            const slug = img.getAttribute("data-slug");
            if (!img.getAttribute("src") && imgCache[slug]) {
              img.src = imgCache[slug];
            }
          });
        }
      } catch (_) {
        // Offline or blocked — jersey crests stay visible
      }
    }
  }

  // ---------- FX & Toasts ----------
  let fxParticles = [];
  let fxRunning = false;
  function fireConfetti(count = 50) {
    const canvas = document.getElementById("fx-canvas");
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const colors = ["#fbbf24", "#38bdf8", "#22c55e", "#ef4444", "#a855f7", "#ffffff"];
    for (let i = 0; i < count; i++) {
      fxParticles.push({
        x: canvas.width * (0.25 + Math.random() * 0.5),
        y: canvas.height * 0.32,
        vx: (Math.random() - 0.5) * 14,
        vy: -Math.random() * 11 - 4,
        size: 5 + Math.random() * 6,
        color: pick(colors),
        rot: Math.random() * 360,
        vr: (Math.random() - 0.5) * 14,
        life: 70 + Math.random() * 45
      });
    }
    if (!fxRunning) {
      fxRunning = true;
      requestAnimationFrame(tickFx);
    }
  }
  function tickFx() {
    const canvas = document.getElementById("fx-canvas");
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    fxParticles = fxParticles.filter(p => p.life > 0);
    fxParticles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.32;
      p.rot += p.vr;
      p.life--;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot * Math.PI / 180);
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 35));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    });
    if (fxParticles.length) {
      requestAnimationFrame(tickFx);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      fxRunning = false;
    }
  }

  function toast(msg, kind = "") {
    const stack = document.getElementById("toast-stack");
    const el = document.createElement("div");
    el.className = "toast " + kind;
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }

  // ---------- Card HTML Renderer ----------
  function cardHtml(card, opts = {}) {
    const p = getPlayer(card.pid);
    const par = getPar(card.parallel);
    const team = D.TEAMS[p.team] || { p: "#334155", s: "#64748b", t: "#fff" };
    const setObj = D.SETS[card.set] || D.SETS["2026 Topps Chrome"];
    const src = imgCache[p.slug] || "";
    const imgTag = `<img data-slug="${esc(p.slug)}" ${src ? `src="${esc(src)}"` : ""} alt="${esc(p.name)}" onload="this.classList.add('loaded')" onerror="this.remove()" />`;

    const badge = p.tier === "rc"
      ? `<span class="tcard-badge badge-rc">RC</span>`
      : p.tier === "hof"
        ? `<span class="tcard-badge">HOF</span>`
        : `<span class="tcard-badge">${esc(p.pos)}</span>`;

    const inner = `
      <div class="tcard ${setObj.cls} ${par.cls}">
        <div class="tcard-glare"></div>
        <div class="tcard-top">
          <span class="tcard-set">${esc(setObj.short)}</span>
          ${badge}
        </div>
        <div class="tcard-photo" style="background:linear-gradient(145deg,${team.p},${team.s});color:${team.t};">
          <div class="crest-fallback">
            <span class="crest-initials">${esc(initials(p.name))}</span>
            <span class="crest-team">${esc(p.team)} • ${esc(p.pos)}</span>
          </div>
          ${imgTag}
          ${card.serial ? `<span class="serial-stamp">${esc(card.serial)}</span>` : ""}
          ${card.locked && !opts.hideLock ? `<span class="lock-stamp" title="PC Locked">🔒</span>` : ""}
          ${par.auto ? `<span class="auto-sig">${esc(p.name.split(" ").pop())}</span>` : ""}
        </div>
        <div class="tcard-footer">
          <div class="tcard-name">${esc(p.name)}</div>
          <div class="tcard-sub">
            <span>${esc(p.team)} ${esc(par.short || "BASE")}</span>
            <span>${fmt(getCardValue(card))}</span>
          </div>
        </div>
      </div>`;

    let body = inner;
    if (card.grade) {
      const gTag = (D.GRADES.find(g => g.grade === card.grade) || {}).tag || "";
      body = `
        <div class="slab">
          <div class="slab-label">
            <div class="slab-label-left">${esc(p.name)}<small>${esc(card.set)} #${esc(card.cert)}</small></div>
            <div class="slab-grade"><span>${esc(gTag)}</span>${card.grade}</div>
          </div>
          ${inner}
        </div>`;
    }

    const inspectAttr = opts.noInspect ? "" : `data-inspect="${card.id}"`;
    return `<div class="tcard-wrap ${opts.cls || ""}"><div class="tcard-tilt" ${inspectAttr}>${body}</div></div>`;
  }

  function sparklineSvg(hist) {
    const w = 240, h = 64, pad = 6;
    const min = Math.min(...hist, 0.7);
    const max = Math.max(...hist, 1.3);
    const pts = hist.map((v, i) => {
      const x = pad + (i / (hist.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / (max - min || 1)) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");
    const up = hist[hist.length - 1] >= hist[0];
    const col = up ? "#22c55e" : "#ef4444";
    return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" style="background:var(--surface-2);border-radius:8px;border:1px solid var(--border);">
      <polyline fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" points="${pts}" />
    </svg>`;
  }

  // ---------- Render Functions ----------
  function renderHeader() {
    document.documentElement.setAttribute("data-theme", state.theme);
    document.body.classList.toggle("theme-gold-binder", hasPerk(5));
    document.getElementById("btn-theme").textContent = state.theme === "dark" ? "☀" : "☾";
    document.getElementById("hud-cash").textContent = fmt(state.cash);
    document.getElementById("hud-nw").textContent = fmt(getNetWorth());
    document.getElementById("hud-day").textContent = state.day;
    document.getElementById("rank-label").textContent = currentRankTitle();
    document.getElementById("binder-count").textContent = state.binder.length;
    document.getElementById("reg-count").textContent = `${getUniquePlayerIds().size}/50`;

    const ripBadge = document.getElementById("rip-badge");
    ripBadge.hidden = !state.pendingPack;
    const gradeBadge = document.getElementById("grade-badge");
    gradeBadge.hidden = state.grading.length === 0;
    gradeBadge.textContent = state.grading.length;

    // Ticker
    const items = PLAYERS.slice(0, 20).map(p => {
      const tr = getTrend(p.id);
      const pct = Math.round((tr.mult - 1) * 100);
      const cls = pct >= 0 ? "tick-up" : "tick-dn";
      const sign = pct >= 0 ? "+" : "";
      return `<span class="tick-item">${esc(p.name)} <span class="${cls}">${sign}${pct}%</span></span>`;
    }).join("");
    document.getElementById("ticker-track").innerHTML = items + items;
  }

  function renderShops() {
    const showOpen = isShowOpen();
    const showPaid = showUnlockedToday();
    const daysToShow = showOpen ? 0 : 3 - (state.day % 3);

    const shopCards = D.SHOPS.map(sh => {
      const active = state.shop === sh.id;
      let statusTag = `<span class="tag tag-open">Open</span>`;
      if (sh.id === "show") {
        statusTag = showOpen
          ? (showPaid ? `<span class="tag tag-open">Inside</span>` : `<span class="tag tag-hof">$${SHOW_FEE} Entry</span>`)
          : `<span class="tag tag-closed">Opens in ${daysToShow}d</span>`;
      }
      return `
        <div class="box ${active ? "active-shop" : ""}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
            <h3>${esc(sh.name)}</h3>
            ${statusTag}
          </div>
          <div class="small accent" style="font-weight:700;margin-bottom:4px;">${esc(sh.tagline)}</div>
          <p class="muted" style="margin:0 0 10px;">${esc(sh.desc)}</p>
          <button class="btn ${active ? "btn-primary" : ""}" data-select-shop="${sh.id}">
            ${active ? "Active Selling Shop" : "Visit / Set Active"}
          </button>
        </div>`;
    }).join("");

    const packCards = D.PACKS.map(pk => {
      const locked = pk.reqRank && !hasPerk(pk.reqRank);
      const canBuy = !locked && !state.pendingPack && state.cash >= pk.price;
      return `
        <div class="box" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
          <div>
            <div style="display:flex;justify-content:space-between;gap:6px;align-items:start;">
              <h3>${esc(pk.name)}</h3>
              <strong class="accent">${fmt(pk.price)}</strong>
            </div>
            <div class="small muted">${pk.cards} card${pk.cards > 1 ? "s" : ""} • ${esc(pk.set)}</div>
            <p class="small muted" style="margin:6px 0 0;">${esc(pk.desc)}</p>
          </div>
          <button class="btn btn-primary" data-buy-pack="${pk.id}" ${canBuy ? "" : "disabled"}>
            ${locked ? "Unlock at Rank 3" : state.pendingPack ? "Rip Open Pack First" : state.cash < pk.price ? "Need " + fmt(pk.price) : "Buy Pack"}
          </button>
        </div>`;
    }).join("");

    let showSection = "";
    if (showOpen && !showPaid) {
      showSection = `
        <div class="box" style="margin-top:16px;border-color:var(--accent);">
          <h3>Bay Area Card Show — Day ${state.day}</h3>
          <p class="muted">Today's Buyer Bounty: <strong>${esc(state.showBounty.label)}</strong> paying <strong class="good">${Math.round(state.showBounty.pct * 100)}% comp</strong>! Pay admission to sell into the bounty and browse 4 discounted singles.</p>
          <button class="btn btn-primary" id="btn-pay-show" ${state.cash >= SHOW_FEE ? "" : "disabled"}>Pay $${SHOW_FEE} Admission</button>
        </div>`;
    } else if (showOpen && showPaid) {
      const singlesHtml = state.showSingles.map((s, idx) => {
        const comp = getCardValue(s.card);
        const pct = Math.round((s.price / comp) * 100);
        return `
          <div class="binder-item">
            ${cardHtml(s.card, { noInspect: true, hideLock: true })}
            <div class="small" style="display:flex;justify-content:space-between;">
              <span>Comp: ${fmt(comp)}</span>
              <span class="good">${pct}% deal</span>
            </div>
            <button class="btn btn-primary btn-sm" data-buy-single="${idx}" ${s.sold || state.cash < s.price ? "disabled" : ""}>
              ${s.sold ? "Sold" : "Buy " + fmt(s.price)}
            </button>
          </div>`;
      }).join("");
      showSection = `
        <div class="box" style="margin-top:16px;">
          <div class="section-head" style="margin-bottom:10px;">
            <div>
              <h3>Card Show Floor — Day ${state.day}</h3>
              <span class="small muted">Active Bounty: <strong class="good">${esc(state.showBounty.label)} @ ${Math.round(state.showBounty.pct * 100)}%</strong> (select Card Show as active shop to sell into it)</span>
            </div>
          </div>
          <div class="card-grid">${singlesHtml}</div>
        </div>`;
    }

    document.getElementById("panel-shops").innerHTML = `
      <div class="section-head">
        <div>
          <h2>Card Shops</h2>
          <span class="muted">Pick where you're selling cards in your Binder.</span>
        </div>
      </div>
      <div class="grid-3">${shopCards}</div>
      <div class="section-head" style="margin-top:22px;">
        <div>
          <h2>Wax Counter</h2>
          <span class="muted">Packs are tuned like real wax—base cash-outs trail pack price, so hunt parallels, grading, and bounties.</span>
        </div>
      </div>
      <div class="grid-4">${packCards}</div>
      ${showSection}`;
  }

  function renderRip() {
    const el = document.getElementById("panel-rip");
    if (!state.pendingPack) {
      el.innerHTML = `
        <div class="box" style="text-align:center;padding:36px 18px;">
          <h2>No Pack on the Table</h2>
          <p class="muted">Grab a pack from the Wax Counter in Shops to start ripping.</p>
          <button class="btn btn-primary" data-jump-tab="shops">Go to Shops</button>
        </div>`;
      return;
    }

    const pk = state.pendingPack;
    if (!pk.ripped) {
      const def = D.PACKS.find(x => x.id === pk.packId) || { cls: "pack-chrome" };
      el.innerHTML = `
        <div class="rip-stage">
          <div class="muted">Tap the foil pack to tear it open</div>
          <div class="foil-pack ${def.cls}" id="foil-pack">
            <div class="pack-title">${esc(pk.name)}</div>
            <div class="pack-sub">${pk.cards.length} CARD${pk.cards.length > 1 ? "S" : ""} • TAP TO RIP</div>
          </div>
        </div>`;
      return;
    }

    const allRev = pk.revealed.every(Boolean);
    const slots = pk.cards.map((c, idx) => {
      const rev = pk.revealed[idx];
      return `
        <div class="flip-slot ${rev ? "revealed" : ""}" data-flip="${idx}">
          <div class="flip-inner">
            <div class="flip-front">
              <strong>R&amp;F</strong>
              <span class="small muted">Tap to reveal</span>
            </div>
            <div class="flip-back">${cardHtml(c, { noInspect: true, hideLock: true })}</div>
          </div>
        </div>`;
    }).join("");

    const totalComp = pk.cards.reduce((s, c) => s + getCardValue(c), 0);
    el.innerHTML = `
      <div class="rip-stage">
        <div class="section-head" style="width:100%;">
          <div>
            <h2>${esc(pk.name)}</h2>
            <span class="muted">${allRev ? `Total pack comp: <strong>${fmt(totalComp)}</strong>` : "Tap cards to reveal or use Reveal All."}</span>
          </div>
          <div style="display:flex;gap:8px;">
            ${allRev ? `<button class="btn btn-primary" id="btn-finish-rip">Send All to Binder →</button>` : `<button class="btn btn-primary" id="btn-reveal-all">Reveal All</button>`}
          </div>
        </div>
        <div class="reveal-grid">${slots}</div>
      </div>`;
  }

  function renderBinder() {
    const shopObj = D.SHOPS.find(s => s.id === state.shop);
    const chips = [
      ["all", "All"], ["pc", "PC Locked"], ["graded", "Graded"], ["raw", "Raw"],
      ["rc", "2026 RC"], ["hof", "HOF"], ["hit", "Parallels/Autos"]
    ].map(([k, lbl]) => `<button class="chip ${filterTag === k ? "active" : ""}" data-filter="${k}">${lbl}</button>`).join("");

    const shopBtns = D.SHOPS.map(s =>
      `<button class="btn btn-sm ${state.shop === s.id ? "btn-primary" : ""}" data-select-shop="${s.id}">${esc(s.name)}</button>`
    ).join("");

    let list = [...state.binder];
    if (filterTag === "pc") list = list.filter(c => c.locked);
    if (filterTag === "graded") list = list.filter(c => c.grade);
    if (filterTag === "raw") list = list.filter(c => !c.grade);
    if (filterTag === "rc") list = list.filter(c => getPlayer(c.pid).tier === "rc");
    if (filterTag === "hof") list = list.filter(c => getPlayer(c.pid).tier === "hof");
    if (filterTag === "hit") list = list.filter(c => c.parallel !== "base");

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(c => {
        const p = getPlayer(c.pid);
        return p.name.toLowerCase().includes(q) || p.team.toLowerCase().includes(q) || c.set.toLowerCase().includes(q);
      });
    }

    list.sort((a, b) => {
      if (sortBy === "val_desc") return getCardValue(b) - getCardValue(a);
      if (sortBy === "val_asc") return getCardValue(a) - getCardValue(b);
      if (sortBy === "name") return getPlayer(a.pid).name.localeCompare(getPlayer(b.pid).name);
      return b.id - a.id;
    });

    const cardsHtml = list.length ? list.map(c => {
      const offer = getShopOffer(c);
      const val = getCardValue(c);
      const tr = getTrend(c.pid);
      const pct = Math.round((tr.mult - 1) * 100);
      const trCls = pct >= 0 ? "good" : "bad";
      const sellLbl = offer.ok ? `Sell ${fmt(offer.amount)}${offer.bounty ? " ★" : ""}` : offer.reason;
      const inG = isInGrading(c.id);
      return `
        <div class="binder-item">
          ${cardHtml(c)}
          <div class="binder-meta">
            <strong>${fmt(val)}</strong>
            <span class="${trCls}">${pct >= 0 ? "+" : ""}${pct}%</span>
          </div>
          <div class="binder-actions">
            <button class="btn ${offer.bounty ? "btn-good" : ""}" data-sell="${c.id}" ${offer.ok ? "" : "disabled"} title="${esc(sellLbl)}">${esc(sellLbl)}</button>
            <button class="btn" data-lock="${c.id}" title="Toggle PC Lock">${c.locked ? "🔒" : "🔓"}</button>
          </div>
          ${inG ? `<div class="small accent" style="text-align:center;">At PSA Grading...</div>` : ""}
        </div>`;
    }).join("") : `<div class="box muted" style="grid-column:1/-1;text-align:center;padding:28px;">No cards match this filter yet.</div>`;

    document.getElementById("panel-binder").innerHTML = `
      <div class="section-head">
        <div>
          <h2>Binder (${state.binder.length})</h2>
          <span class="muted">Selling at: <strong>${esc(shopObj.name)}</strong>${state.shop === "show" && showUnlockedToday() ? ` • Bounty: <span class="good">${esc(state.showBounty.label)}</span>` : ""}</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">${shopBtns}</div>
      </div>
      <div class="controls-bar">
        <input class="input" id="binder-search" placeholder="Search player, team, or set..." value="${esc(searchQuery)}" />
        <select class="select" id="binder-sort">
          <option value="val_desc" ${sortBy === "val_desc" ? "selected" : ""}>Value: High → Low</option>
          <option value="val_asc" ${sortBy === "val_asc" ? "selected" : ""}>Value: Low → High</option>
          <option value="newest" ${sortBy === "newest" ? "selected" : ""}>Newest Pulled</option>
          <option value="name" ${sortBy === "name" ? "selected" : ""}>Player A–Z</option>
        </select>
      </div>
      <div class="chip-row">${chips}</div>
      <div class="card-grid">${cardsHtml}</div>`;
  }

  function renderGrading() {
    const cap = hasPerk(1) ? 3 : 1;
    const queueHtml = state.grading.length ? state.grading.map(g => {
      const c = state.binder.find(x => x.id === g.cardId);
      if (!c) return "";
      const p = getPlayer(c.pid);
      const rem = Math.max(0, g.doneDay - state.day);
      return `
        <div class="box">
          <strong>${esc(p.name)}</strong> <span class="tag">${esc(getPar(c.parallel).label)}</span>
          <div class="small muted">Submitted Day ${g.submitDay} • Returns Day ${g.doneDay} (${rem}d left)</div>
        </div>`;
    }).join("") : `<div class="box muted">No cards currently in grading.</div>`;

    const elig = state.binder.filter(c => !c.grade && !isInGrading(c.id))
      .sort((a, b) => getCardValue(b) - getCardValue(a));
    const eligHtml = elig.length ? elig.slice(0, 24).map(c => {
      const p = getPlayer(c.pid);
      const can = state.cash >= GRADE_FEE && state.grading.length < cap;
      return `
        <div class="box" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div style="min-width:0;">
            <strong style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(p.name)}</strong>
            <span class="small muted">${esc(getPar(c.parallel).label)} • Raw ${fmt(getCardValue(c))}</span>
          </div>
          <button class="btn btn-primary btn-sm" data-grade="${c.id}" ${can ? "" : "disabled"}>Grade $${GRADE_FEE}</button>
        </div>`;
    }).join("") : `<div class="box muted">No raw cards available to grade.</div>`;

    const logHtml = state.gradeLog.length ? state.gradeLog.map(l =>
      `<div class="small" style="padding:5px 0;border-bottom:1px solid var(--border);">${esc(l)}</div>`
    ).join("") : `<div class="small muted">No returned slabs yet.</div>`;

    document.getElementById("panel-grading").innerHTML = `
      <div class="section-head">
        <div>
          <h2>PSA Grading Desk</h2>
          <span class="muted">$${GRADE_FEE}/card • ${GRADE_DAYS}-day turnaround • Odds: PSA 7 (12%, 0.75x) • PSA 8 (28%, 0.95x) • PSA 9 (40%, 1.35x) • PSA 10 (20%, 2.5x)</span>
        </div>
        <span class="tag tag-hof">Slots: ${state.grading.length} / ${cap}</span>
      </div>
      <h3 style="margin:6px 0 8px;">Active Queue</h3>
      <div class="grid-3">${queueHtml}</div>
      <h3 style="margin:18px 0 8px;">Submit Raw Card</h3>
      <div class="grid-3">${eligHtml}</div>
      <h3 style="margin:18px 0 8px;">Recent Returns</h3>
      <div class="box">${logHtml}</div>`;
  }

  function renderTrade() {
    const cardsHtml = state.trades.map(tr => {
      const offerVal = tr.offerCards.reduce((s, c) => s + getCardValue(c), 0);
      const pickedCards = tr.pickedIds.map(id => state.binder.find(c => c.id === id)).filter(Boolean);
      const pickedVal = pickedCards.reduce((s, c) => s + getCardValue(c), 0);
      const wantsMet = pickedCards.some(c => matchesTag(c, tr.want));
      const effMult = wantsMet ? 0.98 : tr.greed;
      const required = Math.round(offerVal * effMult);
      const playerTotal = pickedVal + tr.cashDelta; // cashDelta<0 means requesting cash back
      const ratio = required > 0 ? Math.min(100, Math.round((playerTotal / required) * 100)) : 0;
      const cashValid = tr.cashDelta >= 0 ? state.cash >= tr.cashDelta : Math.abs(tr.cashDelta) <= tr.maxCashOut;
      const canAccept = !tr.done && (pickedCards.length > 0 || tr.cashDelta > 0) && playerTotal >= required && cashValid;

      const offerView = tr.offerCards.map(c =>
        `<div style="width:142px;">${cardHtml(c, { noInspect: true, hideLock: true })}</div>`
      ).join("");
      const pickedChips = pickedCards.length ? pickedCards.map(c =>
        `<span class="mini-chip">${esc(getPlayer(c.pid).name)} (${fmt(getCardValue(c))}) <button data-unpick="${tr.id}:${c.id}">×</button></span>`
      ).join("") : `<span class="small muted">No cards added yet</span>`;

      return `
        <div class="box" style="${tr.done ? "opacity:0.55;" : ""}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <div>
              <h3 style="margin:0;">${esc(tr.trader)}</h3>
              <span class="small muted">Wants: <strong>${esc(tr.wantLabel)}</strong> (${wantsMet ? `<span class="good">Want matched! 98% ask</span>` : `Asks ${Math.round(tr.greed * 100)}%`})</span>
            </div>
            <span class="tag ${tr.done ? "tag-open" : ""}">${tr.done ? "Completed" : `Offers ${fmt(offerVal)}`}</span>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:10px;">${offerView}</div>

          <div style="border-top:1px solid var(--border);padding-top:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <strong class="small">Your Side: ${fmt(playerTotal)} / ${fmt(required)} needed</strong>
              <button class="btn btn-sm" data-open-picker="${tr.id}" ${tr.done ? "disabled" : ""}>Pick Binder Cards</button>
            </div>
            <div class="mini-card-row">${pickedChips}</div>
            <div class="trade-bar"><div class="trade-bar-fill ${playerTotal >= required ? "ok" : ""}" style="width:${ratio}%;"></div></div>
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-top:8px;">
              <div style="display:flex;align-items:center;gap:4px;">
                <span class="small muted">Cash:</span>
                <button class="btn btn-sm" data-cash-adj="${tr.id}:-25" ${tr.done ? "disabled" : ""}>-$25</button>
                <button class="btn btn-sm" data-cash-adj="${tr.id}:-5" ${tr.done ? "disabled" : ""}>-$5</button>
                <strong class="small" style="min-width:54px;text-align:center;">${tr.cashDelta >= 0 ? "+" : ""}${fmt(tr.cashDelta)}</strong>
                <button class="btn btn-sm" data-cash-adj="${tr.id}:5" ${tr.done ? "disabled" : ""}>+$5</button>
                <button class="btn btn-sm" data-cash-adj="${tr.id}:25" ${tr.done ? "disabled" : ""}>+$25</button>
              </div>
              <button class="btn btn-primary btn-sm" data-accept-trade="${tr.id}" ${canAccept ? "" : "disabled"}>
                ${tr.done ? "Traded" : "Accept Deal"}
              </button>
            </div>
            <div class="small muted" style="margin-top:4px;">Negative cash requests up to ${fmt(tr.maxCashOut)} back from ${esc(tr.trader)}.</div>
          </div>
        </div>`;
    }).join("");

    document.getElementById("panel-trade").innerHTML = `
      <div class="section-head">
        <div>
          <h2>Trade Floor — Day ${state.day}</h2>
          <span class="muted">NPCs demand 5%–15% in their favor unless you include a card matching their want tag. Offers refresh each day.</span>
        </div>
      </div>
      <div class="grid-3" style="grid-template-columns:repeat(auto-fit,minmax(310px,1fr));">${cardsHtml}</div>`;
  }

  function renderRegistry() {
    const uniq = getUniquePlayerIds();
    const checks = getMilestoneChecks();
    const msHtml = D.MILESTONES.map(m => {
      const c = checks.find(x => x.id === m.id);
      const done = hasPerk(m.id);
      return `
        <div class="box ${done ? "milestone-done" : ""}">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h3>#${m.id} ${esc(m.title)}</h3>
            <span class="tag ${done ? "tag-open" : ""}">${done ? "Unlocked" : `${c.pct}%`}</span>
          </div>
          <div class="small">${esc(m.reqText)}</div>
          <div class="small accent" style="margin-top:2px;">Perk: ${esc(m.perk)}</div>
          <div class="prog"><i style="width:${done ? 100 : c.pct}%;"></i></div>
          <div class="small muted">${esc(c.prog)}</div>
        </div>`;
    }).join("");

    const tiers = [
      ["star", "Active Stars & 2026 Award Winners (20)"],
      ["rc", "2026 Rookie Class RC (10)"],
      ["hof", "Legends & Hall of Famers (20)"]
    ];
    const regHtml = tiers.map(([tier, title]) => {
      const rows = PLAYERS.filter(p => p.tier === tier).map(p => {
        const owned = uniq.has(p.id);
        const team = D.TEAMS[p.team];
        const src = imgCache[p.slug] || "";
        return `
          <div class="reg-row ${owned ? "owned" : "missing"}">
            <div class="reg-thumb" style="background:linear-gradient(145deg,${team.p},${team.s});color:${team.t};">
              <span>${esc(initials(p.name))}</span>
              <img data-slug="${esc(p.slug)}" ${src ? `src="${esc(src)}"` : ""} alt="" onload="this.classList.add('loaded')" onerror="this.remove()" />
            </div>
            <div class="reg-info">
              <strong>${owned ? "✓ " : ""}${esc(p.name)}</strong>
              <span>${esc(p.team)} • ${esc(p.pos)} • ${esc(p.note)}</span>
            </div>
          </div>`;
      }).join("");
      return `<h3 style="margin:18px 0 8px;">${title}</h3><div class="reg-grid">${rows}</div>`;
    }).join("");

    document.getElementById("panel-registry").innerHTML = `
      <div class="section-head">
        <div>
          <h2>Milestones &amp; 50-Player Registry</h2>
          <span class="muted">Packs ripped: ${state.stats.packs} • Cards sold: ${state.stats.sold} • Trades: ${state.stats.trades} • Best pull: ${fmt(state.stats.bestPull)}</span>
        </div>
      </div>
      <div class="grid-3">${msHtml}</div>
      ${regHtml}`;
  }

  function renderAll() {
    checkMilestones();
    renderHeader();
    renderShops();
    renderRip();
    renderBinder();
    renderGrading();
    renderTrade();
    renderRegistry();
    document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === activeTab));
    document.querySelectorAll(".panel").forEach(p => p.classList.toggle("active", p.id === "panel-" + activeTab));
    safeSave();
  }

  function switchTab(tab) {
    activeTab = tab;
    renderAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ---------- Modals ----------
  function openInspector(cardId) {
    const c = state.binder.find(x => x.id === cardId);
    if (!c) return;
    inspectorCardId = cardId;
    const p = getPlayer(c.pid);
    const tr = getTrend(c.pid);
    const pct = Math.round((tr.mult - 1) * 100);
    const offer = getShopOffer(c);
    const shopObj = D.SHOPS.find(s => s.id === state.shop);
    const cap = hasPerk(1) ? 3 : 1;
    const canGrade = !c.grade && !isInGrading(c.id) && state.cash >= GRADE_FEE && state.grading.length < cap;

    document.getElementById("inspector-body").innerHTML = `
      <div class="inspector-layout">
        <div class="inspector-card">${cardHtml(c, { noInspect: true })}</div>
        <div>
          <h2 style="margin:0 0 2px;">${esc(p.name)}</h2>
          <div class="small muted" style="margin-bottom:8px;">${esc(c.set)} • ${esc(getPar(c.parallel).label)}${c.serial ? ` • ${esc(c.serial)}` : ""}${c.grade ? ` • PSA ${c.grade}` : " • Raw"}</div>
          <p class="small" style="margin:0 0 10px;">${esc(p.note)}</p>
          <div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:10px;">
            <div><span class="stat-label">Comp Value</span><div style="font-size:20px;font-weight:900;">${fmt(getCardValue(c))}</div></div>
            <div><span class="stat-label">Trend</span><div style="font-size:18px;font-weight:800;" class="${pct >= 0 ? "good" : "bad"}">${pct >= 0 ? "+" : ""}${pct}%</div></div>
            <div><span class="stat-label">Paid</span><div style="font-size:18px;font-weight:700;">${fmt(c.acquiredPrice)}</div></div>
          </div>
          <div class="small muted" style="margin-bottom:4px;">10-Day Price Trend</div>
          ${sparklineSvg(tr.hist)}
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;">
            <button class="btn ${offer.bounty ? "btn-good" : "btn-primary"}" data-sell="${c.id}" ${offer.ok ? "" : "disabled"}>
              ${offer.ok ? `Sell at ${esc(shopObj.name)} (${fmt(offer.amount)})` : esc(offer.reason)}
            </button>
            <button class="btn" data-lock="${c.id}">${c.locked ? "Unlock PC" : "Lock in PC"}</button>
            ${!c.grade ? `<button class="btn" data-grade="${c.id}" ${canGrade ? "" : "disabled"}>${isInGrading(c.id) ? "At PSA..." : `Grade $${GRADE_FEE}`}</button>` : ""}
          </div>
          <div class="small muted" style="margin-top:10px;">
            Portrait matched via <a href="https://en.wikipedia.org/wiki/${encodeURIComponent(p.slug)}" target="_blank" rel="noopener" style="color:var(--accent-2);">Wikipedia</a>
          </div>
        </div>
      </div>`;
    document.getElementById("modal-inspector").hidden = false;
  }

  function openTradePicker(tradeId) {
    const tr = state.trades.find(t => t.id === tradeId);
    if (!tr) return;
    activePickerTradeId = tradeId;
    document.getElementById("picker-title").textContent = `Add Cards for ${tr.trader} (Wants: ${tr.wantLabel})`;
    const avail = state.binder.filter(c => !c.locked && !isInGrading(c.id))
      .sort((a, b) => getCardValue(b) - getCardValue(a));
    document.getElementById("picker-body").innerHTML = avail.length ? avail.map(c => {
      const p = getPlayer(c.pid);
      const sel = tr.pickedIds.includes(c.id);
      const match = matchesTag(c, tr.want);
      return `
        <button class="pick-row ${sel ? "selected" : ""}" data-toggle-pick="${c.id}">
          <strong style="display:block;font-size:13px;">${sel ? "✓ " : ""}${esc(p.name)}</strong>
          <span class="small muted">${esc(getPar(c.parallel).label)}${c.grade ? ` • PSA ${c.grade}` : ""}</span>
          <div class="small" style="display:flex;justify-content:space-between;margin-top:3px;">
            <strong>${fmt(getCardValue(c))}</strong>
            ${match ? `<span class="good">WANT MATCH</span>` : ""}
          </div>
        </button>`;
    }).join("") : `<div class="muted">No unlocked raw/graded cards in your binder.</div>`;
    document.getElementById("modal-picker").hidden = false;
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
    if (id === "modal-inspector") inspectorCardId = null;
    if (id === "modal-picker") activePickerTradeId = null;
  }

  // ---------- Actions ----------
  function advanceDay() {
    state.day += 1;
    stepTrends();
    rollShowContent();
    rollTrades();

    // Resolve PSA grading
    const done = state.grading.filter(g => g.doneDay <= state.day);
    state.grading = state.grading.filter(g => g.doneDay > state.day);
    done.forEach(g => {
      const c = state.binder.find(x => x.id === g.cardId);
      if (!c) return;
      const res = rollWeighted(D.GRADES);
      c.grade = res.grade;
      c.cert = String(randInt(10000000, 99999999));
      const p = getPlayer(c.pid);
      const line = `Day ${state.day}: ${p.name} (${getPar(c.parallel).label}) → PSA ${res.grade} ${res.tag} (${fmt(getCardValue(c))})`;
      state.gradeLog.unshift(line);
      state.gradeLog = state.gradeLog.slice(0, 12);
      toast(`PSA Return: ${p.name} graded PSA ${res.grade}!`, res.grade === 10 ? "good" : "");
      if (res.grade === 10) fireConfetti(55);
    });

    if (isShowOpen()) {
      toast(`Day ${state.day}: Bay Area Card Show is OPEN! Bounty: ${state.showBounty.label}`, "good");
    } else {
      toast(`Day ${state.day} — Market prices updated & new trades posted.`);
    }
    renderAll();
  }

  function buyPack(packId) {
    const pk = D.PACKS.find(x => x.id === packId);
    if (!pk || state.pendingPack || state.cash < pk.price) return;
    if (pk.reqRank && !hasPerk(pk.reqRank)) return;
    state.cash -= pk.price;
    state.stats.packs += 1;
    const avgCost = Math.round(pk.price / pk.cards);
    const cards = [];
    for (let i = 0; i < pk.cards; i++) {
      const pl = pickPackPlayer(pk.id);
      const parKey = pickPackParallel(pk.id, pl);
      cards.push(makeCard(pl.id, pk.set, parKey, null, avgCost));
    }
    state.pendingPack = {
      packId: pk.id,
      name: pk.name,
      cards,
      ripped: false,
      revealed: cards.map(() => false)
    };
    switchTab("rip");
  }

  function checkBigPull(card) {
    const val = getCardValue(card);
    if (val > state.stats.bestPull) state.stats.bestPull = val;
    if (["gold", "auto", "red", "super"].includes(card.parallel) || val >= 150) {
      fireConfetti(card.parallel === "super" ? 130 : card.parallel === "red" ? 95 : 55);
      toast(`BIG HIT: ${getPlayer(card.pid).name} ${getPar(card.parallel).label} (${fmt(val)})!`, "good");
    }
  }

  function sellCard(cardId) {
    const idx = state.binder.findIndex(c => c.id === cardId);
    if (idx === -1) return;
    const c = state.binder[idx];
    const offer = getShopOffer(c);
    if (!offer.ok) { toast(offer.reason, "bad"); return; }
    state.cash += offer.amount;
    state.stats.sold += 1;
    state.binder.splice(idx, 1);
    state.trades.forEach(tr => { tr.pickedIds = tr.pickedIds.filter(id => id !== cardId); });
    toast(`Sold ${getPlayer(c.pid).name} for ${fmt(offer.amount)}${offer.bounty ? " (Bounty!)" : ""}`, "good");
    if (inspectorCardId === cardId) closeModal("modal-inspector");
    renderAll();
  }

  function submitGrading(cardId) {
    const c = state.binder.find(x => x.id === cardId);
    const cap = hasPerk(1) ? 3 : 1;
    if (!c || c.grade || isInGrading(cardId)) return;
    if (state.grading.length >= cap) { toast(`Grading queue full (${cap}/${cap}).`, "bad"); return; }
    if (state.cash < GRADE_FEE) { toast(`Need $${GRADE_FEE} for grading.`, "bad"); return; }
    state.cash -= GRADE_FEE;
    state.grading.push({ cardId, submitDay: state.day, doneDay: state.day + GRADE_DAYS });
    toast(`Sent ${getPlayer(c.pid).name} to PSA (returns Day ${state.day + GRADE_DAYS}).`);
    if (inspectorCardId === cardId) openInspector(cardId);
    renderAll();
  }

  function acceptTrade(tradeId) {
    const tr = state.trades.find(t => t.id === tradeId);
    if (!tr || tr.done) return;
    const picked = tr.pickedIds.map(id => state.binder.find(c => c.id === id)).filter(Boolean);
    const offerVal = tr.offerCards.reduce((s, c) => s + getCardValue(c), 0);
    const pickedVal = picked.reduce((s, c) => s + getCardValue(c), 0);
    const wantsMet = picked.some(c => matchesTag(c, tr.want));
    const required = Math.round(offerVal * (wantsMet ? 0.98 : tr.greed));
    const total = pickedVal + tr.cashDelta;
    if (total < required) return;
    if (tr.cashDelta > 0 && state.cash < tr.cashDelta) return;
    if (tr.cashDelta < 0 && Math.abs(tr.cashDelta) > tr.maxCashOut) return;

    state.cash -= tr.cashDelta;
    state.binder = state.binder.filter(c => !tr.pickedIds.includes(c.id));
    tr.offerCards.forEach(oc => {
      const share = Math.round(Math.max(0, total) / tr.offerCards.length);
      oc.id = state.nextCardId++;
      oc.acquiredPrice = share;
      oc.acquiredDay = state.day;
      state.binder.push(oc);
    });
    tr.done = true;
    state.stats.trades += 1;
    toast(`Trade completed with ${tr.trader}!`, "good");
    renderAll();
  }

  // ---------- Event Delegation ----------
  document.addEventListener("click", e => {
    const t = e.target;
    const closeBtn = t.closest("[data-close]");
    if (closeBtn) { closeModal(closeBtn.dataset.close); return; }
    if (t.classList.contains("modal-backdrop")) { closeModal(t.id); return; }

    const tabBtn = t.closest("[data-tab]");
    if (tabBtn) { switchTab(tabBtn.dataset.tab); return; }

    const jumpBtn = t.closest("[data-jump-tab]");
    if (jumpBtn) { switchTab(jumpBtn.dataset.jumpTab); return; }

    const shopBtn = t.closest("[data-select-shop]");
    if (shopBtn) { state.shop = shopBtn.dataset.selectShop; renderAll(); return; }

    const packBtn = t.closest("[data-buy-pack]");
    if (packBtn) { buyPack(packBtn.dataset.buyPack); return; }

    if (t.id === "btn-pay-show") {
      if (state.cash >= SHOW_FEE) {
        state.cash -= SHOW_FEE;
        state.showPaidDay = state.day;
        toast(`Entered Bay Area Card Show (-$${SHOW_FEE}).`, "good");
        renderAll();
      }
      return;
    }

    const singleBtn = t.closest("[data-buy-single]");
    if (singleBtn) {
      const s = state.showSingles[Number(singleBtn.dataset.buySingle)];
      if (s && !s.sold && state.cash >= s.price) {
        state.cash -= s.price;
        s.sold = true;
        s.card.id = state.nextCardId++;
        s.card.acquiredPrice = s.price;
        s.card.acquiredDay = state.day;
        state.binder.push(s.card);
        toast(`Picked up ${getPlayer(s.card.pid).name} for ${fmt(s.price)}!`, "good");
        renderAll();
      }
      return;
    }

    const foil = t.closest("#foil-pack");
    if (foil && state.pendingPack && !state.pendingPack.ripped) {
      foil.classList.add("ripping");
      setTimeout(() => {
        state.pendingPack.ripped = true;
        renderRip();
      }, 360);
      return;
    }

    const flip = t.closest("[data-flip]");
    if (flip && state.pendingPack && state.pendingPack.ripped) {
      const i = Number(flip.dataset.flip);
      if (!state.pendingPack.revealed[i]) {
        state.pendingPack.revealed[i] = true;
        checkBigPull(state.pendingPack.cards[i]);
        renderRip();
        safeSave();
      }
      return;
    }

    if (t.id === "btn-reveal-all" && state.pendingPack) {
      state.pendingPack.cards.forEach((c, i) => {
        if (!state.pendingPack.revealed[i]) {
          state.pendingPack.revealed[i] = true;
          checkBigPull(c);
        }
      });
      renderRip();
      safeSave();
      return;
    }

    if (t.id === "btn-finish-rip" && state.pendingPack) {
      state.pendingPack.cards.forEach(c => state.binder.push(c));
      state.pendingPack = null;
      toast("Cards added to your binder!", "good");
      switchTab("binder");
      return;
    }

    const filterBtn = t.closest("[data-filter]");
    if (filterBtn) { filterTag = filterBtn.dataset.filter; renderBinder(); return; }

    const sellBtn = t.closest("[data-sell]");
    if (sellBtn) { sellCard(Number(sellBtn.dataset.sell)); return; }

    const lockBtn = t.closest("[data-lock]");
    if (lockBtn) {
      const c = state.binder.find(x => x.id === Number(lockBtn.dataset.lock));
      if (c) {
        c.locked = !c.locked;
        if (inspectorCardId === c.id) openInspector(c.id);
        renderAll();
      }
      return;
    }

    const gradeBtn = t.closest("[data-grade]");
    if (gradeBtn) { submitGrading(Number(gradeBtn.dataset.grade)); return; }

    const openPickBtn = t.closest("[data-open-picker]");
    if (openPickBtn) { openTradePicker(openPickBtn.dataset.openPicker); return; }

    const togglePick = t.closest("[data-toggle-pick]");
    if (togglePick && activePickerTradeId) {
      const tr = state.trades.find(x => x.id === activePickerTradeId);
      const cid = Number(togglePick.dataset.togglePick);
      if (tr) {
        tr.pickedIds = tr.pickedIds.includes(cid)
          ? tr.pickedIds.filter(id => id !== cid)
          : [...tr.pickedIds, cid];
        openTradePicker(activePickerTradeId);
        renderTrade();
        safeSave();
      }
      return;
    }

    const unpick = t.closest("[data-unpick]");
    if (unpick) {
      const [tid, cid] = unpick.dataset.unpick.split(":");
      const tr = state.trades.find(x => x.id === tid);
      if (tr) { tr.pickedIds = tr.pickedIds.filter(id => id !== Number(cid)); renderTrade(); safeSave(); }
      return;
    }

    const cashAdj = t.closest("[data-cash-adj]");
    if (cashAdj) {
      const [tid, delta] = cashAdj.dataset.cashAdj.split(":");
      const tr = state.trades.find(x => x.id === tid);
      if (tr && !tr.done) {
        const next = tr.cashDelta + Number(delta);
        tr.cashDelta = Math.max(-tr.maxCashOut, Math.min(state.cash, next));
        renderTrade();
        safeSave();
      }
      return;
    }

    const acceptBtn = t.closest("[data-accept-trade]");
    if (acceptBtn) { acceptTrade(acceptBtn.dataset.acceptTrade); return; }

    const inspectEl = t.closest("[data-inspect]");
    if (inspectEl) { openInspector(Number(inspectEl.dataset.inspect)); return; }

    if (t.id === "btn-next-day") { advanceDay(); return; }
    if (t.id === "btn-theme") {
      state.theme = state.theme === "dark" ? "light" : "dark";
      renderHeader();
      safeSave();
      return;
    }
    if (t.id === "btn-reset") { document.getElementById("modal-reset").hidden = false; return; }
    if (t.id === "btn-confirm-reset") {
      closeModal("modal-reset");
      freshState();
      renderAll();
      toast("Save reset to Day 1 ($150).");
    }
  });

  // Search & Sort listeners
  document.addEventListener("input", e => {
    if (e.target.id === "binder-search") {
      const pos = e.target.selectionStart;
      searchQuery = e.target.value;
      renderBinder();
      const el = document.getElementById("binder-search");
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    }
  });
  document.addEventListener("change", e => {
    if (e.target.id === "binder-sort") { sortBy = e.target.value; renderBinder(); }
  });

  // 3D Holographic Tilt & Specular Glare
  document.addEventListener("pointermove", e => {
    const tilt = e.target.closest(".tcard-tilt");
    if (!tilt) return;
    const r = tilt.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    tilt.style.setProperty("--ry", `${(px - 0.5) * 18}deg`);
    tilt.style.setProperty("--rx", `${(0.5 - py) * 18}deg`);
    tilt.style.setProperty("--mx", `${px * 100}%`);
    tilt.style.setProperty("--my", `${py * 100}%`);
  });
  document.addEventListener("pointerout", e => {
    const tilt = e.target.closest(".tcard-tilt");
    if (tilt && !tilt.contains(e.relatedTarget)) {
      tilt.style.setProperty("--rx", "0deg");
      tilt.style.setProperty("--ry", "0deg");
    }
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      ["modal-inspector", "modal-picker", "modal-reset"].forEach(closeModal);
    }
  });

  // ---------- Boot ----------
  state = safeLoad();
  if (!state) freshState();
  renderAll();
  fetchWikiImages();
})();