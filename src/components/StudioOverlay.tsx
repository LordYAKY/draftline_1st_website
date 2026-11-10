import React, { useState, useRef } from 'react';
import { Play } from 'lucide-react';
import { SeriesDetail } from './SeriesModal';
import { ShaderDivider } from './ShaderDivider';
import { OrbitalWheelGallery } from './OrbitalWheelGallery';
import { siteConfig } from '../config/siteConfig';

interface StudioOverlayProps {
  onOpenShowreel: () => void;
  onOpenSeries: (series: SeriesDetail) => void;
  onOpenContact: () => void;
  onHoverSeries?: (color: string) => void;
}

export interface ExtendedSeriesDetail extends SeriesDetail {
  previewMeta: string;
  partnerOrCredit?: string;
}

const PREVIEW_POSTERS: Record<string, string> = {
  'crimson-eclipse': 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=1280&q=80',
  'valkyrie-nine': 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=1280&q=80',
  'ghost-runner': 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1280&q=80',
  'void-drifter': 'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=1280&q=80',
  'ashen-crown': 'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=1280&q=80',
  'solaris-blade': 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1280&q=80',
};

// ---------------------------------------------------------------------------
// Series Title Button: Clean, Independent Interactive Button (Zero Cut-Off Boxes!)
// ---------------------------------------------------------------------------
interface SeriesTitleButtonProps {
  series: ExtendedSeriesDetail;
  isActive: boolean;
  onHover: () => void;
  onClick: () => void;
}

const SeriesTitleButton: React.FC<SeriesTitleButtonProps> = ({
  series,
  isActive,
  onHover,
  onClick,
}) => {
  return (
    <button
      type="button"
      onMouseEnter={onHover}
      onClick={onClick}
      className="series-title-btn group relative w-fit bg-transparent border-0 p-0 m-0 overflow-visible text-left cursor-pointer select-none transition-all duration-300 ease-out focus:outline-none"
      style={{
        transform: isActive ? 'translateX(16px) skewX(-6deg)' : 'translateX(0px) skewX(0deg)',
      }}
    >
      <span
        className="font-shoulders text-4xl sm:text-6xl font-extrabold tracking-wide uppercase inline-block transition-all duration-300 select-none pr-8 py-1"
        style={{
          color: isActive ? '#FFFFFF' : 'rgba(255, 255, 255, 0.88)',
          backgroundImage: isActive
            ? `linear-gradient(110deg, #FFFFFF 0%, ${series.color} 35%, #FFFFFF 65%, ${series.color} 100%)`
            : 'none',
          backgroundSize: '200% auto',
          WebkitBackgroundClip: isActive ? 'text' : undefined,
          backgroundClip: isActive ? 'text' : undefined,
          WebkitTextFillColor: isActive ? 'transparent' : 'white',
          filter: isActive
            ? `drop-shadow(0 0 22px ${series.color}) drop-shadow(0 0 45px ${series.color}88)`
            : 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.9))',
          animation: isActive ? 'anime-title-sheen 2.2s linear infinite' : 'none',
        }}
      >
        {series.title}
      </span>
    </button>
  );
};

