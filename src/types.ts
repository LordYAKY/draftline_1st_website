export type RenderMode = 'MANGA_INK' | 'KEYFRAME_GENGAS' | 'ANIME_BROADCAST';

export interface CharacterPreview {
  name: string;
  kanjiName: string;
  role: string;
  voiceActor: string;
  weapon: string;
  quote: string;
  status: string;
}

export interface SeriesItem {
  id: string;
  title: string;
  japaneseTitle: string;
  year: string;
  format: 'TV SERIES' | 'THEATRICAL FILM' | 'WEBTOON SERIALIZATION' | 'ORIGINAL OVA';
  status: 'ORIGINAL SERIES' | 'IN PRODUCTION' | 'STREAMING WORLDWIDE' | 'ARCHIVE CANON';
  episodes: string;
  synopsis: string;
  director: string;
  artDirector: string;
  musicComposer: string;
  tags: string[];
  accentColor: string;
  cameraFocus: [number, number, number];
  characters: CharacterPreview[];
  trailerDuration: string;
  broadcastNetwork: string;
}

export interface StudioDepartment {
  id: string;
  stepNumber: string;
  title: string;
  japaneseName: string;
  japaneseTitle?: string;
  lead: string;
  description: string;
  deliverables: string[];
  technologies: string[];
  associatedShaderMode: RenderMode;
  codeSnippet: string;
}

export interface FactionLore {
  id: string;
  name: string;
  japaneseName: string;
  faction: string;
  role: string;
  weaponName: string;
  weaponLore: string;
  stats: {
    resonance: number;
    speed: number;
    cursedOutput: number;
    celSync: number;
  };
  voiceActor: string;
  quote: string;
  shrineFocusCoord: [number, number, number];
  cameraAngle: [number, number, number];
}

export interface ClientService {
  id: string;
  code: string;
  title: string;
  japaneseTitle: string;
  description: string;
  turnaround: string;
  tier: string;
  features: string[];
}
