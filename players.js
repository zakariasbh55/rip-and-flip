window.RF_DATA = {
  TEAMS: {
    LAD: { name: "LA Dodgers", p: "#005a9c", s: "#ef3e42", t: "#ffffff" },
    CHC: { name: "Chicago Cubs", p: "#0e3386", s: "#cc3433", t: "#ffffff" },
    HOU: { name: "Houston Astros", p: "#002d62", s: "#eb6e1f", t: "#ffffff" },
    NYY: { name: "NY Yankees", p: "#0c2340", s: "#c4ced4", t: "#ffffff" },
    KCR: { name: "KC Royals", p: "#004687", s: "#bd9b60", t: "#ffffff" },
    MIL: { name: "Milwaukee Brewers", p: "#12284b", s: "#ffc52f", t: "#ffffff" },
    LAA: { name: "LA Angels", p: "#ba0021", s: "#003263", t: "#ffffff" },
    NYM: { name: "NY Mets", p: "#002d72", s: "#ff5910", t: "#ffffff" },
    PHI: { name: "Philadelphia Phillies", p: "#e81828", s: "#002d72", t: "#ffffff" },
    BAL: { name: "Baltimore Orioles", p: "#df4601", s: "#000000", t: "#ffffff" },
    CLE: { name: "Cleveland Guardians", p: "#00385d", s: "#e50022", t: "#ffffff" },
    ATL: { name: "Atlanta Braves", p: "#ce1141", s: "#13274f", t: "#ffffff" },
    TOR: { name: "Toronto Blue Jays", p: "#134a8e", s: "#e8291c", t: "#ffffff" },
    SFG: { name: "SF Giants", p: "#27251f", s: "#fd5a1e", t: "#ffffff" },
    DET: { name: "Detroit Tigers", p: "#0c2340", s: "#fa4616", t: "#ffffff" },
    CIN: { name: "Cincinnati Reds", p: "#c6011f", s: "#000000", t: "#ffffff" },
    CHW: { name: "Chicago White Sox", p: "#27251f", s: "#c4ced4", t: "#ffffff" },
    STL: { name: "St. Louis Cardinals", p: "#c41e3a", s: "#0c2340", t: "#ffffff" },
    BOS: { name: "Boston Red Sox", p: "#bd3039", s: "#0c2340", t: "#ffffff" },
    SEA: { name: "Seattle Mariners", p: "#0c2c56", s: "#005c5c", t: "#ffffff" },
    ARI: { name: "Arizona D-backs", p: "#a71930", s: "#e3d4ad", t: "#ffffff" }
  },

  // Compact rows: [id, name, team, pos, tier, baseVal, highlight, wikiSlug]
  PLAYERS: [
    // Active Stars & 2026 Award Winners (20)
    [1, "Shohei Ohtani", "LAD", "DH/P", "star", 18, "6.5 WAR (2026), 57.8 Career WAR", "Shohei_Ohtani"],
    [2, "Pete Crow-Armstrong", "CHC", "CF", "star", 15, "2026 NL MVP, 9.8 WAR", "Pete_Crow-Armstrong"],
    [3, "Yordan Alvarez", "HOU", "DH/LF", "star", 14, "2026 AL MVP, .316/.432/.601", "Yordan_Alvarez"],
    [4, "Aaron Judge", "NYY", "RF", "star", 15, "64.2 Career WAR", "Aaron_Judge"],
    [5, "Bobby Witt Jr.", "KCR", "SS", "star", 14, "6.7 WAR (2026)", "Bobby_Witt_Jr."],
    [6, "Jacob Misiorowski", "MIL", "SP", "star", 13, "2026 NL Cy Young, 1.80 ERA, 252 SO", "Jacob_Misiorowski"],
    [7, "Cam Schlittler", "NYY", "SP", "star", 12, "2026 AL Cy Young, 1.95 ERA, 7.0 WAR", "Cam_Schlittler"],
    [8, "Mike Trout", "LAA", "CF", "star", 13, "91.7 Career WAR (Active #1)", "Mike_Trout"],
    [9, "Mookie Betts", "LAD", "SS/RF", "star", 11, "78.9 Career WAR", "Mookie_Betts"],
    [10, "Juan Soto", "NYM", "RF", "star", 12, "45.6 Career WAR", "Juan_Soto"],
    [11, "Bryce Harper", "PHI", "1B", "star", 10, "56.9 Career WAR", "Bryce_Harper"],
    [12, "Gunnar Henderson", "BAL", "SS", "star", 10, "24.4 Career WAR", "Gunnar_Henderson"],
    [13, "Cristopher Sánchez", "PHI", "SP", "star", 9, "8.1 WAR (2026 Pitching #1)", "Cristopher_Sánchez"],
    [14, "Brice Turang", "MIL", "2B", "star", 9, "7.3 WAR (2026)", "Brice_Turang"],
    [15, "José Ramírez", "CLE", "3B", "star", 9, "60.3 Career WAR", "José_Ramírez_(third_baseman)"],
    [16, "Yoshinobu Yamamoto", "LAD", "SP", "star", 9, "2.53 ERA, 5.9 WAR (2026)", "Yoshinobu_Yamamoto"],
    [17, "Zack Wheeler", "PHI", "SP", "star", 8, "6.1 WAR (2026), 46.6 Career", "Zack_Wheeler"],
    [18, "Chris Sale", "ATL", "SP", "star", 8, "2.16 ERA (2026), 62.7 Career", "Chris_Sale"],
    [19, "Dylan Cease", "TOR", "SP", "star", 7, "2.40 ERA, 239 SO (2026)", "Dylan_Cease"],
    [20, "Logan Webb", "SFG", "SP", "star", 7, "23.1 Career WAR", "Logan_Webb"],

    // 2026 Rookie Class RC (10)
    [21, "Kevin McGonigle", "DET", "SS", "rc", 14, "2026 AL ROY, 7.1 WAR, .278 AVG", "Kevin_McGonigle"],
    [22, "Sal Stewart", "CIN", "3B", "rc", 13, "2026 NL ROY, 32 HR, 112 RBI", "Sal_Stewart"],
    [23, "Munetaka Murakami", "CHW", "1B/3B", "rc", 11, "35 HR (2026 AL ROY #4)", "Munetaka_Murakami"],
    [24, "Parker Messick", "CLE", "SP", "rc", 9, "2.56 ERA, 6.3 WAR (AL ROY #2)", "Parker_Messick"],
    [25, "Carson Benge", "NYM", "OF", "rc", 9, ".282 AVG, 20 HR, 22 SB (NL ROY #2)", "Carson_Benge"],
    [26, "JJ Wetherholt", "STL", "SS", "rc", 8, "17 HR, 14 SB (NL ROY #3)", "JJ_Wetherholt"],
    [27, "Bryce Eldridge", "SFG", "1B", "rc", 8, "17 HR, .461 SLG (SFG Top RC)", "Bryce_Eldridge"],
    [28, "Nolan McLean", "NYM", "SP", "rc", 7, "3.16 ERA, 194 SO (NL ROY #4)", "Nolan_McLean"],
    [29, "Kazuma Okamoto", "TOR", "3B", "rc", 7, "33 HR, 92 RBI", "Kazuma_Okamoto"],
    [30, "Payton Tolle", "BOS", "SP", "rc", 6, "3.03 ERA, 171 SO (AL ROY #3)", "Payton_Tolle"],

    // Legends & Hall of Famers (20)
    [31, "Babe Ruth", "NYY", "RF/P", "hof", 28, "183.1 WAR (#1 All-Time), 714 HR", "Babe_Ruth"],
    [32, "Mickey Mantle", "NYY", "CF", "hof", 26, "110+ WAR, 536 HR", "Mickey_Mantle"],
    [33, "Willie Mays", "SFG", "CF", "hof", 24, "156.1 WAR, 660 HR", "Willie_Mays"],
    [34, "Hank Aaron", "ATL", "RF", "hof", 22, "755 HR, 3,771 H", "Hank_Aaron"],
    [35, "Ken Griffey Jr.", "SEA", "CF", "hof", 20, "HOF '16 (99.3%)", "Ken_Griffey_Jr."],
    [36, "Barry Bonds", "SFG", "LF", "hof", 20, "162.7 WAR, 762 HR", "Barry_Bonds"],
    [37, "Derek Jeter", "NYY", "SS", "hof", 18, "HOF '20 (99.7%)", "Derek_Jeter"],
    [38, "Ichiro Suzuki", "SEA", "RF", "hof", 18, "HOF '25 (99.7%)", "Ichiro_Suzuki"],
    [39, "Lou Gehrig", "NYY", "1B", "hof", 18, "113.7 WAR", "Lou_Gehrig"],
    [40, "Ted Williams", "BOS", "LF", "hof", 18, ".344 AVG, .482 OBP", "Ted_Williams"],
    [41, "Ty Cobb", "DET", "CF", "hof", 17, ".366 AVG, 4,189 H", "Ty_Cobb"],
    [42, "Albert Pujols", "STL", "1B", "hof", 15, "101.5 WAR", "Albert_Pujols"],
    [43, "Pedro Martínez", "BOS", "SP", "hof", 15, "HOF '15 (91.1%)", "Pedro_Martínez"],
    [44, "Randy Johnson", "ARI", "SP", "hof", 15, "HOF '15 (97.3%)", "Randy_Johnson"],
    [45, "Mariano Rivera", "NYY", "RP", "hof", 15, "HOF '19 (100% Unanimous)", "Mariano_Rivera"],
    [46, "Mike Schmidt", "PHI", "3B", "hof", 14, "106.9 WAR", "Mike_Schmidt"],
    [47, "David Ortiz", "BOS", "DH", "hof", 14, "HOF '22", "David_Ortiz"],
    [48, "Carlos Beltrán", "NYM", "CF", "hof", 12, "HOF '26 (84.2%)", "Carlos_Beltrán"],
    [49, "Andruw Jones", "ATL", "CF", "hof", 12, "HOF '26 (78.4%)", "Andruw_Jones"],
    [50, "Jeff Kent", "SFG", "2B", "hof", 11, "HOF '26 (Contemporary Era)", "Jeff_Kent"]
  ],

  SETS: {
    "2026 Heritage": { cls: "set-heritage", short: "HERITAGE", mult: 0.40 },
    "2026 Topps Chrome": { cls: "set-chrome", short: "CHROME", mult: 0.55 },
    "Vault Relic": { cls: "set-vault", short: "VAULT", mult: 1.00 }
  },

  PARALLELS: [
    { key: "base", label: "Base", short: "", odd: 73.5, mult: 1, cls: "p-base" },
    { key: "refractor", label: "Refractor", short: "REF", odd: 15.0, mult: 1.8, cls: "p-refractor" },
    { key: "prism", label: "Prism /199", short: "/199", odd: 6.0, mult: 3.2, cls: "p-prism", pop: 199 },
    { key: "blue", label: "Blue /99", short: "/99", odd: 3.0, mult: 5.5, cls: "p-blue", pop: 99 },
    { key: "gold", label: "Gold /50", short: "/50", odd: 1.3, mult: 11, cls: "p-gold", pop: 50 },
    { key: "auto", label: "On-Card Auto", short: "AUTO", odd: 0.85, mult: 20, cls: "p-auto", auto: true },
    { key: "red", label: "Red /5", short: "/5", odd: 0.30, mult: 45, cls: "p-red", pop: 5 },
    { key: "super", label: "Superfractor 1/1", short: "1/1", odd: 0.05, mult: 110, cls: "p-super", pop: 1 }
  ],

  PACKS: [
    {
      id: "heritage",
      name: "2026 Heritage Blaster Pack",
      price: 15,
      cards: 5,
      set: "2026 Heritage",
      cls: "pack-heritage",
      desc: "Mostly base & veterans with a small shot at HOF Legends or color."
    },
    {
      id: "chrome",
      name: "2026 Topps Chrome Hobby Pack",
      price: 40,
      cards: 4,
      set: "2026 Topps Chrome",
      cls: "pack-chrome",
      desc: "2026 RC chase pool with official Refractors, numbered color & Autos."
    },
    {
      id: "jumbo",
      name: "2026 Chrome Jumbo Pack",
      price: 110,
      cards: 6,
      set: "2026 Topps Chrome",
      cls: "pack-jumbo",
      desc: "6 cards with elevated numbered/auto chase odds. High bankroll risk."
    },
    {
      id: "vaultbox",
      name: "Cooperstown & Vault Hit Box",
      price: 300,
      cards: 1,
      set: "Vault Relic",
      cls: "pack-vaultbox",
      reqRank: 3,
      desc: "Guaranteed /99+, Auto, or HOF Legend at full collector value. Can whiff ~$90 or hit $2,500+."
    }
  ],

  SHOPS: [
    {
      id: "rawdeal",
      name: "Raw Deal Card Shack",
      tagline: "Always open • Instant cash, brutal haircuts",
      desc: "Buys any card on the spot: 58% comp on raw Base, 66% on Parallels, Autos, and Slabs."
    },
    {
      id: "vault",
      name: "The Museum Vault",
      tagline: "Prestige buyers • $20 minimum comp",
      desc: "Rejects cards under $20. Pays 80% (84% at Rank 2) on Graded Slabs, /99 or rarer, Autos, and HOF Legends."
    },
    {
      id: "show",
      name: "Bay Area Card Show",
      tagline: "Opens every 3rd day • $25 admission",
      desc: "Rotating 110%–125% Buyer Bounties plus undervalued singles to grade or flip. Entry waived at Rank 4."
    }
  ],

  GRADES: [
    { grade: 7, tag: "NM", odd: 12, mult: 0.75 },
    { grade: 8, tag: "NM-MT", odd: 28, mult: 0.95 },
    { grade: 9, tag: "MINT", odd: 40, mult: 1.35 },
    { grade: 10, tag: "GEM MT", odd: 20, mult: 2.50 }
  ],

  BOUNTIES: [
    { key: "rc", label: "2026 Rookies (RC)" },
    { key: "hof", label: "HOF & Legends" },
    { key: "SFG", label: "SF Giants" },
    { key: "NYY", label: "NY Yankees" },
    { key: "LAD", label: "LA Dodgers" },
    { key: "pitch", label: "Pitchers (SP/RP)" },
    { key: "graded", label: "Graded Slabs" }
  ],

  TRADERS: [
    { name: "Daly City Dan", want: "SFG", label: "SF Giants" },
    { name: "Prospect Paulie", want: "rc", label: "2026 Rookies (RC)" },
    { name: "Vintage Vera", want: "hof", label: "HOF & Legends" },
    { name: "Bronx Benny", want: "NYY", label: "NY Yankees" },
    { name: "Slabbed Sam", want: "graded", label: "Graded Slabs" },
    { name: "Mound Mia", want: "pitch", label: "Pitchers (SP/RP)" }
  ],

  MILESTONES: [
    { id: 1, title: "Card Show Regular", reqText: "$600 Net Worth + 12 unique players", perk: "Bulk grading (up to 3 cards at once)" },
    { id: 2, title: "Slab Sniper", reqText: "$2,500 Net Worth + 1 PSA 10 Gem Mint slab", perk: "Museum Vault payout rises to 84%" },
    { id: 3, title: "High-Roller Breaker", reqText: "$12,000 Net Worth + 1 card valued $1,000+", perk: "Unlocks Vault Hit Box ($300)" },
    { id: 4, title: "Bay Area Whale", reqText: "$40,000 Net Worth + 35/50 players + 3 Graded HOFers", perk: "Card Show entry fee waived permanently" },
    { id: 5, title: "Hobby Icon", reqText: "$100,000 Net Worth + 50/50 registry + Red /5 or 1/1", perk: "Master Collector Crown + Gold Binder Theme" }
  ]
};