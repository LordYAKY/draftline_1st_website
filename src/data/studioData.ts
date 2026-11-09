import { SeriesItem, StudioDepartment, FactionLore, ClientService } from '../types';

export const FLAGSHIP_SERIES: SeriesItem[] = [
  {
    id: 'crimson-eclipse',
    title: 'CRIMSON ECLIPSE',
    japaneseTitle: '緋色の蝕',
    year: '2026',
    format: 'TV SERIES',
    status: 'ORIGINAL SERIES',
    episodes: '24 EPISODES',
    synopsis: 'When an astronomical anomaly shatters the boundary between physical reality and digital realms, an exiled swordsman wielding a legendary blade fights to protect the metropolis from collapsing.',
    director: 'Kenjiro Sato',
    artDirector: 'Mei Lin',
    musicComposer: 'Hiroyuki Sawano Collaborator Lab',
    tags: ['Action', 'Sci-Fi', 'Supernatural', 'Studio Original'],
    accentColor: '#FF1E42',
    cameraFocus: [0, 0.4, 0],
    broadcastNetwork: 'TOKYO MX, CRUNCHYROLL, NETFLIX',
    trailerDuration: '02:45',
    characters: [
      {
        name: 'Ren',
        kanjiName: '蓮',
        role: 'Protagonist',
        voiceActor: 'Megumi Ogata',
        weapon: 'Relic Blade',
        quote: '"If the soul has no backup, then every slash must rewrite eternity."',
        status: 'Active'
      },
      {
        name: 'Aoi Kurogane',
        kanjiName: '黒鉄 葵',
        role: 'Tactical Operative',
        voiceActor: 'Saori Hayami',
        weapon: 'Photon Talisman Array',
        quote: '"Calculated probability of our survival: 3.4%. Commencing execution."',
        status: 'Tactical Command'
      },
      {
        name: 'Lord Void (Kuro)',
        kanjiName: '虚無の影',
        role: 'Sovereign',
        voiceActor: 'Kenjiro Tsuda',
        weapon: 'Dimensional Scepter',
        quote: '"You cling to a dying world like ink to burnt parchment."',
        status: 'Target Alpha'
      }
    ]
  },
  {
    id: 'valkyrie-09',
    title: 'VALKYRIE 09',
    japaneseTitle: '機動戦姫・ヴァルキリー09',
    year: '2025',
    format: 'THEATRICAL FILM',
    status: 'STREAMING WORLDWIDE',
    episodes: 'FEATURE FILM (118 MIN)',
    synopsis: 'Orbital colony Avalon suffers an unprecedented siege by biomechanical leviathans. A prodigy pilot synchronizes her pulse with an experimental weapon unit capable of bending spacetime around its particle blades.',
    director: 'Asuka Tachibana',
    artDirector: 'Takashi Yoshida',
    musicComposer: 'Kensuke Ushio',
    tags: ['Sci-Fi', 'High-Speed Dogfights', 'Mecha Hybrid', 'Cinematic'],
    accentColor: '#FF5500',
    cameraFocus: [-1.2, 0.8, -0.5],
    broadcastNetwork: 'THEATRICAL ROADSHOW + IMAX',
    trailerDuration: '03:12',
    characters: [
      {
        name: 'Valkyrie-09 (Pilot: Hana)',
        kanjiName: '花 / 零九機',
        role: 'Ace Synchronizer',
        voiceActor: 'Tomoyo Kurosawa',
        weapon: 'Twin Singularity Twin-Blades',
        quote: '"I do not hear the engine roar. I only hear the universe humming."',
        status: 'Neural Overclock 140%'
      },
      {
        name: 'Commander Shinjiro',
        kanjiName: '新次郎 司令',
        role: 'Avalon Fleet Commander',
        voiceActor: 'Akio Otsuka',
        weapon: 'Orbital Railgun Battery',
        quote: '"We do not retreat into the dark. We ignite the heavens."',
        status: 'Fleet Command'
      }
    ]
  },
  {
    id: 'ghost-of-shibuya',
    title: 'GHOST OF SHIBUYA',
    japaneseTitle: '渋谷の亡霊',
    year: '2026',
    format: 'TV SERIES',
    status: 'IN PRODUCTION',
    episodes: '12 EPISODES',
    synopsis: 'Beneath the neon glow of the metropolis lies an inverted underworld. A crew of urban duelists stages high-stakes supernatural heists to recover what was taken from their community.',
    director: 'Shinzo Mori',
    artDirector: 'Kazuya Tanaka',
    musicComposer: 'Taku Takahashi and Shinichi Osawa',
    tags: ['Urban Fantasy', 'Stylized Sakuga', 'Supernatural Heist'],
    accentColor: '#FFB800',
    cameraFocus: [1.2, 0.2, 0.8],
    broadcastNetwork: 'DRAFTLINE STUDIO GLOBAL, NETFLIX',
    trailerDuration: '02:18',
    characters: [
      {
        name: 'Kite',
        kanjiName: 'カイト',
        role: 'Phantom DJ / Sprayblade Dualist',
        voiceActor: 'Koki Uchiyama',
        weapon: 'Sonic Katana & Spray-Rune Cans',
        quote: '"Paint the skyline before the curfew catches your shadow."',
        status: 'Wanted by Shibuya Police'
      },
      {
        name: 'Rin-02',
        kanjiName: '凛',
        role: 'Spirit Hacker & Android Courier',
        voiceActor: 'Aoi Yuuki',
        weapon: 'Mono-filament Cyber Wires',
        quote: '"Firewalls cannot stop what has already died inside."',
        status: 'Underworld Ghost'
      }
    ]
  },
  {
    id: 'astral-ronin',
    title: 'ASTRAL RONIN: VOID CUT',
    japaneseTitle: '星界の浪人 - 虚空斬り // PROD-04',
    year: '2027',
    format: 'ORIGINAL OVA',
    status: 'ARCHIVE CANON',
    episodes: '6-PART PRESTIGE OVA',
    synopsis: 'A nameless wandering ronin drifts across decaying Dyson Spheres and dead suns, carrying the severed soul of his former master sealed inside a ceremonial glass sheath. The ultimate meditation on honor and loneliness at the end of time.',
    director: 'Makoto Kurosawa',
    artDirector: 'Emi Fujimoto',
    musicComposer: 'Yoko Kanno Session Ensemble',
    tags: ['Dark Fantasy', 'Space Opera', 'Experimental Sakuga', 'Heavy Ink Cel'],
    accentColor: '#A855F7',
    cameraFocus: [0, -0.6, -1.0],
    broadcastNetwork: 'LIMITED EDITION THEATRICAL & BLU-RAY BOX',
    trailerDuration: '04:05 // 70MM SAKUGA SPEC',
    characters: [
      {
        name: 'The Nameless Drifter',
        kanjiName: '無名の浪人',
        role: 'Cosmic Blade Sovereign',
        voiceActor: 'Daisuke Namikawa',
        weapon: 'Black Hole Edge: Mu-Zero',
        quote: '"The blade cuts stars. But it cannot cut regret."',
        status: 'Last of the Void Clan'
      }
    ]
  }
];

