// ============================================================================
// DRAFTLINE STUDIO — MASTER CONFIGURATION FILE
// ============================================================================
// 100% of the website dynamically reads from this file.
// ============================================================================

declare const __PUBLIC_PANEL_IMAGES__: string[];
declare const __PUBLIC_WHEEL_IMAGES__: string[];
declare const __PUBLIC_STREAMING_IMAGES__: string[];
declare const __PUBLIC_ABOUT_IMAGES__: string[];
declare const __IMAGE_TINY_PREVIEWS__: Record<string, string>;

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
  previewImage: string; // Image shown in the Left Hover Preview Window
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
    browserTabTitle?: string;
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

export const CUSTOM_STREAMING_URLS: string[] =
  typeof __PUBLIC_STREAMING_IMAGES__ !== 'undefined' ? __PUBLIC_STREAMING_IMAGES__ : [];

export const IMAGE_TINY_PREVIEWS: Record<string, string> =
  typeof __IMAGE_TINY_PREVIEWS__ !== 'undefined' ? __IMAGE_TINY_PREVIEWS__ : {};

export const CUSTOM_ABOUT_IMAGES: string[] =
  typeof __PUBLIC_ABOUT_IMAGES__ !== 'undefined' ? __PUBLIC_ABOUT_IMAGES__ : [];

// ----------------------------------------------------------------------------
// GROUNDED PRODUCTION NOTES (Simple, Realistic Studio Copy)
// ----------------------------------------------------------------------------
export const GROUNDED_WHEEL_DESCRIPTIONS = [
  'Early pencil layout for the opening action scene.',
  'Lighting and color test for the night street background.',
  'Character expression and outfit turnaround sheet.',
  'Rough storyboard frames for the episode climax.',
  'Keyframe cleanup and ink pass for the sword sequence.',
  'Environment concept sketch for the ruined sanctuary.',
  'Color script exploration for the dusk rooftop encounter.',
  'Composite test combining hand-drawn effects with 3D camera move.',
  'Facial close-up study capturing emotional dialogue beat.',
  'Dynamic pose thumbnail sheet for aerial combat choreography.',
  'Background art pass with watercolor texturing and mist layer.',
  'Prop design blueprints for custom weapon mechanics.',
  'Mecha silhouette exploration and joint articulation draft.',
  'Visual development painting establishing mood and scale.',
  'Impact frame animation draft with motion lines.',
  'Atmospheric depth study for neon-lit alley sequence.',
  'Secondary animation timing chart for hair and cloth motion.',
  'Final lineart overlay test on painted matte background.',
  'Theatrical title card thumbnail and typography study.',
  'Lead animator key drawings for high-speed evasion cut.',
  'Pre-production concept art defining the world architecture.',
  'Final composite beauty frame ready for grading.',
  'Rough pencil gesture breakdown for martial arts duel.',
  'Detailed close-up model sheet for hero gear and accessories.',
];

// ----------------------------------------------------------------------------
// YOUTUBE EMBED HELPER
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

// Build wheel items strictly from __PUBLIC_WHEEL_IMAGES__ with zero adjacent duplicates
export const INITIAL_WHEEL_ITEMS: WheelItemConfig[] = (() => {
  const wheelUrls =
    typeof __PUBLIC_WHEEL_IMAGES__ !== 'undefined' && __PUBLIC_WHEEL_IMAGES__.length > 0
      ? __PUBLIC_WHEEL_IMAGES__
      : CUSTOM_WHEEL_URLS;
  const N = wheelUrls.length;
  const count = N >= 16 && N <= 24 ? N : 21;

  return Array.from({ length: count }, (_, i) => {
    let imgUrl = '';
    if (N > 0) {
      if (i < N) {
        imgUrl = wheelUrls[i];
      } else {
        imgUrl = wheelUrls[(i - N + Math.floor(N / 2)) % N];
      }
    }
    const filename = imgUrl.split('/').pop()?.split('.')[0] || `Artwork #${i + 1}`;
    const cleanTitle = decodeURIComponent(filename).replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      id: `stage-${String(i + 1).padStart(2, '0')}`,
      title: cleanTitle || `Stage ${i + 1}`,
      description: GROUNDED_WHEEL_DESCRIPTIONS[i % GROUNDED_WHEEL_DESCRIPTIONS.length],
      image: imgUrl,
      accentColor: defaultWheelAccents[i % defaultWheelAccents.length],
    };
  });
})();

