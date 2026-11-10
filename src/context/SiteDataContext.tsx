import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { siteConfig, WheelItemConfig, SeriesConfig } from '../config/siteConfig';

export interface ThemeColors {
  primaryAccent: string;
  secondaryAccent: string;
  backgroundDark: string;
  wallTint: string;
}

export interface PromoBannerConfig {
  enabled: boolean;
  creatorText: string;
  ctaText: string;
  url: string;
}

export interface BrandConfig {
  studioName: string;
  studioSuffix: string;
  loadingMessage: string;
  characterModelPath: string;
  characterScale: number;
}

export interface NavbarConfig {
  showreelTitle: string;
  showreelYoutubeUrl: string;
  showreelFallbackVideoUrl: string;
}

export interface HeroSectionConfig {
  headline: string;
  brushSubtitle: string;
  description: string;
  ctaButtonText: string;
}

export interface BigScreenSectionConfig {
  headline: string;
  brushSubtitle: string;
  description: string;
  cardInstruction?: string;
  wheelItems: WheelItemConfig[];
}

export interface StreamingSectionConfig {
  headline: string;
  brushSubtitle: string;
  description: string;
  series: SeriesConfig[];
}

export interface ContactSectionConfig {
  headline: string;
  brushSubtitle: string;
  description: string;
  modalTitle: string;
  modalSubtitle: string;
  projectCategories: string[];
}

export interface AboutStudioConfig {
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
}

export interface BackgroundWallConfig {
  panels: string[];
}

export interface SiteData {
  themeColors: ThemeColors;
  promoBanner: PromoBannerConfig;
  brand: BrandConfig;
  navbar: NavbarConfig;
  heroSection: HeroSectionConfig;
  bigScreenSection: BigScreenSectionConfig;
  streamingSection: StreamingSectionConfig;
  contactSection: ContactSectionConfig;
  aboutStudio: AboutStudioConfig;
  backgroundWall: BackgroundWallConfig;
}

const DEFAULT_SITE_DATA: SiteData = {
  themeColors: {
    primaryAccent: '#E61E32',
    secondaryAccent: '#FFB800',
    backgroundDark: '#050508',
    wallTint: '#8A0814',
  },
  promoBanner: {
    enabled: siteConfig.promoBanner?.enabled ?? true,
    creatorText: siteConfig.promoBanner?.creatorText ?? 'Concept by Yaki Fuyumi',
    ctaText: siteConfig.promoBanner?.ctaText ?? 'Commission on Contra',
    url: siteConfig.promoBanner?.url ?? 'https://contra.com',
  },
  brand: {
    ...siteConfig.brand,
  },
  navbar: {
    ...siteConfig.navbar,
  },
  heroSection: {
    ...siteConfig.heroSection,
  },
  bigScreenSection: {
    ...siteConfig.bigScreenSection,
  },
  streamingSection: {
    ...siteConfig.streamingSection,
  },
  contactSection: {
    ...siteConfig.contactSection,
  },
  aboutStudio: {
    ...siteConfig.aboutStudio,
  },
  backgroundWall: {
    panels: siteConfig.backgroundWall.fallbackPanels,
  },
};

interface SiteDataContextType {
  data: SiteData;
  themeColors: ThemeColors;
  isSetupOpen: boolean;
  closeSetup: () => void;
  openSetup: () => void;
  updateData: (updater: (prev: SiteData) => SiteData) => void;
  saveToDisk: () => Promise<{ success: boolean; message: string }>;
  downloadDataJson: () => void;
  resetToDefaults: () => void;
  hasUnsavedChanges: boolean;
}

const SiteDataContext = createContext<SiteDataContextType | null>(null);

const STORAGE_KEY = 'DRAFTLINE_SITE_DATA_PREVIEW';

export const SiteDataProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [data, setData] = useState<SiteData>(() => {
    // Check localStorage for saved local overrides
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          return { ...DEFAULT_SITE_DATA, ...parsed };
        }
      } catch (e) {
        console.warn('Could not read cached site data', e);
      }
    }
    return DEFAULT_SITE_DATA;
  });

  const [isSetupOpen, setIsSetupOpen] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Check URL hash for #setup or #admin
  useEffect(() => {
    const checkHash = () => {
      const hash = window.location.hash.toLowerCase();
      setIsSetupOpen(hash === '#setup' || hash === '#admin');
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, []);

  // Fetch /site-data.json on startup (with cache: 'no-store' in dev/setup mode)
  useEffect(() => {
    const loadSiteData = async () => {
      try {
        const res = await fetch('/site-data.json?t=' + Date.now(), {
          cache: 'no-store',
        });
        if (res.ok) {
          const json = await res.json();
          // If no local uncommitted changes in localStorage, take the file from disk
          const localOverride = localStorage.getItem(STORAGE_KEY);
          if (!localOverride) {
            setData((prev) => ({
              ...prev,
              ...json,
              themeColors: {
                ...prev.themeColors,
                ...(json.themeColors || {}),
              },
            }));
          }
        }
      } catch (err) {
        console.info('Using compiled default site data configuration.');
      }
    };
    loadSiteData();
  }, []);

  // Apply CSS custom properties onto documentElement
  useEffect(() => {
    const root = document.documentElement;
    const colors = data.themeColors;
    if (!colors) return;

    root.style.setProperty('--accent-primary', colors.primaryAccent);
    root.style.setProperty('--accent-secondary', colors.secondaryAccent);
    root.style.setProperty('--bg-dark', colors.backgroundDark);
    root.style.setProperty('--wall-tint', colors.wallTint);
  }, [data.themeColors]);

  const updateData = useCallback((updater: (prev: SiteData) => SiteData) => {
    setData((prev) => {
      const next = updater(prev);
      setHasUnsavedChanges(true);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  }, []);

  const openSetup = useCallback(() => {
    window.location.hash = '#setup';
  }, []);

  const closeSetup = useCallback(() => {
    if (window.location.hash === '#setup' || window.location.hash === '#admin') {
      window.history.pushState(null, '', window.location.pathname + window.location.search);
      setIsSetupOpen(false);
    }
  }, []);

  const saveToDisk = useCallback(async (): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch('/api/save-site-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (res.ok) {
        const json = await res.json();
        setHasUnsavedChanges(false);
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch (e) {}
        return { success: true, message: json.message || 'Saved directly to public/site-data.json!' };
      } else {
        // Fallback for static servers (e.g. Netlify/Vercel)
        downloadDataJson();
        return {
          success: true,
          message: 'Saved to local browser storage & downloaded site-data.json for your host!',
        };
      }
    } catch (err) {
      downloadDataJson();
      return {
        success: true,
        message: 'Saved to local browser storage & downloaded site-data.json for your host!',
      };
    }
  }, [data]);

  const downloadDataJson = useCallback(() => {
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'site-data.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [data]);

  const resetToDefaults = useCallback(() => {
    setData(DEFAULT_SITE_DATA);
    setHasUnsavedChanges(false);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
  }, []);

  return (
    <SiteDataContext.Provider
      value={{
        data,
        themeColors: data.themeColors,
        isSetupOpen,
        closeSetup,
        openSetup,
        updateData,
        saveToDisk,
        downloadDataJson,
        resetToDefaults,
        hasUnsavedChanges,
      }}
    >
      {children}
    </SiteDataContext.Provider>
  );
};

export function useSiteData(): SiteDataContextType {
  const ctx = useContext(SiteDataContext);
  if (!ctx) {
    throw new Error('useSiteData must be used within a SiteDataProvider');
  }
  return ctx;
}
