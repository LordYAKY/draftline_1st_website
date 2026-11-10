import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Save,
  Download,
  Upload,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Palette,
  FileText,
  Disc3,
  Tv,
  LayoutGrid,
  Check,
  AlertCircle,
  RotateCcw,
  History,
  FolderOpen,
  Sparkles,
  ChevronDown,
} from 'lucide-react';
import { useSiteData, ThemeColors, SiteData, BackupItem } from '../context/SiteDataContext';
import { WheelItemConfig, SeriesConfig } from '../config/siteConfig';
import { evictTextureFromCache } from '../utils/assetCache';

const COLOR_PRESETS: { name: string; colors: ThemeColors }[] = [
  {
    name: 'Crimson & Gold (Default)',
    colors: {
      primaryAccent: '#E61E32',
      secondaryAccent: '#FFB800',
      backgroundDark: '#050508',
      wallTint: '#8A0814',
    },
  },
  {
    name: 'Cyber Blue & Silver',
    colors: {
      primaryAccent: '#00C8FF',
      secondaryAccent: '#E2E8F0',
      backgroundDark: '#040711',
      wallTint: '#0B2942',
    },
  },
  {
    name: 'Emerald & Jade',
    colors: {
      primaryAccent: '#00F59B',
      secondaryAccent: '#A7F3D0',
      backgroundDark: '#040d08',
      wallTint: '#0a331c',
    },
  },
  {
    name: 'Royal Violet & Rose',
    colors: {
      primaryAccent: '#A855F7',
      secondaryAccent: '#FB7185',
      backgroundDark: '#08050e',
      wallTint: '#2b0e45',
    },
  },
];