export const STUDIO_DEPARTMENTS: StudioDepartment[] = [
  {
    id: 'dept-manga',
    stepNumber: '01',
    title: 'WORLDBUILDING & MANGA SERIALIZATION',
    japaneseName: '企画・原作・連載漫画制作',
    lead: 'Hiroshi Takeda // Chief Manga Editor',
    description: 'Every great anime begins with ink on paper. We write, storyboard, and ink weekly manga chapters in-house with traditional sumi-e inks cross-pollinated with digital screen tones to forge deep emotional canon.',
    deliverables: ['Original IP Creation', 'Weekly Tankobon Serialization', 'Character Design Sheets', 'Name / Nemawashi Storyboards'],
    technologies: ['Clip Studio Paint EX', 'Analog Maru Pen & Sumi Ink', 'B4 Kent Paper', 'Narrative Bible Engine'],
    associatedShaderMode: 'MANGA_INK',
    codeSnippet: 'PIPELINE://STAGE_01 -> RAW_NAME_STORYBOARD -> INK_LINEART_4000DPI'
  },
  {
    id: 'dept-gengas',
    stepNumber: '02',
    title: 'KEYFRAME ANIMATION & SAKUGA LAB',
    japaneseName: '原画・動画・作画監督 (GENGA / DOUGA)',
    lead: 'Sayaka Miyamoto // Animation Director',
    description: 'We prioritize hand-drawn velocity and expressive animator individuality (Sakuga). Our keyframers push extreme poses, kinetic smears, and multi-layered impact frames before passing to cleanup.',
    deliverables: ['Genga (First Keyframes)', 'Douga (In-Between Frames)', 'Time-Sheet Cadence Maps', 'Dynamic Impact Frame Explosions'],
    technologies: ['TVPaint Animation Pro', 'Celsys Stylos', 'Peg Bar Synchronizer', 'Pencil Test Engine'],
    associatedShaderMode: 'KEYFRAME_GENGAS',
    codeSnippet: 'PIPELINE://STAGE_02 -> GENGA_LAYOUT -> 24FPS_TIMING_SHEET -> INBETWEEN_CLEANUP'
  },
  {
    id: 'dept-broadcast',
    stepNumber: '03',
    title: 'HYBRID 2D/3D CEL & COMPOSITING',
    japaneseName: 'CG・撮影・色彩設計・最終出力 (COMPOSITING)',
    lead: 'Daiki Takahashi // VFX & Composite Supervisor',
    description: 'The signature DRAFTLINE aesthetic: Seamlessly binding custom non-photorealistic 3D camera sweeps with handcrafted 2D character cels, atmospheric volumetric lighting, chromatic lens dispersion, and film grain.',
    deliverables: ['After Effects Compositing', 'Custom 3D Cel Shaders', 'Volumetric Rim FX & Particles', '4K HDR Cinema Color Grade'],
    technologies: ['Blender Grease Pencil', 'Adobe After Effects', 'Custom Toon OSL Shaders', 'DaVinci Resolve Studio'],
    associatedShaderMode: 'ANIME_BROADCAST',
    codeSnippet: 'PIPELINE: STAGE_03 -> CEL_COLOR_DESIGN -> BLOOM_DISPERSION -> MASTER_FINISH'
  }
];

