// ============================================================================
// DRAFTLINE STUDIO — MASTER CONFIGURATION FILE
// ============================================================================
// Edit any text, color, YouTube video link, 3D wheel item, or streaming series
// below. 100% of the website dynamically reads from this file.
// ============================================================================

export interface WheelItemConfig {
  id: string | number;
  title: string;
  description: string;
  image: string;
  accentColor: string;
}

export interface SeriesConfig {
  id: string;
  title: string;
  category: string; // e.g. 'TV Series' | 'Feature Film' | 'Animated Special'
  episodesOrLength: string; // e.g. '24 Episodes' | '118 Min'
  director: string;
  synopsis: string;
  tags: string[];
  color: string; // Hex color for button glow, preview glow, & 3D scene mood shift
  previewImage: string; // Image or GIF shown in the Left Hover Preview Window
  trailerYoutubeUrl?: string; // Optional YouTube URL for the clicked Series Popup
  trailerFallbackVideoUrl: string; // Direct MP4 video fallback
  partnerOrCredit?: string; // Co-producer / collaboration credit projection
}

export interface SiteConfig {
  promoBanner?: {
    enabled: boolean;
    creatorText: string;
    ctaText: string;
    url: string;
  };
  brand: {
    studioName: string;
    studioSuffix: string;
    loadingMessage: string;
    characterModelPath: string;
    characterScale: number;
  };
  navbar: {
    showreelTitle: string;
    showreelYoutubeUrl: string;
    showreelFallbackVideoUrl: string;
  };
  heroSection: {
    headline: string;
    brushSubtitle: string;
    description: string;
    ctaButtonText: string;
  };
  bigScreenSection: {
    headline: string;
    brushSubtitle: string;
    description: string;
    cardInstruction?: string;
    wheelItems: WheelItemConfig[];
  };
  streamingSection: {
    headline: string;
    brushSubtitle: string;
    description: string;
    series: SeriesConfig[];
  };
  contactSection: {
    headline: string;
    brushSubtitle: string;
    description: string;
    modalTitle: string;
    modalSubtitle: string;
    projectCategories: string[];
  };
  aboutStudio: {
    bannerImage: string;
    title: string;
    brushSubtitle: string;
    story: string;
    whatWeBuildTitle: string;
    whatWeBuild: {
      title: string;
      description: string;
    }[];
    ctaText: string;
    ctaButtonText: string;
  };
  backgroundWall: {
    fallbackPanels: string[];
  };
}

// ----------------------------------------------------------------------------
// AUTOMATIC FOLDER SCANNERS (Vite Glob Import)
// Matches all extensions (.png, .PNG, .jpg, .JPG, .jpeg, .JPEG, .webp, .WEBP, .avif, .AVIF)
// ----------------------------------------------------------------------------
const rawWheelFiles = ((import.meta as any).glob
  ? (import.meta as any).glob('/public/wheel/*.*', {
      eager: true,
      query: '?url',
      import: 'default',
    })
  : {}) as Record<string, unknown>;

const rawPanelFiles = ((import.meta as any).glob
  ? (import.meta as any).glob('/public/panels/*.*', {
      eager: true,
      query: '?url',
      import: 'default',
    })
  : {}) as Record<string, unknown>;

const normalizePublicUrl = (keyPath: string): string => {
  // Strip '/public/' prefix so browser requests clean root '/wheel/...' and '/panels/...'
  const cleanPath = keyPath.replace(/^\/public\//, '/');
  return encodeURI(cleanPath);
};

const isImageFile = (keyPath: string): boolean => {
  return !keyPath.endsWith('.gitkeep') && /\.(png|jpe?g|webp|avif|gif)$/i.test(keyPath);
};

export const CUSTOM_WHEEL_URLS: string[] = Object.keys(rawWheelFiles)
  .filter(isImageFile)
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
  .map(normalizePublicUrl);

export const CUSTOM_PANEL_URLS: string[] = Object.keys(rawPanelFiles)
  .filter(isImageFile)
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
  .map(normalizePublicUrl);

// ----------------------------------------------------------------------------
// YOUTUBE EMBED HELPER
// Parses any YouTube URL (watch, youtu.be, embed, shorts, or raw ID) into a
// privacy-enhanced, responsive embed URL with autoplay.
// ----------------------------------------------------------------------------
export function getYoutubeEmbedUrl(url: string | undefined | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  const regExp = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/;
  const match = trimmed.match(regExp);
  if (match && match[1]) {
    return `https://www.youtube-nocookie.com/embed/${match[1]}?autoplay=1&rel=0&modestbranding=1`;
  }
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return `https://www.youtube-nocookie.com/embed/${trimmed}?autoplay=1&rel=0&modestbranding=1`;
  }
  return null;
}