// Helper to safely assign streaming preview images from public/nowstreaming
function getStreamingImage(index: number, fallbackName: string): string {
  const images = typeof __PUBLIC_STREAMING_IMAGES__ !== 'undefined' ? __PUBLIC_STREAMING_IMAGES__ : [];
  if (images.length > 0) {
    return images[index % images.length];
  }
  return `/nowstreaming/${fallbackName}`;
}

// Helper to safely get the about banner image from public/about
function getAboutImage(): string {
  const images = typeof __PUBLIC_ABOUT_IMAGES__ !== 'undefined' ? __PUBLIC_ABOUT_IMAGES__ : [];
  if (images.length > 0) {
    return images[0];
  }
  return '/about/1.jpg';
}

// ----------------------------------------------------------------------------
// MASTER SITE CONFIGURATION
// ----------------------------------------------------------------------------
export const siteConfig: SiteConfig = {
  // 0. CREATOR & COMMISSION PROMO (Top Navbar)
  promoBanner: {
    enabled: true,
    creatorText: 'by Yaki Fuyumi',
    ctaText: 'Commission on Contra',
    url: 'https://contra.com',
  },

  // 1. BRAND & PRELOADER
  brand: {
    browserTabTitle: 'Draftline Studio',
    studioName: 'DRAFTLINE',
    studioSuffix: 'STUDIO',
    loadingMessage: 'Hang tight while we cook up the scene...',
    characterModelPath: '/models/character.fbx',
    characterScale: 3.8,
  },

  // 2. NAVBAR & SHOWREEL POPUP
  navbar: {
    showreelTitle: 'DRAFTLINE STUDIO SHOWREEL',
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

  // 5. STREAMING SECTION (Section 3 — Grounded 1-Sentence Summaries)
  streamingSection: {
    headline: 'OUR LATEST WORLDS',
    brushSubtitle: 'Now Streaming',
    description:
      'Original series and hit collaborations made in our studio. Click any title to open its story pitch and trailer.',
    series: [
      {
        id: 'crimson-eclipse',
        title: 'GHOST IN THE SHELL',
        category: 'TV Series',
        episodesOrLength: '24 Episodes',
        director: 'Kenjiro Sato',
        partnerOrCredit: 'Co-Produced with Studio Trigger',
        synopsis: 'set in a near-future, mid-21st-century Earth (primarily starting around 2029–2030) following a series of global and non-nuclear world wars',
        tags: ['Action', 'Sci-Fi', 'Supernatural', 'Original IP'],
        color: '#FF1E38',
        previewImage: getStreamingImage(0, 'GhostInTheShell.jpg'),
        trailerYoutubeUrl: 'https://www.youtube.com/watch?v=NpEaa2P7qZI',
        trailerFallbackVideoUrl:
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
      },
      {
        id: 'valkyrie-09',
        title: 'LEAGUE OF LEGENDS',
        category: 'Movie',
        episodesOrLength: '114 Min',
        director: 'Asuka Tachibana',
        partnerOrCredit: 'In Collaboration with Square Enix',
        synopsis: 'the expansive universe of League of Legends, focusing on the deep social, political, and magical divide between two iconic cities: Piltover and Zaun',
        tags: ['Sci-Fi', 'Mecha', 'Feature Film', 'Cinematic'],
        color: '#00C8FF',
        previewImage: getStreamingImage(1, 'LeagueOfLegends.jpg'),
        trailerYoutubeUrl: 'https://www.youtube.com/watch?v=NpEaa2P7qZI',
        trailerFallbackVideoUrl:
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
      },
      {
        id: 'ghost-runner',
        title: 'LOOK BACK',
        category: 'TV Series',
        episodesOrLength: '12 Episodes',
        director: 'Shinzo Mori',
        partnerOrCredit: 'With A-1 Pictures',
        synopsis: 'Two detectives investigate a string of supernatural disappearances in the city underground.',
        tags: ['Urban Fantasy', 'Supernatural', 'Original Series'],
        color: '#00F59B',
        previewImage: getStreamingImage(2, 'LookBack.png'),
        trailerYoutubeUrl: 'https://www.youtube.com/watch?v=NpEaa2P7qZI',
        trailerFallbackVideoUrl:
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
      },
      {
        id: 'void-drifter',
        title: 'STAR WARS THE ANIMATION',
        category: 'Animated Special',
        episodesOrLength: '6-Part Special',
        director: 'Ryu Tanaka',
        partnerOrCredit: 'Original Draftline Production',
        synopsis: 'Set in the Star Wars universe, specifically between the Star Wars prequel trilogy films Attack of the Clones and Revenge of the Sith, it is amongst the first of many works to explore the Clone Wars. The show follows the actions of various prequel trilogy characters, notably Jedi and clone troopers, in their war against the droid armies of the Confederacy of Independent Systems and the Sith.',
        tags: ['Space Odyssey', 'Sci-Fi', 'Animation'],
        color: '#A855F7',
        previewImage: getStreamingImage(3, 'StarWarsTheAnimation.jpeg'),
        trailerYoutubeUrl: 'https://www.youtube.com/watch?v=NpEaa2P7qZI',
        trailerFallbackVideoUrl:
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
      },
      {
        id: 'ashen-crown',
        title: 'THE TATAMI GALAXY',
        category: 'TV Series',
        episodesOrLength: '24 Episodes',
        director: 'Kento Hoshino',
        partnerOrCredit: 'Co-Produced with MAPPA Alumni',
        synopsis: 'The Tatami Galaxy follows an unnamed third-year student at Kyoto University, using parallel universes as a plot device to explore how his life would have differed had he joined a particular student society (called a "circle" in Japan).',
        tags: ['Dark Fantasy', 'Action', 'Epic', 'Swordplay'],
        color: '#FFB800',
        previewImage: getStreamingImage(4, 'TatamiGalaxy.jpeg'),
        trailerYoutubeUrl: 'https://www.youtube.com/watch?v=NpEaa2P7qZI',
        trailerFallbackVideoUrl:
          'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
      },
      {
        id: 'solaris-blade',
        title: 'TO BE HERO X',
        category: 'Movie',
        episodesOrLength: '105 Min',
        director: 'Maya Kurosawa',
        partnerOrCredit: 'With Production I.G Creative Team',
        synopsis: "Set in a world where superpowers are directly generated and shaped by Trust Value (and sometimes Fear Value)—digital scores tracked on people's wrists based on public opinion, belief, and fan culture satire",
        tags: ['Cyberpunk', 'High-Octane', 'Anime Feature', 'Key Animation'],
        color: '#38BDF8',
        previewImage: getStreamingImage(5, 'ToBeHeroX.jpg'),
        trailerYoutubeUrl: 'https://www.youtube.com/watch?v=NpEaa2P7qZI',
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

  // 7. ABOUT DRAFTLINE STUDIO POPUP (Clean Editorial Layout, Grounded Studio English)
  aboutStudio: {
    bannerImage: getAboutImage(),
    title: 'ABOUT DRAFTLINE',
    brushSubtitle: 'Built to Move You',
    story:
      'We are an animation and art studio making original series, game trailers, and comics. We work with publishers, game teams, and creators to take stories from rough sketches to finished animation.',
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
  const N = wheelUrls.length;
  const count = N >= 16 && N <= 24 ? N : 21;

  return Array.from({ length: count }, (_, i) => {
    let imgUrl = '';
    if (N > 0) {
      if (i < N) {
        imgUrl = wheelUrls[i];
      } else {
        imgUrl = wheelUrls[(i - N + Math.floor(N / 2)) % N];
      }
    }
    const filename = imgUrl.split('/').pop()?.split('.')[0] || `Artwork #${i + 1}`;
    const cleanTitle = decodeURIComponent(filename).replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      id: `custom-wheel-${i}`,
      title: cleanTitle || `Artwork #${i + 1}`,
      description: GROUNDED_WHEEL_DESCRIPTIONS[i % GROUNDED_WHEEL_DESCRIPTIONS.length],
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