export const FACTION_LORE: FactionLore[] = [
  {
    id: 'draftline-blade',
    name: 'SOLAR RELIC KATANA',
    japaneseName: '妖刀・日輪',
    faction: 'THE SACRED RELIC SHRINE',
    role: 'Dimensional Severance Core',
    weaponName: 'Solar Edge',
    weaponLore: 'Forged from meteorite alloy and sealed within obsidian cryo-glass. When unsheathed, it splits reality into parallel animation cels, allowing the wielder to execute 1,000 slashes within a single frame.',
    stats: {
      resonance: 98,
      speed: 96,
      cursedOutput: 99,
      celSync: 100
    },
    voiceActor: 'Megumi Ogata',
    quote: '"Draw the edge only when you are prepared to erase the timeline."',
    shrineFocusCoord: [0, 0.4, 0],
    cameraAngle: [0.3, 0.5, 2.2]
  },
  {
    id: 'torii-shrine',
    name: 'SHATTERED CELESTIAL TORII',
    japaneseName: '天界の砕け鳥居',
    faction: 'ANCIENT KYOTO MONOLITHS',
    role: 'Celestial Gateway',
    weaponName: 'Sacred Seal Boundary',
    weaponLore: 'Hovering pillars of sacred cedar laced with high-frequency quantum conductors. They anchor the drifting manga pages in zero-gravity orbit around the shrine.',
    stats: {
      resonance: 91,
      speed: 74,
      cursedOutput: 88,
      celSync: 94
    },
    voiceActor: 'Saori Hayami',
    quote: '"The gateway does not keep them out. It preserves our sanctuary within."',
    shrineFocusCoord: [0, 1.8, -1.0],
    cameraAngle: [0, 2.0, 3.2]
  },
  {
    id: 'manga-slabs',
    name: 'ORBITING MANGA PAGES',
    japaneseName: '六連浮遊原稿スラブ (記憶断片)',
    faction: 'CHRONICLERS OF ARCHIVE-09',
    role: 'Story Memory Archives',
    weaponName: 'Tome of 10,000 Panels',
    weaponLore: 'Monolithic floating plates inscribed with the unreleased script of Chapter 00. As they spin, they project holographic ink lines and speed streaks into physical space.',
    stats: {
      resonance: 85,
      speed: 89,
      cursedOutput: 82,
      celSync: 98
    },
    voiceActor: 'Koki Uchiyama // Cast Voice',
    quote: '"Words written in cursed ink cannot be erased by fire or time."',
    shrineFocusCoord: [1.8, 0.2, 0.5],
    cameraAngle: [2.2, 0.8, 2.6]
  },
  {
    id: 'sacred-seals',
    name: 'COUNTER-ROTATING RUNE RINGS',
    japaneseName: '二重反転陰陽陣 (結界環)',
    faction: 'CYBER-ONMYOJI CORPS',
    role: 'Quantum Containment Seal',
    weaponName: 'Binary Hex Seals',
    weaponLore: 'Twin neon rings displaying ancient archaic glyphs transcribed into encrypted hex code. Prevents the Katana cursed core from destabilizing the local coordinate space.',
    stats: {
      resonance: 95,
      speed: 92,
      cursedOutput: 90,
      celSync: 97
    },
    voiceActor: 'Kenjiro Tsuda // Cast Voice',
    quote: '"Rotate counter-clockwise to reverse entropy. Clockwise to annihilate."',
    shrineFocusCoord: [0, -0.6, 0.2],
    cameraAngle: [-1.4, -0.2, 2.4]
  }
];