// ----------------------------------------------------------------------------
// MASTER SITE CONFIGURATION
// ----------------------------------------------------------------------------
export const siteConfig: SiteConfig = {
  // 0. CREATOR & COMMISSION PROMO (Top Navbar)
  promoBanner: {
    enabled: true, // Set to false to hide completely for client delivery
    creatorText: 'by Yaki Fuyumi',
    ctaText: 'Commission on Contra',
    url: 'https://contra.com', // Editable link URL
  },

  // 1. BRAND & PRELOADER
  brand: {
    studioName: 'DRAFTLINE',
    studioSuffix: 'STUDIO',
    loadingMessage: 'Hang tight while we cook up the scene...',
    characterModelPath: '/models/character.fbx',
    characterScale: 3.8,
  },

  // 2. NAVBAR & SHOWREEL POPUP
  navbar: {
    showreelTitle: 'DRAFTLINE STUDIO SHOWREEL',
    // Paste any YouTube link here (e.g. 'https://www.youtube.com/watch?v=dQw4w9WgXcQ') to play YouTube in the Showreel popup!
    // Leave empty to play the high-res MP4 fallback below.
    showreelYoutubeUrl: '',
    showreelFallbackVideoUrl:
      'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
  },

  // 3. HERO SECTION (Section 1)
  heroSection: {
    headline: 'STORIES THAT HIT DIFFERENT',
    brushSubtitle: 'Unforgettable',
    description:
      'We turn bold ideas into iconic anime series, trailers, and comics people can’t stop watching.',
    ctaButtonText: 'Watch Showreel',
  },

  // 4. BIG SCREEN SECTION (Section 2 & 3D Wheel Gallery)
  bigScreenSection: {
    headline: 'BUILT FOR THE BIG SCREEN',
    brushSubtitle: 'Pure Energy',
    description:
      'Every frame, every cut, every character crafted to make your audience feel the impact.',
    wheelItems: [
      {
        id: 'stage-01',
        title: 'Raw Keyframe Sketch',
        description:
          'Rough pencil action frames drawn by our lead animator before clean-up, locking in character weight and explosive motion.',
        accentColor: '#FF1E38',
        image:
          'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=600&q=75',
      },
      {
        id: 'stage-02',
        title: 'Storyboard Beat',
        description:
          'Director thumbnail sequence mapping camera angles and beat-by-beat tempo for the opening sword duel.',
        accentColor: '#FF6B00',
        image:
          'https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=600&q=75',
      },
      {
        id: 'stage-03',
        title: 'Character Model Sheet',
        description:
          'Official turnaround blueprints and facial expressions to keep the hero on-model across all 24 episodes.',
        accentColor: '#FFB800',
        image:
          'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=600&q=75',
      },
      {
        id: 'stage-04',
        title: '3D Camera Layout',
        description:
          'Blocking virtual anamorphic lenses and multiplane background parallax before hand-drawn animation begins.',
        accentColor: '#00E5FF',
        image:
          'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=75',
      },
      {
        id: 'stage-05',
        title: 'FX & Smoke Simulation',
        description:
          'Hand-crafted 2D fluid shockwaves and debris bursts drawn frame-by-frame for peak combat impact.',
        accentColor: '#00F59B',
        image:
          'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=600&q=75',
      },
      {
        id: 'stage-06',
        title: 'Lighting & Color Script',
        description:
          'Testing neon rain reflections and dramatic night illumination palettes for the downtown chase scene.',
        accentColor: '#A855F7',
        image:
          'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=600&q=75',
      },
      {
        id: 'stage-07',
        title: 'Cel-Shader Pass',
        description:
          'Custom GLSL toon shader giving our 3D background mechs the warm, tactile texture of gouache and ink.',
        accentColor: '#38BDF8',
        image:
          'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=600&q=75',
      },
      {
        id: 'stage-08',
        title: 'Mecha Kinematics',
        description:
          'Articulating heavy titanium hydraulics and compression joints so every mecha punch feels massive.',
        accentColor: '#E61E32',
        image:
          'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=600&q=75',
      },
      {
        id: 'stage-09',
        title: 'Optical Composite Pass',
        description:
          'Adding 35mm anamorphic lens flares, subtle halation bloom, and real film grain to the final master render.',
        accentColor: '#FF8C00',
        image:
          'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=600&q=75',
      },
      {
        id: 'stage-10',
        title: 'Sound Design & Foley',
        description:
          'Layering custom sub-bass sweeps with real samurai sword clangs recorded in our Tokyo foley stage.',
        accentColor: '#10B981',
        image:
          'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=600&q=75',
      },
      {
        id: 'stage-11',
        title: 'Voice Acting Track',
        description:
          'Raw studio ADR session capturing the intense emotional scream for the climactic Episode 12 showdown.',
        accentColor: '#EC4899',
        image:
          'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=600&q=75',
      },
      {
        id: 'stage-12',
        title: 'Master 4K Delivery',
        description:
          'Final theatrical Dolby Vision color grade and Atmos surround sound pass ready for worldwide premiere.',
        accentColor: '#6366F1',
        image:
          'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=600&q=75',
      },
    ],
  },

  // 5. STREAMING SECTION (Section 3 — Unlimited Series/Works)
  streamingSection: {
    headline: 'OUR LATEST WORLDS',
    brushSubtitle: 'Now Streaming',
    description:
      'Original series and hit collaborations made in our studio. Click any title to open its story pitch and trailer.',
    series: [
      {
        id: 'crimson-eclipse',
        title: 'CRIMSON ECLIPSE',
        category: 'TV Series',
        episodesOrLength: '24 Episodes',
        director: 'Kenjiro Sato',
        partnerOrCredit: 'Co-Produced with Studio Trigger',
        synopsis:
          'When an astronomical anomaly shatters the boundary between physical reality and digital realms, an exiled swordsman wielding a legendary blade fights to protect the metropolis from collapsing.',
        tags: ['Action', 'Sci-Fi', 'Supernatural', 'Original IP'],
        color: '#FF1E38',
        previewImage:
          'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=1280&q=80',
        trailerYoutubeUrl: '', // Paste YouTube URL here to play YouTube inside the popup
        trailerFallbackVideoUrl:
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
      },
      {
        id: 'valkyrie-09',
        title: 'VALKYRIE 09',
        category: 'Feature Film',
        episodesOrLength: '118 Min',
        director: 'Asuka Tachibana',
        partnerOrCredit: 'In Collaboration with Square Enix',
        synopsis:
          'Orbital colony Avalon suffers an unprecedented siege by biomechanical leviathans. A prodigy pilot synchronizes her pulse with an experimental weapon unit capable of bending spacetime.',
        tags: ['Sci-Fi', 'Mecha', 'Feature Film', 'Cinematic'],
        color: '#00C8FF',
        previewImage:
          'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=1280&q=80',
        trailerYoutubeUrl: '',
        trailerFallbackVideoUrl:
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
      },
      {
        id: 'ghost-runner',
        title: 'GHOST RUNNER',
        category: 'TV Series',
        episodesOrLength: '12 Episodes',
        director: 'Shinzo Mori',
        partnerOrCredit: 'With A-1 Pictures',
        synopsis:
          'Beneath the neon glow of the metropolis lies an inverted underworld. A crew of urban duelists stages high-stakes supernatural heists to recover what was taken from their community.',
        tags: ['Urban Fantasy', 'Supernatural', 'Original Series'],
        color: '#00F59B',
        previewImage:
          'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1280&q=80',
        trailerYoutubeUrl: '',
        trailerFallbackVideoUrl:
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
      },
      {
        id: 'void-drifter',
        title: 'VOID DRIFTER',
        category: 'Animated Special',
        episodesOrLength: '6-Part Special',
        director: 'Ryu Tanaka',
        partnerOrCredit: 'Original Draftline Production',
        synopsis:
          'An interstellar scavenger navigates deep cosmic anomalies at the fringe of charted space, racing rival fleets to recover ancient navigational charts.',
        tags: ['Space Odyssey', 'Sci-Fi', 'Animation'],
        color: '#A855F7',
        previewImage:
          'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=1280&q=80',
        trailerYoutubeUrl: '',
        trailerFallbackVideoUrl:
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
      },
      {
        id: 'ashen-crown',
        title: 'ASHEN CROWN',
        category: 'TV Series',
        episodesOrLength: '24 Episodes',
        director: 'Kento Hoshino',
        partnerOrCredit: 'Co-Produced with MAPPA Alumni',
        synopsis:
          'Across an ash-covered continent ruled by immortal war lords, a rogue blacksmith unearths a dormant sovereign blade that hungers for divine bloodlines.',
        tags: ['Dark Fantasy', 'Action', 'Epic', 'Swordplay'],
        color: '#FFB800',
        previewImage:
          'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=1280&q=80',
        trailerYoutubeUrl: '',
        trailerFallbackVideoUrl:
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
      },
      {
        id: 'solaris-blade',
        title: 'SOLARIS BLADE',
        category: 'Feature Film',
        episodesOrLength: '105 Min',
        director: 'Maya Kurosawa',
        partnerOrCredit: 'With Production I.G Creative Team',
        synopsis:
          'In the subterranean levels of Neo-Tokyo, an augmented bodyguard undertakes a forbidden pilgrimage to escort the last biological solar catalyst to the upper atmosphere.',
        tags: ['Cyberpunk', 'High-Octane', 'Anime Feature', 'Key Animation'],
        color: '#38BDF8',
        previewImage:
          'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1280&q=80',
        trailerYoutubeUrl: '',
        trailerFallbackVideoUrl:
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyBlazes.mp4',
      },
    ],
  },

  // 6. CONTACT SECTION (Section 4 & Contact Modal)
  contactSection: {
    headline: 'GOT A WORLD IN YOUR HEAD?',
    brushSubtitle: 'Let Us Make It Real',
    description: 'Tell us what you are building and let us bring it to life.',
    modalTitle: 'LET’S BUILD TOGETHER',
    modalSubtitle: 'Tell us what you are building and let us bring it to life.',
    projectCategories: [
      'Original Anime Series',
      'Game Opening / Cinematic Trailer',
      'Manga & Webtoon',
      'Character Design',
      'Music Video / Commercial',
      '2D / 3D Action & VFX',
      'Co-Production',
      'Something Else',
    ],
  },

  // 7. ABOUT DRAFTLINE STUDIO POPUP (Clean Editorial Layout)
  aboutStudio: {
    bannerImage:
      'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=1600&q=85',
    title: 'ABOUT DRAFTLINE',
    brushSubtitle: 'Built to Move You',
    story:
      'We started Draftline with a simple goal: to make animation, game trailers, and comics that hit with the energy of a theater screen. Whether we are building an original series from scratch or teaming up with game and publishing studios to bring their worlds to life, every frame is drawn and directed by people who love the craft.',
    whatWeBuildTitle: 'WHAT WE BUILD',
    whatWeBuild: [
      {
        title: 'Original Series & Pilots',
        description:
          'Full story development, character design, and episode animation for streaming and broadcast.',
      },
      {
        title: 'Game Trailers & Cinematics',
        description:
          'High-impact launch trailers, opening movies, and story cutscenes that get players hyped.',
      },
      {
        title: 'Comics & World Art',
        description:
          'Serialized manga, webtoons, concept art, and visual worldbuilding.',
      },
    ],
    ctaText: 'Have a project in mind?',
    ctaButtonText: 'Start a Project',
  },

  // 8. BACKGROUND WALL (Endless Scrolling Manga Wall)
  backgroundWall: {
    fallbackPanels: [
      'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=600&q=75',
      'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=600&q=75',
      'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=75',
      'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=600&q=75',
      'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=600&q=75',
      'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=600&q=75',
      'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=600&q=75',
      'https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=600&q=75',
      'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=600&q=75',
      'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=600&q=75',
      'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=600&q=75',
      'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=600&q=75',
    ],
  },
};

