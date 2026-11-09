// ============================================================================
// DRAFTLINE STUDIO — MASTER CONFIGURATION FILE
// ============================================================================
// Edit any text, color, YouTube video link, 3D wheel item, or streaming series
// below. 100% of the website dynamically reads from this file.
// ============================================================================

declare const __PUBLIC_PANEL_IMAGES__: string[];
declare const __PUBLIC_WHEEL_IMAGES__: string[];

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
// SCANNED PUBLIC MEDIA ASSETS (Injected at build time by vite.config.ts)
// ----------------------------------------------------------------------------
export const CUSTOM_WHEEL_URLS: string[] =
  typeof __PUBLIC_WHEEL_IMAGES__ !== 'undefined' ? __PUBLIC_WHEEL_IMAGES__ : [];

export const CUSTOM_PANEL_URLS: string[] =
  typeof __PUBLIC_PANEL_IMAGES__ !== 'undefined' ? __PUBLIC_PANEL_IMAGES__ : [];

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

const defaultWheelAccents = [
  '#FF1E38',
  '#FF6B00',
  '#FFB800',
  '#00E5FF',
  '#00F59B',
  '#A855F7',
  '#38BDF8',
];

// Build 21 wheel items strictly from __PUBLIC_WHEEL_IMAGES__
export const INITIAL_WHEEL_ITEMS: WheelItemConfig[] = Array.from({ length: 21 }, (_, i) => {
  const wheelUrls =
    typeof __PUBLIC_WHEEL_IMAGES__ !== 'undefined' && __PUBLIC_WHEEL_IMAGES__.length > 0
      ? __PUBLIC_WHEEL_IMAGES__
      : CUSTOM_WHEEL_URLS;
  const imgUrl = wheelUrls.length > 0 ? wheelUrls[i % wheelUrls.length] : '';
  const filename = imgUrl.split('/').pop()?.split('.')[0] || `Artwork #${(i % Math.max(1, wheelUrls.length)) + 1}`;
  const cleanTitle = decodeURIComponent(filename).replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    id: `stage-${String(i + 1).padStart(2, '0')}`,
    title: cleanTitle || `Stage ${i + 1}`,
    description: 'Production visual from /wheel/ archive.',
    image: imgUrl,
    accentColor: defaultWheelAccents[i % defaultWheelAccents.length],
  };
});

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
    // Paste any YouTube link here to play YouTube in the Showreel popup!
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
    wheelItems: INITIAL_WHEEL_ITEMS,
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
        trailerYoutubeUrl: '',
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

  // 8. BACKGROUND WALL (Endless Scrolling Manga Wall strictly from __PUBLIC_PANEL_IMAGES__)
  backgroundWall: {
    fallbackPanels:
      typeof __PUBLIC_PANEL_IMAGES__ !== 'undefined' && __PUBLIC_PANEL_IMAGES__.length > 0
        ? __PUBLIC_PANEL_IMAGES__
        : CUSTOM_PANEL_URLS,
  },
};

// ----------------------------------------------------------------------------
// WHEEL ITEMS RESOLVER (Strictly from __PUBLIC_WHEEL_IMAGES__)
// ----------------------------------------------------------------------------
export function getResolvedWheelItems(): WheelItemConfig[] {
  const wheelUrls =
    typeof __PUBLIC_WHEEL_IMAGES__ !== 'undefined' && __PUBLIC_WHEEL_IMAGES__.length > 0
      ? __PUBLIC_WHEEL_IMAGES__
      : CUSTOM_WHEEL_URLS;

  return Array.from({ length: 21 }, (_, i) => {
    const imgUrl = wheelUrls.length > 0 ? wheelUrls[i % wheelUrls.length] : '';
    const filename = imgUrl.split('/').pop()?.split('.')[0] || `Artwork #${(i % Math.max(1, wheelUrls.length)) + 1}`;
    const cleanTitle = decodeURIComponent(filename).replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      id: `custom-wheel-${i}`,
      title: cleanTitle || `Artwork #${i + 1}`,
      description: 'Production visual from /wheel/ archive.',
      image: imgUrl,
      accentColor: defaultWheelAccents[i % defaultWheelAccents.length],
    };
  });
}

// ----------------------------------------------------------------------------
// BACKGROUND WALL RESOLVER (Strictly from __PUBLIC_PANEL_IMAGES__)
// ----------------------------------------------------------------------------
export function getResolvedBackgroundPanels(): string[] {
  if (typeof __PUBLIC_PANEL_IMAGES__ !== 'undefined' && __PUBLIC_PANEL_IMAGES__.length > 0) {
    return __PUBLIC_PANEL_IMAGES__;
  }
  if (CUSTOM_PANEL_URLS.length > 0) {
    return CUSTOM_PANEL_URLS;
  }
  return [];
}