export const StudioOverlay: React.FC<StudioOverlayProps> = ({
  onOpenShowreel,
  onOpenSeries,
  onOpenContact,
  onHoverSeries,
}) => {
  // STRICT: Initial state is null on page load (NEVER default to CRIMSON ECLIPSE!)
  const [hoveredSeries, setHoveredSeries] = useState<ExtendedSeriesDetail | null>(null);
  const leaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Dynamically map all works from siteConfig (supports 4, 6, or 15+ series!)
  const seriesList: ExtendedSeriesDetail[] = siteConfig.streamingSection.series.map((s) => ({
    ...s,
    genre: s.category,
    format: s.category.toUpperCase(),
    episodes: s.episodesOrLength,
    status: 'Now Streaming',
    previewMeta: `${s.category}  |  ${s.episodesOrLength}`,
    partnerOrCredit: s.partnerOrCredit,
  }));

  const activeSeries = hoveredSeries || seriesList[0];

  // Hover with instant cancel of pending leave timer
  const handleSeriesHover = (item: ExtendedSeriesDetail) => {
    if (leaveTimeoutRef.current) {
      clearTimeout(leaveTimeoutRef.current);
      leaveTimeoutRef.current = null;
    }
    setHoveredSeries(item);
    onHoverSeries?.(item.color);
  };

  // Touch-to-preview on mobile vs direct open on desktop
  const handleTitleClick = (item: ExtendedSeriesDetail) => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    if (isMobile) {
      if (activeSeries.id === item.id) {
        onOpenSeries(item);
      } else {
        handleSeriesHover(item);
      }
    } else {
      handleSeriesHover(item);
      onOpenSeries(item);
    }
  };

  // Debounced leave on parent list container (250ms gap tolerance)
  const handleListMouseLeave = () => {
    if (leaveTimeoutRef.current) clearTimeout(leaveTimeoutRef.current);
    leaveTimeoutRef.current = setTimeout(() => {
      setHoveredSeries(null);
      onHoverSeries?.('#FF1E38');
    }, 250);
  };

  return (
    <div className="relative z-10 w-full pointer-events-none text-[#F5F0E6]">
      {/* ========================================================================= */}
      {/* SECTION 1: HERO -> Dead-Center Framing (Watch Showreel Modal)             */}
      {/* ========================================================================= */}
      <section
        id="section-01"
        className="relative min-h-screen pt-24 pb-14 flex flex-col items-center justify-center px-[6vw] py-14 pointer-events-none"
      >
        {/* Soft Centered Radial Dark Vignette Behind Typography */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(5,5,8,0.75)_0%,transparent_70%)] pointer-events-none" />

        <div className="relative z-10 w-full max-w-4xl flex flex-col items-center justify-center text-center mx-auto pointer-events-auto">
          {/* Centered Headline (Brush Subtitle Removed for Section 1 Only) */}
          <h1 className="anime-title text-6xl sm:text-8xl md:text-9xl text-white tracking-wide text-center">
            {siteConfig.heroSection.headline}
          </h1>

          {/* Centered Description Directly Underneath Headline */}
          <p className="text-base sm:text-lg text-[#F5F0E6]/90 max-w-xl mx-auto text-center mt-5 font-outfit leading-relaxed">
            {siteConfig.heroSection.description}
          </p>

          {/* Centered CTA Button Directly Underneath Description */}
          <button
            onClick={onOpenShowreel}
            className="mt-9 mx-auto inline-flex items-center gap-3 px-8 py-4 bg-[#FF1E38] text-white font-shoulders font-black tracking-wider text-xl uppercase hover:bg-white hover:text-black transition-colors cursor-pointer rounded-none border-2 border-white shadow-[6px_6px_0px_#000000]"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>{siteConfig.heroSection.ctaButtonText}</span>
          </button>
        </div>
      </section>

      {/* Section Divider 1: WebGL GLSL Ribbon (LEFT -> RIGHT) & Slash Angle */}
      <ShaderDivider
        accentColor="#FF1E38"
        direction="ltr"
        prevSectionId="section-01"
        nextSectionId="section-02"
      />

      {/* ========================================================================= */}
      {/* SECTION 2: PRODUCTION ARCHIVE -> 3D Single Continuous Wheel Loop           */}
      {/* ========================================================================= */}
      <section
        id="section-02"
        className="relative min-h-screen py-24 flex flex-col justify-center px-[6vw] pointer-events-none overflow-hidden"
      >
        {/* Full-height dark atmospheric shadow gradient behind Section 2 left text */}
        <div className="absolute inset-y-0 left-0 w-full md:w-[52vw] bg-gradient-to-r from-[#050508] via-[#050508]/85 to-transparent pointer-events-none z-[15]" />

        {/* 100% Full-Section 3D Wheel Canvas (absolute inset-0 w-full h-full z-10) — Zero Clipping! */}
        <div className="absolute inset-0 w-full h-full z-10 pointer-events-none">
          <OrbitalWheelGallery />
        </div>

        {/* Left Column: Atmospheric Studio Copy (compact on mobile, stacked nicely) */}
        <div className="relative z-20 max-w-xl pointer-events-none space-y-4 text-left w-fit pt-0 px-0">
          <div className="space-y-2 pointer-events-auto">
            <h2 className="anime-title text-5xl sm:text-7xl md:text-8xl lg:text-9xl text-white tracking-wide">
              {siteConfig.bigScreenSection.headline}
            </h2>
            <div className="brush-text text-2xl sm:text-4xl md:text-5xl text-[#FF1E38]">
              {siteConfig.bigScreenSection.brushSubtitle}
            </div>
          </div>

          <p className="text-sm sm:text-base md:text-lg text-[#F5F0E6]/90 font-outfit leading-relaxed pointer-events-auto max-w-lg mx-auto md:mx-0">
            {siteConfig.bigScreenSection.description}
          </p>
        </div>
      </section>

      {/* Section Divider 2: WebGL GLSL Dynamic Wedge (RIGHT -> LEFT) & Studio Molten Orange */}
      <ShaderDivider
        accentColor="#FF5500"
        direction="rtl"
        prevSectionId="section-02"
        nextSectionId="section-03"
      />

      {/* ========================================================================= */}
      {/* SECTION 3: LATEST WORLDS -> Slide-In Left Preview + Now Streaming Buttons  */}
      {/* ========================================================================= */}
      <section
        id="section-03"
        className="relative min-h-screen py-28 flex flex-col justify-center px-[6vw] pointer-events-none overflow-hidden"
      >
        {/* Soft full-section dark gradient backdrop on the right column behind Now Streaming */}
        <div className="absolute inset-y-0 right-0 w-full md:w-4/5 lg:w-3/5 bg-gradient-to-l from-[#050508]/95 via-[#050508]/80 to-transparent pointer-events-none" />

        <div className="relative z-10 w-full flex flex-row items-center justify-between gap-[5vw]">
          {/* LEFT SIDE: Clean 120FPS Hardware-Accelerated 16:9 Preview Showcase Card */}
          <div className="flex flex-col w-[38vw] max-w-[560px] shrink-0 relative select-none">
            <div
              onClick={() => onOpenSeries(activeSeries)}
              className="relative w-full aspect-video rounded-xl overflow-hidden bg-[#07070D] border border-white/10 shadow-[0_25px_80px_rgba(0,0,0,0.95)] cursor-pointer select-none group will-change-transform"
            >
              {/* Stacked preloaded img layers with smooth GPU CSS transitions */}
              {seriesList.map((item) => {
                const isActive = activeSeries.id === item.id;
                return (
                  <img
                    key={item.id}
                    src={item.previewImage || PREVIEW_POSTERS[item.id] || PREVIEW_POSTERS['crimson-eclipse']}
                    alt={item.title}
                    className="absolute inset-0 w-full h-full object-cover will-change-transform"
                    style={{
                      opacity: isActive ? 1 : 0,
                      transform: isActive ? 'scale(1.0)' : 'scale(1.05)',
                      transition: 'opacity 0.45s ease-out, transform 0.65s cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  />
                );
              })}

              {/* Subtle dark bottom-left gradient vignette inside the image */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(to top, rgba(5,5,8,0.92) 0%, rgba(5,5,8,0.45) 45%, transparent 75%)',
                }}
              />

              {/* Crisp frameless typography showing ONLY Title & Format + Partner Credit */}
              <div className="preview-card-caption absolute bottom-5 left-6 right-6 pointer-events-none select-none z-10 flex flex-col justify-end">
                <h3 className="preview-card-title font-shoulders font-black text-3xl sm:text-4xl lg:text-5xl text-white tracking-wider uppercase leading-none drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)]">
                  {activeSeries.title}
                </h3>
                <div
                  className="preview-card-meta font-outfit text-xs sm:text-sm font-semibold tracking-wide uppercase mt-2 flex items-center gap-2 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] whitespace-nowrap"
                  style={{ color: activeSeries.color }}
                >
                  <span className="whitespace-nowrap flex-shrink-0">{activeSeries.category}</span>
                  <span className="text-white/40">—</span>
                  <span className="text-white/85">
                    {activeSeries.partnerOrCredit ? activeSeries.partnerOrCredit : 'With Draftline Studio'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT SIDE: Now Streaming Titles (Zero Cut-Off Canvas, Zero Stuck Hover!) */}
          <div className="relative w-[44vw] max-w-[600px] shrink-0 pointer-events-auto space-y-4 text-left">
            <div className="space-y-1">
              <h2 className="anime-title text-5xl sm:text-7xl md:text-8xl lg:text-9xl text-white">
                {siteConfig.streamingSection.headline}
              </h2>
              <div className="brush-text text-2xl sm:text-4xl text-[#FFB800]">
                {siteConfig.streamingSection.brushSubtitle}
              </div>
            </div>

            <p className="text-sm sm:text-base text-[#F5F0E6]/90 font-outfit">
              {siteConfig.streamingSection.description}
            </p>

            {/* Parent list container with debounced mouse leave */}
            <div
              onMouseLeave={handleListMouseLeave}
              className="series-list-container flex flex-col gap-3 pt-2"
            >
              {seriesList.map((item) => (
                <SeriesTitleButton
                  key={item.id}
                  series={item}
                  isActive={activeSeries.id === item.id}
                  onHover={() => handleSeriesHover(item)}
                  onClick={() => handleTitleClick(item)}
                />
              ))}
            </div>

            <style>{`
              @keyframes anime-title-sheen {
                0% { background-position: 0% 50%; }
                100% { background-position: 200% 50%; }
              }
            `}</style>
          </div>
        </div>
      </section>

      {/* Section Divider 3: 64px WebGL GLSL Ribbon (LEFT -> RIGHT) & Physical Slicing */}
      <ShaderDivider
        accentColor="#FF1E38"
        direction="ltr"
        prevSectionId="section-03"
        nextSectionId="section-04"
      />

      {/* ========================================================================= */}
      {/* SECTION 4: CALL TO ACTION (Centered Title Block & Bottom-Up Dark Gradient) */}
      {/* ========================================================================= */}
      <section
        id="section-04"
        className="relative min-h-screen pt-28 pb-20 flex flex-col items-center justify-center px-[6vw] py-14 pointer-events-none"
      >
        {/* Bottom-Up Dark Atmospheric Gradient Rising From the Bottom Upward */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#050508] via-[#050508]/88 to-transparent pointer-events-none" />

        <div className="relative z-10 w-full max-w-4xl flex flex-col items-center justify-center text-center mx-auto pointer-events-auto">
          {/* Entire Title Block is the Interactive Trigger — Dead Center */}
          <div
            onClick={onOpenContact}
            className="group cursor-pointer space-y-3 transition-all duration-300 hover:scale-[1.02] origin-center select-none flex flex-col items-center text-center"
          >
            <h2 className="anime-title text-6xl sm:text-8xl md:text-9xl text-white group-hover:text-[#FF1E38] transition-colors drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)] text-center">
              {siteConfig.contactSection.headline}
            </h2>
            <div className="brush-text text-3xl sm:text-5xl text-[#FFB800] group-hover:text-white transition-colors text-center">
              {siteConfig.contactSection.brushSubtitle}
            </div>

            <p className="text-base sm:text-lg text-[#F5F0E6]/90 max-w-xl font-outfit leading-relaxed pt-1 text-center">
              {siteConfig.contactSection.description}
            </p>
          </div>
        </div>

        {/* Frameless Concept & Commission Credit */}
        <div className="relative z-10 mt-16 sm:mt-24 text-center pointer-events-auto select-none">
          <a
            href={siteConfig.promoBanner?.url || 'https://contra.com'}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative inline-flex flex-wrap items-center justify-center gap-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-white/40 hover:text-white transition-colors duration-300"
          >
            <span>Concept by Yaki Fuyumi</span>
            <span className="text-[#E61E32]">—</span>
            <span>Sample Visuals For Layout Demonstration</span>
            <span className="text-[#E61E32]">—</span>
            <span className="text-white/75 group-hover:text-[#FFB800] transition-colors duration-300">
              Commission on Contra ↗
            </span>
            {/* Sleek bottom laser line on hover */}
            <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-3/4 h-[1.5px] bg-gradient-to-r from-transparent via-[#E61E32] to-transparent scale-x-0 group-hover:scale-x-100 transition-transform duration-300 origin-center" />
          </a>
        </div>
      </section>
    </div>
  );
};

export default StudioOverlay;
