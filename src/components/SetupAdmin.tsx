import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSiteData, ThemeColors, SiteData } from '../context/SiteDataContext';
import { WheelItemConfig, SeriesConfig } from '../config/siteConfig';
import { evictTextureFromCache } from '../utils/assetCache';
import { extractYouTubeId } from './CustomVideoPlayer';

async function uploadImageFile(
  file: File,
  folder: 'panels' | 'wheel' | 'nowstreaming' | 'about' | 'showreel'
): Promise<string> {
  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const res = await fetch('/api/upload-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      folder,
      filename: file.name,
      base64Data,
    }),
  });

  if (!res.ok) {
    throw new Error(`Upload failed (${res.status})`);
  }

  const json = await res.json();
  return `${json.url}?v=${Date.now()}`;
}

export const SetupAdmin: React.FC = () => {
  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');

  const {
    data,
    isSetupOpen,
    closeSetup,
    updateData,
    saveToDisk,
    hasUnsavedChanges,
  } = useSiteData();

  // ALL hooks declared unconditionally before any early return
  const [activeTab, setActiveTab] = useState<'brand' | 'sections' | 'wheel' | 'streaming' | 'panels'>('brand');
  const [saveStatus, setSaveStatus] = useState<{ message: string; isError?: boolean } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [availableImages, setAvailableImages] = useState<{
    panels: string[];
    wheel: string[];
    nowstreaming: string[];
    about: string[];
    showreel: string[];
  }>({
    panels: [],
    wheel: [],
    nowstreaming: [],
    about: [],
    showreel: [],
  });

  const refreshAvailableImages = useCallback(async () => {
    try {
      const res = await fetch('/api/list-images');
      if (res.ok) {
        const json = await res.json();
        setAvailableImages(json);
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    if (!isLocalhost || !isSetupOpen) return;
    refreshAvailableImages();
  }, [isLocalhost, isSetupOpen, refreshAvailableImages]);

  // Pause background WebGL canvases while full-screen SetupAdmin covers the screen
  useEffect(() => {
    if (typeof window === 'undefined') return;
    (window as any).__SETUP_OPEN = isLocalhost && isSetupOpen;
    window.dispatchEvent(new Event('setup-visibility-change'));
    return () => {
      (window as any).__SETUP_OPEN = false;
      window.dispatchEvent(new Event('setup-visibility-change'));
    };
  }, [isLocalhost, isSetupOpen]);

  // Safe early return AFTER all hooks
  if (!isLocalhost || !isSetupOpen) return null;

  const handleSave = async () => {
    setIsSaving(true);
    setSaveStatus(null);
    const res = await saveToDisk();
    setSaveStatus({ message: res.success ? 'Saved' : (res.message || 'Error saving'), isError: !res.success });
    setIsSaving(false);
    refreshAvailableImages();
    setTimeout(() => setSaveStatus(null), 4000);
  };

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-[20000] bg-[#07070B] text-white flex flex-col font-sans select-text overflow-hidden"
    >
      {/* --------------------------------------------------------------------- */}
      {/* TOP HEADER BAR (Clean, Architectural, ZERO AI SLOP)                   */}
      {/* --------------------------------------------------------------------- */}
      <header className="h-16 border-b border-white/10 bg-[#0B0B12]/95 px-6 flex items-center justify-between flex-shrink-0 z-10 backdrop-blur-md">
        <div className="flex items-center gap-5">
          <button
            onClick={closeSetup}
            className="px-3.5 py-1.5 rounded bg-white/5 hover:bg-white/15 border border-white/10 text-white/90 hover:text-white transition-all text-xs font-bold uppercase tracking-wider"
            title="Return to the live site to see your changes"
          >
            ← Back to Live Website
          </button>

          <div className="h-4 w-px bg-white/15" />

          <div className="flex items-center gap-2">
            <span className="font-['Big_Shoulders_Display'] text-2xl font-black tracking-wider text-white">
              {data.brand.studioName || 'DRAFTLINE'}
            </span>
            <span className="text-[11px] font-bold uppercase tracking-widest text-white/45">
              Studio Setup
            </span>
          </div>
        </div>

        {/* Status notification toast */}
        {saveStatus && (
          <div
            className={`px-3 py-1 rounded text-xs font-semibold uppercase tracking-wider animate-fadeIn ${
              saveStatus.isError
                ? 'bg-red-900/60 text-red-200 border border-red-500/40'
                : 'bg-emerald-950/80 text-emerald-200 border border-emerald-500/40'
            }`}
          >
            {saveStatus.message}
          </div>
        )}

        <div className="flex items-center gap-3">
          {hasUnsavedChanges && !saveStatus && (
            <span className="text-[11px] text-[#FFB800] uppercase tracking-wider font-bold flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FFB800] animate-pulse" />
              Previewing Live
            </span>
          )}

          {/* Save to Project Folder (Zero icons) */}
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="px-5 py-1.5 rounded bg-[#E61E32] hover:bg-[#ff2b41] text-white text-xs font-black uppercase tracking-wider transition-all shadow-[0_0_15px_rgba(230,30,50,0.4)] disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </header>

      {/* --------------------------------------------------------------------- */}
      {/* BODY WITH NAVIGATION TABS & CONTENT                                   */}
      {/* --------------------------------------------------------------------- */}
      <div className="flex-1 flex overflow-hidden">
        {/* SIDEBAR TABS (Unnumbered, Zero Icons) */}
        <aside className="w-60 border-r border-white/10 bg-[#09090F] flex flex-col p-4 gap-1 flex-shrink-0">
          <button
            onClick={() => setActiveTab('brand')}
            className={`px-3.5 py-3 rounded text-xs font-bold uppercase tracking-wider text-left transition-all ${
              activeTab === 'brand'
                ? 'bg-[#E61E32]/15 text-[#E61E32] border border-[#E61E32]/30'
                : 'text-white/60 hover:bg-white/5 hover:text-white'
            }`}
          >
            Colors & Brand
          </button>

          <button
            onClick={() => setActiveTab('sections')}
            className={`px-3.5 py-3 rounded text-xs font-bold uppercase tracking-wider text-left transition-all ${
              activeTab === 'sections'
                ? 'bg-[#E61E32]/15 text-[#E61E32] border border-[#E61E32]/30'
                : 'text-white/60 hover:bg-white/5 hover:text-white'
            }`}
          >
            Page Text
          </button>

          <button
            onClick={() => setActiveTab('wheel')}
            className={`px-3.5 py-3 rounded text-xs font-bold uppercase tracking-wider text-left transition-all ${
              activeTab === 'wheel'
                ? 'bg-[#E61E32]/15 text-[#E61E32] border border-[#E61E32]/30'
                : 'text-white/60 hover:bg-white/5 hover:text-white'
            }`}
          >
            Wheel Pictures
          </button>

          <button
            onClick={() => setActiveTab('streaming')}
            className={`px-3.5 py-3 rounded text-xs font-bold uppercase tracking-wider text-left transition-all ${
              activeTab === 'streaming'
                ? 'bg-[#E61E32]/15 text-[#E61E32] border border-[#E61E32]/30'
                : 'text-white/60 hover:bg-white/5 hover:text-white'
            }`}
          >
            Streaming Works
          </button>

          <button
            onClick={() => setActiveTab('panels')}
            className={`px-3.5 py-3 rounded text-xs font-bold uppercase tracking-wider text-left transition-all ${
              activeTab === 'panels'
                ? 'bg-[#E61E32]/15 text-[#E61E32] border border-[#E61E32]/30'
                : 'text-white/60 hover:bg-white/5 hover:text-white'
            }`}
          >
            Background Panels
          </button>

          <div className="mt-auto pt-4 border-t border-white/10">
            <p className="text-[10px] text-white/40 text-center leading-relaxed font-sans">
              Edits preview live in your browser and write directly to disk when you click Save.
            </p>
          </div>
        </aside>

        {/* MAIN PANEL CONTENT */}
        <main className="flex-1 overflow-y-auto p-8 max-w-5xl">
          {activeTab === 'brand' && (
            <TabColorsAndBrand data={data} updateData={updateData} />
          )}

          {activeTab === 'sections' && (
            <TabPageSections
              data={data}
              updateData={updateData}
              availableAboutImages={availableImages.about}
              availableShowreelImages={availableImages.showreel}
            />
          )}

          {activeTab === 'wheel' && (
            <TabWheelSlots
              data={data}
              updateData={updateData}
              availableWheelImages={availableImages.wheel}
            />
          )}

          {activeTab === 'streaming' && (
            <TabStreamingSeries
              data={data}
              updateData={updateData}
              availableStreamingImages={availableImages.nowstreaming}
            />
          )}

          {activeTab === 'panels' && (
            <TabMangaPanels
              data={data}
              updateData={updateData}
              availablePanelImages={availableImages.panels}
            />
          )}
        </main>
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// TAB 1 — COLORS & BRAND
// -----------------------------------------------------------------------------
const TabColorsAndBrand: React.FC<{
  data: SiteData;
  updateData: (updater: (prev: SiteData) => SiteData) => void;
}> = ({ data, updateData }) => {
  const colors = data.themeColors;
  const faviconInputRef = useRef<HTMLInputElement>(null);
  const colorRafRef = useRef<number>(0);

  const setColor = useCallback(
    (key: keyof ThemeColors, value: string) => {
      if (colorRafRef.current) cancelAnimationFrame(colorRafRef.current);
      colorRafRef.current = requestAnimationFrame(() => {
        updateData((prev) => ({
          ...prev,
          themeColors: {
            ...prev.themeColors,
            [key]: value,
          },
        }));
      });
    },
    [updateData]
  );

  const handleFaviconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const oldUrl = data.brand?.faviconUrl;
    if (oldUrl) evictTextureFromCache(oldUrl);

    const url = await uploadImageFile(file, 'about');
    updateData((prev) => ({
      ...prev,
      brand: { ...prev.brand, faviconUrl: url },
    }));
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      <div>
        <h2 className="text-2xl font-bold font-['Big_Shoulders_Display'] uppercase tracking-wider text-white">
          Color Theme & Brand Identity
        </h2>
        <p className="text-xs text-white/60 mt-1 font-sans">
          Pick your brand colors. Changes immediately re-color the site and 3D shaders.
        </p>
      </div>

      {/* QUICK GUIDE HINT BOX */}
      <div className="bg-white/[0.03] border border-white/10 rounded-xl p-5 mb-6 text-xs text-white/75 leading-relaxed">
        Change your website's main colors, studio name, and browser tab title here. Primary Accent controls buttons and the section beam. Secondary Accent controls the brush subtitles. Manga Wall Tint controls the color filter over the moving background wall.
      </div>

      {/* INDIVIDUAL COLOR PICKERS (No duplicate floating #hex labels) */}
      <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-5">
        <label className="block text-xs font-bold uppercase tracking-wider text-white/80 mb-4">
          Custom Theme Colors
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label className="text-xs text-white/70 font-semibold uppercase tracking-wider">
              Primary Accent (Lasers, Buttons, Rim Light)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={colors.primaryAccent}
                onChange={(e) => setColor('primaryAccent', e.target.value)}
                className="w-10 h-10 rounded border border-white/20 bg-transparent cursor-pointer p-0.5"
              />
              <input
                type="text"
                value={colors.primaryAccent}
                onChange={(e) => setColor('primaryAccent', e.target.value)}
                className="flex-1 bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#E61E32]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-white/70 font-semibold uppercase tracking-wider">
              Secondary Accent (Brush Highlights & Hover)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={colors.secondaryAccent}
                onChange={(e) => setColor('secondaryAccent', e.target.value)}
                className="w-10 h-10 rounded border border-white/20 bg-transparent cursor-pointer p-0.5"
              />
              <input
                type="text"
                value={colors.secondaryAccent}
                onChange={(e) => setColor('secondaryAccent', e.target.value)}
                className="flex-1 bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#E61E32]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-white/70 font-semibold uppercase tracking-wider">
              Website Background (Dark Obsidian)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={colors.backgroundDark}
                onChange={(e) => setColor('backgroundDark', e.target.value)}
                className="w-10 h-10 rounded border border-white/20 bg-transparent cursor-pointer p-0.5"
              />
              <input
                type="text"
                value={colors.backgroundDark}
                onChange={(e) => setColor('backgroundDark', e.target.value)}
                className="flex-1 bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#E61E32]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-white/70 font-semibold uppercase tracking-wider">
              Manga Wall Atmosphere Tint
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={colors.wallTint}
                onChange={(e) => setColor('wallTint', e.target.value)}
                className="w-10 h-10 rounded border border-white/20 bg-transparent cursor-pointer p-0.5"
              />
              <input
                type="text"
                value={colors.wallTint}
                onChange={(e) => setColor('wallTint', e.target.value)}
                className="flex-1 bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#E61E32]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-white/70 font-semibold uppercase tracking-wider">
              Section Divider Beam Color
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={colors.dividerColor || colors.primaryAccent || '#E61E32'}
                onChange={(e) => setColor('dividerColor', e.target.value)}
                className="w-10 h-10 rounded border border-white/20 bg-transparent cursor-pointer p-0.5"
              />
              <input
                type="text"
                value={colors.dividerColor || colors.primaryAccent || '#E61E32'}
                onChange={(e) => setColor('dividerColor', e.target.value)}
                className="flex-1 bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#E61E32]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* STUDIO NAME & PRELOADER */}
      <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-5 space-y-4">
        <label className="block text-xs font-bold uppercase tracking-wider text-white/80">
          Studio Brand & Preloader Text
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">
              Browser Tab Title
            </label>
            <input
              type="text"
              value={data.brand?.browserTabTitle || ''}
              placeholder="Draftline Studio"
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  brand: { ...prev.brand, browserTabTitle: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">
              Browser Tab Icon (Favicon)
            </label>
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded border border-white/20 bg-black/40 flex items-center justify-center p-1 flex-shrink-0">
                <img
                  src={data.brand?.faviconUrl || '/favicon.png'}
                  alt="Favicon"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = '/favicon.png';
                  }}
                />
              </div>
              <input
                type="file"
                accept="image/*"
                ref={faviconInputRef}
                className="hidden"
                onChange={handleFaviconUpload}
              />
              <button
                type="button"
                onClick={() => faviconInputRef.current?.click()}
                className="px-3 py-2 rounded bg-white/10 hover:bg-white/20 text-[11px] font-bold uppercase tracking-wider text-white transition-colors whitespace-nowrap"
              >
                Upload Icon
              </button>
              <input
                type="text"
                value={data.brand?.faviconUrl || ''}
                placeholder="/favicon.png"
                onChange={(e) =>
                  updateData((prev) => ({
                    ...prev,
                    brand: { ...prev.brand, faviconUrl: e.target.value },
                  }))
                }
                className="flex-1 bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32] font-mono text-[11px]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">
              Studio Main Name
            </label>
            <input
              type="text"
              value={data.brand.studioName}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  brand: { ...prev.brand, studioName: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">
              Studio Suffix
            </label>
            <input
              type="text"
              value={data.brand.studioSuffix}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  brand: { ...prev.brand, studioSuffix: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">
              Preloader Loading Message
            </label>
            <input
              type="text"
              value={data.brand.loadingMessage}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  brand: { ...prev.brand, loadingMessage: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>
        </div>
      </div>

      {/* TOP NAVBAR COMMISSION BAR */}
      <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold uppercase tracking-wider text-white/80">
            Top Navbar Commission / Concept Credit
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-xs text-white/70">
            <span className="uppercase font-semibold">Enabled</span>
            <input
              type="checkbox"
              checked={data.promoBanner.enabled}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  promoBanner: { ...prev.promoBanner, enabled: e.target.checked },
                }))
              }
              className="rounded bg-white/10 border-white/20 text-[#E61E32] focus:ring-0 w-4 h-4 cursor-pointer"
            />
          </label>
        </div>

        {data.promoBanner.enabled && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div>
              <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">
                Creator / Concept Text
              </label>
              <input
                type="text"
                value={data.promoBanner.creatorText}
                onChange={(e) =>
                  updateData((prev) => ({
                    ...prev,
                    promoBanner: { ...prev.promoBanner, creatorText: e.target.value },
                  }))
                }
                className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">
                Call to Action Text
              </label>
              <input
                type="text"
                value={data.promoBanner.ctaText}
                onChange={(e) =>
                  updateData((prev) => ({
                    ...prev,
                    promoBanner: { ...prev.promoBanner, ctaText: e.target.value },
                  }))
                }
                className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">
                Destination URL
              </label>
              <input
                type="text"
                value={data.promoBanner.url}
                onChange={(e) =>
                  updateData((prev) => ({
                    ...prev,
                    promoBanner: { ...prev.promoBanner, url: e.target.value },
                  }))
                }
                className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// TAB 2 — PAGE SECTIONS & TEXT
// -----------------------------------------------------------------------------
const TabPageSections: React.FC<{
  data: SiteData;
  updateData: (updater: (prev: SiteData) => SiteData) => void;
  availableAboutImages: string[];
  availableShowreelImages?: string[];
}> = ({ data, updateData, availableAboutImages, availableShowreelImages = [] }) => {
  const [newCategory, setNewCategory] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const showreelFileInputRef = useRef<HTMLInputElement>(null);

  const handleShowreelThumbnailUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const oldUrl = data.heroSection?.showreelThumbnail;
    if (oldUrl) evictTextureFromCache(oldUrl);

    const url = await uploadImageFile(file, 'showreel');
    updateData((prev) => ({
      ...prev,
      heroSection: { ...prev.heroSection, showreelThumbnail: url },
    }));
    if (e.target) e.target.value = '';
  };

  const effectiveShowreelThumbnail =
    data.heroSection?.showreelThumbnail ||
    (availableShowreelImages && availableShowreelImages.length > 0 ? availableShowreelImages[0] : '') ||
    (data.navbar.showreelYoutubeUrl
      ? `https://img.youtube.com/vi/${extractYouTubeId(data.navbar.showreelYoutubeUrl) || ''}/hqdefault.jpg`
      : '');

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const oldUrl = data.aboutStudio.bannerImage;
    if (oldUrl) evictTextureFromCache(oldUrl);

    const url = await uploadImageFile(file, 'about');
    updateData((prev) => ({
      ...prev,
      aboutStudio: { ...prev.aboutStudio, bannerImage: url },
    }));
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      <div>
        <h2 className="text-2xl font-bold font-['Big_Shoulders_Display'] uppercase tracking-wider text-white">
          Page Text & Editorial Copy
        </h2>
        <p className="text-xs text-white/60 mt-1 font-sans">
          Customize headlines, descriptions, button labels, and contact fields.
        </p>
      </div>

      {/* QUICK GUIDE HINT BOX */}
      <div className="bg-white/[0.03] border border-white/10 rounded-xl p-5 mb-6 text-xs text-white/75 leading-relaxed">
        Edit the main headlines and short descriptions for each section of your page, your About popup story and location line, and the project types listed in your Contact form.
      </div>

      {/* SECTION 1: HERO */}
      <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-5 space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#E61E32] border-b border-white/10 pb-2">
          Hero Opening
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">Headline</label>
            <input
              type="text"
              value={data.heroSection.headline}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  heroSection: { ...prev.heroSection, headline: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">Button Text</label>
            <input
              type="text"
              value={data.heroSection.ctaButtonText}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  heroSection: { ...prev.heroSection, ctaButtonText: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">Hero Description</label>
            <textarea
              rows={2}
              value={data.heroSection.description}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  heroSection: { ...prev.heroSection, description: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">
              Showreel YouTube URL (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. https://www.youtube.com/watch?v=..."
              value={data.navbar.showreelYoutubeUrl}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  navbar: { ...prev.navbar, showreelYoutubeUrl: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />

            <div className="mt-3">
              <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">
                Direct MP4 Video Fallback
              </label>
              <input
                type="text"
                value={data.navbar.showreelFallbackVideoUrl}
                onChange={(e) =>
                  updateData((prev) => ({
                    ...prev,
                    navbar: { ...prev.navbar, showreelFallbackVideoUrl: e.target.value },
                  }))
                }
                className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
              />
            </div>
          </div>

          {/* Showreel Video Thumbnail Preview + Upload Box */}
          <div className="bg-[#101018] border border-white/10 rounded-lg p-3 flex flex-col justify-between">
            <div>
              <label className="block text-[11px] text-white/60 mb-1.5 uppercase font-semibold">
                Showreel Video Thumbnail
              </label>
              <div className="flex gap-3 items-center">
                <div className="w-24 h-16 rounded bg-black/60 border border-white/10 overflow-hidden relative shrink-0">
                  {effectiveShowreelThumbnail ? (
                    <img
                      src={effectiveShowreelThumbnail}
                      alt="Showreel Thumbnail"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[10px] text-white/40 text-center p-1">
                      No image
                    </div>
                  )}
                </div>
                <div className="flex-1 space-y-1.5">
                  <p className="text-[10px] text-white/50 leading-tight">
                    Saved in <code className="text-white/80">public/showreel/</code>. Shown on cinema video player before play.
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="file"
                      accept="image/*"
                      ref={showreelFileInputRef}
                      className="hidden"
                      onChange={handleShowreelThumbnailUpload}
                    />
                    <button
                      type="button"
                      onClick={() => showreelFileInputRef.current?.click()}
                      className="px-2.5 py-1 rounded bg-[#E61E32] hover:bg-[#ff2b41] text-[10px] font-bold uppercase tracking-wider text-white transition-all shadow-sm cursor-pointer"
                    >
                      Upload Thumbnail
                    </button>
                    {data.heroSection?.showreelThumbnail && (
                      <button
                        type="button"
                        onClick={() => {
                          if (data.heroSection?.showreelThumbnail) {
                            evictTextureFromCache(data.heroSection.showreelThumbnail);
                          }
                          updateData((prev) => ({
                            ...prev,
                            heroSection: { ...prev.heroSection, showreelThumbnail: '' },
                          }));
                        }}
                        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-white/70 hover:text-white transition-colors cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {availableShowreelImages && availableShowreelImages.length > 0 && (
              <div className="mt-2 pt-2 border-t border-white/5">
                <label className="block text-[9px] text-white/40 mb-1 uppercase font-semibold">
                  Select From public/showreel/
                </label>
                <select
                  value={data.heroSection?.showreelThumbnail || ''}
                  onChange={(e) => {
                    updateData((prev) => ({
                      ...prev,
                      heroSection: { ...prev.heroSection, showreelThumbnail: e.target.value },
                    }));
                  }}
                  className="w-full bg-[#0a0a0f] border border-white/10 rounded px-2 py-1 text-[10px] text-white/80"
                >
                  <option value="">Default (Auto from folder or YouTube)</option>
                  {availableShowreelImages.map((img) => (
                    <option key={img} value={img}>
                      {img.split('/').pop()}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 2: BIG SCREEN */}
      <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-5 space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#FFB800] border-b border-white/10 pb-2">
          Big Screen Gallery Header
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">Headline</label>
            <input
              type="text"
              value={data.bigScreenSection.headline}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  bigScreenSection: { ...prev.bigScreenSection, headline: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">Brush Subtitle</label>
            <input
              type="text"
              value={data.bigScreenSection.brushSubtitle}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  bigScreenSection: { ...prev.bigScreenSection, brushSubtitle: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">Description</label>
            <textarea
              rows={2}
              value={data.bigScreenSection.description}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  bigScreenSection: { ...prev.bigScreenSection, description: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>
        </div>
      </div>

      {/* SECTION 4: CONTACT */}
      <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-5 space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#E61E32] border-b border-white/10 pb-2">
          Contact & Inquiries
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">Section Headline</label>
            <input
              type="text"
              value={data.contactSection.headline}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  contactSection: { ...prev.contactSection, headline: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">Brush Subtitle</label>
            <input
              type="text"
              value={data.contactSection.brushSubtitle}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  contactSection: { ...prev.contactSection, brushSubtitle: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">Modal Popup Title</label>
            <input
              type="text"
              value={data.contactSection.modalTitle}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  contactSection: { ...prev.contactSection, modalTitle: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">Modal Popup Subtitle</label>
            <input
              type="text"
              value={data.contactSection.modalSubtitle}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  contactSection: { ...prev.contactSection, modalSubtitle: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div className="sm:col-span-2 space-y-2">
            <label className="block text-[11px] text-white/60 uppercase font-semibold">
              Dropdown Project Categories
            </label>
            <div className="flex flex-wrap gap-2">
              {data.contactSection.projectCategories.map((cat, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-1.5 bg-white/10 px-2.5 py-1 rounded text-xs text-white border border-white/10"
                >
                  <span>{cat}</span>
                  <button
                    onClick={() => {
                      updateData((prev) => ({
                        ...prev,
                        contactSection: {
                          ...prev.contactSection,
                          projectCategories: prev.contactSection.projectCategories.filter((_, i) => i !== idx),
                        },
                      }));
                    }}
                    className="hover:text-red-400 font-bold ml-1"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                placeholder="New project type..."
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newCategory.trim()) {
                    e.preventDefault();
                    updateData((prev) => ({
                      ...prev,
                      contactSection: {
                        ...prev.contactSection,
                        projectCategories: [...prev.contactSection.projectCategories, newCategory.trim()],
                      },
                    }));
                    setNewCategory('');
                  }
                }}
                className="bg-[#101018] border border-white/10 rounded px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#E61E32] flex-1 max-w-xs"
              />
              <button
                onClick={() => {
                  if (!newCategory.trim()) return;
                  updateData((prev) => ({
                    ...prev,
                    contactSection: {
                      ...prev.contactSection,
                      projectCategories: [...prev.contactSection.projectCategories, newCategory.trim()],
                    },
                  }));
                  setNewCategory('');
                }}
                className="px-3.5 py-1.5 bg-white/10 hover:bg-white/20 rounded text-xs font-bold uppercase tracking-wider text-white transition-colors"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ABOUT US MODAL */}
      <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-5 space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#E61E32] border-b border-white/10 pb-2">
          About Us Popup Overview
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2 flex items-center gap-4">
            <div className="w-28 h-20 rounded overflow-hidden border border-white/15 bg-black/40 flex-shrink-0 relative">
              <img
                src={data.aboutStudio.bannerImage}
                alt="Banner"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-[11px] text-white/60 uppercase font-semibold">
                Banner Image
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="file"
                  accept="image/*"
                  ref={fileInputRef}
                  className="hidden"
                  onChange={handleBannerUpload}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-bold uppercase tracking-wider text-white transition-colors"
                >
                  Upload New Banner
                </button>
                {availableAboutImages.length > 0 && (
                  <select
                    value={data.aboutStudio.bannerImage.split('?')[0]}
                    onChange={(e) => {
                      const oldUrl = data.aboutStudio.bannerImage;
                      if (oldUrl) evictTextureFromCache(oldUrl);
                      updateData((prev) => ({
                        ...prev,
                        aboutStudio: { ...prev.aboutStudio, bannerImage: e.target.value + `?v=${Date.now()}` },
                      }));
                    }}
                    className="bg-[#101018] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white"
                  >
                    {availableAboutImages.map((img) => (
                      <option key={img} value={img} className="bg-[#0B0B12]">
                        {img}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">Headline</label>
            <input
              type="text"
              value={data.aboutStudio.title}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  aboutStudio: { ...prev.aboutStudio, title: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">Brush Subtitle</label>
            <input
              type="text"
              value={data.aboutStudio.brushSubtitle}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  aboutStudio: { ...prev.aboutStudio, brushSubtitle: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">Studio Story</label>
            <textarea
              rows={3}
              value={data.aboutStudio.story}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  aboutStudio: { ...prev.aboutStudio, story: e.target.value },
                }))
              }
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] text-white/60 mb-1 uppercase font-semibold">Location Line</label>
            <input
              type="text"
              value={data.aboutStudio.locationText || 'Based in Tokyo — Working with studios and creators worldwide.'}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  aboutStudio: { ...prev.aboutStudio, locationText: e.target.value },
                }))
              }
              placeholder="Based in Tokyo — Working with studios and creators worldwide."
              className="w-full bg-[#101018] border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// TAB 3 — 3D WHEEL PICTURES
// -----------------------------------------------------------------------------
const TabWheelSlots: React.FC<{
  data: SiteData;
  updateData: (updater: (prev: SiteData) => SiteData) => void;
  availableWheelImages: string[];
}> = ({ data, updateData, availableWheelImages }) => {
  const wheelItems = data.bigScreenSection.wheelItems;

  // Auto-sync unreferenced images from public/wheel/ folder into wheelItems
  const syncWithFolder = useCallback(() => {
    if (!availableWheelImages || availableWheelImages.length === 0) return;
    const currentImages = new Set(
      wheelItems.map((item) => decodeURIComponent(item.image.split('?')[0].toLowerCase().trim()))
    );

    const missingImages = availableWheelImages.filter((imgUrl) => {
      const normalized = decodeURIComponent(imgUrl.split('?')[0].toLowerCase().trim());
      return !currentImages.has(normalized);
    });

    if (missingImages.length > 0) {
      const newItems: WheelItemConfig[] = missingImages.map((imgUrl, i) => {
        const nextIdx = wheelItems.length + i + 1;
        const filename = imgUrl.split('/').pop()?.split('.')[0] || `Artwork #${nextIdx}`;
        const cleanTitle = decodeURIComponent(filename).replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
        return {
          id: `slot-${String(nextIdx).padStart(2, '0')}`,
          title: cleanTitle || `Artwork #${nextIdx}`,
          description: 'Keyframe visual development artwork for production pipeline.',
          image: imgUrl,
          accentColor: '#FF1E38',
        };
      });

      updateData((prev) => ({
        ...prev,
        bigScreenSection: {
          ...prev.bigScreenSection,
          wheelItems: [...prev.bigScreenSection.wheelItems, ...newItems],
        },
      }));
    }
  }, [availableWheelImages, wheelItems, updateData]);

  useEffect(() => {
    syncWithFolder();
  }, [availableWheelImages]);

  const moveSlot = (from: number, to: number) => {
    if (to < 0 || to >= wheelItems.length) return;
    const items = [...wheelItems];
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    updateData((prev) => ({
      ...prev,
      bigScreenSection: { ...prev.bigScreenSection, wheelItems: items },
    }));
  };

  const removeSlot = (idx: number) => {
    if (wheelItems.length <= 8) return;
    const removedItem = wheelItems[idx];
    if (removedItem?.image) {
      evictTextureFromCache(removedItem.image);
    }
    const items = wheelItems.filter((_, i) => i !== idx);
    updateData((prev) => ({
      ...prev,
      bigScreenSection: { ...prev.bigScreenSection, wheelItems: items },
    }));
  };

  const addSlotFileInputRef = useRef<HTMLInputElement>(null);

  const handleAddSlotWithUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || wheelItems.length >= 40) return;
    const url = await uploadImageFile(file, 'wheel');
    const nextIdx = wheelItems.length + 1;
    const filename = file.name.split('.')[0] || `Artwork #${nextIdx}`;
    const cleanTitle = decodeURIComponent(filename).replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const newItem: WheelItemConfig = {
      id: `slot-${String(nextIdx).padStart(2, '0')}`,
      title: cleanTitle || `Artwork #${nextIdx}`,
      description: 'Keyframe visual development artwork for production pipeline.',
      image: url,
      accentColor: '#FF1E38',
    };
    updateData((prev) => ({
      ...prev,
      bigScreenSection: {
        ...prev.bigScreenSection,
        wheelItems: [...prev.bigScreenSection.wheelItems, newItem],
      },
    }));
    if (e.target) e.target.value = '';
  };

  const addSlot = () => {
    if (wheelItems.length >= 40) return;
    const nextIdx = wheelItems.length + 1;
    const fallbackImg =
      availableWheelImages.length > 0
        ? availableWheelImages[nextIdx % availableWheelImages.length]
        : '/wheel/1.png';
    const newItem: WheelItemConfig = {
      id: `slot-${String(nextIdx).padStart(2, '0')}`,
      title: `Artwork #${nextIdx}`,
      description: 'Keyframe visual development artwork for production pipeline.',
      image: fallbackImg,
      accentColor: '#FF1E38',
    };
    updateData((prev) => ({
      ...prev,
      bigScreenSection: {
        ...prev.bigScreenSection,
        wheelItems: [...prev.bigScreenSection.wheelItems, newItem],
      },
    }));
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold font-['Big_Shoulders_Display'] uppercase tracking-wider text-white">
            3D Wheel Pictures
          </h2>
          <p className="text-xs text-white/60 mt-1 font-sans">
            Manage every image card on the Section 2 3D Orbit Wheel.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/10 text-white/80">
            Showing {wheelItems.length} of 40 max pictures (Minimum 8 required)
          </span>
          {availableWheelImages.length > 0 && (
            <button
              onClick={syncWithFolder}
              disabled={wheelItems.length >= 40}
              className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 disabled:opacity-30 text-xs font-bold uppercase tracking-wider text-white transition-all"
              title="Ensure all pictures from public/wheel/ are added"
            >
              Sync Folder ({availableWheelImages.length})
            </button>
          )}
          <input
            type="file"
            accept="image/*"
            ref={addSlotFileInputRef}
            className="hidden"
            onChange={handleAddSlotWithUpload}
          />
          <button
            onClick={() => addSlotFileInputRef.current?.click()}
            disabled={wheelItems.length >= 40}
            className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 disabled:opacity-30 text-xs font-bold uppercase tracking-wider text-white transition-all shadow-md"
            title="Upload a picture directly into a new slot"
          >
            Upload New Slot
          </button>
          <button
            onClick={addSlot}
            disabled={wheelItems.length >= 40}
            className="px-3.5 py-1.5 rounded bg-[#E61E32] hover:bg-[#ff2b41] disabled:opacity-30 disabled:hover:bg-[#E61E32] text-xs font-bold uppercase tracking-wider text-white transition-all shadow-md"
          >
            {wheelItems.length >= 40 ? 'Max 40 Reached' : '+ Add Slot'}
          </button>
        </div>
      </div>

      {/* QUICK GUIDE HINT BOX */}
      <div className="bg-white/[0.03] border border-white/10 rounded-xl p-5 mb-6 text-xs text-white/75 leading-relaxed">
        These pictures appear on the rotating 3D Wheel in Section 2. You can upload new pictures, remove slots, or edit the title and short note shown when a visitor clicks a picture. The wheel automatically adjusts to fit however many pictures you have.
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {wheelItems.map((item, idx) => (
          <WheelSlotCard
            key={item.id || idx}
            item={item}
            index={idx}
            total={wheelItems.length}
            onMove={moveSlot}
            onRemove={() => removeSlot(idx)}
            onChange={(updated) => {
              if (item.image !== updated.image && item.image) {
                evictTextureFromCache(item.image);
              }
              const nextItems = [...wheelItems];
              nextItems[idx] = updated;
              updateData((prev) => ({
                ...prev,
                bigScreenSection: { ...prev.bigScreenSection, wheelItems: nextItems },
              }));
            }}
            availableImages={availableWheelImages}
          />
        ))}
      </div>
    </div>
  );
};

const WheelSlotCard: React.FC<{
  item: WheelItemConfig;
  index: number;
  total: number;
  onMove: (from: number, to: number) => void;
  onRemove: () => void;
  onChange: (updated: WheelItemConfig) => void;
  availableImages: string[];
}> = ({ item, index, total, onMove, onRemove, onChange, availableImages }) => {
  const fileRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await uploadImageFile(file, 'wheel');
    onChange({ ...item, image: url });
  };

  return (
    <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-4 flex gap-4 transition-all hover:border-white/20">
      <div className="w-24 flex flex-col gap-2 flex-shrink-0">
        <div className="w-24 h-32 rounded bg-black/60 border border-white/10 overflow-hidden relative">
          <img
            src={item.image}
            alt={item.title}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-white bg-black/70">
            #{index + 1}
          </span>
        </div>

        <input
          type="file"
          accept="image/*"
          ref={fileRef}
          className="hidden"
          onChange={handleImageUpload}
        />
        <button
          onClick={() => fileRef.current?.click()}
          className="w-full py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] font-bold uppercase tracking-wider text-white/80 hover:text-white transition-colors text-center"
        >
          Upload
        </button>
      </div>

      <div className="flex-1 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <input
            type="text"
            value={item.title}
            onChange={(e) => onChange({ ...item, title: e.target.value })}
            placeholder="Artwork title..."
            className="bg-transparent border-b border-white/15 pb-0.5 text-xs font-bold uppercase tracking-wider text-white focus:outline-none focus:border-[#E61E32] flex-1"
          />

          <div className="flex items-center gap-1">
            <button
              onClick={() => onMove(index, index - 1)}
              disabled={index === 0}
              className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 disabled:opacity-20 text-xs font-bold text-white"
              title="Move slot earlier"
            >
              ←
            </button>
            <button
              onClick={() => onMove(index, index + 1)}
              disabled={index === total - 1}
              className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 disabled:opacity-20 text-xs font-bold text-white"
              title="Move slot later"
            >
              →
            </button>
            <button
              onClick={onRemove}
              disabled={total <= 8}
              className="px-2 py-0.5 rounded bg-red-500/10 hover:bg-red-500/20 disabled:opacity-20 disabled:hover:bg-red-500/10 text-xs font-bold text-red-400 cursor-pointer disabled:cursor-not-allowed"
              title={total <= 8 ? 'Minimum 8 pictures required' : 'Remove slot'}
            >
              ×
            </button>
          </div>
        </div>

        <div>
          <label className="block text-[10px] text-white/50 mb-0.5 uppercase font-semibold">Description</label>
          <textarea
            rows={2}
            value={item.description}
            onChange={(e) => onChange({ ...item, description: e.target.value })}
            placeholder="Popup description..."
            className="w-full bg-[#101018] border border-white/10 rounded px-2.5 py-1.5 text-[11px] text-white/80 focus:outline-none focus:border-[#E61E32] leading-tight"
          />
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          {availableImages.length > 0 && (
            <div className="flex-1">
              <label className="block text-[10px] text-white/50 mb-0.5 uppercase font-semibold">Select Existing</label>
              <select
                value={item.image.split('?')[0]}
                onChange={(e) => {
                  onChange({ ...item, image: e.target.value + `?v=${Date.now()}` });
                }}
                className="w-full bg-[#101018] border border-white/10 rounded px-2 py-1 text-[10px] text-white/80"
              >
                {availableImages.map((img) => (
                  <option key={img} value={img} className="bg-[#0B0B12]">
                    {img.split('/').pop()}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[10px] text-white/50 mb-0.5 uppercase font-semibold">Accent</label>
            <input
              type="color"
              value={item.accentColor || '#E61E32'}
              onChange={(e) => onChange({ ...item, accentColor: e.target.value })}
              className="w-7 h-7 rounded border border-white/20 bg-transparent cursor-pointer p-0"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// TAB 4 — STREAMING WORKS
// -----------------------------------------------------------------------------
const TabStreamingSeries: React.FC<{
  data: SiteData;
  updateData: (updater: (prev: SiteData) => SiteData) => void;
  availableStreamingImages: string[];
}> = ({ data, updateData, availableStreamingImages }) => {
  const seriesList = data.streamingSection.series;

  const moveSeries = (from: number, to: number) => {
    if (to < 0 || to >= seriesList.length) return;
    const items = [...seriesList];
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    updateData((prev) => ({
      ...prev,
      streamingSection: { ...prev.streamingSection, series: items },
    }));
  };

  const removeSeries = (idx: number) => {
    const removed = seriesList[idx];
    if (removed?.previewImage) {
      evictTextureFromCache(removed.previewImage);
    }
    const items = seriesList.filter((_, i) => i !== idx);
    updateData((prev) => ({
      ...prev,
      streamingSection: { ...prev.streamingSection, series: items },
    }));
  };

  const addSeries = () => {
    const nextIdx = seriesList.length + 1;
    const fallbackImg =
      availableStreamingImages.length > 0
        ? availableStreamingImages[nextIdx % availableStreamingImages.length]
        : '/nowstreaming/GhostInTheShell.jpg';
    const newSeries: SeriesConfig = {
      id: `series-${Date.now()}`,
      title: `NEW PROJECT ${nextIdx}`,
      category: 'TV Series',
      episodesOrLength: '12 Episodes',
      director: 'Studio Director',
      partnerOrCredit: 'Original Draftline Production',
      synopsis: 'A high-impact original story in production at our studio.',
      tags: ['Anime', 'Action', 'Original IP'],
      color: '#E61E32',
      previewImage: fallbackImg,
      trailerYoutubeUrl: '',
      trailerFallbackVideoUrl:
        'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
    };
    updateData((prev) => ({
      ...prev,
      streamingSection: {
        ...prev.streamingSection,
        series: [...prev.streamingSection.series, newSeries],
      },
    }));
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold font-['Big_Shoulders_Display'] uppercase tracking-wider text-white">
            Streaming Works
          </h2>
          <p className="text-xs text-white/60 mt-1 font-sans">
            Manage your studio works, video trailers, story pitches, and poster images ({seriesList.length} total).
          </p>
        </div>
        <button
          onClick={addSeries}
          className="px-3.5 py-1.5 rounded bg-[#E61E32] hover:bg-[#ff2b41] text-xs font-bold uppercase tracking-wider text-white transition-all shadow-md"
        >
          + Add New Series
        </button>
      </div>

      {/* QUICK GUIDE HINT BOX */}
      <div className="bg-white/[0.03] border border-white/10 rounded-xl p-5 mb-6 text-xs text-white/75 leading-relaxed">
        These are your featured projects in Section 3. Hovering a title previews its image and summary on the left; clicking it opens the video player. You can paste a YouTube link or video path for each project.
      </div>

      <div className="space-y-4">
        {seriesList.map((series, idx) => (
          <StreamingSeriesCard
            key={series.id || idx}
            series={series}
            index={idx}
            total={seriesList.length}
            onMove={moveSeries}
            onRemove={() => removeSeries(idx)}
            onChange={(updated) => {
              if (series.previewImage !== updated.previewImage && series.previewImage) {
                evictTextureFromCache(series.previewImage);
              }
              const nextList = [...seriesList];
              nextList[idx] = updated;
              updateData((prev) => ({
                ...prev,
                streamingSection: { ...prev.streamingSection, series: nextList },
              }));
            }}
            availableImages={availableStreamingImages}
          />
        ))}
      </div>
    </div>
  );
};

const StreamingSeriesCard: React.FC<{
  series: SeriesConfig;
  index: number;
  total: number;
  onMove: (from: number, to: number) => void;
  onRemove: () => void;
  onChange: (updated: SeriesConfig) => void;
  availableImages: string[];
}> = ({ series, index, total, onMove, onRemove, onChange, availableImages }) => {
  const fileRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await uploadImageFile(file, 'nowstreaming');
    onChange({ ...series, previewImage: url });
  };

  return (
    <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-5 flex flex-col sm:flex-row gap-5 transition-all hover:border-white/20">
      <div className="w-full sm:w-40 flex flex-col gap-2 flex-shrink-0">
        <div className="w-full h-36 rounded bg-black/60 border border-white/10 overflow-hidden relative">
          <img
            src={series.previewImage}
            alt={series.title}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
          <div
            className="absolute inset-0 pointer-events-none opacity-20"
            style={{ backgroundColor: series.color }}
          />
        </div>

        <input
          type="file"
          accept="image/*"
          ref={fileRef}
          className="hidden"
          onChange={handleImageUpload}
        />
        <button
          onClick={() => fileRef.current?.click()}
          className="w-full py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-bold uppercase tracking-wider text-white/80 hover:text-white transition-colors text-center"
        >
          Upload Poster
        </button>

        {availableImages.length > 0 && (
          <select
            value={series.previewImage.split('?')[0]}
            onChange={(e) => onChange({ ...series, previewImage: e.target.value + `?v=${Date.now()}` })}
            className="w-full bg-[#101018] border border-white/10 rounded px-2 py-1 text-[11px] text-white/80"
          >
            {availableImages.map((img) => (
              <option key={img} value={img} className="bg-[#0B0B12]">
                {img.split('/').pop()}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="flex-1 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <input
            type="text"
            value={series.title}
            onChange={(e) => onChange({ ...series, title: e.target.value })}
            placeholder="Series Title"
            className="bg-transparent border-b border-white/20 pb-0.5 text-base font-bold font-['Big_Shoulders_Display'] uppercase tracking-wider text-white focus:outline-none focus:border-[#E61E32] flex-1"
          />

          <div className="flex items-center gap-1">
            <button
              onClick={() => onMove(index, index - 1)}
              disabled={index === 0}
              className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 disabled:opacity-20 text-xs font-bold text-white"
              title="Move Up"
            >
              ↑
            </button>
            <button
              onClick={() => onMove(index, index + 1)}
              disabled={index === total - 1}
              className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 disabled:opacity-20 text-xs font-bold text-white"
              title="Move Down"
            >
              ↓
            </button>
            <button
              onClick={onRemove}
              className="px-2 py-0.5 rounded bg-red-500/10 hover:bg-red-500/20 text-xs font-bold text-red-400"
              title="Remove Series"
            >
              ×
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[10px] text-white/50 mb-0.5 uppercase font-semibold">Format</label>
            <input
              type="text"
              value={series.category}
              onChange={(e) => onChange({ ...series, category: e.target.value })}
              placeholder="TV Series, Film..."
              className="w-full bg-[#101018] border border-white/10 rounded px-2.5 py-1 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] text-white/50 mb-0.5 uppercase font-semibold">Length / Episodes</label>
            <input
              type="text"
              value={series.episodesOrLength}
              onChange={(e) => onChange({ ...series, episodesOrLength: e.target.value })}
              placeholder="24 Episodes, 118 Min..."
              className="w-full bg-[#101018] border border-white/10 rounded px-2.5 py-1 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] text-white/50 mb-0.5 uppercase font-semibold">Series Color</label>
            <input
              type="color"
              value={series.color || '#E61E32'}
              onChange={(e) => onChange({ ...series, color: e.target.value })}
              className="w-8 h-8 rounded border border-white/20 bg-transparent cursor-pointer p-0"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] text-white/50 mb-0.5 uppercase font-semibold">Director / Lead</label>
            <input
              type="text"
              value={series.director}
              onChange={(e) => onChange({ ...series, director: e.target.value })}
              className="w-full bg-[#101018] border border-white/10 rounded px-2.5 py-1 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] text-white/50 mb-0.5 uppercase font-semibold">Partner / Studio Credit</label>
            <input
              type="text"
              value={series.partnerOrCredit || ''}
              onChange={(e) => onChange({ ...series, partnerOrCredit: e.target.value })}
              placeholder="Co-Produced with..."
              className="w-full bg-[#101018] border border-white/10 rounded px-2.5 py-1 text-xs text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10px] text-white/50 mb-0.5 uppercase font-semibold">1-Sentence Story Summary</label>
          <textarea
            rows={2}
            value={series.synopsis}
            onChange={(e) => onChange({ ...series, synopsis: e.target.value })}
            className="w-full bg-[#101018] border border-white/10 rounded px-2.5 py-1.5 text-xs text-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] text-white/50 mb-0.5 uppercase font-semibold">YouTube Trailer Link (Optional)</label>
            <input
              type="text"
              value={series.trailerYoutubeUrl || ''}
              onChange={(e) => onChange({ ...series, trailerYoutubeUrl: e.target.value })}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full bg-[#101018] border border-white/10 rounded px-2.5 py-1 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] text-white/50 mb-0.5 uppercase font-semibold">Fallback MP4 Video URL</label>
            <input
              type="text"
              value={series.trailerFallbackVideoUrl}
              onChange={(e) => onChange({ ...series, trailerFallbackVideoUrl: e.target.value })}
              className="w-full bg-[#101018] border border-white/10 rounded px-2.5 py-1 text-xs text-white"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// TAB 5 — BACKGROUND PANELS
// -----------------------------------------------------------------------------
const TabMangaPanels: React.FC<{
  data: SiteData;
  updateData: (updater: (prev: SiteData) => SiteData) => void;
  availablePanelImages: string[];
}> = ({ data, updateData, availablePanelImages }) => {
  const panels = data.backgroundWall.panels;
  const fileRef = useRef<HTMLInputElement>(null);

  // Auto-sync unreferenced images from public/panels/ folder into panels list
  const syncWithFolder = useCallback(() => {
    if (!availablePanelImages || availablePanelImages.length === 0) return;
    const currentImages = new Set(
      panels.map((p) => decodeURIComponent(p.split('?')[0].toLowerCase().trim()))
    );

    const missingPanels = availablePanelImages.filter((imgUrl) => {
      const normalized = decodeURIComponent(imgUrl.split('?')[0].toLowerCase().trim());
      return !currentImages.has(normalized);
    });

    if (missingPanels.length > 0) {
      updateData((prev) => ({
        ...prev,
        backgroundWall: {
          panels: [...prev.backgroundWall.panels, ...missingPanels],
        },
      }));
    }
  }, [availablePanelImages, panels, updateData]);

  useEffect(() => {
    syncWithFolder();
  }, [availablePanelImages]);

  const movePanel = (from: number, to: number) => {
    if (to < 0 || to >= panels.length) return;
    const items = [...panels];
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    updateData((prev) => ({
      ...prev,
      backgroundWall: { panels: items },
    }));
  };

  const removePanel = (idx: number) => {
    if (panels.length <= 6) return;
    const removedUrl = panels[idx];
    if (removedUrl) evictTextureFromCache(removedUrl);

    const items = panels.filter((_, i) => i !== idx);
    updateData((prev) => ({
      ...prev,
      backgroundWall: { panels: items },
    }));
  };

  const handleUploadPanel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || panels.length >= 48) return;
    const url = await uploadImageFile(file, 'panels');
    updateData((prev) => ({
      ...prev,
      backgroundWall: { panels: [...prev.backgroundWall.panels, url] },
    }));
    if (e.target) e.target.value = '';
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold font-['Big_Shoulders_Display'] uppercase tracking-wider text-white">
            Background Panels
          </h2>
          <p className="text-xs text-white/60 mt-1 font-sans">
            Manage the interlocking comic panels projected onto the 3D background wall.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/10 text-white/80">
            Showing {panels.length} of 48 max panels (Minimum 6 required)
          </span>
          {availablePanelImages.length > 0 && (
            <button
              onClick={syncWithFolder}
              disabled={panels.length >= 48}
              className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 disabled:opacity-30 text-xs font-bold uppercase tracking-wider text-white transition-all"
              title="Ensure all pictures from public/panels/ are added"
            >
              Sync Folder ({availablePanelImages.length})
            </button>
          )}
          <input
            type="file"
            accept="image/*"
            ref={fileRef}
            className="hidden"
            onChange={handleUploadPanel}
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={panels.length >= 48}
            className="px-3.5 py-1.5 rounded bg-[#E61E32] hover:bg-[#ff2b41] disabled:opacity-30 disabled:hover:bg-[#E61E32] text-xs font-bold uppercase tracking-wider text-white transition-all shadow-md"
          >
            {panels.length >= 48 ? 'Max 48 Reached' : '+ Upload New Panel'}
          </button>
        </div>
      </div>

      {/* QUICK GUIDE HINT BOX */}
      <div className="bg-white/[0.03] border border-white/10 rounded-xl p-5 mb-6 text-xs text-white/75 leading-relaxed">
        These pictures form the moving background wall behind the whole site. You can upload portrait, landscape, or square images—the wall automatically shapes its grid around your pictures.
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
        {panels.map((imgUrl, idx) => {
          const rawName = imgUrl.split('?')[0].split('/').pop() || `panel_${idx + 1}`;
          return (
            <div
              key={imgUrl}
              className="bg-[#0e0e16] border border-white/10 rounded-lg p-2.5 flex flex-col gap-2 group hover:border-white/20 transition-all"
            >
              <div className="aspect-[3/4] w-full rounded bg-black/60 overflow-hidden relative border border-white/5">
                <img
                  src={imgUrl}
                  alt={rawName}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-white bg-black/75">
                  #{idx + 1}
                </span>
              </div>

              <div className="text-[10px] text-white/70 truncate font-mono" title={rawName}>
                {rawName}
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-white/5">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => movePanel(idx, idx - 1)}
                    disabled={idx === 0}
                    className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 disabled:opacity-20 text-xs font-bold text-white"
                    title="Move Left"
                  >
                    ←
                  </button>
                  <button
                    onClick={() => movePanel(idx, idx + 1)}
                    disabled={idx === panels.length - 1}
                    className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 disabled:opacity-20 text-xs font-bold text-white"
                    title="Move Right"
                  >
                    →
                  </button>
                </div>
                <button
                  onClick={() => removePanel(idx)}
                  disabled={panels.length <= 6}
                  className="px-2 py-0.5 rounded bg-red-500/10 hover:bg-red-500/20 disabled:opacity-20 disabled:hover:bg-red-500/10 text-xs font-bold text-red-400 cursor-pointer disabled:cursor-not-allowed"
                  title={panels.length <= 6 ? 'Minimum 6 panels required' : 'Remove Panel'}
                >
                  ×
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
