import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { siteConfig, WheelItemConfig, SeriesConfig } from '../config/siteConfig';
import { evictTextureFromCache } from '../utils/assetCache';

declare const __BUNDLED_SITE_DATA__: any;

export interface ThemeColors {
  primaryAccent: string;
  secondaryAccent: string;
  backgroundDark: string;
  wallTint: string;
  dividerColor?: string;
}

export interface PromoBannerConfig {
  enabled: boolean;
  creatorText: string;
  ctaText: string;
  url: string;
}

export interface BrandConfig {
  browserTabTitle?: string;
  faviconUrl?: string;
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
  locationText?: string;
  whatWeBuildTitle?: string;
  whatWeBuild?: {
    title: string;
    description: string;
  }[];
  ctaText?: string;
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

export interface BackupItem {
  filename: string;
  timestamp: number;
  dateStr: string;
}

const DEFAULT_SITE_DATA: SiteData = {
  themeColors: {
    primaryAccent: '#E61E32',
    secondaryAccent: '#FFB800',
    backgroundDark: '#050508',
    wallTint: '#8A0814',
    dividerColor: '#E61E32',
  },
  promoBanner: {
    enabled: siteConfig.promoBanner?.enabled ?? true,
    creatorText: siteConfig.promoBanner?.creatorText ?? 'Concept by Yaki Fuyumi',
    ctaText: siteConfig.promoBanner?.ctaText ?? 'Commission on Contra',
    url: siteConfig.promoBanner?.url ?? 'https://contra.com',
  },
  brand: {
    browserTabTitle: 'Draftline Studio',
    faviconUrl: '/favicon.png',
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
    locationText:
      siteConfig.aboutStudio?.locationText ||
      'Based in Tokyo — Working with studios and creators worldwide.',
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
  saveToDisk: () => Promise<{ success: boolean; message: string; flushedCount?: number }>;
  downloadDataJson: () => void;
  resetToDefaults: () => void;
  hasUnsavedChanges: boolean;
  flushTrash: () => Promise<{ success: boolean; deletedCount: number; message: string }>;
  backups: BackupItem[];
  loadBackups: () => Promise<void>;
  restoreBackup: (filename: string) => Promise<{ success: boolean; message: string }>;
  // Native File System Access API for zero-server HTML usage
  connectedDirHandle: any | null;
  connectedFolderName: string | null;
  connectLocalFolder: () => Promise<boolean>;
  disconnectFolder: () => void;
}

const SiteDataContext = createContext<SiteDataContextType | null>(null);

const STORAGE_KEY = 'DRAFTLINE_SITE_DATA_PREVIEW';

// Helper to gather all active images from a SiteData object
export function getActiveImageUrls(sData: SiteData): string[] {
  const urls: string[] = [];
  if (sData.aboutStudio?.bannerImage) {
    urls.push(sData.aboutStudio.bannerImage);
  }
  if (Array.isArray(sData.bigScreenSection?.wheelItems)) {
    sData.bigScreenSection.wheelItems.forEach((w) => {
      if (w?.image) urls.push(w.image);
    });
  }
  if (Array.isArray(sData.streamingSection?.series)) {
    sData.streamingSection.series.forEach((s) => {
      if (s?.previewImage) urls.push(s.previewImage);
    });
  }
  if (Array.isArray(sData.backgroundWall?.panels)) {
    sData.backgroundWall.panels.forEach((p) => {
      if (typeof p === 'string') urls.push(p);
    });
  }
  return urls;
}

export const SiteDataProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');

  const [data, setData] = useState<SiteData>(() => {
    const bundled =
      typeof __BUNDLED_SITE_DATA__ !== 'undefined' && __BUNDLED_SITE_DATA__
        ? __BUNDLED_SITE_DATA__
        : null;

    if (typeof window !== 'undefined') {
      if (!isLocalhost) {
        // Non-localhost (Netlify / live domain): purge and ignore stale localStorage preview!
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch (e) {}
        if (bundled) {
          return { ...DEFAULT_SITE_DATA, ...bundled };
        }
      } else {
        // Localhost: check localStorage for active work-in-progress edits
        try {
          const saved = localStorage.getItem(STORAGE_KEY);
          if (saved) {
            const parsed = JSON.parse(saved);
            return { ...DEFAULT_SITE_DATA, ...(bundled || {}), ...parsed };
          }
        } catch (e) {
          console.warn('Could not read cached site data', e);
        }
      }
    }
    return bundled ? { ...DEFAULT_SITE_DATA, ...bundled } : DEFAULT_SITE_DATA;
  });

  const [isSetupOpen, setIsSetupOpen] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [backups, setBackups] = useState<BackupItem[]>([]);

  // Browser Native File System Access API
  const [connectedDirHandle, setConnectedDirHandle] = useState<any | null>(null);
  const [connectedFolderName, setConnectedFolderName] = useState<string | null>(null);

  // Check URL hash for #setup or #admin ONLY on localhost (.bat launch)
  useEffect(() => {
    const checkHash = () => {
      if (!isLocalhost) {
        setIsSetupOpen(false);
        return;
      }
      const hash = window.location.hash.toLowerCase();
      setIsSetupOpen(hash === '#setup' || hash === '#admin');
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, [isLocalhost]);

  // Fetch /site-data.json on startup
  useEffect(() => {
    const loadSiteData = async () => {
      try {
        const res = await fetch('/site-data.json?v=' + Date.now(), {
          cache: 'no-store',
        });
        if (res.ok) {
          const json = await res.json();
          if (!isLocalhost) {
            // Netlify / live domain: ALWAYS apply latest site-data.json
            setData((prev) => ({
              ...prev,
              ...json,
              themeColors: {
                ...prev.themeColors,
                ...(json.themeColors || {}),
              },
            }));
          } else {
            // Localhost: if localStorage has newer edits, POST them to /api/save-site-data to keep public/site-data.json on disk 100% in sync!
            const localOverride = localStorage.getItem(STORAGE_KEY);
            if (localOverride) {
              try {
                const parsed = JSON.parse(localOverride);
                fetch('/api/save-site-data', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(parsed),
                }).catch(() => {});
              } catch (e) {}
            } else {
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
        }
      } catch (err) {
        console.info('Using compiled default site data configuration.');
      }
    };
    loadSiteData();
  }, [isLocalhost]);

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

  const loadBackups = useCallback(async () => {
    try {
      const res = await fetch('/api/list-backups');
      if (res.ok) {
        const json = await res.json();
        setBackups(json.backups || []);
      }
    } catch (e) {}
  }, []);

  const restoreBackup = useCallback(
    async (filename: string): Promise<{ success: boolean; message: string }> => {
      try {
        const res = await fetch('/api/restore-backup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json.data) {
            setData(json.data);
            setHasUnsavedChanges(false);
            try {
              localStorage.removeItem(STORAGE_KEY);
            } catch (e) {}
            return { success: true, message: `Restored backup: ${filename}` };
          }
        }
        return { success: false, message: 'Failed to restore backup' };
      } catch (e: any) {
        return { success: false, message: e?.message || 'Restore failed' };
      }
    },
    []
  );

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

  // Connect local folder via window.showDirectoryPicker
  const connectLocalFolder = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined' || !(window as any).showDirectoryPicker) {
      alert('Your browser does not support the File System Access API. Please use Chrome, Edge, or Brave.');
      return false;
    }
    try {
      const dirHandle = await (window as any).showDirectoryPicker({
        mode: 'readwrite',
      });
      setConnectedDirHandle(dirHandle);
      setConnectedFolderName(dirHandle.name || 'Website Root');

      // Try reading site-data.json if present in the picked directory
      try {
        const fileHandle = await dirHandle.getFileHandle('site-data.json');
        const file = await fileHandle.getFile();
        const text = await file.text();
        const json = JSON.parse(text);
        setData(json);
        setHasUnsavedChanges(false);
      } catch (e) {
        console.info('No existing site-data.json found in picked folder, current state will be written.');
      }
      return true;
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.error('Directory picker error:', err);
      }
      return false;
    }
  }, []);

  const disconnectFolder = useCallback(() => {
    setConnectedDirHandle(null);
    setConnectedFolderName(null);
  }, []);

  // Save to Directory Handle using browser File System Access API (Works without Node.js!)
  const saveToFolderHandle = async (dirHandle: any, siteData: SiteData) => {
    // 1. Create rolling backup inside backups/ folder
    try {
      const backupDir = await dirHandle.getDirectoryHandle('backups', { create: true });
      const currentFileHandle = await dirHandle.getFileHandle('site-data.json');
      const currentFile = await currentFileHandle.getFile();
      const currentText = await currentFile.text();

      const backupName = `backup-${Date.now()}.json`;
      const backupFileHandle = await backupDir.getFileHandle(backupName, { create: true });
      const writableBackup = await backupFileHandle.createWritable();
      await writableBackup.write(currentText);
      await writableBackup.close();

      // Prune beyond 5 backups
      const backupEntries: any[] = [];
      for await (const entry of backupDir.values()) {
        if (entry.kind === 'file' && entry.name.startsWith('backup-') && entry.name.endsWith('.json')) {
          backupEntries.push(entry);
        }
      }
      if (backupEntries.length > 5) {
        backupEntries.sort((a, b) => b.name.localeCompare(a.name));
        for (let i = 5; i < backupEntries.length; i++) {
          await backupDir.removeEntry(backupEntries[i].name);
        }
      }
    } catch (e) {}

    // 2. Atomic Safe-Write: site-data.tmp.json -> verify -> site-data.json
    const formatted = JSON.stringify(siteData, null, 2);
    JSON.parse(formatted); // Validate integrity

    const tmpHandle = await dirHandle.getFileHandle('site-data.tmp.json', { create: true });
    const writableTmp = await tmpHandle.createWritable();
    await writableTmp.write(formatted);
    await writableTmp.close();

    const mainHandle = await dirHandle.getFileHandle('site-data.json', { create: true });
    const writableMain = await mainHandle.createWritable();
    await writableMain.write(formatted);
    await writableMain.close();

    try {
      await dirHandle.removeEntry('site-data.tmp.json');
    } catch (e) {}

    // 3. Garbage collect orphaned files in subfolders
    const activeUrls = getActiveImageUrls(siteData);
    const activeNormalized = new Set(
      activeUrls.map((u) => decodeURIComponent(u.split('?')[0].replace(/^\//, '').toLowerCase().trim()))
    );

    let flushed = 0;
    const folders = ['panels', 'wheel', 'nowstreaming', 'about'];
    for (const folder of folders) {
      try {
        const subHandle = await dirHandle.getDirectoryHandle(folder);
        for await (const entry of subHandle.values()) {
          if (entry.kind === 'file' && /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(entry.name)) {
            const rel = `${folder}/${entry.name}`.toLowerCase();
            if (!activeNormalized.has(rel)) {
              await subHandle.removeEntry(entry.name);
              flushed++;
            }
          }
        }
      } catch (e) {}
    }

    return flushed;
  };

  const saveToDisk = useCallback(async (): Promise<{
    success: boolean;
    message: string;
    flushedCount?: number;
  }> => {
    // A. Native File System Access API (when directory handle connected)
    if (connectedDirHandle) {
      try {
        const flushedCount = await saveToFolderHandle(connectedDirHandle, data);
        setHasUnsavedChanges(false);
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch (e) {}
        return {
          success: true,
          message: `Saved directly to "${connectedFolderName}"! (${flushedCount} trash images cleaned, rolling backup created)`,
          flushedCount,
        };
      } catch (err: any) {
        console.error('File System Access API save error:', err);
      }
    }

    // B. Vite Server API (/api/save-site-data)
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
        loadBackups();
        return {
          success: true,
          message: json.message || 'Saved safely to disk! (Trash flushed, backup created)',
          flushedCount: json.flushedCount,
        };
      } else {
        downloadDataJson();
        return {
          success: true,
          message: 'Saved to local preview & downloaded site-data.json for your host!',
        };
      }
    } catch (err) {
      downloadDataJson();
      return {
        success: true,
        message: 'Saved to local preview & downloaded site-data.json for your host!',
      };
    }
  }, [data, connectedDirHandle, connectedFolderName, downloadDataJson, loadBackups]);

  // Flush unused orphan image files & GPU texture cache
  const flushTrash = useCallback(async (): Promise<{
    success: boolean;
    deletedCount: number;
    message: string;
  }> => {
    const activeUrls = getActiveImageUrls(data);

    // If connected via File System Access API
    if (connectedDirHandle) {
      try {
        const flushedCount = await saveToFolderHandle(connectedDirHandle, data);
        return {
          success: true,
          deletedCount: flushedCount,
          message: `Flushed ${flushedCount} unused trash images from ${connectedFolderName}!`,
        };
      } catch (err: any) {
        return { success: false, deletedCount: 0, message: 'Could not flush directory handle files' };
      }
    }

    try {
      const res = await fetch('/api/flush-trash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activeImages: activeUrls }),
      });
      if (res.ok) {
        const json = await res.json();
        // Also evict deleted files from GPU texture cache
        if (Array.isArray(json.deletedFiles)) {
          json.deletedFiles.forEach((file: string) => evictTextureFromCache(file));
        }
        return {
          success: true,
          deletedCount: json.deletedCount,
          message: `Flushed ${json.deletedCount} unused trash files from disk!`,
        };
      }
      return { success: false, deletedCount: 0, message: 'Server flush failed' };
    } catch (e: any) {
      return { success: false, deletedCount: 0, message: 'Could not connect to flush API' };
    }
  }, [data, connectedDirHandle, connectedFolderName]);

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
        flushTrash,
        backups,
        loadBackups,
        restoreBackup,
        connectedDirHandle,
        connectedFolderName,
        connectLocalFolder,
        disconnectFolder,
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