async function uploadImageFile(
  file: File,
  folder: 'panels' | 'wheel' | 'nowstreaming' | 'about',
  dirHandle?: any
): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const cacheBustUrl = `/${folder}/${encodeURIComponent(safeName)}?v=${Date.now()}`;

  // 1. Native File System Access API (when directory handle connected)
  if (dirHandle) {
    try {
      const subHandle = await dirHandle.getDirectoryHandle(folder, { create: true });
      const fileHandle = await subHandle.getFileHandle(safeName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(await file.arrayBuffer());
      await writable.close();
      return cacheBustUrl;
    } catch (e) {
      console.warn('Directory handle direct upload failed, falling back to server', e);
    }
  }

  // 2. Vite Server API (/api/upload-image)
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onload = async () => {
      const base64Data = reader.result as string;
      try {
        const res = await fetch('/api/upload-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            folder,
            filename: file.name,
            base64Data,
          }),
        });
        if (res.ok) {
          const json = await res.json();
          resolve(json.url + `?v=${Date.now()}`);
        } else {
          resolve(base64Data);
        }
      } catch (e) {
        resolve(base64Data);
      }
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const SetupAdmin: React.FC = () => {
  const {
    data,
    isSetupOpen,
    closeSetup,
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
  } = useSiteData();

  const [activeTab, setActiveTab] = useState<'brand' | 'sections' | 'wheel' | 'streaming' | 'panels'>('brand');
  const [saveStatus, setSaveStatus] = useState<{ message: string; isError?: boolean } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isFlushing, setIsFlushing] = useState(false);
  const [isBackupMenuOpen, setIsBackupMenuOpen] = useState(false);

  // Available images scanned from disk
  const [availableImages, setAvailableImages] = useState<{
    panels: string[];
    wheel: string[];
    nowstreaming: string[];
    about: string[];
  }>({
    panels: [],
    wheel: [],
    nowstreaming: [],
    about: [],
  });

  const refreshAvailableImages = async () => {
    try {
      const res = await fetch('/api/list-images');
      if (res.ok) {
        const json = await res.json();
        setAvailableImages(json);
      }
    } catch (e) {}
  };

  useEffect(() => {
    if (!isSetupOpen) return;
    refreshAvailableImages();
    loadBackups();
  }, [isSetupOpen, loadBackups]);

  if (!isSetupOpen) return null;

  const handleSave = async () => {
    setIsSaving(true);
    setSaveStatus(null);
    const res = await saveToDisk();
    setSaveStatus({ message: res.message, isError: !res.success });
    setIsSaving(false);
    refreshAvailableImages();
    loadBackups();
    setTimeout(() => setSaveStatus(null), 5000);
  };

  const handleFlushTrash = async () => {
    setIsFlushing(true);
    const res = await flushTrash();
    setSaveStatus({ message: res.message, isError: !res.success });
    setIsFlushing(false);
    refreshAvailableImages();
    setTimeout(() => setSaveStatus(null), 5000);
  };

  const handleRestore = async (backup: BackupItem) => {
    setIsBackupMenuOpen(false);
    if (!window.confirm(`Restore site to backup from ${backup.dateStr}? Current uncommitted edits will be replaced.`)) {
      return;
    }
    const res = await restoreBackup(backup.filename);
    setSaveStatus({ message: res.message, isError: !res.success });
    refreshAvailableImages();
    setTimeout(() => setSaveStatus(null), 5000);
  };

  return (
    <div
      data-lenis-prevent
      className="fixed inset-0 z-[20000] bg-[#07070B] text-white flex flex-col font-sans select-text overflow-hidden"
    >
      {/* --------------------------------------------------------------------- */}
      {/* TOP HEADER BAR                                                        */}
      {/* --------------------------------------------------------------------- */}
      <header className="h-16 border-b border-white/10 bg-[#0B0B12]/95 px-6 flex items-center justify-between flex-shrink-0 z-10 backdrop-blur-md">
        <div className="flex items-center gap-4">
          <button
            onClick={closeSetup}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-white/90 hover:text-white transition-all text-xs font-semibold uppercase tracking-wider"
            title="Return to the live site to see your changes"
          >
            <ArrowLeft className="w-4 h-4 text-[#E61E32]" />
            <span>Back to Live Website</span>
          </button>

          <div className="h-4 w-px bg-white/15" />

          <div className="flex items-center gap-2">
            <span className="font-['Big_Shoulders_Display'] text-xl font-black tracking-wider text-white">
              {data.brand.studioName || 'DRAFTLINE'}
            </span>
            <span className="text-[11px] font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-[#E61E32]/20 text-[#E61E32] border border-[#E61E32]/30">
              Folder Administrator
            </span>
          </div>

          {/* Connected Directory Handle Status (Native Browser Folder Access) */}
          {connectedFolderName ? (
            <div className="hidden lg:flex items-center gap-2 px-2.5 py-1 rounded bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-[11px]">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Folder: {connectedFolderName}</span>
              <button
                onClick={disconnectFolder}
                className="text-emerald-400 hover:text-white ml-1 text-[10px]"
                title="Disconnect folder"
              >
                ×
              </button>
            </div>
          ) : (
            typeof window !== 'undefined' &&
            (window as any).showDirectoryPicker && (
              <button
                onClick={connectLocalFolder}
                className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white text-[11px] font-medium transition-colors"
                title="Edit local project folder directly through Chrome/Edge with zero server"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#FFB800]" />
                <span>Connect Local Website Folder</span>
              </button>
            )
          )}
        </div>

        {/* Status notification toast */}
        {saveStatus && (
          <div
            className={`flex items-center gap-2 px-3 py-1 rounded-md text-xs font-medium animate-fadeIn ${
              saveStatus.isError
                ? 'bg-red-900/60 text-red-200 border border-red-500/40'
                : 'bg-emerald-950/80 text-emerald-200 border border-emerald-500/40'
            }`}
          >
            {saveStatus.isError ? <AlertCircle className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
            <span>{saveStatus.message}</span>
          </div>
        )}

        <div className="flex items-center gap-2.5">
          {hasUnsavedChanges && !saveStatus && (
            <span className="text-[11px] text-[#FFB800] bg-[#FFB800]/10 px-2.5 py-1 rounded border border-[#FFB800]/25 font-medium flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FFB800] animate-pulse" />
              Previewing Live
            </span>
          )}

          {/* 1. Flush Unused Files & Cache Button */}
          <button
            onClick={handleFlushTrash}
            disabled={isFlushing}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-amber-500/10 border border-white/10 hover:border-amber-500/30 text-xs font-medium text-white/75 hover:text-amber-300 transition-colors"
            title="Clean all orphaned image files from public folders and evict from GPU cache"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FFB800]" />
            <span>{isFlushing ? 'Cleaning...' : 'Flush Unused Files & Cache'}</span>
          </button>

          {/* 2. Rolling 5-Backup Restore Dropdown */}
          <div className="relative">
            <button
              onClick={() => {
                setIsBackupMenuOpen((prev) => !prev);
                loadBackups();
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-white/75 hover:text-white transition-colors"
              title="Restore one of the last 5 saved states"
            >
              <History className="w-3.5 h-3.5" />
              <span>Backups ({backups.length})</span>
              <ChevronDown className="w-3 h-3 text-white/50" />
            </button>

            {isBackupMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-72 rounded-xl bg-[#0e0e16] border border-white/15 shadow-[0_20px_60px_rgba(0,0,0,0.95)] p-2 z-50 animate-fadeIn">
                <div className="px-2 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white/60 border-b border-white/10 mb-1">
                  Rolling 5-Backup History
                </div>
                {backups.length === 0 ? (
                  <div className="px-2 py-3 text-xs text-white/40 text-center">
                    No previous backups yet. Backups are automatically created whenever you save.
                  </div>
                ) : (
                  <div className="space-y-1">
                    {backups.map((b) => (
                      <button
                        key={b.filename}
                        onClick={() => handleRestore(b)}
                        className="w-full text-left p-2 rounded-lg hover:bg-white/10 flex items-center justify-between text-xs transition-colors group"
                      >
                        <div className="truncate">
                          <div className="text-white font-medium truncate">{b.dateStr}</div>
                          <div className="text-[10px] text-white/40 font-mono">{b.filename}</div>
                        </div>
                        <span className="text-[10px] uppercase font-bold text-[#FFB800] opacity-0 group-hover:opacity-100 transition-opacity">
                          Restore
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Download site-data.json */}
          <button
            onClick={downloadDataJson}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-white/80 hover:text-white transition-colors"
            title="Download site-data.json to upload onto cPanel, Hostinger, Netlify or any host"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download site-data.json</span>
          </button>

          {/* 4. Save to Project Folder */}
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-2 px-4 py-1.5 rounded-lg bg-[#E61E32] hover:bg-[#ff2b41] text-white text-xs font-bold uppercase tracking-wider transition-all shadow-[0_0_15px_rgba(230,30,50,0.4)] disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Saving...' : 'Save to Project Folder'}</span>
          </button>
        </div>
      </header>

      {/* --------------------------------------------------------------------- */}
      {/* BODY WITH NAVIGATION TABS & CONTENT                                   */}
      {/* --------------------------------------------------------------------- */}
      <div className="flex-1 flex overflow-hidden">
        {/* SIDEBAR TABS */}
        <aside className="w-64 border-r border-white/10 bg-[#09090F] flex flex-col p-4 gap-1.5 flex-shrink-0">
          <button
            onClick={() => setActiveTab('brand')}
            className={`flex items-center gap-3 px-3.5 py-3 rounded-lg text-xs font-bold uppercase tracking-wider text-left transition-all ${
              activeTab === 'brand'
                ? 'bg-[#E61E32]/15 text-[#E61E32] border border-[#E61E32]/30 shadow-sm'
                : 'text-white/70 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Palette className="w-4 h-4 flex-shrink-0" />
            <span>1. Colors & Brand</span>
          </button>

          <button
            onClick={() => setActiveTab('sections')}
            className={`flex items-center gap-3 px-3.5 py-3 rounded-lg text-xs font-bold uppercase tracking-wider text-left transition-all ${
              activeTab === 'sections'
                ? 'bg-[#E61E32]/15 text-[#E61E32] border border-[#E61E32]/30 shadow-sm'
                : 'text-white/70 hover:bg-white/5 hover:text-white'
            }`}
          >
            <FileText className="w-4 h-4 flex-shrink-0" />
            <span>2. Page Copy & Text</span>
          </button>

          <button
            onClick={() => setActiveTab('wheel')}
            className={`flex items-center gap-3 px-3.5 py-3 rounded-lg text-xs font-bold uppercase tracking-wider text-left transition-all ${
              activeTab === 'wheel'
                ? 'bg-[#E61E32]/15 text-[#E61E32] border border-[#E61E32]/30 shadow-sm'
                : 'text-white/70 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Disc3 className="w-4 h-4 flex-shrink-0" />
            <span>3. 3D Wheel Slots</span>
          </button>

          <button
            onClick={() => setActiveTab('streaming')}
            className={`flex items-center gap-3 px-3.5 py-3 rounded-lg text-xs font-bold uppercase tracking-wider text-left transition-all ${
              activeTab === 'streaming'
                ? 'bg-[#E61E32]/15 text-[#E61E32] border border-[#E61E32]/30 shadow-sm'
                : 'text-white/70 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Tv className="w-4 h-4 flex-shrink-0" />
            <span>4. Now Streaming Works</span>
          </button>

          <button
            onClick={() => setActiveTab('panels')}
            className={`flex items-center gap-3 px-3.5 py-3 rounded-lg text-xs font-bold uppercase tracking-wider text-left transition-all ${
              activeTab === 'panels'
                ? 'bg-[#E61E32]/15 text-[#E61E32] border border-[#E61E32]/30 shadow-sm'
                : 'text-white/70 hover:bg-white/5 hover:text-white'
            }`}
          >
            <LayoutGrid className="w-4 h-4 flex-shrink-0" />
            <span>5. Background Manga Wall</span>
          </button>

          <div className="mt-auto pt-4 border-t border-white/10 flex flex-col gap-2">
            <button
              onClick={resetToDefaults}
              className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/5 hover:bg-red-500/10 text-white/50 hover:text-red-400 border border-white/5 text-[11px] font-medium transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All to Defaults</span>
            </button>
            <p className="text-[10px] text-white/40 text-center leading-relaxed">
              Edits preview live in your browser and write directly to disk with rolling backups when you click Save.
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
              dirHandle={connectedDirHandle}
            />
          )}

          {activeTab === 'wheel' && (
            <TabWheelSlots
              data={data}
              updateData={updateData}
              availableWheelImages={availableImages.wheel}
              dirHandle={connectedDirHandle}
            />
          )}

          {activeTab === 'streaming' && (
            <TabStreamingSeries
              data={data}
              updateData={updateData}
              availableStreamingImages={availableImages.nowstreaming}
              dirHandle={connectedDirHandle}
            />
          )}

          {activeTab === 'panels' && (
            <TabMangaPanels
              data={data}
              updateData={updateData}
              availablePanelImages={availableImages.panels}
              dirHandle={connectedDirHandle}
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

  const setColor = (key: keyof ThemeColors, value: string) => {
    updateData((prev) => ({
      ...prev,
      themeColors: {
        ...prev.themeColors,
        [key]: value,
      },
    }));
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      <div>
        <h2 className="text-xl font-bold font-['Big_Shoulders_Display'] uppercase tracking-wider text-white">
          Color Theme & Brand Identity
        </h2>
        <p className="text-xs text-white/60 mt-1">
          Pick your brand colors or apply a preset. Changes immediately re-color the site and 3D shaders.
        </p>
      </div>

      {/* ONE CLICK COLOR PRESETS */}
      <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-5">
        <label className="block text-xs font-bold uppercase tracking-wider text-white/80 mb-3">
          One-Click Color Presets
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {COLOR_PRESETS.map((preset) => {
            const isSelected =
              preset.colors.primaryAccent === colors.primaryAccent &&
              preset.colors.secondaryAccent === colors.secondaryAccent;
            return (
              <button
                key={preset.name}
                onClick={() => {
                  updateData((prev) => ({
                    ...prev,
                    themeColors: preset.colors,
                  }));
                }}
                className={`p-3.5 rounded-lg border text-left flex items-center justify-between transition-all ${
                  isSelected
                    ? 'border-[#E61E32] bg-[#E61E32]/10 ring-1 ring-[#E61E32]'
                    : 'border-white/10 bg-white/5 hover:bg-white/10'
                }`}
              >
                <div>
                  <div className="text-xs font-semibold text-white">{preset.name}</div>
                  <div className="flex items-center gap-2 mt-2">
                    <span
                      className="w-4 h-4 rounded-full border border-black/40 shadow-sm"
                      style={{ backgroundColor: preset.colors.primaryAccent }}
                    />
                    <span
                      className="w-4 h-4 rounded-full border border-black/40 shadow-sm"
                      style={{ backgroundColor: preset.colors.secondaryAccent }}
                    />
                    <span
                      className="w-4 h-4 rounded-full border border-black/40 shadow-sm"
                      style={{ backgroundColor: preset.colors.backgroundDark }}
                    />
                    <span
                      className="w-4 h-4 rounded-full border border-black/40 shadow-sm"
                      style={{ backgroundColor: preset.colors.wallTint }}
                    />
                  </div>
                </div>
                {isSelected && <Check className="w-4 h-4 text-[#E61E32]" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* INDIVIDUAL COLOR PICKERS */}
      <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-5">
        <label className="block text-xs font-bold uppercase tracking-wider text-white/80 mb-4">
          Custom Theme Colors
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label className="text-xs text-white/70 font-medium flex items-center justify-between">
              <span>Primary Accent (Lasers, Buttons, Rim Light)</span>
              <span className="font-mono text-[11px] text-white/50">{colors.primaryAccent}</span>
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
                className="flex-1 bg-white/5 border border-white/10 rounded px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#E61E32]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-white/70 font-medium flex items-center justify-between">
              <span>Secondary Accent (Brush Highlights & Hover)</span>
              <span className="font-mono text-[11px] text-white/50">{colors.secondaryAccent}</span>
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
                className="flex-1 bg-white/5 border border-white/10 rounded px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#E61E32]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-white/70 font-medium flex items-center justify-between">
              <span>Website Background (Dark Obsidian)</span>
              <span className="font-mono text-[11px] text-white/50">{colors.backgroundDark}</span>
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
                className="flex-1 bg-white/5 border border-white/10 rounded px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#E61E32]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-white/70 font-medium flex items-center justify-between">
              <span>Manga Wall Atmosphere Tint</span>
              <span className="font-mono text-[11px] text-white/50">{colors.wallTint}</span>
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
                className="flex-1 bg-white/5 border border-white/10 rounded px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#E61E32]"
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
            <label className="block text-[11px] text-white/60 mb-1">Studio Main Name</label>
            <input
              type="text"
              value={data.brand.studioName}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  brand: { ...prev.brand, studioName: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1">Studio Suffix</label>
            <input
              type="text"
              value={data.brand.studioSuffix}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  brand: { ...prev.brand, studioSuffix: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] text-white/60 mb-1">Preloader Loading Message</label>
            <input
              type="text"
              value={data.brand.loadingMessage}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  brand: { ...prev.brand, loadingMessage: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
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
            <span>Enabled</span>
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
              <label className="block text-[11px] text-white/60 mb-1">Creator / Concept Text</label>
              <input
                type="text"
                value={data.promoBanner.creatorText}
                onChange={(e) =>
                  updateData((prev) => ({
                    ...prev,
                    promoBanner: { ...prev.promoBanner, creatorText: e.target.value },
                  }))
                }
                className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-white/60 mb-1">Call to Action Text</label>
              <input
                type="text"
                value={data.promoBanner.ctaText}
                onChange={(e) =>
                  updateData((prev) => ({
                    ...prev,
                    promoBanner: { ...prev.promoBanner, ctaText: e.target.value },
                  }))
                }
                className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-white/60 mb-1">Destination URL</label>
              <input
                type="text"
                value={data.promoBanner.url}
                onChange={(e) =>
                  updateData((prev) => ({
                    ...prev,
                    promoBanner: { ...prev.promoBanner, url: e.target.value },
                  }))
                }
                className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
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
  dirHandle?: any;
}> = ({ data, updateData, availableAboutImages, dirHandle }) => {
  const [newCategory, setNewCategory] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const oldUrl = data.aboutStudio.bannerImage;
    if (oldUrl) evictTextureFromCache(oldUrl);

    const url = await uploadImageFile(file, 'about', dirHandle);
    updateData((prev) => ({
      ...prev,
      aboutStudio: { ...prev.aboutStudio, bannerImage: url },
    }));
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      <div>
        <h2 className="text-xl font-bold font-['Big_Shoulders_Display'] uppercase tracking-wider text-white">
          Page Sections & Editorial Copy
        </h2>
        <p className="text-xs text-white/60 mt-1">
          Customize headlines, descriptions, button labels, and contact fields.
        </p>
      </div>

      {/* SECTION 1: HERO */}
      <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#E61E32]">
            Section 1 — Hero Opening
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] text-white/60 mb-1">Headline</label>
            <input
              type="text"
              value={data.heroSection.headline}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  heroSection: { ...prev.heroSection, headline: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1">Button Text</label>
            <input
              type="text"
              value={data.heroSection.ctaButtonText}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  heroSection: { ...prev.heroSection, ctaButtonText: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] text-white/60 mb-1">Hero Description</label>
            <textarea
              rows={2}
              value={data.heroSection.description}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  heroSection: { ...prev.heroSection, description: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1">Showreel YouTube URL (Optional)</label>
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
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1">Direct MP4 Video Fallback</label>
            <input
              type="text"
              value={data.navbar.showreelFallbackVideoUrl}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  navbar: { ...prev.navbar, showreelFallbackVideoUrl: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>
        </div>
      </div>

      {/* SECTION 2: BIG SCREEN */}
      <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#FFB800]">
            Section 2 — Big Screen (3D Wheel Header)
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] text-white/60 mb-1">Headline</label>
            <input
              type="text"
              value={data.bigScreenSection.headline}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  bigScreenSection: { ...prev.bigScreenSection, headline: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1">Brush Subtitle</label>
            <input
              type="text"
              value={data.bigScreenSection.brushSubtitle}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  bigScreenSection: { ...prev.bigScreenSection, brushSubtitle: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] text-white/60 mb-1">Description</label>
            <textarea
              rows={2}
              value={data.bigScreenSection.description}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  bigScreenSection: { ...prev.bigScreenSection, description: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>
        </div>
      </div>

      {/* SECTION 4: CONTACT */}
      <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#E61E32]">
            Section 4 — Contact & Project Inquiries
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] text-white/60 mb-1">Section Headline</label>
            <input
              type="text"
              value={data.contactSection.headline}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  contactSection: { ...prev.contactSection, headline: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1">Brush Subtitle</label>
            <input
              type="text"
              value={data.contactSection.brushSubtitle}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  contactSection: { ...prev.contactSection, brushSubtitle: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1">Modal Popup Title</label>
            <input
              type="text"
              value={data.contactSection.modalTitle}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  contactSection: { ...prev.contactSection, modalTitle: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1">Modal Popup Subtitle</label>
            <input
              type="text"
              value={data.contactSection.modalSubtitle}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  contactSection: { ...prev.contactSection, modalSubtitle: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          {/* Project Types Dropdown List */}
          <div className="sm:col-span-2 space-y-2">
            <label className="block text-[11px] text-white/60">Dropdown Project Categories</label>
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
                          projectCategories: prev.contactSection.projectCategories.filter(
                            (_, i) => i !== idx
                          ),
                        },
                      }));
                    }}
                    className="hover:text-red-400"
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
                className="bg-white/5 border border-white/10 rounded px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#E61E32] flex-1 max-w-xs"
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
                className="px-3 py-1.5 bg-white/10 hover:bg-white/20 rounded text-xs font-semibold text-white transition-colors"
              >
                Add Category
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ABOUT US MODAL */}
      <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#E61E32]">
            About Us Popup Overview
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2 flex items-center gap-4">
            <div className="w-28 h-20 rounded-lg overflow-hidden border border-white/15 bg-black/40 flex-shrink-0 relative">
              <img
                src={data.aboutStudio.bannerImage}
                alt="Banner"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-[11px] text-white/60">Banner Image (public/about/)</label>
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
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload New Banner</span>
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
                    className="bg-white/5 border border-white/10 rounded px-2.5 py-1.5 text-xs text-white"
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
            <label className="block text-[11px] text-white/60 mb-1">Headline</label>
            <input
              type="text"
              value={data.aboutStudio.title}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  aboutStudio: { ...prev.aboutStudio, title: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-white/60 mb-1">Brush Subtitle</label>
            <input
              type="text"
              value={data.aboutStudio.brushSubtitle}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  aboutStudio: { ...prev.aboutStudio, brushSubtitle: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] text-white/60 mb-1">Studio Story</label>
            <textarea
              rows={3}
              value={data.aboutStudio.story}
              onChange={(e) =>
                updateData((prev) => ({
                  ...prev,
                  aboutStudio: { ...prev.aboutStudio, story: e.target.value },
                }))
              }
              className="w-full bg-white/5 border border-white/10 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#E61E32]"
            />
          </div>

          {/* Department Cards */}
          <div className="sm:col-span-2 space-y-3 pt-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-white/80">
              Department Capabilities
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {data.aboutStudio.whatWeBuild.map((item, idx) => (
                <div key={idx} className="p-3 bg-white/5 border border-white/10 rounded-lg space-y-2">
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) => {
                      const updated = [...data.aboutStudio.whatWeBuild];
                      updated[idx] = { ...updated[idx], title: e.target.value };
                      updateData((prev) => ({
                        ...prev,
                        aboutStudio: { ...prev.aboutStudio, whatWeBuild: updated },
                      }));
                    }}
                    className="w-full bg-transparent border-b border-white/15 pb-1 text-xs font-bold text-white focus:outline-none focus:border-[#E61E32]"
                  />
                  <textarea
                    rows={3}
                    value={item.description}
                    onChange={(e) => {
                      const updated = [...data.aboutStudio.whatWeBuild];
                      updated[idx] = { ...updated[idx], description: e.target.value };
                      updateData((prev) => ({
                        ...prev,
                        aboutStudio: { ...prev.aboutStudio, whatWeBuild: updated },
                      }));
                    }}
                    className="w-full bg-transparent text-[11px] text-white/70 focus:outline-none leading-relaxed"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// TAB 3 — 3D WHEEL SLOTS
// -----------------------------------------------------------------------------
const TabWheelSlots: React.FC<{
  data: SiteData;
  updateData: (updater: (prev: SiteData) => SiteData) => void;
  availableWheelImages: string[];
  dirHandle?: any;
}> = ({ data, updateData, availableWheelImages, dirHandle }) => {
  const wheelItems = data.bigScreenSection.wheelItems;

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

  const addSlot = () => {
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
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold font-['Big_Shoulders_Display'] uppercase tracking-wider text-white">
            3D Wheel Artwork Slots
          </h2>
          <p className="text-xs text-white/60 mt-1">
            Manage every image card on the Section 2 3D Orbit Wheel ({wheelItems.length} slots active).
          </p>
        </div>
        <button
          onClick={addSlot}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E61E32] hover:bg-[#ff2b41] text-xs font-bold uppercase tracking-wider text-white transition-all shadow-md"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add New Slot</span>
        </button>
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
            dirHandle={dirHandle}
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
  dirHandle?: any;
}> = ({ item, index, total, onMove, onRemove, onChange, availableImages, dirHandle }) => {
  const fileRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await uploadImageFile(file, 'wheel', dirHandle);
    onChange({ ...item, image: url });
  };

  return (
    <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-4 flex gap-4 transition-all hover:border-white/20">
      <div className="w-24 flex flex-col gap-2 flex-shrink-0">
        <div className="w-24 h-32 rounded-lg bg-black/60 border border-white/10 overflow-hidden relative group">
          <img
            src={item.image}
            alt={item.title}
            className="w-full h-full object-cover"
          />
          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-white bg-black/70 backdrop-blur-sm">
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
          className="w-full py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-white/80 hover:text-white transition-colors text-center"
        >
          Upload Image
        </button>
      </div>

      <div className="flex-1 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <input
            type="text"
            value={item.title}
            onChange={(e) => onChange({ ...item, title: e.target.value })}
            placeholder="Artwork title..."
            className="bg-transparent border-b border-white/15 pb-0.5 text-xs font-bold text-white focus:outline-none focus:border-[#E61E32] flex-1"
          />

          <div className="flex items-center gap-1">
            <button
              onClick={() => onMove(index, index - 1)}
              disabled={index === 0}
              className="p-1 rounded hover:bg-white/10 disabled:opacity-30 text-white/70 hover:text-white"
              title="Move slot earlier"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onMove(index, index + 1)}
              disabled={index === total - 1}
              className="p-1 rounded hover:bg-white/10 disabled:opacity-30 text-white/70 hover:text-white"
              title="Move slot later"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onRemove}
              className="p-1 rounded hover:bg-red-500/20 text-white/50 hover:text-red-400"
              title="Remove slot"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div>
          <label className="block text-[10px] text-white/50 mb-0.5">Description</label>
          <textarea
            rows={2}
            value={item.description}
            onChange={(e) => onChange({ ...item, description: e.target.value })}
            placeholder="Popup description..."
            className="w-full bg-white/5 border border-white/10 rounded px-2.5 py-1.5 text-[11px] text-white/80 focus:outline-none focus:border-[#E61E32] leading-tight"
          />
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          {availableImages.length > 0 && (
            <div className="flex-1">
              <label className="block text-[10px] text-white/50 mb-0.5">Select Existing</label>
              <select
                value={item.image.split('?')[0]}
                onChange={(e) => {
                  onChange({ ...item, image: e.target.value + `?v=${Date.now()}` });
                }}
                className="w-full bg-white/5 border border-white/10 rounded px-2 py-1 text-[10px] text-white/80"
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
            <label className="block text-[10px] text-white/50 mb-0.5">Card Accent</label>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={item.accentColor || '#E61E32'}
                onChange={(e) => onChange({ ...item, accentColor: e.target.value })}
                className="w-6 h-6 rounded border border-white/20 bg-transparent cursor-pointer p-0"
              />
              <span className="font-mono text-[10px] text-white/50">{item.accentColor}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// TAB 4 — NOW STREAMING WORKS
// -----------------------------------------------------------------------------
const TabStreamingSeries: React.FC<{
  data: SiteData;
  updateData: (updater: (prev: SiteData) => SiteData) => void;
  availableStreamingImages: string[];
  dirHandle?: any;
}> = ({ data, updateData, availableStreamingImages, dirHandle }) => {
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
          <h2 className="text-xl font-bold font-['Big_Shoulders_Display'] uppercase tracking-wider text-white">
            Now Streaming Works & Series
          </h2>
          <p className="text-xs text-white/60 mt-1">
            Manage your studio works, video trailers, story pitches, and poster images ({seriesList.length} total).
          </p>
        </div>
        <button
          onClick={addSeries}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E61E32] hover:bg-[#ff2b41] text-xs font-bold uppercase tracking-wider text-white transition-all shadow-md"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add New Series</span>
        </button>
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
            dirHandle={dirHandle}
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
  dirHandle?: any;
}> = ({ series, index, total, onMove, onRemove, onChange, availableImages, dirHandle }) => {
  const fileRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await uploadImageFile(file, 'nowstreaming', dirHandle);
    onChange({ ...series, previewImage: url });
  };

  return (
    <div className="bg-[#0e0e16] border border-white/10 rounded-xl p-5 flex flex-col sm:flex-row gap-5 transition-all hover:border-white/20">
      <div className="w-full sm:w-40 flex flex-col gap-2 flex-shrink-0">
        <div className="w-full h-36 rounded-lg bg-black/60 border border-white/10 overflow-hidden relative">
          <img
            src={series.previewImage}
            alt={series.title}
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
          className="w-full py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-semibold text-white/80 hover:text-white transition-colors text-center"
        >
          Upload Poster
        </button>

        {availableImages.length > 0 && (
          <select
            value={series.previewImage.split('?')[0]}
            onChange={(e) => onChange({ ...series, previewImage: e.target.value + `?v=${Date.now()}` })}
            className="w-full bg-white/5 border border-white/10 rounded px-2 py-1 text-[11px] text-white/80"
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
            className="bg-transparent border-b border-white/20 pb-0.5 text-sm font-bold font-['Big_Shoulders_Display'] uppercase tracking-wider text-white focus:outline-none focus:border-[#E61E32] flex-1"
          />

          <div className="flex items-center gap-1">
            <button
              onClick={() => onMove(index, index - 1)}
              disabled={index === 0}
              className="p-1 rounded hover:bg-white/10 disabled:opacity-30 text-white/70 hover:text-white"
              title="Move Up"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onMove(index, index + 1)}
              disabled={index === total - 1}
              className="p-1 rounded hover:bg-white/10 disabled:opacity-30 text-white/70 hover:text-white"
              title="Move Down"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onRemove}
              className="p-1 rounded hover:bg-red-500/20 text-white/50 hover:text-red-400"
              title="Remove Series"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[10px] text-white/50 mb-0.5">Format</label>
            <input
              type="text"
              value={series.category}
              onChange={(e) => onChange({ ...series, category: e.target.value })}
              placeholder="TV Series, Film..."
              className="w-full bg-white/5 border border-white/10 rounded px-2.5 py-1 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] text-white/50 mb-0.5">Length / Episodes</label>
            <input
              type="text"
              value={series.episodesOrLength}
              onChange={(e) => onChange({ ...series, episodesOrLength: e.target.value })}
              placeholder="24 Episodes, 118 Min..."
              className="w-full bg-white/5 border border-white/10 rounded px-2.5 py-1 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] text-white/50 mb-0.5">Series Mood Color</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={series.color || '#E61E32'}
                onChange={(e) => onChange({ ...series, color: e.target.value })}
                className="w-7 h-7 rounded border border-white/20 bg-transparent cursor-pointer p-0"
              />
              <span className="font-mono text-xs text-white/60">{series.color}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] text-white/50 mb-0.5">Director / Lead</label>
            <input
              type="text"
              value={series.director}
              onChange={(e) => onChange({ ...series, director: e.target.value })}
              className="w-full bg-white/5 border border-white/10 rounded px-2.5 py-1 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] text-white/50 mb-0.5">Partner / Studio Credit</label>
            <input
              type="text"
              value={series.partnerOrCredit || ''}
              onChange={(e) => onChange({ ...series, partnerOrCredit: e.target.value })}
              placeholder="Co-Produced with..."
              className="w-full bg-white/5 border border-white/10 rounded px-2.5 py-1 text-xs text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10px] text-white/50 mb-0.5">1-Sentence Story Summary</label>
          <textarea
            rows={2}
            value={series.synopsis}
            onChange={(e) => onChange({ ...series, synopsis: e.target.value })}
            className="w-full bg-white/5 border border-white/10 rounded px-2.5 py-1.5 text-xs text-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] text-white/50 mb-0.5">YouTube Trailer Link (Optional)</label>
            <input
              type="text"
              value={series.trailerYoutubeUrl || ''}
              onChange={(e) => onChange({ ...series, trailerYoutubeUrl: e.target.value })}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full bg-white/5 border border-white/10 rounded px-2.5 py-1 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] text-white/50 mb-0.5">Fallback MP4 Video URL</label>
            <input
              type="text"
              value={series.trailerFallbackVideoUrl}
              onChange={(e) => onChange({ ...series, trailerFallbackVideoUrl: e.target.value })}
              className="w-full bg-white/5 border border-white/10 rounded px-2.5 py-1 text-xs text-white"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// TAB 5 — BACKGROUND MANGA WALL SLOTS
// -----------------------------------------------------------------------------
const TabMangaPanels: React.FC<{
  data: SiteData;
  updateData: (updater: (prev: SiteData) => SiteData) => void;
  availablePanelImages: string[];
  dirHandle?: any;
}> = ({ data, updateData, availablePanelImages, dirHandle }) => {
  const panels = data.backgroundWall.panels;
  const fileRef = useRef<HTMLInputElement>(null);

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
    if (!file) return;
    const url = await uploadImageFile(file, 'panels', dirHandle);
    updateData((prev) => ({
      ...prev,
      backgroundWall: { panels: [...prev.backgroundWall.panels, url] },
    }));
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold font-['Big_Shoulders_Display'] uppercase tracking-wider text-white">
            Background Manga Wall Panels
          </h2>
          <p className="text-xs text-white/60 mt-1">
            Manage the interlocking comic panels projected onto the 3D background wall ({panels.length} panels in rotation).
          </p>
        </div>
        <div>
          <input
            type="file"
            accept="image/*"
            ref={fileRef}
            className="hidden"
            onChange={handleUploadPanel}
          />
          <button
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E61E32] hover:bg-[#ff2b41] text-xs font-bold uppercase tracking-wider text-white transition-all shadow-md"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload New Panel</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
        {panels.map((imgUrl, idx) => {
          const rawName = imgUrl.split('?')[0].split('/').pop() || `panel_${idx + 1}`;
          return (
            <div
              key={idx}
              className="bg-[#0e0e16] border border-white/10 rounded-lg p-2.5 flex flex-col gap-2 group hover:border-white/20 transition-all"
            >
              <div className="aspect-[3/4] w-full rounded bg-black/60 overflow-hidden relative border border-white/5">
                <img
                  src={imgUrl}
                  alt={rawName}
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
                    className="p-1 rounded hover:bg-white/10 disabled:opacity-20 text-white/60 hover:text-white"
                    title="Move Left"
                  >
                    <ChevronLeft className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => movePanel(idx, idx + 1)}
                    disabled={idx === panels.length - 1}
                    className="p-1 rounded hover:bg-white/10 disabled:opacity-20 text-white/60 hover:text-white"
                    title="Move Right"
                  >
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
                <button
                  onClick={() => removePanel(idx)}
                  className="p-1 rounded hover:bg-red-500/20 text-white/40 hover:text-red-400"
                  title="Remove Panel"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