// ----------------------------------------------------------------------------
// WHEEL ITEMS RESOLVER (Merged with /public/wheel/*)
// ----------------------------------------------------------------------------
export function getResolvedWheelItems(): WheelItemConfig[] {
  if (CUSTOM_WHEEL_URLS.length === 0) {
    return siteConfig.bigScreenSection.wheelItems;
  }

  const defaultAccents = [
    '#FF1E38',
    '#FF6B00',
    '#FFB800',
    '#00E5FF',
    '#00F59B',
    '#A855F7',
    '#38BDF8',
  ];

  return CUSTOM_WHEEL_URLS.map((url, i) => {
    const filename = url.split('/').pop()?.split('.')[0] || `Artwork #${i + 1}`;
    const cleanTitle = filename.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      id: `custom-wheel-${i}`,
      title: cleanTitle,
      description: 'Production visual from /wheel/ archive.',
      image: url,
      accentColor: defaultAccents[i % defaultAccents.length],
    };
  });
}

// ----------------------------------------------------------------------------
// BACKGROUND WALL RESOLVER (Merged with /public/panels/*)
// ----------------------------------------------------------------------------
export function getResolvedBackgroundPanels(): string[] {
  if (CUSTOM_PANEL_URLS.length > 0) {
    return CUSTOM_PANEL_URLS;
  }
  return siteConfig.backgroundWall.fallbackPanels;
}
