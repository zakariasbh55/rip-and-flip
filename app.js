(() => {
  "use strict";

  const D = window.RF_DATA;
  const SAVE_KEY = "rip_and_flip_v1"; // preserves v1/v2 saves cleanly
  const IMG_CACHE_KEY = "rip_and_flip_img_cache_v2";
  const IMG_CACHE_V1_KEY = "rip_and_flip_img_cache_v1";
  const DAILY_CASH = 5;
  const SHOW_FEE = 20;
  const MONTH_LEN = 30;
  const MONTHLY_SHOW_START_DAY = 28; // Days 28-30 of every 30-day month
  const GRAB_BAG_PRICE = 20;
  const GRAB_BAG_LIMIT = 3;
  const PACK_WAR_PRICE = 15;
  const SHOW_PACK_DISCOUNT = 0.80; // 20% off all packs during Monthly Show
  const IMG_NONE = "__NONE__";

  // Lookup maps
  const PLAYER_MAP = {};
  D.PLAYERS.forEach(r => {
    PLAYER_MAP[r[0]] = {
      id: r[0],
      name: r[1],
      team: r[2],
      pos: r[3],
      tier: r[4],
      baseVal: r[5],
      note: r[6],
      slug: r[7],
      ascii: (r[8] || r[1]).toLowerCase(),
      cardNum: r[9] || "",
      variant: r[10] || "",
      rels: r[11] || "",
      lateRc: Boolean(r[12])
    };
  });
  const PLAYERS = Object.values(PLAYER_MAP);
  const TOTAL_PLAYERS = PLAYERS.length;

  const LOGOMAN = D.OHTANI_LOGOMAN;
  const LOGOMAN_PAR = {
    key: LOGOMAN.key,
    label: LOGOMAN.label,
    short: LOGOMAN.short,
    swLabel: LOGOMAN.swLabel,
    mult: LOGOMAN.mult,
    pop: 1,
    cls: "p-ohtani-logoman",
    pillCls: "vp-super",
    serCls: "ser-one",
    relic: true,
    auto: true,
    grail: true
  };

  const PAR_MAP = {};
  D.PARALLELS.forEach(p => { PAR_MAP[p.key] = p; });
  D.RELICS.forEach(p => { PAR_MAP[p.key] = p; });
  PAR_MAP[LOGOMAN_PAR.key] = LOGOMAN_PAR;

  // Runtime state
  let state = null;
  let imgCache = loadImgCache();
  let imgMeta = { fetching: false };
  let activeTab = "shops";
  let filterTag = "all";
  let regFilter = "all";
  let regSearch = "";
  let searchQuery = "";
  let sortBy = "val_desc";
  let inspectorCardId = null;
  let activePickerTradeId = null;
  let introStep = 0;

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
  // Calendar & Monthly Mega Card Show helpers (30-day month; Show In Town on Days 28-30)
  const monthNum = () => Math.floor((state.day - 1) / MONTH_LEN) + 1;
  const dayInMonth = () => ((state.day - 1) % MONTH_LEN) + 1;
  const isMonthlyShow = () => dayInMonth() >= MONTHLY_SHOW_START_DAY;
  const monthlyDaysLeft = () => isMonthlyShow() ? (MONTH_LEN + 1 - dayInMonth()) : 0;
  const daysUntilMonthlyShow = () => isMonthlyShow() ? 0 : (MONTHLY_SHOW_START_DAY - dayInMonth());
  const isPopupShowOpen = () => state.day % 3 === 0;
  const isShowOpen = () => isMonthlyShow() || isPopupShowOpen();
  const showUnlockedToday = () => isMonthlyShow() || (isPopupShowOpen() && (hasPerk(4) || state.showPaidDay === state.day));
  const packPrice = pk => isMonthlyShow() ? Math.max(4, Math.round(pk.price * SHOW_PACK_DISCOUNT)) : pk.price;
  const packOhtaniChance = (pk, inShow = isMonthlyShow()) => (pk.ohtaniChance || 0) * (inShow ? 1.5 : 1);

  // Dynamic perk-scaled economy parameters ($15 standard grading; $10 on-site Monthly Show special)
  const gradeFee = () => {
    if (isMonthlyShow()) return hasPerk(6) ? 8 : 10;
    return hasPerk(6) ? 10 : 15;
  };
  const gradeDays = () => (hasPerk(8) || isMonthlyShow()) ? 1 : 2;
  const gradeCap = () => hasPerk(9) ? 8 : hasPerk(6) ? 5 : hasPerk(1) ? 3 : 1;
  const vaultPct = () => hasPerk(7) ? 0.90 : hasPerk(2) ? 0.86 : 0.83;
  const showSingleCount = () => isMonthlyShow() ? 8 : (hasPerk(8) ? 6 : 4);
  const packRelicChance = (pk, inShow = isMonthlyShow()) => {
    const base = (pk.id === "vaultbox" && hasPerk(9)) ? 0.22 : pk.relicChance;
    return inShow ? Math.min(0.35, base * 1.5) : base;
  };

  function showCashPop(text) {
    const slot = document.getElementById("cash-pop-slot");
    if (!slot) return;
    const el = document.createElement("span");
    el.className = "cash-pop";
    el.textContent = text;
    slot.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }

  function applyMonthlyShowBoost(odds) {
    const numbered = new Set(["prism", "blue", "gold", "red", "super"]);
    const res = odds.map(x => ({ ...x }));
    const origTotal = res.reduce((s, x) => s + x.odd, 0);
    let extra = 0;
    res.forEach(x => {
      if (numbered.has(x.key)) {
        extra += x.odd; // 2x numbered parallel odds
        x.odd *= 2;
      } else if (x.key === "auto") {
        const add = x.odd * 0.35; // 1.35x auto odds
        extra += add;
        x.odd += add;
      }
    });
    const baseObj = res.find(x => x.key === "base");
    if (baseObj) {
      const take = Math.min(extra, Math.max(0, baseObj.odd - 12));
      baseObj.odd -= take;
      extra -= take;
    }
    if (extra > 0) {
      const refObj = res.find(x => x.key === "refractor");
      if (refObj) {
        const take = Math.min(extra, Math.max(0, refObj.odd - 10));
        refObj.odd -= take;
        extra -= take;
      }
    }
    const tot = res.reduce((s, x) => s + x.odd, 0);
    if (tot > 0 && Math.abs(tot - origTotal) > 1e-6) {
      const scale = origTotal / tot;
      res.forEach(x => { x.odd *= scale; });
    }
    return res;
  }

  function ensureMonthlyState() {
    const m = monthNum();
    if (!state.monthlyShow || state.monthlyShow.month !== m) {
      state.monthlyShow = {
        month: m,
        raffleClaimed: false,
        grabBagsBought: 0,
        packWarDay: 0
      };
    }
  }

  // Safe image fallback chain for the stored 1/1 Shohei Ohtani Logoman Auto card photo
  window.RF_GRAIL_FALLBACK = function (img) {
    const list = LOGOMAN.imgs || [];
    const nextIdx = Number(img.getAttribute("data-gidx") || "0") + 1;
    if (nextIdx < list.length) {
      img.setAttribute("data-gidx", String(nextIdx));
      img.src = list[nextIdx];
    } else {
      img.remove();
    }
  };

  function loadImgCache() {
    let urls = {};
    try {
      const v1 = JSON.parse(localStorage.getItem(IMG_CACHE_V1_KEY) || "{}");
      if (v1 && v1.urls) {
        Object.entries(v1.urls).forEach(([k, v]) => {
          if (typeof v === "string" && v.startsWith("http")) urls[k] = { u: v, t: Date.now() };
        });
      }
    } catch (_) {}
    try {
      const raw = JSON.parse(localStorage.getItem(IMG_CACHE_KEY) || "{}");
      if (raw && raw.entries) {
        const now = Date.now();
        Object.entries(raw.entries).forEach(([k, entry]) => {
          if (!entry || !entry.u) return;
          const ttl = entry.u === IMG_NONE ? 864e5 : 7 * 864e5;
          if (now - (entry.t || 0) < ttl) urls[k] = entry;
        });
      }
    } catch (_) {}
    return urls;
  }

  function saveImgCache() {
    try {
      localStorage.setItem(IMG_CACHE_KEY, JSON.stringify({ entries: imgCache }));
    } catch (_) {}
  }

  function getCachedPhoto(slug) {
    const e = imgCache[slug];
    if (!e || !e.u || e.u === IMG_NONE) return "";
    return e.u;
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
          return migrateState(parsed);
        }
      }
    } catch (_) {}
    return null;
  }

  function migrateState(s) {
    if (!s.trends) s.trends = {};
    PLAYERS.forEach(p => {
      if (!s.trends[p.id]) {
        const m = Number((1 + (Math.random() - 0.5) * 0.16).toFixed(3));
        s.trends[p.id] = { mult: m, hist: Array(10).fill(m) };
      }
    });
    s.binder = s.binder.filter(c => Boolean(PLAYER_MAP[c.pid]));
    s.grading = (s.grading || []).filter(g => s.binder.some(c => c.id === g.cardId));
    // Persistent registry: keep every unique player ID ever pulled/acquired (even if sold or traded)
    const regSet = new Set(Array.isArray(s.registry) ? s.registry.filter(id => Boolean(PLAYER_MAP[id])) : []);
    s.binder.forEach(c => regSet.add(c.pid));
    if (s.pendingPack && Array.isArray(s.pendingPack.cards) && Array.isArray(s.pendingPack.revealed)) {
      s.pendingPack.cards.forEach((c, i) => {
        if (s.pendingPack.revealed[i] && PLAYER_MAP[c.pid]) regSet.add(c.pid);
      });
    }
    s.registry = [...regSet];
    if (!s.stats) s.stats = { packs: 0, sold: 0, trades: 0, bestPull: 0, relics: 0, dailyEarned: 0 };
    if (typeof s.stats.relics !== "number") {
      s.stats.relics = s.binder.filter(c => getPar(c.parallel).relic).length;
    }
    if (typeof s.stats.dailyEarned !== "number") s.stats.dailyEarned = 0;
    if (!s.monthlyShow || typeof s.monthlyShow !== "object") {
      s.monthlyShow = { month: Math.floor(((s.day || 1) - 1) / MONTH_LEN) + 1, raffleClaimed: false, grabBagsBought: 0, packWarDay: 0 };
    }
    if (!Array.isArray(s.unlocked)) s.unlocked = [];
    if (!Array.isArray(s.gradeLog)) s.gradeLog = [];
    if (typeof s.ohtaniLogomanPulled !== "boolean") {
      const already = s.binder.some(c => c.parallel === LOGOMAN.key) ||
        (s.pendingPack && s.pendingPack.cards.some(c => c.parallel === LOGOMAN.key));
      s.ohtaniLogomanPulled = Boolean(already);
    }
    if (typeof s.introSeen !== "boolean") s.introSeen = false;
    return s;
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

  function splitPlayerName(name) {
    const parts = name.trim().split(/\s+/);
    if (parts.length <= 1) return { first: "", last: name };
    return { first: parts[0], last: parts.slice(1).join(" ") };
  }

  function matchesSearch(p, qLower) {
    const normQ = qLower.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    return p.name.toLowerCase().includes(qLower) ||
           p.ascii.includes(normQ) ||
           p.team.toLowerCase().includes(qLower) ||
           (D.TEAMS[p.team]?.name || "").toLowerCase().includes(qLower) ||
           (p.cardNum || "").toLowerCase().includes(qLower);
  }

  function matchesTag(card, tag) {
    const p = getPlayer(card.pid);
    if (tag === "rc") return p.tier === "rc";
    if (tag === "prospect") return p.tier === "prospect";
    if (tag === "hof") return p.tier === "hof";
    if (tag === "pitch") return p.pos.includes("P");
    if (tag === "graded") return Boolean(card.grade);
    if (tag === "relic") return Boolean(getPar(card.parallel).relic);
    if (tag === "LAD") return p.team === "LAD" || p.team === "BRO";
    return p.team === tag;
  }

  function variantDesc(card) {
    const par = getPar(card.parallel);
    if (par.key === "base") return "";
    if (par.grail) return "1/1 Logoman Auto";
    return card.serial ? `${par.label} • ${card.serial}` : par.label;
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
    const sMult = par.grail ? 1.0 : cardSetMult(card.set);
    return Math.max(1, Math.round(p.baseVal * sMult * tr.mult * par.mult * gMult));
  }

  function isInGrading(cardId) {
    return state.grading.some(g => g.cardId === cardId);
  }

  function getShopOffer(card, shopId = state.shop) {
    if (card.locked) return { ok: false, reason: "PC Locked", amount: 0 };
    if (isInGrading(card.id)) return { ok: false, reason: "At PSA", amount: 0 };
    const val = getCardValue(card);
    const p = getPlayer(card.pid);
    const par = getPar(card.parallel);

    if (shopId === "rawdeal") {
      const pct = (card.parallel === "base" && !card.grade) ? 0.62 : 0.70;
      return { ok: true, amount: Math.max(1, Math.round(val * pct)), pct };
    }
    if (shopId === "vault") {
      const eligible = val >= 20 && (
        Boolean(card.grade) ||
        Boolean(par.relic) ||
        Boolean(par.auto) ||
        Boolean(par.grail) ||
        (par.pop && par.pop <= 99) ||
        p.tier === "hof"
      );
      if (!eligible) {
        return { ok: false, reason: val < 20 ? "Under $20" : "Raw Common", amount: 0 };
      }
      const pct = vaultPct();
      return { ok: true, amount: Math.round(val * pct), pct };
    }
    if (shopId === "show") {
      if (isMonthlyShow()) {
        const b1 = state.showBounty && matchesTag(card, state.showBounty.key);
        const b2 = state.showBounty2 && matchesTag(card, state.showBounty2.key);
        const bountyHit = Boolean(b1 || b2);
        let pct;
        if (b1 && b2) pct = Math.max(state.showBounty.pct, state.showBounty2.pct);
        else if (b1) pct = state.showBounty.pct;
        else if (b2) pct = state.showBounty2.pct;
        else if (!card.grade) {
          // Dedicated Raw & Ungraded Buyer Tables at the Monthly Show (even commons under $20!)
          pct = card.parallel === "base" ? 0.82 : 0.92;
        } else {
          pct = 0.90;
        }
        return { ok: true, amount: Math.max(1, Math.round(val * pct)), pct, bounty: bountyHit, rawDeal: !card.grade && !bountyHit };
      }
      if (!isPopupShowOpen()) {
        const nextPop = state.day + (3 - (state.day % 3));
        return { ok: false, reason: "Opens Day " + nextPop, amount: 0 };
      }
      if (!showUnlockedToday()) return { ok: false, reason: `Pay $${SHOW_FEE} Entry`, amount: 0 };
      const bountyHit = state.showBounty && matchesTag(card, state.showBounty.key);
      const pct = bountyHit ? state.showBounty.pct : 0.72;
      return { ok: true, amount: Math.max(1, Math.round(val * pct)), pct, bounty: bountyHit };
    }
    return { ok: false, reason: "Closed", amount: 0 };
  }

  function getNetWorth() {
    return state.cash + state.binder.reduce((s, c) => s + getCardValue(c), 0);
  }

  function recordRegistry(pid) {
    if (!PLAYER_MAP[pid]) return;
    if (!Array.isArray(state.registry)) state.registry = [];
    if (!state.registry.includes(pid)) state.registry.push(pid);
  }

  function updateRegBadge() {
    const el = document.getElementById("reg-count");
    if (el) el.textContent = `${getUniquePlayerIds().size}/${TOTAL_PLAYERS}`;
  }

  function getOwnedPlayerIds() {
    return new Set(state.binder.map(c => c.pid));
  }

  function getUniquePlayerIds() {
    const ids = new Set(Array.isArray(state.registry) ? state.registry : []);
    state.binder.forEach(c => ids.add(c.pid));
    return ids;
  }

  // ---------- Card Generation ----------
  function makeCard(pid, set, parallelKey, grade = null, acquiredPrice = 0) {
    const par = getPar(parallelKey);
    const serial = par.pop ? (par.pop === 1 ? "1/1" : `${randInt(1, par.pop)}/${par.pop}`) : "";
    return {
      id: state.nextCardId++,
      pid,
      set: par.grail ? LOGOMAN.set : set,
      parallel: par.key,
      serial,
      grade,
      cert: grade ? String(randInt(10000000, 99999999)) : "",
      locked: Boolean(par.grail), // Auto-protect the 1/1 Ohtani Logoman Auto in PC
      acquiredPrice,
      acquiredDay: state.day
    };
  }

  function pickPackPlayer(packId) {
    const r = Math.random();
    const stars = PLAYERS.filter(p => p.tier === "star");
    const lowStars = stars.filter(p => p.baseVal <= 10);
    const rcs = PLAYERS.filter(p => p.tier === "rc");
    const pros = PLAYERS.filter(p => p.tier === "prospect");
    const hofs = PLAYERS.filter(p => p.tier === "hof");

    if (packId === "openingday") {
      if (r < 0.04) return pick(hofs);
      if (r < 0.12) return pick(pros);
      if (r < 0.28) return pick(rcs);
      return r < 0.88 ? pick(lowStars) : pick(stars);
    }
    if (packId === "stadiumclub") {
      if (r < 0.18) return pick(hofs);
      if (r < 0.24) return pick(pros);
      if (r < 0.40) return pick(rcs);
      return r < 0.82 ? pick(lowStars) : pick(stars);
    }
    if (packId === "heritage") {
      if (r < 0.18) return pick(hofs);
      if (r < 0.26) return pick(pros);
      if (r < 0.48) return pick(rcs);
      return r < 0.84 ? pick(lowStars) : pick(stars);
    }
    if (packId === "bowmanchrome") {
      if (r < 0.44) return pick(pros);
      if (r < 0.70) return pick(rcs);
      if (r < 0.78) return pick(hofs);
      return pick(stars);
    }
    if (packId === "bowmanbest") {
      if (r < 0.28) return pick(pros);
      if (r < 0.54) return pick(rcs);
      if (r < 0.66) return pick(hofs);
      return pick(stars);
    }
    if (packId === "chrome") {
      if (r < 0.34) return pick(rcs);
      if (r < 0.42) return pick(pros);
      if (r < 0.56) return pick(hofs);
      return pick(stars);
    }
    if (packId === "jumbo") {
      if (r < 0.30) return pick(rcs);
      if (r < 0.40) return pick(pros);
      if (r < 0.58) return pick(hofs);
      return pick(stars);
    }
    if (packId === "cosmicpristine") {
      if (r < 0.28) return pick(hofs);
      if (r < 0.50) return pick(rcs);
      if (r < 0.60) return pick(pros);
      return pick(stars);
    }
    // vaultbox
    if (r < 0.58) return pick(hofs);
    if (r < 0.78) return pick(rcs);
    if (r < 0.84) return pick(pros);
    return pick(stars);
  }

  function pickPackParallel(packDef, player, inShowBoost = isMonthlyShow()) {
    const rChance = packRelicChance(packDef, inShowBoost);
    if (rChance && Math.random() < rChance) {
      return rollWeighted(D.RELICS).key;
    }

    const packId = packDef.id;
    const oddsTable = {
      openingday: [
        { key: "base", odd: 85.0 }, { key: "refractor", odd: 10.0 },
        { key: "prism", odd: 2.8 }, { key: "blue", odd: 1.2 },
        { key: "gold", odd: 0.55 }, { key: "auto", odd: 0.31 },
        { key: "red", odd: 0.11 }, { key: "super", odd: 0.03 }
      ],
      stadiumclub: [
        { key: "base", odd: 79.0 }, { key: "refractor", odd: 12.5 },
        { key: "prism", odd: 4.5 }, { key: "blue", odd: 2.1 },
        { key: "gold", odd: 1.0 }, { key: "auto", odd: 0.60 },
        { key: "red", odd: 0.24 }, { key: "super", odd: 0.06 }
      ],
      heritage: [
        { key: "base", odd: 78.5 }, { key: "refractor", odd: 12.5 },
        { key: "prism", odd: 4.7 }, { key: "blue", odd: 2.2 },
        { key: "gold", odd: 1.1 }, { key: "auto", odd: 0.65 },
        { key: "red", odd: 0.28 }, { key: "super", odd: 0.07 }
      ],
      bowmanchrome: [
        { key: "base", odd: 70.0 }, { key: "refractor", odd: 16.0 },
        { key: "prism", odd: 7.0 }, { key: "blue", odd: 3.5 },
        { key: "gold", odd: 1.8 }, { key: "auto", odd: 1.10 },
        { key: "red", odd: 0.48 }, { key: "super", odd: 0.12 }
      ],
      chrome: D.PARALLELS,
      bowmanbest: [
        { key: "base", odd: 56.0 }, { key: "refractor", odd: 21.5 },
        { key: "prism", odd: 10.5 }, { key: "blue", odd: 5.8 },
        { key: "gold", odd: 3.1 }, { key: "auto", odd: 1.9 },
        { key: "red", odd: 0.90 }, { key: "super", odd: 0.30 }
      ],
      jumbo: [
        { key: "base", odd: 50.0 }, { key: "refractor", odd: 22.0 },
        { key: "prism", odd: 11.5 }, { key: "blue", odd: 6.8 },
        { key: "gold", odd: 4.4 }, { key: "auto", odd: 3.2 },
        { key: "red", odd: 1.6 }, { key: "super", odd: 0.50 }
      ],
      cosmicpristine: [
        { key: "refractor", odd: 32.0 }, { key: "prism", odd: 26.0 },
        { key: "blue", odd: 19.0 }, { key: "gold", odd: 12.0 },
        { key: "auto", odd: 7.0 }, { key: "red", odd: 3.0 },
        { key: "super", odd: 1.0 }
      ],
      vaultbox: player.tier === "hof"
        ? [{ key: "blue", odd: 26 }, { key: "gold", odd: 28 }, { key: "auto", odd: 26 }, { key: "red", odd: 15 }, { key: "super", odd: 5 }]
        : [{ key: "blue", odd: 20 }, { key: "gold", odd: 28 }, { key: "auto", odd: 29 }, { key: "red", odd: 17 }, { key: "super", odd: 6 }]
    };
    const baseOdds = oddsTable[packId] || D.PARALLELS;
    const finalOdds = inShowBoost ? applyMonthlyShowBoost(baseOdds) : baseOdds;
    return rollWeighted(finalOdds).key;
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
    const mega = isMonthlyShow();
    const shuffled = [...D.BOUNTIES].sort(() => Math.random() - 0.5);
    const b1 = shuffled[0];
    const b2 = shuffled[1];
    state.showBounty = {
      key: b1.key,
      label: b1.label,
      pct: Number(((mega ? 1.20 : 1.10) + Math.random() * 0.15).toFixed(2))
    };
    state.showBounty2 = mega ? {
      key: b2.key,
      label: b2.label,
      pct: Number((1.20 + Math.random() * 0.15).toFixed(2))
    } : null;

    const singles = [];
    const nSingles = showSingleCount();
    for (let i = 0; i < nSingles; i++) {
      const pl = pick(PLAYERS);
      const vaultRoll = mega ? 0.38 : 0.25;
      const setName = Math.random() < vaultRoll && pl.tier === "hof" ? "Vault Relic" : "2026 Topps Chrome";
      let parKey;
      if (Math.random() < (mega ? 0.12 : 0.06)) {
        parKey = rollWeighted(D.RELICS.slice(0, mega ? 6 : 4)).key;
      } else {
        const parOdds = mega
          ? [{ key: "refractor", odd: 22 }, { key: "prism", odd: 28 }, { key: "blue", odd: 24 }, { key: "gold", odd: 17 }, { key: "auto", odd: 7 }, { key: "red", odd: 2 }]
          : setName === "Vault Relic"
            ? [{ key: "refractor", odd: 40 }, { key: "prism", odd: 30 }, { key: "blue", odd: 20 }, { key: "gold", odd: 10 }]
            : [{ key: "base", odd: 35 }, { key: "refractor", odd: 30 }, { key: "prism", odd: 20 }, { key: "blue", odd: 10 }, { key: "gold", odd: 5 }];
        parKey = rollWeighted(parOdds).key;
      }
      const grade = Math.random() < (mega ? 0.42 : 0.30) ? pick(mega ? [8, 9, 10] : [8, 9]) : null;
      const card = makeCard(pl.id, setName, parKey, grade, 0);
      const comp = getCardValue(card);
      const discMin = mega ? 0.66 : 0.72;
      const price = Math.max(5, Math.round(comp * (discMin + Math.random() * 0.14)));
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
        const parKey = Math.random() < 0.03
          ? rollWeighted(D.RELICS.slice(0, 3)).key
          : rollWeighted([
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
        greed: Number((1.03 + Math.random() * 0.07).toFixed(2)),
        maxCashOut: Math.min(120, Math.round(offerVal * 0.45)),
        offerCards,
        pickedIds: [],
        cashDelta: 0,
        done: false
      };
    });
  }

  function freshState() {
    state = {
      day: 1,
      cash: 175,
      shop: "rawdeal",
      showPaidDay: 0,
      theme: "dark",
      nextCardId: 1,
      binder: [],
      registry: [],
      grading: [],
      gradeLog: [],
      pendingPack: null,
      trends: initTrends(),
      showBounty: null,
      showBounty2: null,
      showSingles: [],
      monthlyShow: { month: 1, raffleClaimed: false, grabBagsBought: 0, packWarDay: 0 },
      trades: [],
      unlocked: [],
      ohtaniLogomanPulled: false,
      introSeen: false,
      stats: { packs: 0, sold: 0, trades: 0, bestPull: 0, relics: 0, dailyEarned: 0 }
    };
    rollShowContent();
    rollTrades();
    safeSave();
  }

  // ---------- 10 Milestones ----------
  function getMilestoneChecks() {
    const nw = getNetWorth();
    const uniq = getUniquePlayerIds().size;
    const psa10 = state.binder.filter(c => c.grade === 10).length;
    const vals = state.binder.map(c => getCardValue(c));
    const maxVal = vals.reduce((m, v) => Math.max(m, v), 0);
    const over2k = vals.filter(v => v >= 2000).length;
    const gradedHof = state.binder.filter(c => c.grade && getPlayer(c.pid).tier === "hof").length;
    const relicCount = state.binder.filter(c => getPar(c.parallel).relic).length;
    const chaseHit = state.binder.some(c => {
      const par = getPar(c.parallel);
      return c.parallel === "red" || c.parallel === "super" || par.grail || (par.relic && par.pop <= 15);
    });
    const rareRelic = state.binder.some(c => {
      const par = getPar(c.parallel);
      return par.grail || (par.relic && par.pop <= 15);
    });
    const hasOneOfOne = state.binder.some(c => {
      const par = getPar(c.parallel);
      return par.pop === 1 || par.grail;
    });
    const avg3 = (a, b, c) => Math.min(100, Math.round(((Math.min(a, 1) + Math.min(b, 1) + Math.min(c, 1)) / 3) * 100));
    const avg4 = (a, b, c, d) => Math.min(100, Math.round(((Math.min(a, 1) + Math.min(b, 1) + Math.min(c, 1) + Math.min(d, 1)) / 4) * 100));

    return [
      { id: 1, ok: nw >= 600 && uniq >= 25, pct: Math.min(100, Math.round((Math.min(nw / 600, 1) + Math.min(uniq / 25, 1)) * 50)), prog: `${fmt(nw)} / $600 NW • ${uniq}/25 players` },
      { id: 2, ok: nw >= 2500 && psa10 >= 1, pct: Math.min(100, Math.round((Math.min(nw / 2500, 1) + Math.min(psa10 / 1, 1)) * 50)), prog: `${fmt(nw)} / $2,500 NW • ${psa10}/1 PSA 10` },
      { id: 3, ok: nw >= 12000 && maxVal >= 1000, pct: Math.min(100, Math.round((Math.min(nw / 12000, 1) + Math.min(maxVal / 1000, 1)) * 50)), prog: `${fmt(nw)} / $12,000 NW • Top card ${fmt(maxVal)} / $1,000` },
      { id: 4, ok: nw >= 40000 && uniq >= 100 && gradedHof >= 3, pct: avg3(nw / 40000, uniq / 100, gradedHof / 3), prog: `${fmt(nw)} / $40k • ${uniq}/100 players • ${gradedHof}/3 Graded HOF` },
      { id: 5, ok: nw >= 100000 && uniq >= 150 && chaseHit, pct: avg3(nw / 100000, uniq / 150, chaseHit ? 1 : 0), prog: `${fmt(nw)} / $100k • ${uniq}/150 players • Chase Hit: ${chaseHit ? "Yes" : "No"}` },
      { id: 6, ok: nw >= 200000 && psa10 >= 5 && relicCount >= 2, pct: avg3(nw / 200000, psa10 / 5, relicCount / 2), prog: `${fmt(nw)} / $200k • ${psa10}/5 PSA 10 • ${relicCount}/2 Relics` },
      { id: 7, ok: nw >= 450000 && maxVal >= 3500 && gradedHof >= 10, pct: avg3(nw / 450000, maxVal / 3500, gradedHof / 10), prog: `${fmt(nw)} / $450k • Top ${fmt(maxVal)} / $3.5k • ${gradedHof}/10 Graded HOF` },
      { id: 8, ok: nw >= 900000 && over2k >= 5 && relicCount >= 6, pct: avg3(nw / 900000, over2k / 5, relicCount / 6), prog: `${fmt(nw)} / $900k • ${over2k}/5 cards $2k+ • ${relicCount}/6 Relics` },
      { id: 9, ok: nw >= 1750000 && psa10 >= 15 && rareRelic, pct: avg3(nw / 1750000, psa10 / 15, rareRelic ? 1 : 0), prog: `${fmt(nw)} / $1.75M • ${psa10}/15 PSA 10 • Relic /15 or Logoman: ${rareRelic ? "Yes" : "No"}` },
      { id: 10, ok: nw >= 3000000 && uniq >= TOTAL_PLAYERS && psa10 >= 25 && hasOneOfOne, pct: avg4(nw / 3000000, uniq / TOTAL_PLAYERS, psa10 / 25, hasOneOfOne ? 1 : 0), prog: `${fmt(nw)} / $3M • ${uniq}/${TOTAL_PLAYERS} • ${psa10}/25 PSA 10 • 1/1: ${hasOneOfOne ? "Yes" : "No"}` }
    ];
  }

  function checkMilestones() {
    let gained = false;
    getMilestoneChecks().forEach(chk => {
      if (chk.ok && !state.unlocked.includes(chk.id)) {
        state.unlocked.push(chk.id);
        const m = D.MILESTONES.find(x => x.id === chk.id);
        toast(`Milestone Unlocked: #${m.id} ${m.title}! (${m.perk})`, "good");
        fireConfetti(chk.id >= 9 ? 120 : 70);
        gained = true;
      }
    });
    if (gained) safeSave();
  }

  function currentRankTitle() {
    const ranks = [
      [10, "💎 Immortal Curator"],
      [9, "Cooperstown Archivist"],
      [8, "Show Floor Mogul"],
      [7, "Vault Partner"],
      [6, "Grading Shark"],
      [5, "👑 Hobby Icon"],
      [4, "Bay Area Whale"],
      [3, "High-Roller Breaker"],
      [2, "Slab Sniper"],
      [1, "Card Show Regular"]
    ];
    for (const [id, title] of ranks) {
      if (hasPerk(id)) return title;
    }
    return "Hobby Newcomer";
  }

  // ---------- 2-Stage Wikimedia Portrait Fetching & Caching ----------
  function hydrateMountedImages() {
    document.querySelectorAll("img.grail-art").forEach(img => {
      if (img.complete && img.naturalWidth > 0) {
        const gWrap = img.parentElement;
        const inner = img.closest(".tcard-inner");
        const tc = img.closest(".tcard");
        if (gWrap) gWrap.classList.add("has-custom-art");
        if (inner) inner.classList.add("has-custom-art-wrap");
        if (tc) tc.classList.add("has-custom-art-card");
      }
    });
    document.querySelectorAll("img[data-slug]").forEach(img => {
      const slug = img.getAttribute("data-slug");
      const src = getCachedPhoto(slug);
      if (src && !img.getAttribute("src")) img.src = src;
    });
    const statusEl = document.getElementById("photo-status");
    if (statusEl) {
      const count = PLAYERS.filter(p => Boolean(getCachedPhoto(p.slug))).length;
      statusEl.textContent = imgMeta.fetching
        ? `Photos loading: ${count}/${TOTAL_PLAYERS}...`
        : `Photos cached: ${count}/${TOTAL_PLAYERS}`;
    }
  }

  async function fetchWikiImages(force = false) {
    if (imgMeta.fetching) return;
    if (force) {
      PLAYERS.forEach(p => {
        if (imgCache[p.slug]?.u === IMG_NONE) delete imgCache[p.slug];
      });
    }
    const missing = PLAYERS.filter(p => !imgCache[p.slug]);
    if (!missing.length) { hydrateMountedImages(); return; }

    imgMeta.fetching = true;
    hydrateMountedImages();

    const unresolved = [];
    for (let i = 0; i < missing.length; i += 25) {
      const batch = missing.slice(i, i + 25);
      try {
        const titles = encodeURIComponent(batch.map(p => p.slug).join("|"));
        const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${titles}&prop=pageimages&piprop=thumbnail&pithumbsize=320&pilimit=25&redirects=1&format=json&origin=*`;
        const res = await fetch(url);
        if (!res.ok) { batch.forEach(p => unresolved.push(p)); continue; }
        const data = await res.json();
        const q = data.query || {};
        const norm = {}, redir = {};
        (q.normalized || []).forEach(n => { norm[n.from] = n.to; });
        (q.redirects || []).forEach(r => { redir[r.from] = r.to; });
        const resolve = title => {
          let t = title.replace(/_/g, " ");
          if (norm[t]) t = norm[t];
          if (redir[t]) t = redir[t];
          return t;
        };
        const titleToThumb = {};
        Object.values(q.pages || {}).forEach(pg => {
          if (pg.thumbnail && pg.thumbnail.source) titleToThumb[pg.title] = pg.thumbnail.source;
        });

        let updated = false;
        batch.forEach(p => {
          const src = titleToThumb[resolve(p.slug)];
          if (src) {
            imgCache[p.slug] = { u: src, t: Date.now() };
            updated = true;
          } else {
            unresolved.push(p);
          }
        });
        if (updated) { saveImgCache(); hydrateMountedImages(); }
      } catch (_) {
        imgMeta.fetching = false;
        hydrateMountedImages();
        return;
      }
    }

    const toSearch = unresolved.slice(0, 80);
    for (const p of toSearch) {
      try {
        const lastWord = p.ascii.replace(/\b(jr|sr|ii|iii)\.?$/i, "").trim().split(/\s+/).pop().toLowerCase();
        const qStr = encodeURIComponent(`${p.name} baseball`);
        const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${qStr}&gsrlimit=3&prop=pageimages&piprop=thumbnail&pithumbsize=320&format=json&origin=*`;
        const res = await fetch(url);
        if (!res.ok) continue;
        const data = await res.json();
        const pages = Object.values((data.query && data.query.pages) || {})
          .sort((a, b) => (a.index || 9) - (b.index || 9));
        let found = "";
        for (const pg of pages) {
          const tLow = (pg.title || "").toLowerCase();
          if (pg.thumbnail?.source && tLow.includes(lastWord) && !tLow.includes("list of") && !tLow.includes("season")) {
            found = pg.thumbnail.source;
            break;
          }
        }
        imgCache[p.slug] = { u: found || IMG_NONE, t: Date.now() };
        saveImgCache();
        if (found) hydrateMountedImages();
      } catch (_) {
        break;
      }
    }

    imgMeta.fetching = false;
    hydrateMountedImages();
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
        x: canvas.width * (0.2 + Math.random() * 0.6),
        y: canvas.height * 0.28,
        vx: (Math.random() - 0.5) * 15,
        vy: -Math.random() * 12 - 4,
        size: 5 + Math.random() * 6,
        color: pick(colors),
        rot: Math.random() * 360,
        vr: (Math.random() - 0.5) * 14,
        life: 75 + Math.random() * 50
      });
    }
    if (!fxRunning) { fxRunning = true; requestAnimationFrame(tickFx); }
  }
  function tickFx() {
    const canvas = document.getElementById("fx-canvas");
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    fxParticles = fxParticles.filter(p => p.life > 0);
    fxParticles.forEach(p => {
      p.x += p.vx; p.y += p.vy; p.vy += 0.32; p.rot += p.vr; p.life--;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot * Math.PI / 180);
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 35));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    });
    if (fxParticles.length) requestAnimationFrame(tickFx);
    else { ctx.clearRect(0, 0, canvas.width, canvas.height); fxRunning = false; }
  }

  function toast(msg, kind = "") {
    const stack = document.getElementById("toast-stack");
    const el = document.createElement("div");
    el.className = "toast " + kind;
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  // ---------- Card HTML Renderer ----------
  function cardArchSvg(strokeCol) {
    return `<svg class="tcard-arch" viewBox="0 0 250 350" preserveAspectRatio="none" aria-hidden="true">
      <path d="M 31 300 L 31 20 Q 31 4 49 4 L 188 4 Q 198 4 202 12" fill="none" stroke="${strokeCol}" stroke-width="2.6" stroke-opacity="0.92"/>
      <path d="M 36 294 L 36 23 Q 36 10 51 10 L 184 10" fill="none" stroke="${strokeCol}" stroke-width="1.2" stroke-opacity="0.58"/>
      <path d="M 244 26 L 244 272 Q 244 282 232 282" fill="none" stroke="${strokeCol}" stroke-width="1.6" stroke-opacity="0.52"/>
    </svg>`;
  }

  function diamondBadgeSvg(teamPrimary) {
    return `<div class="tcard-diamond" style="background:${teamPrimary};" aria-hidden="true">
      <svg viewBox="0 0 40 40" width="84%" height="84%">
        <polygon points="20,5 35,20 20,35 5,20" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linejoin="round"/>
        <circle cx="20" cy="20" r="3" fill="#ffffff"/>
        <rect x="17.8" y="4.8" width="4.4" height="4.4" transform="rotate(45 20 7)" fill="#ffffff"/>
        <rect x="30.8" y="17.8" width="4.4" height="4.4" transform="rotate(45 33 20)" fill="#ffffff"/>
        <rect x="17.8" y="30.8" width="4.4" height="4.4" transform="rotate(45 20 33)" fill="#ffffff"/>
        <rect x="4.8" y="17.8" width="4.4" height="4.4" transform="rotate(45 7 20)" fill="#ffffff"/>
      </svg>
    </div>`;
  }

  function logomanSilhouetteSvg() {
    return `<svg viewBox="0 0 60 36" aria-hidden="true">
      <rect x="2" y="2" width="56" height="32" rx="6" fill="none" stroke="#fef9c3" stroke-width="2.5"/>
      <path d="M2 18 L24 18 L26 24 L20 34 L2 34 Z" fill="#1d4ed8"/>
      <path d="M58 18 L34 18 L38 2 L58 2 Z" fill="#dc2626"/>
      <circle cx="29" cy="11" r="4" fill="#ffffff"/>
      <path d="M21 28 Q26 16 32 16 Q38 16 40 28 L35 28 L34 22 L29 22 L27 28 Z" fill="#ffffff"/>
      <circle cx="13" cy="19" r="3" fill="#ffffff"/>
    </svg>`;
  }

  function cardHtml(card, opts = {}) {
    const p = getPlayer(card.pid);
    const par = getPar(card.parallel);
    const team = D.TEAMS[p.team] || D.TEAMS.MLB;
    const setObj = D.SETS[card.set] || D.SETS["2026 Topps Chrome"];
    const src = getCachedPhoto(p.slug);
    const imgTag = `<img data-slug="${esc(p.slug)}" ${src ? `src="${esc(src)}"` : ""} alt="${esc(p.name)}" onload="this.classList.add('loaded')" onerror="this.remove()" />`;

    const nm = splitPlayerName(p.name);
    const lastLenCls = nm.last.length >= 13 ? "xlong" : nm.last.length >= 9 ? "long" : "";
    const monoCls = team.mono.length >= 3 ? "mono-sm" : "";

    // Special 1/1 Shohei Ohtani Logoman Auto card rendering:
    // Displays stored custom image assets/ohtani-logoman-auto.(jpg|png|webp) if present; otherwise bespoke Gold Logoman Auto fallback!
    if (par.grail) {
      const grailImg = `<img class="grail-art" src="${esc(LOGOMAN.imgs[0])}" data-gidx="0" alt="Shohei Ohtani 1/1 Topps Dynasty Black Logoman Auto" onload="this.parentElement.classList.add('has-custom-art');this.closest('.tcard-inner').classList.add('has-custom-art-wrap');this.closest('.tcard').classList.add('has-custom-art-card')" onerror="window.RF_GRAIL_FALLBACK(this)" />`;
      const inner = `
        <div class="tcard set-grail p-ohtani-logoman">
          <div class="tcard-inner">
            <div class="tcard-shards"></div>
            <div class="tcard-glare"></div>
            <div class="grail-full-img">
              <div class="tcard-photo" style="width:100%;height:100%;padding-left:11.5cqw;background:radial-gradient(circle at 60% 25%, #ef3e4255, #005a9c 55%, #090d14 100%);color:#fff;">
                <div class="crest-fallback">
                  <span class="crest-initials">SO</span>
                  <span class="crest-team">LAD • DH/P</span>
                </div>
                ${imgTag}
                <span class="auto-sig" style="color:#0ea5e9;font-size:10cqw;">S. Ohtani</span>
              </div>
              <div class="relic-bay" style="position:absolute;left:0;right:0;bottom:19cqw;background:linear-gradient(180deg,#1c1406,#09090b);border-top-color:#facc15;border-bottom-color:#facc15;">
                <div class="relic-window logoman-patch">${logomanSilhouetteSvg()}</div>
                <div class="relic-meta logoman-meta">
                  <small>Gold Logoman</small>
                  <strong>1/1 Auto</strong>
                </div>
              </div>
              <div class="tcard-rail" style="background:linear-gradient(180deg, rgba(120,53,15,0.88), rgba(0,90,156,0.55) 55%, rgba(120,53,15,0.92));">
                <span class="tcard-rail-text">DODGERS</span>
              </div>
              ${cardArchSvg("#fde68a")}
              <span class="tcard-brand-stamp" style="border-color:#fde047;color:#fef08a;">1/1</span>
              <div class="tcard-bottom" style="position:absolute;left:0;right:0;bottom:0;">
                <span class="tcard-mono" style="color:#fef08a;">LA</span>
                <div class="tcard-namebox">
                  <span class="tcard-first">Shohei</span>
                  <span class="tcard-last" style="color:#fde047;">Ohtani</span>
                  <span class="tcard-varpill vp-super">LOGOMAN AUTO</span>
                </div>
                ${diamondBadgeSvg("#b45309")}
              </div>
              ${grailImg}
            </div>
            <span class="tcard-serial ser-one">1/1</span>
            ${card.locked && !opts.hideLock ? `<span class="lock-stamp" title="PC Locked">🔒</span>` : ""}
          </div>
        </div>`;

      let body = inner;
      if (card.grade) {
        const gTag = (D.GRADES.find(g => g.grade === card.grade) || {}).tag || "";
        body = `
          <div class="slab">
            <div class="slab-label">
              <div class="slab-label-left">Shohei Ohtani<small>1/1 Dynasty Black Logoman Auto #${esc(card.cert)}</small></div>
              <div class="slab-grade"><span>${esc(gTag)}</span>${card.grade}</div>
            </div>
            ${inner}
          </div>`;
      }
      const inspectAttr = opts.noInspect ? "" : `data-inspect="${card.id}"`;
      const slabCls = card.grade ? " has-slab" : "";
      return `<div class="tcard-wrap wrap-landscape ${opts.cls || ""}"><div class="tcard-tilt tcard-landscape${slabCls}" ${inspectAttr}>${body}</div></div>`;
    }

    const shield = p.tier === "rc"
      ? `<span class="tcard-tier-shield">RC</span>`
      : p.tier === "prospect"
        ? `<span class="tcard-tier-shield prospect">1ST</span>`
        : p.tier === "hof"
          ? `<span class="tcard-tier-shield hof">HOF</span>`
          : "";

    const archStroke = (setObj.cls === "set-vault" || par.key === "gold" || par.key === "super" || par.key === "relic_logo")
      ? "#fde68a"
      : "#ffffff";

    const serialBadge = card.serial
      ? `<span class="tcard-serial ${par.serCls || ""}">${esc(card.serial)}</span>`
      : "";

    const varPill = par.key !== "base"
      ? `<span class="tcard-varpill ${par.pillCls || ""}">${esc(par.short)}</span>`
      : "";

    const relicBay = par.relic
      ? `<div class="relic-bay" style="--tp:${team.p};--ts:${team.s};">
           <div class="relic-window ${par.swatch}"></div>
           <div class="relic-meta">
             <small>Game-Used</small>
             <strong>${esc(par.swLabel)}</strong>
           </div>
         </div>`
      : "";

    const inner = `
      <div class="tcard ${setObj.cls} ${par.cls}">
        <div class="tcard-inner">
          <div class="tcard-shards"></div>
          <div class="tcard-glare"></div>
          <div class="tcard-photo" style="background:radial-gradient(circle at 60% 30%, ${team.s}88, ${team.p} 62%, #090d14 100%);color:${team.t};">
            <div class="crest-fallback">
              <span class="crest-initials">${esc(initials(p.name))}</span>
              <span class="crest-team">${esc(p.team)} • ${esc(p.pos)}</span>
            </div>
            ${imgTag}
            ${par.auto ? `<span class="auto-sig">${esc(nm.last.split(" ")[0])}</span>` : ""}
          </div>
          ${relicBay}
          <div class="tcard-rail" style="background:linear-gradient(180deg, ${team.p}cc, ${team.p}55 55%, ${team.p}e6);">
            <span class="tcard-rail-text">${esc(team.nick)}</span>
          </div>
          ${cardArchSvg(archStroke)}
          <span class="tcard-brand-stamp">R&amp;F</span>
          ${shield}
          ${serialBadge}
          ${card.locked && !opts.hideLock ? `<span class="lock-stamp" title="PC Locked">🔒</span>` : ""}
          <div class="tcard-bottom ${team.mono.length >= 3 ? "has-wide-mono" : ""}">
            <span class="tcard-mono ${monoCls}" style="color:#fff;">${esc(team.mono)}</span>
            <div class="tcard-namebox">
              ${nm.first ? `<span class="tcard-first">${esc(nm.first)}</span>` : ""}
              <span class="tcard-last ${lastLenCls}">${esc(nm.last)}</span>
              ${varPill}
            </div>
            ${diamondBadgeSvg(team.p)}
          </div>
        </div>
      </div>`;

    let body = inner;
    if (card.grade) {
      const gTag = (D.GRADES.find(g => g.grade === card.grade) || {}).tag || "";
      const labelSub = `${card.set}${p.cardNum ? " " + p.cardNum : ""}${par.key !== "base" ? " • " + par.short : ""}${card.serial ? " " + card.serial : ""} #${card.cert}`;
      body = `
        <div class="slab">
          <div class="slab-label">
            <div class="slab-label-left">${esc(p.name)}<small>${esc(labelSub)}</small></div>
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

  // ---------- 3-Step Intro Pop-Up ----------
  function renderIntro() {
    const steps = [
      {
        kicker: "Step 1 of 3 • Core Loop",
        title: "Rip, Grade & Flip Your Way Up",
        lead: "You start on Day 1 with $175 and a blank 202-player registry. Build your bankroll through smart buys, pulls, and timing.",
        body: `
          <ul class="intro-list">
            <li><span class="intro-ico">📦</span><div><strong>Buy &amp; Rip Sealed Packs:</strong> 9 pack tiers from $5 Opening Day Value Packs up to $200 Cosmic &amp; Pristine and the $300 Vault Hit Box. Commons rarely cover pack cost—hunt color parallels, On-Card Autos, and scarce numbered Game-Used Relics.</div></li>
            <li><span class="intro-ico">💎</span><div><strong>Grade Selectively at PSA ($15):</strong> Submit promising raw hits for $15 ($10 during Monthly Show Express!) to chase Gem Mint 10 slabs (2.6× value). Watch out—PSA 7s can lose you money!</div></li>
            <li><span class="intro-ico">📈</span><div><strong>Daily Cash, Comps &amp; Trades:</strong> Every <strong>Next Day (+$5) →</strong> grants <strong>+$5 cash</strong>, shifts comps, refreshes the Trade Floor, and advances PSA grading.</div></li>
          </ul>`
      },
      {
        kicker: "Step 2 of 3 • Where to Sell",
        title: "Three Bay Area Hobby Stops",
        lead: "Selling at the right shop makes or breaks your bankroll. Set your active shop from Shops or directly inside your Binder.",
        body: `
          <ul class="intro-list">
            <li><span class="intro-ico">🏪</span><div><strong>Raw Deal Card Shack:</strong> Always open for instant cash—at stiff haircuts (62% on raw commons, 70% on parallels, Autos, Relics, and slabs).</div></li>
            <li><span class="intro-ico">🏛</span><div><strong>The Museum Vault:</strong> Rejects cards under $20, but pays <strong>83%–90% comp</strong> on graded slabs, numbered /99 or rarer, Autos, Game-Used Relics, and HOF Legends.</div></li>
            <li><span class="intro-ico">🎪</span><div><strong>Card Shows:</strong> Pop-ups hit every 3rd day ($20 until Rank 4). <strong>Once a month (Days 28–30)</strong>, the FREE Mega Show rolls into town: <strong>20% off packs</strong>, <strong>2× numbered odds</strong>, Raw Buyers (82%/92%), Mystery Bags, Pack Wars, Free Raffle &amp; $10 Express Grading!</div></li>
          </ul>`
      },
      {
        kicker: "Step 3 of 3 • How to Win",
        title: "Climb 10 Ranks & Hunt the 1/1 Grail",
        lead: "Complete all 10 escalating Milestones—from Card Show Regular ($600 NW) to Immortal Curator ($3,000,000 NW, 202/202 registry, 25 PSA 10s, and a 1/1)—unlocking bigger perks at every tier.",
        body: `
          <div class="intro-grail-teaser">
            <div class="intro-grail-mini">
              <span style="font-size:11px;font-weight:900;color:#111;z-index:1;text-align:center;line-height:1.1;">1/1<br>OHTANI</span>
              <img src="${esc(LOGOMAN.imgs[0])}" data-gidx="0" alt="" style="z-index:2;" onerror="window.RF_GRAIL_FALLBACK(this)" />
            </div>
            <div style="text-align:left;">
              <div style="font-weight:900;font-size:14px;color:#fde047;">★ 1/1 Shohei Ohtani Logoman Auto</div>
              <div class="small muted" style="margin-top:3px;">
                The single rarest card in the entire game—Topps Dynasty Black 50th HR &amp; 50th SB Pants Logoman Auto, at roughly royal-flush odds (strongest shot in Jumbo &amp; the $300 Vault Hit Box). <strong>Only one copy can ever exist per save</strong>, auto-locked in your PC and worth thousands raw—or $18,000+ as a PSA 10.
              </div>
            </div>
          </div>
          <p class="small muted" style="text-align:center;margin:12px 0 0;">Lock favorites with 🔒 to protect them in your PC, and tap <strong>?</strong> in the header anytime to reopen this guide.</p>`
      }
    ];

    const st = steps[introStep];
    document.getElementById("intro-dots").innerHTML = steps.map((_, i) =>
      `<span class="intro-dot ${i < introStep ? "done" : i === introStep ? "active" : ""}"></span>`
    ).join("");
    document.getElementById("intro-body").innerHTML = `
      <div class="intro-step-kicker">${esc(st.kicker)}</div>
      <h2 class="intro-step-title" id="intro-title">${esc(st.title)}</h2>
      <p class="intro-step-lead">${esc(st.lead)}</p>
      ${st.body}`;

    document.getElementById("btn-intro-back").hidden = introStep === 0;
    document.getElementById("btn-intro-skip").hidden = introStep === steps.length - 1;
    document.getElementById("btn-intro-next").textContent = introStep === steps.length - 1 ? "Start Ripping →" : "Next →";
  }

  function openIntro(step = 0) {
    introStep = step;
    renderIntro();
    document.getElementById("modal-intro").hidden = false;
  }

  function finishIntro() {
    state.introSeen = true;
    document.getElementById("modal-intro").hidden = true;
    safeSave();
  }

  // ---------- Grail Pull Overlay ----------
  function openGrailOverlay(card) {
    document.getElementById("grail-card-slot").innerHTML = cardHtml(card, { noInspect: true, hideLock: true });
    document.getElementById("modal-grail").hidden = false;
    hydrateMountedImages();
  }

  // ---------- New Game / Reset Confirmation Modal ----------
  function openResetModal() {
    document.getElementById("modal-reset").hidden = false;
  }

  function performHardReset() {
    try { localStorage.removeItem(SAVE_KEY); } catch (_) {}
    closeModal("modal-reset");
    filterTag = "all";
    regFilter = "all";
    regSearch = "";
    searchQuery = "";
    activeTab = "shops";
    freshState();
    renderAll();
    openIntro(0);
    toast("New game started — Day 1 ($175). Good luck!");
  }

  // ---------- Render Functions ----------
  function renderHeader() {
    document.documentElement.setAttribute("data-theme", state.theme);
    document.body.classList.toggle("theme-gold-binder", hasPerk(5) && !hasPerk(10));
    document.body.classList.toggle("theme-platinum-binder", hasPerk(10));
    document.getElementById("btn-theme").textContent = state.theme === "dark" ? "☀" : "☾";
    document.getElementById("hud-cash").textContent = fmt(state.cash);
    document.getElementById("hud-nw").textContent = fmt(getNetWorth());
    document.getElementById("hud-day").textContent = state.day;
    const calEl = document.getElementById("hud-cal-label");
    if (calEl) calEl.textContent = `M${monthNum()} • D${dayInMonth()}/${MONTH_LEN}`;
    const showBadge = document.getElementById("show-badge");
    if (showBadge) showBadge.hidden = !isMonthlyShow();
    document.getElementById("rank-label").textContent = currentRankTitle();
    document.getElementById("binder-count").textContent = state.binder.length;
    document.getElementById("reg-count").textContent = `${getUniquePlayerIds().size}/${TOTAL_PLAYERS}`;

    const ripBadge = document.getElementById("rip-badge");
    ripBadge.hidden = !state.pendingPack;
    const gradeBadge = document.getElementById("grade-badge");
    gradeBadge.hidden = state.grading.length === 0;
    gradeBadge.textContent = state.grading.length;

    const tickPlayers = PLAYERS.filter(p => p.baseVal >= 11).slice(0, 24);
    const items = tickPlayers.map(p => {
      const tr = getTrend(p.id);
      const pct = Math.round((tr.mult - 1) * 100);
      const cls = pct >= 0 ? "tick-up" : "tick-dn";
      const sign = pct >= 0 ? "+" : "";
      return `<span class="tick-item">${esc(p.name)} <span class="${cls}">${sign}${pct}%</span></span>`;
    }).join("");
    document.getElementById("ticker-track").innerHTML = items + items;
  }

  function getRawCommonsSellList() {
    return state.binder.filter(c => !c.locked && !c.grade && c.parallel === "base" && !isInGrading(c.id));
  }

  function renderShops() {
    ensureMonthlyState();
    const mega = isMonthlyShow();
    const showOpen = isShowOpen();
    const showPaid = showUnlockedToday();
    const popDays = isPopupShowOpen() ? 0 : 3 - (state.day % 3);
    const daysToMega = daysUntilMonthlyShow();
    const daysLeft = monthlyDaysLeft();

    let megaBanner = "";
    if (mega) {
      const rawCommons = getRawCommonsSellList();
      const rawTotal = rawCommons.reduce((s, c) => s + getShopOffer(c, "show").amount, 0);
      const bagsLeft = Math.max(0, GRAB_BAG_LIMIT - state.monthlyShow.grabBagsBought);
      const raffleDone = Boolean(state.monthlyShow.raffleClaimed);
      const warDone = state.monthlyShow.packWarDay === state.day;
      const gFee = gradeFee();

      megaBanner = `
        <div class="mega-show-banner">
          <div class="mega-show-top">
            <div>
              <span class="mega-kicker">🎪 Monthly Card Show • In Town!</span>
              <h2>Month ${monthNum()} Bay Area Mega Show — ${daysLeft === 1 ? "FINAL DAY!" : `${daysLeft} Days Left`}</h2>
              <div class="small muted">Free admission! Bounties: <strong class="good">${esc(state.showBounty.label)} (${Math.round(state.showBounty.pct * 100)}%)</strong>${state.showBounty2 ? ` &amp; <strong class="good">${esc(state.showBounty2.label)} (${Math.round(state.showBounty2.pct * 100)}%)</strong>` : ""}</div>
            </div>
            <button class="btn btn-sm ${state.shop === "show" ? "btn-good" : "btn-primary"}" data-select-shop="show">
              ${state.shop === "show" ? "✓ Raw Buyers Active" : "Use Raw Buyer Tables →"}
            </button>
          </div>
          <div class="mega-perks">
            <span class="mega-perk">20% Off All Packs</span>
            <span class="mega-perk">2× Numbered Parallel Odds</span>
            <span class="mega-perk">1.5× Relic &amp; 1/1 Odds</span>
            <span class="mega-perk">Raw Buyers: 82% Commons / 92% Hits</span>
            <span class="mega-perk">On-Site PSA: $${gFee} • 1d Return</span>
          </div>
          <div class="show-attractions">
            <div class="show-booth">
              <div>
                <h4>🎁 Free Door Prize Raffle</h4>
                <div class="small muted">1 free spin every monthly show for $25–$100 cash, a free Chrome Hobby pack, or a numbered HOF/star card.</div>
              </div>
              <button class="btn btn-primary btn-sm" id="btn-show-raffle" ${raffleDone ? "disabled" : ""}>
                ${raffleDone ? "Claimed This Month" : "Spin Free Raffle!"}
              </button>
            </div>
            <div class="show-booth">
              <div>
                <h4>🎲 Mystery Grab Bag ($${GRAB_BAG_PRICE})</h4>
                <div class="small muted">Guaranteed Refractor+, numbered color, Relic, HOF Legend, or pre-graded PSA slab. (${bagsLeft}/${GRAB_BAG_LIMIT} left this show)</div>
              </div>
              <button class="btn btn-primary btn-sm" id="btn-buy-grabbag" ${bagsLeft > 0 && !state.pendingPack && state.cash >= GRAB_BAG_PRICE ? "" : "disabled"}>
                ${bagsLeft <= 0 ? "Sold Out" : state.pendingPack ? "Rip Open Pack First" : state.cash < GRAB_BAG_PRICE ? `Need $${GRAB_BAG_PRICE}` : `Buy Grab Bag ($${GRAB_BAG_PRICE})`}
              </button>
            </div>
            <div class="show-booth">
              <div>
                <h4>⚔ Pack War Booth ($${PACK_WAR_PRICE})</h4>
                <div class="small muted">Rip 1 card head-to-head vs. a booth dealer! Higher comp wins <strong>both</strong> cards (1× per show day).</div>
              </div>
              <button class="btn btn-primary btn-sm" id="btn-pack-war" ${!warDone && state.cash >= PACK_WAR_PRICE ? "" : "disabled"}>
                ${warDone ? "Played Today" : state.cash < PACK_WAR_PRICE ? `Need $${PACK_WAR_PRICE}` : `Enter Pack War ($${PACK_WAR_PRICE})`}
              </button>
            </div>
            <div class="show-booth">
              <div>
                <h4>💵 Raw Commons Buy Table</h4>
                <div class="small muted">Unload all unlocked, ungraded base commons at <strong>82% comp</strong> (or Bounty%!) — ${rawCommons.length} card${rawCommons.length === 1 ? "" : "s"} (${fmt(rawTotal)}).</div>
              </div>
              <button class="btn btn-good btn-sm" id="btn-quicksell-raw" ${rawCommons.length > 0 ? "" : "disabled"}>
                ${rawCommons.length > 0 ? `Sell ${rawCommons.length} Raw (${fmt(rawTotal)})` : "No Raw Commons"}
              </button>
            </div>
          </div>
        </div>`;
    } else {
      megaBanner = `
        <div class="show-countdown-bar">
          <div>
            <strong>📅 Month ${monthNum()}, Day ${dayInMonth()}/${MONTH_LEN}</strong>
            <span class="muted"> • Next <strong>Monthly Mega Card Show</strong> arrives in <strong class="accent">${daysToMega} day${daysToMega === 1 ? "" : "s"}</strong> (Days 28–30): 20% off packs, 2× numbered odds, Raw Buyers, Grab Bags &amp; Pack Wars.</span>
          </div>
          <span class="tag">+$${DAILY_CASH} / day</span>
        </div>`;
    }

    const shopCards = D.SHOPS.map(sh => {
      const active = state.shop === sh.id;
      let statusTag = `<span class="tag tag-open">Open</span>`;
      if (sh.id === "show") {
        if (mega) statusTag = `<span class="tag tag-grail">MEGA SHOW FREE!</span>`;
        else statusTag = showOpen
          ? (showPaid ? `<span class="tag tag-open">Inside</span>` : `<span class="tag tag-hof">$${SHOW_FEE} Entry</span>`)
          : `<span class="tag tag-closed">Pop-Up in ${popDays}d</span>`;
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
      const effPrice = packPrice(pk);
      const canBuy = !locked && !state.pendingPack && state.cash >= effPrice;
      const rc = packRelicChance(pk, mega);
      const oc = packOhtaniChance(pk, mega);
      const relicNote = `Relics: ${(rc * 100).toFixed(rc < 0.01 ? 2 : 1)}%/card${mega ? " (1.5×!)" : ""}`;
      const grailNote = state.ohtaniLogomanPulled
        ? `1/1 Ohtani: Pulled`
        : `1/1 Ohtani: ~1 in ${Math.round(1 / (1 - Math.pow(1 - oc, pk.cards))).toLocaleString()} packs${mega ? " (1.5×!)" : ""}`;
      const priceHtml = mega
        ? `<div class="price-stack"><span class="price-old">${fmt(pk.price)}</span><span class="price-show">${fmt(effPrice)}</span></div>`
        : `<strong class="accent">${fmt(pk.price)}</strong>`;
      return `
        <div class="box ${mega ? "show-deal-card" : ""}" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
          <div>
            ${pk.tierTag ? `<span class="pack-tier-pill ${pk.tierCls || ""}">${esc(pk.tierTag)}</span>` : ""}
            ${mega ? `<span class="pack-hot-tag">-20% • 2× #&apos;d</span>` : ""}
            <div style="display:flex;justify-content:space-between;gap:6px;align-items:start;">
              <h3>${esc(pk.name)}</h3>
              ${priceHtml}
            </div>
            <div class="small muted">${pk.cards} card${pk.cards > 1 ? "s" : ""} • ${esc(pk.set)}</div>
            <div class="small" style="color:var(--accent-2);font-weight:600;margin-top:2px;">${esc(relicNote)}</div>
            <div class="small" style="color:${state.ohtaniLogomanPulled ? "var(--muted)" : "#fde047"};font-weight:600;">${esc(grailNote)}</div>
            <p class="small muted" style="margin:6px 0 0;">${esc(pk.desc)}</p>
          </div>
          <button class="btn ${mega ? "btn-good" : "btn-primary"}" data-buy-pack="${pk.id}" ${canBuy ? "" : "disabled"}>
            ${locked ? "Unlock at Rank 3" : state.pendingPack ? "Rip Open Pack First" : state.cash < effPrice ? "Need " + fmt(effPrice) : mega ? `Buy Show Pack (${fmt(effPrice)})` : "Buy Pack"}
          </button>
        </div>`;
    }).join("");

    let showSection = "";
    if (showOpen && !showPaid) {
      showSection = `
        <div class="box" style="margin-top:16px;border-color:var(--accent);">
          <h3>Bay Area Card Show Pop-Up — Day ${state.day}</h3>
          <p class="muted">Today's Buyer Bounty: <strong>${esc(state.showBounty.label)}</strong> paying <strong class="good">${Math.round(state.showBounty.pct * 100)}% comp</strong>! Pay admission to sell into the bounty and browse ${showSingleCount()} undervalued singles.</p>
          <button class="btn btn-primary" id="btn-pay-show" ${state.cash >= SHOW_FEE ? "" : "disabled"}>Pay $${SHOW_FEE} Admission</button>
        </div>`;
    } else if (showOpen && showPaid) {
      const singlesHtml = state.showSingles.map((s, idx) => {
        const comp = getCardValue(s.card);
        const pct = Math.round((s.price / comp) * 100);
        const vd = variantDesc(s.card);
        return `
          <div class="binder-item">
            ${cardHtml(s.card, { noInspect: true, hideLock: true })}
            <div class="small" style="display:flex;justify-content:space-between;">
              <span>Comp: ${fmt(comp)}</span>
              <span class="good">${pct}% deal</span>
            </div>
            ${vd ? `<div class="binder-subline">${esc(vd)}</div>` : ""}
            <button class="btn btn-primary btn-sm" data-buy-single="${idx}" ${s.sold || state.cash < s.price ? "disabled" : ""}>
              ${s.sold ? "Sold" : "Buy " + fmt(s.price)}
            </button>
          </div>`;
      }).join("");
      const bountyDesc = mega && state.showBounty2
        ? `<strong class="good">${esc(state.showBounty.label)} @ ${Math.round(state.showBounty.pct * 100)}%</strong> &amp; <strong class="good">${esc(state.showBounty2.label)} @ ${Math.round(state.showBounty2.pct * 100)}%</strong>`
        : `<strong class="good">${esc(state.showBounty.label)} @ ${Math.round(state.showBounty.pct * 100)}%</strong>`;
      showSection = `
        <div class="box" style="margin-top:16px;${mega ? "border-color:#f59e0b;" : ""}">
          <div class="section-head" style="margin-bottom:10px;">
            <div>
              <h3>${mega ? `Mega Show Dealer Showcase (${state.showSingles.length} Singles)` : `Card Show Floor — Day ${state.day}`}</h3>
              <span class="small muted">Active Bounties: ${bountyDesc} (select Bay Area Card Show in Binder to sell into bounties${mega ? " or Raw Buyers 82%/92%" : ""})</span>
            </div>
          </div>
          <div class="card-grid">${singlesHtml}</div>
        </div>`;
    }

    document.getElementById("panel-shops").innerHTML = `
      ${megaBanner}
      <div class="section-head">
        <div>
          <h2>Card Shops</h2>
          <span class="muted">Pick where you're selling singles from your Binder.</span>
        </div>
      </div>
      <div class="grid-3">${shopCards}</div>
      <div class="section-head" style="margin-top:22px;">
        <div>
          <h2>Pack &amp; Box Counter${mega ? ' <span class="pack-hot-tag">SHOW DISCOUNTS LIVE</span>' : ""}</h2>
          <span class="muted">${mega ? "Monthly Show is IN TOWN! Every sealed pack is 20% off with 2× numbered parallel odds and 1.5× Relic &amp; 1/1 odds." : "Sealed packs reflect real hobby odds—commons rarely cover pack cost, so chase color, Autos, numbered Game-Used Relics, the 1/1 Ohtani Logoman Auto, grading, and show bounties."}</span>
        </div>
      </div>
      <div class="pack-grid">${packCards}</div>
      ${showSection}`;
  }

  function renderRip() {
    const el = document.getElementById("panel-rip");
    if (!state.pendingPack) {
      el.innerHTML = `
        <div class="box" style="text-align:center;padding:36px 18px;">
          <h2>No Pack on the Table</h2>
          <p class="muted">Grab a sealed pack or box from the Pack &amp; Box Counter in Shops to start ripping.</p>
          <button class="btn btn-primary" data-jump-tab="shops">Go to Shops</button>
        </div>`;
      return;
    }

    const pk = state.pendingPack;
    if (!pk.ripped) {
      const def = D.PACKS.find(x => x.id === pk.packId) || { cls: "pack-chrome" };
      el.innerHTML = `
        <div class="rip-stage">
          ${pk.isShowPack ? `<div class="rip-show-banner">★ SHOW HOT PACK • 2× NUMBERED ODDS</div>` : ""}
          ${pk.isGrabBag ? `<div class="rip-show-banner">🎲 MYSTERY SHOW GRAB BAG • GUARANTEED HIT!</div>` : ""}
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
            <h2>${esc(pk.name)}${pk.isShowPack ? ' <span class="pack-hot-tag">SHOW HOT PACK</span>' : ""}</h2>
            <span class="muted">${allRev ? `Total pack comps: <strong>${fmt(totalComp)}</strong>` : "Tap cards to reveal or use Reveal All."}</span>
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
      ["rc", "2026 RC"], ["prospect", "Prospects"], ["hof", "HOF"], ["relic", "Game-Used Relics"], ["hit", "Parallels/Autos"]
    ].map(([k, lbl]) => `<button class="chip ${filterTag === k ? "active" : ""}" data-filter="${k}">${lbl}</button>`).join("");

    const shopBtns = D.SHOPS.map(s =>
      `<button class="btn btn-sm ${state.shop === s.id ? "btn-primary" : ""}" data-select-shop="${s.id}">${esc(s.name)}</button>`
    ).join("");

    let list = [...state.binder];
    if (filterTag === "pc") list = list.filter(c => c.locked);
    if (filterTag === "graded") list = list.filter(c => c.grade);
    if (filterTag === "raw") list = list.filter(c => !c.grade);
    if (filterTag === "rc") list = list.filter(c => getPlayer(c.pid).tier === "rc");
    if (filterTag === "prospect") list = list.filter(c => getPlayer(c.pid).tier === "prospect");
    if (filterTag === "hof") list = list.filter(c => getPlayer(c.pid).tier === "hof");
    if (filterTag === "relic") list = list.filter(c => getPar(c.parallel).relic);
    if (filterTag === "hit") list = list.filter(c => c.parallel !== "base" && !getPar(c.parallel).relic);

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(c => matchesSearch(getPlayer(c.pid), q) || c.set.toLowerCase().includes(q) || (variantDesc(c) || "").toLowerCase().includes(q));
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
      const vd = variantDesc(c);
      const p = getPlayer(c.pid);
      const subText = vd || (p.cardNum ? `${c.set} ${p.cardNum}` : c.set);
      return `
        <div class="binder-item">
          ${cardHtml(c)}
          <div class="binder-meta">
            <strong>${fmt(val)}</strong>
            <span class="${trCls}">${pct >= 0 ? "+" : ""}${pct}%</span>
          </div>
          <div class="binder-subline">${esc(subText)}</div>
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
          <span class="muted">Selling at: <strong>${esc(shopObj.name)}</strong>${state.shop === "show" && isMonthlyShow() ? ` • <span class="accent">Raw Buyers (82%/92%)</span> + Bounties: <span class="good">${esc(state.showBounty.label)}${state.showBounty2 ? ` &amp; ${esc(state.showBounty2.label)}` : ""}</span>` : state.shop === "show" && showUnlockedToday() ? ` • Bounty: <span class="good">${esc(state.showBounty.label)}</span>` : ""}</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">${shopBtns}</div>
      </div>
      <div class="controls-bar">
        <input class="input" id="binder-search" placeholder="Search player, team, set, relic, or card #..." value="${esc(searchQuery)}" />
        <select class="select" id="binder-sort">
          <option value="val_desc" ${sortBy === "val_desc" ? "selected" : ""}>Comp: High → Low</option>
          <option value="val_asc" ${sortBy === "val_asc" ? "selected" : ""}>Comp: Low → High</option>
          <option value="newest" ${sortBy === "newest" ? "selected" : ""}>Newest Pulled</option>
          <option value="name" ${sortBy === "name" ? "selected" : ""}>Player A–Z</option>
        </select>
      </div>
      <div class="chip-row">${chips}</div>
      <div class="card-grid">${cardsHtml}</div>`;
  }

  function renderGrading() {
    const cap = gradeCap();
    const fee = gradeFee();
    const days = gradeDays();
    const queueHtml = state.grading.length ? state.grading.map(g => {
      const c = state.binder.find(x => x.id === g.cardId);
      if (!c) return "";
      const p = getPlayer(c.pid);
      const rem = Math.max(0, g.doneDay - state.day);
      const vd = variantDesc(c);
      return `
        <div class="box">
          <strong>${esc(p.name)}</strong> ${vd ? `<span class="tag">${esc(vd)}</span>` : ""}
          <div class="small muted">Submitted Day ${g.submitDay} • Returns Day ${g.doneDay} (${rem}d left)</div>
        </div>`;
    }).join("") : `<div class="box muted">No cards currently in grading.</div>`;

    const elig = state.binder.filter(c => !c.grade && !isInGrading(c.id))
      .sort((a, b) => getCardValue(b) - getCardValue(a));
    const eligHtml = elig.length ? elig.slice(0, 24).map(c => {
      const p = getPlayer(c.pid);
      const vd = variantDesc(c);
      const can = state.cash >= fee && state.grading.length < cap;
      return `
        <div class="box" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div style="min-width:0;">
            <strong style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(p.name)}</strong>
            <span class="small muted">${esc(vd ? vd + " • " : "")}Raw ${fmt(getCardValue(c))}</span>
          </div>
          <button class="btn btn-primary btn-sm" data-grade="${c.id}" ${can ? "" : "disabled"}>Grade $${fee}</button>
        </div>`;
    }).join("") : `<div class="box muted">No raw cards available to grade.</div>`;

    const logHtml = state.gradeLog.length ? state.gradeLog.map(l =>
      `<div class="small" style="padding:5px 0;border-bottom:1px solid var(--border);">${esc(l)}</div>`
    ).join("") : `<div class="small muted">No returned slabs yet.</div>`;

    document.getElementById("panel-grading").innerHTML = `
      <div class="section-head">
        <div>
          <h2>PSA Grading Desk${isMonthlyShow() ? ' <span class="pack-hot-tag">ON-SITE SHOW SPECIAL</span>' : ""}</h2>
          <span class="muted">$${fee}/card • ${days}-day turnaround${isMonthlyShow() ? " (regular $15 / 2d)" : ""} • Odds: PSA 7 (8%, 0.78×) • PSA 8 (22%, 1.0×) • PSA 9 (45%, 1.4×) • PSA 10 (25%, 2.6×)</span>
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
      const effMult = wantsMet ? 0.96 : tr.greed;
      const required = Math.round(offerVal * effMult);
      const playerTotal = pickedVal + tr.cashDelta;
      const ratio = required > 0 ? Math.min(100, Math.round((playerTotal / required) * 100)) : 0;
      const cashValid = tr.cashDelta >= 0 ? state.cash >= tr.cashDelta : Math.abs(tr.cashDelta) <= tr.maxCashOut;
      const canAccept = !tr.done && (pickedCards.length > 0 || tr.cashDelta > 0) && playerTotal >= required && cashValid;

      const offerView = tr.offerCards.map(c =>
        `<div style="width:154px;">${cardHtml(c, { noInspect: true, hideLock: true })}</div>`
      ).join("");
      const pickedChips = pickedCards.length ? pickedCards.map(c =>
        `<span class="mini-chip">${esc(getPlayer(c.pid).name)} (${fmt(getCardValue(c))}) <button data-unpick="${tr.id}:${c.id}">×</button></span>`
      ).join("") : `<span class="small muted">No cards added yet</span>`;

      return `
        <div class="box" style="${tr.done ? "opacity:0.55;" : ""}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <div>
              <h3 style="margin:0;">${esc(tr.trader)}</h3>
              <span class="small muted">Wants: <strong>${esc(tr.wantLabel)}</strong> (${wantsMet ? `<span class="good">Want matched! 96% ask</span>` : `Asks ${Math.round(tr.greed * 100)}%`})</span>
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
          <span class="muted">NPCs ask 3%–10% in their favor unless you include a card matching their want tag. Offers refresh each day.</span>
        </div>
      </div>
      <div class="grid-3" style="grid-template-columns:repeat(auto-fit,minmax(310px,1fr));">${cardsHtml}</div>`;
  }

  function renderRegistry() {
    const uniq = getUniquePlayerIds();
    const inBinder = getOwnedPlayerIds();
    const checks = getMilestoneChecks();
    const photoCount = PLAYERS.filter(p => Boolean(getCachedPhoto(p.slug))).length;

    const msHtml = D.MILESTONES.map(m => {
      const c = checks.find(x => x.id === m.id);
      const done = hasPerk(m.id);
      return `
        <div class="box ${done ? "milestone-done" : ""}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <h3>#${m.id} ${esc(m.title)}</h3>
            <span class="tag ${done ? "tag-open" : ""}">${done ? "Unlocked" : `${c.pct}%`}</span>
          </div>
          <div class="small">${esc(m.reqText)}</div>
          <div class="small accent" style="margin-top:2px;">Perk: ${esc(m.perk)}</div>
          <div class="prog"><i style="width:${done ? 100 : c.pct}%;"></i></div>
          <div class="small muted">${esc(c.prog)}</div>
        </div>`;
    }).join("");

    const grailBadge = state.ohtaniLogomanPulled
      ? `<span class="tag tag-grail">★ 1/1 Ohtani Logoman Auto: PULLED!</span>`
      : `<span class="tag">1/1 Ohtani Logoman Auto: Still in Sealed Packs</span>`;

    const regChips = [
      ["all", `All (${TOTAL_PLAYERS})`],
      ["collected", `Collected (${uniq.size})`],
      ["in_binder", `In Binder (${inBinder.size})`],
      ["missing", `Missing (${TOTAL_PLAYERS - uniq.size})`],
      ["star", `Stars & Vets (${PLAYERS.filter(p => p.tier === "star").length})`],
      ["rc", `2026 RC (${PLAYERS.filter(p => p.tier === "rc").length})`],
      ["rc_late", `Late-Call RC (${PLAYERS.filter(p => p.lateRc).length})`],
      ["prospect", `Prospects (${PLAYERS.filter(p => p.tier === "prospect").length})`],
      ["hof", `HOF & Legends (${PLAYERS.filter(p => p.tier === "hof").length})`]
    ].map(([k, lbl]) => `<button class="chip ${regFilter === k ? "active" : ""}" data-reg-filter="${k}">${lbl}</button>`).join("");

    const tiers = [
      ["star", "Stars & Veterans"],
      ["rc", "2026 Rookie Class (Series 1, Chrome & Update)"],
      ["prospect", "Top Prospects (Bowman Chrome & Museum)"],
      ["hof", "Legends & Hall of Famers"]
    ];
    const qLower = regSearch.trim().toLowerCase();

    const regHtml = tiers.map(([tier, title]) => {
      let tierPlayers = PLAYERS.filter(p => p.tier === tier);
      if (regFilter === "collected") tierPlayers = tierPlayers.filter(p => uniq.has(p.id));
      if (regFilter === "in_binder") tierPlayers = tierPlayers.filter(p => inBinder.has(p.id));
      if (regFilter === "missing") tierPlayers = tierPlayers.filter(p => !uniq.has(p.id));
      if (regFilter === "star" && tier !== "star") tierPlayers = [];
      if (regFilter === "rc" && tier !== "rc") tierPlayers = [];
      if (regFilter === "rc_late") tierPlayers = tierPlayers.filter(p => p.lateRc);
      if (regFilter === "prospect" && tier !== "prospect") tierPlayers = [];
      if (regFilter === "hof" && tier !== "hof") tierPlayers = [];
      if (qLower) tierPlayers = tierPlayers.filter(p => matchesSearch(p, qLower));
      if (!tierPlayers.length) return "";

      const rows = tierPlayers.map(p => {
        const collected = uniq.has(p.id);
        const owned = inBinder.has(p.id);
        const rowCls = owned ? "owned" : collected ? "collected" : "missing";
        const team = D.TEAMS[p.team] || D.TEAMS.MLB;
        const src = getCachedPhoto(p.slug);
        const metaLine = [p.team, p.pos, p.cardNum || "", p.lateRc ? "Late-Call RC" : ""].filter(Boolean).join(" • ");
        const prevNote = collected && !owned ? `<span class="reg-prev-note">Sold / Traded — still counted</span>` : "";
        return `
          <div class="reg-row ${rowCls}">
            <div class="reg-thumb" style="background:linear-gradient(145deg,${team.p},${team.s});color:${team.t};">
              <span>${esc(initials(p.name))}</span>
              <img loading="lazy" data-slug="${esc(p.slug)}" ${src ? `src="${esc(src)}"` : ""} alt="" onload="this.classList.add('loaded')" onerror="this.remove()" />
            </div>
            <div class="reg-info">
              <strong>${collected ? "✓ " : ""}${esc(p.name)}</strong>
              <span>${esc(metaLine)}</span>
              <span>${esc(p.variant || p.note)}</span>
              ${prevNote}
            </div>
          </div>`;
      }).join("");
      return `<h3 style="margin:18px 0 8px;">${title} (${tierPlayers.length})</h3><div class="reg-grid">${rows}</div>`;
    }).join("");

    document.getElementById("panel-registry").innerHTML = `
      <div class="section-head">
        <div>
          <h2>Milestones (${state.unlocked.length}/10) &amp; ${TOTAL_PLAYERS}-Player Registry</h2>
          <span class="muted">Packs ripped: ${state.stats.packs} • Sold: ${state.stats.sold} • Trades: ${state.stats.trades} • Relics: ${state.stats.relics || 0} • Daily cash: ${fmt(state.stats.dailyEarned || 0)} • Best pull: ${fmt(state.stats.bestPull)}</span>
          <div class="small muted" style="margin-top:2px;">Pulled &amp; acquired cards stay counted in your registry even after you sell or trade them.</div>
          <div style="margin-top:6px;">${grailBadge}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="small muted" id="photo-status">Photos cached: ${photoCount}/${TOTAL_PLAYERS}</span>
          <button class="btn btn-sm" id="btn-refresh-photos">↻ Refresh Photos</button>
        </div>
      </div>
      <div class="grid-3">${msHtml}</div>
      <div class="controls-bar" style="margin-top:18px;">
        <input class="input" id="reg-search" placeholder="Search registry (accents optional, e.g. Acuna, #150, SFG)..." value="${esc(regSearch)}" />
      </div>
      <div class="chip-row">${regChips}</div>
      ${regHtml || `<div class="box muted" style="text-align:center;padding:24px;">No players match that filter.</div>`}
      <div class="box danger-zone">
        <div>
          <h3 style="margin:0 0 2px;color:var(--bad);">Start New Game</h3>
          <div class="small muted">Wipe your entire save—cash, cards, milestones, and 1/1 Logoman status—and restart from Day 1 ($175).</div>
        </div>
        <button class="btn btn-danger" id="btn-reset-zone">↺ Reset Everything / New Game</button>
      </div>`;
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
    hydrateMountedImages();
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
    const par = getPar(c.parallel);
    const tr = getTrend(c.pid);
    const pct = Math.round((tr.mult - 1) * 100);
    const offer = getShopOffer(c);
    const shopObj = D.SHOPS.find(s => s.id === state.shop);
    const cap = gradeCap();
    const fee = gradeFee();
    const canGrade = !c.grade && !isInGrading(c.id) && state.cash >= fee && state.grading.length < cap;
    const vd = variantDesc(c);
    const metaParts = [c.set, par.grail ? "1/1" : p.cardNum, vd, c.grade ? `PSA ${c.grade}` : "Raw"].filter(Boolean);
    const checklistLine = par.grail
      ? "Topps Dynasty Black • 50th HR & 50th SB Pants • Topps Certified Autograph Issue — max 1 copy per game."
      : [p.rels, p.variant, p.lateRc ? "Late-Call Rookie" : ""].filter(Boolean).join(" • ");

    const inspModal = document.querySelector("#modal-inspector .modal-inspector");
    if (inspModal) inspModal.classList.toggle("is-landscape", Boolean(par.grail));

    document.getElementById("inspector-body").innerHTML = `
      <div class="inspector-layout ${par.grail ? "is-landscape" : ""}">
        <div class="inspector-card">${cardHtml(c, { noInspect: true })}</div>
        <div>
          <h2 style="margin:0 0 2px;">${esc(p.name)}</h2>
          <div class="small muted" style="margin-bottom:6px;">${esc(metaParts.join(" • "))}</div>
          ${par.grail
            ? `<div style="margin-bottom:8px;"><span class="tag tag-grail">★ 1/1 Shohei Ohtani Logoman Auto</span></div>`
            : par.relic
              ? `<div style="margin-bottom:8px;"><span class="tag tag-relic">Authentic Game-Used Memorabilia • ${esc(c.serial)}</span></div>`
              : ""}
          <p class="small" style="margin:0 0 6px;">${esc(p.note)}</p>
          ${checklistLine ? `<div class="small muted" style="margin-bottom:10px;">Checklist: ${esc(checklistLine)}</div>` : ""}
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
            ${!c.grade ? `<button class="btn" data-grade="${c.id}" ${canGrade ? "" : "disabled"}>${isInGrading(c.id) ? "At PSA..." : `Grade $${fee}`}</button>` : ""}
          </div>
          <div class="small muted" style="margin-top:10px;">
            Portrait matched via <a href="https://en.wikipedia.org/wiki/${encodeURIComponent(p.slug)}" target="_blank" rel="noopener" style="color:var(--accent-2);">Wikipedia</a>
          </div>
        </div>
      </div>`;
    document.getElementById("modal-inspector").hidden = false;
    hydrateMountedImages();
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
      const vd = variantDesc(c);
      const meta = [vd, c.grade ? `PSA ${c.grade}` : ""].filter(Boolean).join(" • ") || p.cardNum || c.set;
      return `
        <button class="pick-row ${sel ? "selected" : ""}" data-toggle-pick="${c.id}">
          <strong style="display:block;font-size:13px;">${sel ? "✓ " : ""}${esc(p.name)}</strong>
          <span class="small muted">${esc(meta)}</span>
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
    const prevMonthly = isMonthlyShow();
    state.day += 1;
    state.cash += DAILY_CASH;
    if (!state.stats) state.stats = { packs: 0, sold: 0, trades: 0, bestPull: 0, relics: 0, dailyEarned: 0 };
    state.stats.dailyEarned = (state.stats.dailyEarned || 0) + DAILY_CASH;

    ensureMonthlyState();
    stepTrends();
    rollShowContent();
    rollTrades();

    const done = state.grading.filter(g => g.doneDay <= state.day);
    state.grading = state.grading.filter(g => g.doneDay > state.day);
    done.forEach(g => {
      const c = state.binder.find(x => x.id === g.cardId);
      if (!c) return;
      const res = rollWeighted(D.GRADES);
      c.grade = res.grade;
      c.cert = String(randInt(10000000, 99999999));
      const p = getPlayer(c.pid);
      const vd = variantDesc(c);
      const line = `Day ${state.day}: ${p.name}${vd ? " (" + vd + ")" : ""} → PSA ${res.grade} ${res.tag} (${fmt(getCardValue(c))})`;
      state.gradeLog.unshift(line);
      state.gradeLog = state.gradeLog.slice(0, 12);
      toast(`PSA Return: ${p.name} graded PSA ${res.grade}!`, res.grade === 10 ? "good" : "");
      if (res.grade === 10) fireConfetti(55);
    });

    if (isMonthlyShow()) {
      if (!prevMonthly) {
        fireConfetti(100);
        toast(`Day ${state.day} (+$${DAILY_CASH}): 🎪 MONTHLY CARD SHOW IS IN TOWN! 20% off packs, 2× numbered odds, Raw Buyers & more!`, "good");
      } else {
        const left = monthlyDaysLeft();
        toast(`Day ${state.day} (+$${DAILY_CASH}): Monthly Show continues (${left === 1 ? "FINAL DAY" : left + " days left"})!`, "good");
      }
    } else if (isPopupShowOpen()) {
      toast(`Day ${state.day} (+$${DAILY_CASH}): Bay Area Card Show Pop-Up is OPEN! Bounty: ${state.showBounty.label}`, "good");
    } else {
      toast(`Day ${state.day} (+$${DAILY_CASH} daily cash) — Comps updated & new trades posted.`);
    }
    renderAll();
    showCashPop(`+$${DAILY_CASH}`);
  }

  function buyPack(packId) {
    const pk = D.PACKS.find(x => x.id === packId);
    const inShow = isMonthlyShow();
    const cost = pk ? packPrice(pk) : 0;
    if (!pk || state.pendingPack || state.cash < cost) return;
    if (pk.reqRank && !hasPerk(pk.reqRank)) return;
    state.cash -= cost;
    state.stats.packs += 1;
    const avgCost = Math.round(cost / pk.cards);
    const oc = packOhtaniChance(pk, inShow);
    const cards = [];
    for (let i = 0; i < pk.cards; i++) {
      // Strictly once-per-game roll for the 1/1 Shohei Ohtani Logoman Auto
      if (!state.ohtaniLogomanPulled && oc && Math.random() < oc) {
        state.ohtaniLogomanPulled = true;
        cards.push(makeCard(LOGOMAN.pid, LOGOMAN.set, LOGOMAN.key, null, avgCost));
      } else {
        const pl = pickPackPlayer(pk.id);
        const parKey = pickPackParallel(pk, pl, inShow);
        cards.push(makeCard(pl.id, pk.set, parKey, null, avgCost));
      }
    }
    state.pendingPack = {
      packId: pk.id,
      name: pk.name,
      isShowPack: inShow,
      cards,
      ripped: false,
      revealed: cards.map(() => false)
    };
    switchTab("rip");
  }

  // ---------- Monthly Show Activities ----------
  function claimShowRaffle() {
    ensureMonthlyState();
    if (!isMonthlyShow() || state.monthlyShow.raffleClaimed) return;
    state.monthlyShow.raffleClaimed = true;
    const r = Math.random();
    if (r < 0.45) {
      const cash = pick([25, 40, 50, 75, 100]);
      state.cash += cash;
      toast(`Door Raffle Winner! You won ${fmt(cash)} cash!`, "good");
      fireConfetti(60);
      renderAll();
      showCashPop(`+${fmt(cash)}`);
    } else if (r < 0.72) {
      if (!state.pendingPack) {
        const pk = D.PACKS.find(x => x.id === "chrome");
        const cards = [];
        for (let i = 0; i < pk.cards; i++) {
          const pl = pickPackPlayer(pk.id);
          const parKey = pickPackParallel(pk, pl, true);
          cards.push(makeCard(pl.id, pk.set, parKey, null, 0));
        }
        state.pendingPack = {
          packId: pk.id,
          name: "Raffle Prize: Chrome Hobby Pack",
          isShowPack: true,
          cards,
          ripped: false,
          revealed: cards.map(() => false)
        };
        toast("Door Raffle Winner! Free Show Hot Chrome Hobby Pack on your Rip table!", "good");
        fireConfetti(80);
        switchTab("rip");
      } else {
        state.cash += 40;
        toast("Door Raffle Winner! Won a $40 Pack Voucher (cash added since a pack is on the table)!", "good");
        fireConfetti(60);
        renderAll();
        showCashPop("+$40");
      }
    } else {
      const pl = pick(PLAYERS.filter(p => p.tier === "hof" || p.tier === "rc" || p.baseVal >= 12));
      const parKey = rollWeighted([
        { key: "prism", odd: 34 }, { key: "blue", odd: 32 },
        { key: "gold", odd: 20 }, { key: "auto", odd: 10 }, { key: "red", odd: 4 }
      ]).key;
      const card = makeCard(pl.id, "2026 Topps Chrome", parKey, null, 0);
      state.binder.push(card);
      recordRegistry(card.pid);
      checkBigPull(card);
      toast(`Door Raffle Winner! Pulled ${pl.name} ${variantDesc(card)} (${fmt(getCardValue(card))})!`, "good");
      fireConfetti(75);
      renderAll();
    }
  }

  function buyGrabBag() {
    ensureMonthlyState();
    if (!isMonthlyShow() || state.pendingPack) return;
    if (state.monthlyShow.grabBagsBought >= GRAB_BAG_LIMIT || state.cash < GRAB_BAG_PRICE) return;
    state.cash -= GRAB_BAG_PRICE;
    state.monthlyShow.grabBagsBought += 1;
    state.stats.packs += 1;

    const r = Math.random();
    let card;
    if (r < 0.08) {
      const pl = pick(PLAYERS.filter(p => p.tier === "hof" || p.tier === "rc" || p.baseVal >= 10));
      const parKey = rollWeighted(D.RELICS.slice(0, 5)).key;
      card = makeCard(pl.id, "Vault Relic", parKey, null, GRAB_BAG_PRICE);
    } else if (r < 0.25) {
      const pl = pick(PLAYERS);
      const parKey = rollWeighted([
        { key: "refractor", odd: 30 }, { key: "prism", odd: 35 }, { key: "blue", odd: 25 }, { key: "gold", odd: 10 }
      ]).key;
      const grade = pick([8, 9, 10]);
      card = makeCard(pl.id, "2026 Topps Chrome", parKey, grade, GRAB_BAG_PRICE);
    } else {
      const pl = pick(PLAYERS.filter(p => p.tier === "hof" || p.baseVal >= 9));
      const parKey = rollWeighted([
        { key: "refractor", odd: 38 }, { key: "prism", odd: 28 },
        { key: "blue", odd: 18 }, { key: "gold", odd: 10 },
        { key: "auto", odd: 4.5 }, { key: "red", odd: 1.5 }
      ]).key;
      card = makeCard(pl.id, "2026 Topps Chrome", parKey, null, GRAB_BAG_PRICE);
    }

    state.pendingPack = {
      packId: "chrome",
      name: "Monthly Show Mystery Grab Bag",
      isGrabBag: true,
      cards: [card],
      ripped: false,
      revealed: [false]
    };
    switchTab("rip");
  }

  function playPackWar() {
    ensureMonthlyState();
    if (!isMonthlyShow() || state.monthlyShow.packWarDay === state.day || state.cash < PACK_WAR_PRICE) return;
    state.cash -= PACK_WAR_PRICE;
    state.monthlyShow.packWarDay = state.day;

    const dealer = pick(D.TRADERS).name;
    const chromeDef = D.PACKS.find(x => x.id === "chrome");

    const drawCard = () => {
      const pl = pickPackPlayer("chrome");
      const parKey = pickPackParallel(chromeDef, pl, true);
      return makeCard(pl.id, "2026 Topps Chrome", parKey, null, PACK_WAR_PRICE);
    };

    const myCard = drawCard();
    let oppCard = drawCard();
    let myVal = getCardValue(myCard);
    let oppVal = getCardValue(oppCard);
    let tiedOnce = false;
    if (myVal === oppVal) {
      tiedOnce = true;
      oppCard = drawCard();
      oppVal = getCardValue(oppCard);
      if (myVal === oppVal) myVal += 1; // clean tie-breaker favors player on double tie
    }

    const won = myVal >= oppVal;
    recordRegistry(myCard.pid);
    state.binder.push(myCard);
    if (won) {
      recordRegistry(oppCard.pid);
      state.binder.push(oppCard);
      checkBigPull(myCard);
      checkBigPull(oppCard);
      fireConfetti(75);
      toast(`Pack War VICTORY vs ${dealer}! You keep both cards!`, "good");
    } else {
      checkBigPull(myCard);
      toast(`Pack War loss vs ${dealer} — you still keep your pulled card!`, "");
    }

    document.getElementById("packwar-body").innerHTML = `
      <div class="small muted" style="text-align:center;margin-bottom:8px;">
        Opponent: <strong>${esc(dealer)}</strong>${tiedOnce ? " • Sudden-death redraw!" : ""}
      </div>
      <div class="pw-arena">
        <div class="pw-side">
          <strong class="small good">YOU (${fmt(myVal)})</strong>
          ${cardHtml(myCard, { noInspect: true, hideLock: true })}
        </div>
        <div class="pw-vs">VS</div>
        <div class="pw-side">
          <strong class="small muted">${esc(dealer)} (${fmt(oppVal)})</strong>
          ${cardHtml(oppCard, { noInspect: true, hideLock: true })}
        </div>
      </div>
      <div class="pw-result ${won ? "win" : "lose"}">
        ${won ? `🏆 YOU WON! Both cards (${fmt(myVal + oppVal)} total) sent to your Binder.` : `Dealer edged you out (${fmt(oppVal)} vs ${fmt(myVal)}). You still keep your ${fmt(myVal)} pull!`}
      </div>`;
    document.getElementById("modal-packwar").hidden = false;
    renderAll();
  }

  function quickSellRawCommons() {
    if (!isMonthlyShow()) return;
    const targets = getRawCommonsSellList();
    if (!targets.length) return;
    let total = 0;
    const idSet = new Set(targets.map(c => c.id));
    targets.forEach(c => {
      recordRegistry(c.pid);
      total += getShopOffer(c, "show").amount;
    });
    state.cash += total;
    state.stats.sold += targets.length;
    state.binder = state.binder.filter(c => !idSet.has(c.id));
    state.trades.forEach(tr => { tr.pickedIds = tr.pickedIds.filter(id => !idSet.has(id)); });
    toast(`Sold ${targets.length} raw common${targets.length === 1 ? "" : "s"} at Raw Buyer Tables for ${fmt(total)}!`, "good");
    renderAll();
    showCashPop(`+${fmt(total)}`);
  }

  function checkBigPull(card) {
    const val = getCardValue(card);
    const par = getPar(card.parallel);
    if (val > state.stats.bestPull) state.stats.bestPull = val;
    if (par.grail) {
      state.stats.relics = (state.stats.relics || 0) + 1;
      fireConfetti(240);
      toast(`HISTORY MADE! 1/1 Shohei Ohtani Logoman Auto (${fmt(val)})! Auto-locked in PC.`, "good");
      openGrailOverlay(card);
    } else if (par.relic) {
      state.stats.relics = (state.stats.relics || 0) + 1;
      fireConfetti(par.pop === 1 ? 140 : 95);
      toast(`GAME-USED RELIC HIT: ${getPlayer(card.pid).name} ${par.label} ${card.serial} (${fmt(val)})!`, "good");
    } else if (["gold", "auto", "red", "super"].includes(card.parallel) || val >= 150) {
      fireConfetti(card.parallel === "super" ? 130 : card.parallel === "red" ? 95 : 55);
      toast(`BIG HIT: ${getPlayer(card.pid).name} ${variantDesc(card)} (${fmt(val)})!`, "good");
    }
  }

  function sellCard(cardId) {
    const idx = state.binder.findIndex(c => c.id === cardId);
    if (idx === -1) return;
    const c = state.binder[idx];
    const offer = getShopOffer(c);
    if (!offer.ok) { toast(offer.reason, "bad"); return; }
    recordRegistry(c.pid);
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
    const cap = gradeCap();
    const fee = gradeFee();
    const days = gradeDays();
    if (!c || c.grade || isInGrading(cardId)) return;
    if (state.grading.length >= cap) { toast(`Grading queue full (${cap}/${cap}).`, "bad"); return; }
    if (state.cash < fee) { toast(`Need $${fee} for grading.`, "bad"); return; }
    state.cash -= fee;
    state.grading.push({ cardId, submitDay: state.day, doneDay: state.day + days });
    toast(`Sent ${getPlayer(c.pid).name} to PSA (returns Day ${state.day + days}).`);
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
    const required = Math.round(offerVal * (wantsMet ? 0.96 : tr.greed));
    const total = pickedVal + tr.cashDelta;
    if (total < required) return;
    if (tr.cashDelta > 0 && state.cash < tr.cashDelta) return;
    if (tr.cashDelta < 0 && Math.abs(tr.cashDelta) > tr.maxCashOut) return;

    picked.forEach(c => recordRegistry(c.pid));
    state.cash -= tr.cashDelta;
    state.binder = state.binder.filter(c => !tr.pickedIds.includes(c.id));
    tr.offerCards.forEach(oc => {
      const share = Math.round(Math.max(0, total) / tr.offerCards.length);
      oc.id = state.nextCardId++;
      oc.acquiredPrice = share;
      oc.acquiredDay = state.day;
      state.binder.push(oc);
      recordRegistry(oc.pid);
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
    if (t.classList.contains("modal-backdrop") && !t.classList.contains("modal-locked")) {
      closeModal(t.id);
      return;
    }

    // Intro controls
    if (t.id === "btn-help") { openIntro(0); return; }
    if (t.id === "btn-intro-skip") { finishIntro(); return; }
    if (t.id === "btn-intro-back") { if (introStep > 0) { introStep--; renderIntro(); } return; }
    if (t.id === "btn-intro-next") {
      if (introStep < 2) { introStep++; renderIntro(); }
      else finishIntro();
      return;
    }
    if (t.id === "btn-close-grail") { closeModal("modal-grail"); return; }

    const tabBtn = t.closest("[data-tab]");
    if (tabBtn) { switchTab(tabBtn.dataset.tab); return; }

    const jumpBtn = t.closest("[data-jump-tab]");
    if (jumpBtn) { switchTab(jumpBtn.dataset.jumpTab); return; }

    const shopBtn = t.closest("[data-select-shop]");
    if (shopBtn) { state.shop = shopBtn.dataset.selectShop; renderAll(); return; }

    const packBtn = t.closest("[data-buy-pack]");
    if (packBtn) { buyPack(packBtn.dataset.buyPack); return; }

    if (t.id === "btn-show-raffle") { claimShowRaffle(); return; }
    if (t.id === "btn-buy-grabbag") { buyGrabBag(); return; }
    if (t.id === "btn-pack-war") { playPackWar(); return; }
    if (t.id === "btn-quicksell-raw") { quickSellRawCommons(); return; }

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
        recordRegistry(s.card.pid);
        toast(`Picked up ${getPlayer(s.card.pid).name} for ${fmt(s.price)}!`, "good");
        renderAll();
      }
      return;
    }

    const foil = t.closest("#foil-pack");
    if (foil && state.pendingPack && !state.pendingPack.ripped) {
      foil.classList.add("ripping");
      setTimeout(() => { state.pendingPack.ripped = true; renderRip(); }, 360);
      return;
    }

    const flip = t.closest("[data-flip]");
    if (flip && state.pendingPack && state.pendingPack.ripped) {
      const i = Number(flip.dataset.flip);
      if (!state.pendingPack.revealed[i]) {
        state.pendingPack.revealed[i] = true;
        recordRegistry(state.pendingPack.cards[i].pid);
        checkBigPull(state.pendingPack.cards[i]);
        updateRegBadge();
        renderRip();
        safeSave();
      }
      return;
    }

    if (t.id === "btn-reveal-all" && state.pendingPack) {
      state.pendingPack.cards.forEach((c, i) => {
        if (!state.pendingPack.revealed[i]) {
          state.pendingPack.revealed[i] = true;
          recordRegistry(c.pid);
          checkBigPull(c);
        }
      });
      updateRegBadge();
      renderRip();
      safeSave();
      return;
    }

    if (t.id === "btn-finish-rip" && state.pendingPack) {
      state.pendingPack.cards.forEach(c => {
        state.binder.push(c);
        recordRegistry(c.pid);
      });
      state.pendingPack = null;
      toast("Cards added to your binder!", "good");
      switchTab("binder");
      return;
    }

    const filterBtn = t.closest("[data-filter]");
    if (filterBtn) { filterTag = filterBtn.dataset.filter; renderBinder(); return; }

    const regFilterBtn = t.closest("[data-reg-filter]");
    if (regFilterBtn) { regFilter = regFilterBtn.dataset.regFilter; renderRegistry(); return; }

    if (t.id === "btn-refresh-photos") {
      toast("Checking Wikipedia for missing player portraits...");
      fetchWikiImages(true);
      return;
    }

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
    if (t.closest("#btn-reset") || t.id === "btn-reset-zone") { openResetModal(); return; }
    if (t.id === "btn-confirm-reset") { performHardReset(); return; }
  });

  // Search & Sort Inputs
  document.addEventListener("input", e => {
    if (e.target.id === "binder-search") {
      const pos = e.target.selectionStart;
      searchQuery = e.target.value;
      renderBinder();
      const el = document.getElementById("binder-search");
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    }
    if (e.target.id === "reg-search") {
      const pos = e.target.selectionStart;
      regSearch = e.target.value;
      renderRegistry();
      const el = document.getElementById("reg-search");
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
      ["modal-inspector", "modal-picker", "modal-reset", "modal-packwar"].forEach(closeModal);
    }
  });

  // ---------- Boot ----------
  state = safeLoad();
  if (!state) freshState();
  renderAll();
  if (!state.introSeen) openIntro(0);
  fetchWikiImages();
})();
