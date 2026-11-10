import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function scanPublicFolder(folder) {
  const dirPath = path.resolve(rootDir, 'public', folder);
  if (!fs.existsSync(dirPath)) return [];
  return fs
    .readdirSync(dirPath)
    .filter((f) => /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(f))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((f) => `/${folder}/${encodeURIComponent(f)}`);
}

const wheelImages = scanPublicFolder('wheel');
const panelImages = scanPublicFolder('panels');
const streamingImages = scanPublicFolder('nowstreaming');
const aboutImages = scanPublicFolder('about');

const defaultWheelAccents = [
  '#FF1E38',
  '#FF6B00',
  '#FFB800',
  '#00E5FF',
  '#00F59B',
  '#A855F7',
  '#38BDF8',
];

const GROUNDED_WHEEL_DESCRIPTIONS = [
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

const N = wheelImages.length;
const wheelCount = N >= 16 && N <= 24 ? N : (N > 0 ? N : 21);

const wheelItems = Array.from({ length: wheelCount }, (_, i) => {
  let imgUrl = '';
  if (N > 0) {
    if (i < N) {
      imgUrl = wheelImages[i];
    } else {
      imgUrl = wheelImages[(i - N + Math.floor(N / 2)) % N];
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

const series = [
  {
    id: 'crimson-eclipse',
    title: 'CRIMSON ECLIPSE',
    category: 'TV Series',
    episodesOrLength: '24 Episodes',
    director: 'Kenjiro Sato',
    partnerOrCredit: 'Co-Produced with Studio Trigger',
    synopsis: 'A rogue swordsman tracks down cursed blades across a rain-soaked Tokyo.',
    tags: ['Action', 'Sci-Fi', 'Supernatural', 'Original IP'],
    color: '#FF1E38',
    previewImage: streamingImages[0] || '/nowstreaming/GhostInTheShell.jpg',
    trailerYoutubeUrl: '',
    trailerFallbackVideoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
  },
  {
    id: 'valkyrie-09',
    title: 'VALKYRIE 09',
    category: 'Feature Film',
    episodesOrLength: '118 Min',
    director: 'Asuka Tachibana',
    partnerOrCredit: 'In Collaboration with Square Enix',
    synopsis: 'A young test pilot defends an orbital station during a sudden fleet invasion.',
    tags: ['Sci-Fi', 'Mecha', 'Feature Film', 'Cinematic'],
    color: '#00C8FF',
    previewImage: streamingImages[1] || '/nowstreaming/LeagueOfLegends.jpg',
    trailerYoutubeUrl: '',
    trailerFallbackVideoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
  },
  {
    id: 'ghost-runner',
    title: 'GHOST RUNNER',
    category: 'TV Series',
    episodesOrLength: '12 Episodes',
    director: 'Shinzo Mori',
    partnerOrCredit: 'With A-1 Pictures',
    synopsis: 'Two detectives investigate a string of supernatural disappearances in the city underground.',
    tags: ['Urban Fantasy', 'Supernatural', 'Original Series'],
    color: '#00F59B',
    previewImage: streamingImages[2] || '/nowstreaming/LookBack.png',
    trailerYoutubeUrl: '',
    trailerFallbackVideoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  },
  {
    id: 'void-drifter',
    title: 'VOID DRIFTER',
    category: 'Animated Special',
    episodesOrLength: '6-Part Special',
    director: 'Ryu Tanaka',
    partnerOrCredit: 'Original Draftline Production',
    synopsis: 'A salvage crew discovers a derelict ship carrying a map to a lost star system.',
    tags: ['Space Odyssey', 'Sci-Fi', 'Animation'],
    color: '#A855F7',
    previewImage: streamingImages[3] || '/nowstreaming/StarWarsTheAnimation.jpeg',
    trailerYoutubeUrl: '',
    trailerFallbackVideoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
  },
  {
    id: 'ashen-crown',
    title: 'ASHEN CROWN',
    category: 'TV Series',
    episodesOrLength: '24 Episodes',
    director: 'Kento Hoshino',
    partnerOrCredit: 'Co-Produced with MAPPA Alumni',
    synopsis: 'Rival clans clash over a fallen kingdom in a dark medieval fantasy.',
    tags: ['Dark Fantasy', 'Action', 'Epic', 'Swordplay'],
    color: '#FFB800',
    previewImage: streamingImages[4] || '/nowstreaming/TatamiGalaxy.jpeg',
    trailerYoutubeUrl: '',
    trailerFallbackVideoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
  },
  {
    id: 'solaris-blade',
    title: 'SOLARIS BLADE',
    category: 'Feature Film',
    episodesOrLength: '105 Min',
    director: 'Maya Kurosawa',
    partnerOrCredit: 'With Production I.G Creative Team',
    synopsis: "A tournament fighter uncovers the truth behind the league's top sponsors.",
    tags: ['Cyberpunk', 'High-Octane', 'Anime Feature', 'Key Animation'],
    color: '#38BDF8',
    previewImage: streamingImages[5] || '/nowstreaming/ToBeHeroX.jpg',
    trailerYoutubeUrl: '',
    trailerFallbackVideoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyBlazes.mp4',
  },
];

const siteData = {
  themeColors: {
    primaryAccent: '#E61E32',
    secondaryAccent: '#FFB800',
    backgroundDark: '#050508',
    wallTint: '#8A0814',
  },
  promoBanner: {
    enabled: true,
    creatorText: 'Concept by Yaki Fuyumi',
    ctaText: 'Commission on Contra',
    url: 'https://contra.com',
  },
  brand: {
    studioName: 'DRAFTLINE',
    studioSuffix: 'STUDIO',
    loadingMessage: 'Hang tight while we cook up the scene...',
    characterModelPath: '/models/character.fbx',
    characterScale: 3.8,
  },
  navbar: {
    showreelTitle: 'DRAFTLINE STUDIO SHOWREEL',
    showreelYoutubeUrl: '',
    showreelFallbackVideoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
  },
  heroSection: {
    headline: 'STORIES THAT HIT DIFFERENT',
    brushSubtitle: 'Unforgettable',
    description: 'We turn bold ideas into iconic anime series, trailers, and comics people can’t stop watching.',
    ctaButtonText: 'Watch Showreel',
  },
  bigScreenSection: {
    headline: 'BUILT FOR THE BIG SCREEN',
    brushSubtitle: 'Pure Energy',
    description: 'Every frame, every cut, every character crafted to make your audience feel the impact.',
    cardInstruction: 'Click any card to inspect high-res keyframe',
    wheelItems,
  },
  streamingSection: {
    headline: 'OUR LATEST WORLDS',
    brushSubtitle: 'Now Streaming',
    description: 'Original series and hit collaborations made in our studio. Click any title to open its story pitch and trailer.',
    series,
  },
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
  aboutStudio: {
    bannerImage: aboutImages[0] || '/about/1.jpg',
    title: 'ABOUT DRAFTLINE',
    brushSubtitle: 'Built to Move You',
    story: 'We are an animation and art studio making original series, game trailers, and comics. We work with publishers, game teams, and creators to take stories from rough sketches to finished animation.',
    whatWeBuildTitle: 'WHAT WE BUILD',
    whatWeBuild: [
      {
        title: 'Original Series & Pilots',
        description: 'Full story development, character design, and episode animation for streaming and broadcast.',
      },
      {
        title: 'Game Trailers & Cinematics',
        description: 'High-impact launch trailers, opening movies, and story cutscenes that get players hyped.',
      },
      {
        title: 'Comics & World Art',
        description: 'Serialized manga, webtoons, concept art, and visual worldbuilding.',
      },
    ],
    ctaText: 'Have a project in mind?',
    ctaButtonText: 'Start a Project',
  },
  backgroundWall: {
    panels: panelImages,
  },
};

const outputPath = path.resolve(rootDir, 'public', 'site-data.json');
fs.writeFileSync(outputPath, JSON.stringify(siteData, null, 2), 'utf8');
console.log(`Generated ${outputPath} with ${wheelItems.length} wheel items and ${panelImages.length} panels.`);