export const CLIENT_SERVICES: ClientService[] = [
  {
    id: 'game-cinematics',
    code: 'SVC-01',
    title: 'AAA GAME TRAILERS & OP/ED SEQUENCES',
    japaneseTitle: 'ゲームOP/ED映像・3Dハイブリッド映像制作',
    description: 'Full-service anime opening / ending animations, animated music videos, and cinematic launch trailers engineered to break the internet and trend #1 worldwide.',
    turnaround: '8-14 WEEKS',
    tier: 'TIER S+ PRODUCTION',
    features: ['Original Song Lyric Synchronization', 'Extreme Sakuga Choreography', 'Custom 3D Environment Builds', 'Global Marketing Formats (16:9, 9:16, 4:5)']
  },
  {
    id: 'webtoon-adaptation',
    code: 'SVC-02',
    title: 'MANGA & WEBTOON TO ANIME ADAPTATION',
    japaneseTitle: 'ウェブトゥーン・縦読みコミックアニメ化',
    description: 'Transform your serialized comic or manga IP into an internationally broadcast animated pilot, proof-of-concept reel, or multi-episode anime season.',
    turnaround: '12-24 WEEKS',
    tier: 'STUDIO FRANCHISE PACK',
    features: ['Script & Story Adaptation', 'Character Redesign for Animation', 'Voice Talent Casting in Tokyo', 'Pitch Deck & Distributor Package']
  },
  {
    id: 'vtuber-brand',
    code: 'SVC-03',
    title: 'VTUBER 3D CONCERT ASSETS & ANIME RIGS',
    japaneseTitle: 'バーチャルタレント・3Dセルルックモデル制作',
    description: 'Bespoke hand-crafted cel-shaded 3D avatars, concert stage animation loops, and hyper-expressive anime face blendshapes built for Unreal Engine 5 and Unity.',
    turnaround: '4-8 WEEKS',
    tier: 'VIRTUAL IDENTITY',
    features: ['120+ Blendshapes for Anime Emotion', 'Custom Cloth & Hair Physics', 'Dynamic Outline Shader Tweaking', 'Live AR Tracking Ready']
  },
  {
    id: 'commercial-sakuga',
    code: 'SVC-04',
    title: 'COMMERCIAL SAKUGA FOR GLOBAL BRANDS',
    japaneseTitle: 'ブランド・テレビCM用ハイクオリティアニメーション',
    description: 'Infuse your luxury brand, automotive tech, or apparel campaign with authentic Japanese anime storytelling and jaw-dropping visual prestige.',
    turnaround: '4-6 WEEKS',
    tier: 'BRAND SAKUGA',
    features: ['Full Creative Concepting', 'Legendary Japanese Animators', 'Sound Design & Foley Lab', 'Unlimited Multi-Territory Licensing']
  }
];
