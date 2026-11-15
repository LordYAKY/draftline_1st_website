import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { Play } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SeriesDetail } from './SeriesModal';
import { ShaderDivider } from './ShaderDivider';
import { OrbitalWheelGallery } from './OrbitalWheelGallery';
import { PreviewLinkShader } from './PreviewLinkShader';
import { useSiteData } from '../context/SiteDataContext';
import { useLockedScreenHeight } from '../utils/useLockedScreenHeight';

gsap.registerPlugin(ScrollTrigger);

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

// Memoized WebGL children so series hover state in StudioOverlay never triggers reconciliation
const MemoShaderDivider = React.memo(ShaderDivider);
const MemoOrbitalWheelGallery = React.memo(OrbitalWheelGallery);
const MemoPreviewLinkShader = React.memo(PreviewLinkShader);

// ---------------------------------------------------------------------------
// Series Title Button: Compositor-Only Glow + Sheen (Zero Per-Frame Filter Repaint)
// ---------------------------------------------------------------------------
interface SeriesTitleButtonProps {
  series: ExtendedSeriesDetail;
  isActive: boolean;
  onHover: (series: ExtendedSeriesDetail) => void;
  onClick: (series: ExtendedSeriesDetail) => void;
}

const SeriesTitleButton: React.FC<SeriesTitleButtonProps> = React.memo(({
  series,
  isActive,
  onHover,
  onClick,
}) => {
  return (
    <button
      type="button"
      onMouseEnter={() => onHover(series)}
      onClick={() => onClick(series)}
      className={`series-title-btn group relative block w-fit max-w-full bg-transparent border-0 p-0 m-0 overflow-visible text-left cursor-pointer select-none focus:outline-none appearance-none ${isActive ? 'active transition-transform duration-300 ease-out' : ''}`}
      style={
        isActive
          ? { transform: 'translateX(16px) skewX(-6deg)' }
          : undefined
      }
    >
      <span
        className="relative block font-shoulders text-[3.5vw] leading-[1.05] lg:text-6xl lg:leading-[1.0] font-extrabold tracking-wide uppercase select-none pr-8 py-1 text-white"
        style={{
          color: '#FFFFFF',
          textShadow: isActive
            ? `0 0 22px ${series.color}, 0 0 42px ${series.color}88`
            : undefined,
        }}
      >
        {series.title}
      </span>
      {isActive && (
        <span
          aria-hidden="true"
          className="font-shoulders text-[3.5vw] leading-[1.05] lg:text-6xl lg:leading-[1.0] font-extrabold tracking-wide uppercase block pr-8 py-1 absolute inset-0 pointer-events-none select-none"
          style={{
            backgroundImage: `linear-gradient(110deg, #FFFFFF 0%, ${series.color} 35%, #FFFFFF 65%, ${series.color} 100%)`,
            backgroundSize: '200% auto',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            animation: 'anime-title-sheen 2.2s linear infinite',
          }}
        >
          {series.title}
        </span>
      )}
    </button>
  );
});

export const StudioOverlay: React.FC<StudioOverlayProps> = ({
  onOpenShowreel,
  onOpenSeries,
  onOpenContact,
  onHoverSeries,
}) => {
  const { data, themeColors } = useSiteData();
  const primaryAccent = themeColors?.primaryAccent || '#FF1E38';
  const secondaryAccent = themeColors?.secondaryAccent || '#FFB800';
  const dividerColor = themeColors?.dividerColor || primaryAccent;

  const [hoveredSeriesId, setHoveredSeriesId] = useState<string | null>(null);
  const [prevSeries, setPrevSeries] = useState<ExtendedSeriesDetail | null>(null);
  const leaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const crossfadeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lockedHeight = useLockedScreenHeight();
  const section3ContainerRef = useRef<HTMLElement>(null);
  const previewColumnRef = useRef<HTMLDivElement>(null);
  const rightListRef = useRef<HTMLDivElement>(null);
  const updatePreviewFollowRef = useRef<(() => void) | null>(null);
  const currentOffsetRef = useRef<number>(0);

  // Rock-solid scroll follower for Left Preview Window:
  // Strictly clamped below top navbar clearance and safely above red ShaderDivider
  useEffect(() => {
    let rafId = 0;
    const updatePreviewFollow = () => {
      const secEl = section3ContainerRef.current;
      const colEl = previewColumnRef.current;
      if (secEl && colEl) {
        const secRect = secEl.getBoundingClientRect();
        const listRect = rightListRef.current?.getBoundingClientRect();
        const colHeight = colEl.offsetHeight;

        // Adaptive top clearance below navbar across all screens
        // On laptops (height <= 850px), use 88px topPad to ensure clearance below the 84px logo while keeping ample travel room
        const isLaptop = window.innerHeight <= 850 && window.innerWidth >= 1024;
        const topPad =
          window.innerWidth < 1024
            ? 64
            : isLaptop
            ? 88
            : Math.min(104, Math.max(88, Math.round(window.innerHeight * 0.11)));

        // Generous bottom margin above the red ShaderDivider
        const bottomMargin =
          window.innerWidth < 1024
            ? 72
            : isLaptop
            ? 80
            : 112;

        // Current offset applied to element
        const currentY = currentOffsetRef.current || 0;
        // Un-transformed natural viewport top of colEl
        const colNaturalTop = colEl.getBoundingClientRect().top - currentY;

        // Desired position in viewport: stick at topPad once scrolled past natural top
        const targetViewportTop = Math.max(colNaturalTop, topPad);

        // Effective bottom boundary (cannot exceed bottom of section minus margin, nor bottom of list)
        const secBottomLimit = secRect.bottom - bottomMargin;
        const listBottomLimit = listRect ? listRect.bottom : secBottomLimit;
        const effectiveBottom = Math.min(secBottomLimit, listBottomLimit);

        // Maximum allowed top in viewport so bottom never crosses divider or list
        const maxViewportTop = effectiveBottom - colHeight;

        // Clamp viewport top between natural top and bottom limit
        const clampedViewportTop = Math.min(targetViewportTop, maxViewportTop);
        const finalOffset = Math.max(0, clampedViewportTop - colNaturalTop);

        currentOffsetRef.current = finalOffset;
        colEl.style.transform = `translate3d(0, ${finalOffset}px, 0)`;
      }
      rafId = 0;
    };
    updatePreviewFollowRef.current = updatePreviewFollow;

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(updatePreviewFollow);
    };

    // 1. Window scroll & resize
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    // 2. ScrollTrigger: App.tsx routes lenis.on('scroll', ScrollTrigger.update)
    // Ensures every Lenis smooth-scroll frame on laptops/desktops updates preview travel
    let st: ScrollTrigger | null = null;
    if (section3ContainerRef.current) {
      st = ScrollTrigger.create({
        trigger: section3ContainerRef.current,
        start: 'top bottom',
        end: 'bottom top',
        onUpdate: () => onScroll(),
      });
    }

    // 3. Resolve window.__lenis mount race condition: poll/attach as soon as App.tsx initializes Lenis
    let lenisAttached = false;
    let lenisTimer: ReturnType<typeof setInterval> | null = null;
    const attachLenis = () => {
      const lenis = (window as any).__lenis;
      if (lenis && !lenisAttached) {
        lenisAttached = true;
        lenis.on('scroll', onScroll);
        if (lenisTimer) {
          clearInterval(lenisTimer);
          lenisTimer = null;
        }
        return true;
      }
      return false;
    };

    if (!attachLenis()) {
      lenisTimer = setInterval(attachLenis, 100);
      setTimeout(() => {
        if (lenisTimer) clearInterval(lenisTimer);
      }, 4000);
    }

    // 4. Observe size changes of section, preview card, and list
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => onScroll());
      if (section3ContainerRef.current) ro.observe(section3ContainerRef.current);
      if (previewColumnRef.current) ro.observe(previewColumnRef.current);
      if (rightListRef.current) ro.observe(rightListRef.current);
    }

    updatePreviewFollow();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (lenisTimer) clearInterval(lenisTimer);
      (window as any).__lenis?.off?.('scroll', onScroll);
      if (st) st.kill();
      if (ro) ro.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (leaveTimeoutRef.current) clearTimeout(leaveTimeoutRef.current);
      if (crossfadeTimeoutRef.current) clearTimeout(crossfadeTimeoutRef.current);
    };
  }, []);

  const seriesList: ExtendedSeriesDetail[] = useMemo(
    () =>
      (data.streamingSection.series || []).map((s) => ({
        ...s,
        genre: s.category,
        format: s.category.toUpperCase(),
        episodes: s.episodesOrLength,
        status: 'Now Streaming',
        previewMeta: `${s.category}  |  ${s.episodesOrLength}`,
        partnerOrCredit: s.partnerOrCredit,
      })),
    [data.streamingSection.series]
  );

  const activeSeries: ExtendedSeriesDetail | undefined = useMemo(() => {
    if (seriesList.length === 0) return undefined;
    if (!hoveredSeriesId) return seriesList[0];
    return seriesList.find((s) => s.id === hoveredSeriesId) || seriesList[0];
  }, [seriesList, hoveredSeriesId]);

  // Update preview travel whenever activeSeries changes (since 2-line vs 4-line descriptions change colHeight)
  useEffect(() => {
    updatePreviewFollowRef.current?.();
  }, [activeSeries]);

  const activeSeriesRef = useRef<ExtendedSeriesDetail | undefined>(activeSeries);
  activeSeriesRef.current = activeSeries;

  const transitionToSeries = useCallback(
    (nextItem: ExtendedSeriesDetail) => {
      const current = activeSeriesRef.current;
      if (current && current.id !== nextItem.id) {
        setPrevSeries(current);
        if (crossfadeTimeoutRef.current) clearTimeout(crossfadeTimeoutRef.current);
        crossfadeTimeoutRef.current = setTimeout(() => {
          setPrevSeries(null);
        }, 500);
      }
      setHoveredSeriesId(nextItem.id);
      onHoverSeries?.(nextItem.color);
    },
    [onHoverSeries]
  );

  const handleSeriesHover = useCallback(
    (item: ExtendedSeriesDetail) => {
      if (leaveTimeoutRef.current) {
        clearTimeout(leaveTimeoutRef.current);
        leaveTimeoutRef.current = null;
      }
      transitionToSeries(item);
    },
    [transitionToSeries]
  );

  const handleOpenSeriesSafe = useCallback(
    (item: ExtendedSeriesDetail) => {
      if (leaveTimeoutRef.current) {
        clearTimeout(leaveTimeoutRef.current);
        leaveTimeoutRef.current = null;
      }
      if (crossfadeTimeoutRef.current) {
        clearTimeout(crossfadeTimeoutRef.current);
        crossfadeTimeoutRef.current = null;
      }
      onOpenSeries(item);
    },
    [onOpenSeries]
  );

  const handleTitleClick = useCallback(
    (item: ExtendedSeriesDetail) => {
      const isTouchDevice =
        typeof window !== 'undefined' &&
        (window.matchMedia('(hover: none), (pointer: coarse)').matches || window.innerWidth < 1024);

      if (isTouchDevice) {
        if (activeSeriesRef.current?.id === item.id) {
          handleOpenSeriesSafe(item);
        } else {
          handleSeriesHover(item);
        }
      } else {
        handleSeriesHover(item);
        handleOpenSeriesSafe(item);
      }
    },
    [handleSeriesHover, handleOpenSeriesSafe]
  );

  const handleListMouseLeave = useCallback(() => {
    // If on a touch/mobile device, do NOT schedule mouse leave fade-out behind the modal
    if (typeof window !== 'undefined') {
      const isTouch =
        window.matchMedia('(hover: none), (pointer: coarse)').matches ||
        window.innerWidth < 1024 ||
        'ontouchstart' in window;
      if (isTouch) return;
    }
    if (leaveTimeoutRef.current) clearTimeout(leaveTimeoutRef.current);
    leaveTimeoutRef.current = setTimeout(() => {
      const first = seriesList[0];
      if (first && activeSeriesRef.current && activeSeriesRef.current.id !== first.id) {
        setPrevSeries(activeSeriesRef.current);
        if (crossfadeTimeoutRef.current) clearTimeout(crossfadeTimeoutRef.current);
        crossfadeTimeoutRef.current = setTimeout(() => setPrevSeries(null), 500);
      }
      setHoveredSeriesId(null);
      onHoverSeries?.(primaryAccent);
    }, 250);
  }, [seriesList, onHoverSeries, primaryAccent]);

  return (
    <main className="relative z-10 w-full pointer-events-auto text-[#F5F0E6]">
      <style>{`
        @keyframes anime-title-sheen {
          0% { background-position: 0% 50%; }
          100% { background-position: 200% 50%; }
        }
      `}</style>

      {/* Continuous Full-Page Dark Atmospheric Backdrop (Locked height prevents address-bar jump) */}
      <div
        className="pointer-events-none bg-gradient-to-b from-[#050508]/30 via-[#050508]/15 to-[#050508]/40 will-change-transform"
        style={{
          position: 'fixed',
          top: '-140px',
          left: '-10px',
          width: 'calc(100vw + 20px)',
          height: `${lockedHeight}px`,
          pointerEvents: 'none',
          transform: 'translateZ(0)',
          WebkitTransform: 'translateZ(0)',
          zIndex: 0,
        }}
      />

      {/* ========================================================================= */}
      {/* SECTION 1: HERO -> Dead-Center Framing (Watch Showreel Modal)             */}
      {/* ========================================================================= */}
      <section
        id="section-01"
        className="relative min-h-screen my-0 pt-24 pb-14 flex flex-col items-center justify-center px-[6vw] py-14 pointer-events-auto"
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(5,5,8,0.75)_0%,transparent_70%)] pointer-events-none" />

        <div className="relative z-10 w-full max-w-4xl flex flex-col items-center justify-center text-center mx-auto pointer-events-auto">
          <h1 className="anime-title text-6xl sm:text-8xl md:text-9xl xl:text-[6.8rem] text-white tracking-wide text-center">
            {data.heroSection.headline}
          </h1>

          <p className="text-base sm:text-lg xl:text-xl text-[#F5F0E6]/90 max-w-xl mx-auto text-center mt-5 font-outfit leading-relaxed">
            {data.heroSection.description}
          </p>

          <button
            onClick={onOpenShowreel}
            style={{ backgroundColor: primaryAccent }}
            className="mt-9 mx-auto inline-flex items-center gap-3 px-8 py-4 text-white font-shoulders font-black tracking-wider text-xl uppercase hover:!bg-white hover:text-black transition-colors cursor-pointer rounded-none border-2 border-white shadow-[6px_6px_0px_#000000]"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>{data.heroSection.ctaButtonText}</span>
          </button>
        </div>
      </section>

      {/* Section Divider 1 */}
      <MemoShaderDivider
        accentColor={dividerColor}
        direction="ltr"
        prevSectionId="section-01"
        nextSectionId="section-02"
      />

      {/* ========================================================================= */}
      {/* SECTION 2: PRODUCTION ARCHIVE -> 3D Single Continuous Wheel Loop           */}
      {/* ========================================================================= */}
      <section
        id="section-02"
        className="bg-transparent relative z-20 min-h-screen w-full my-0 py-24 flex flex-col justify-center px-[6vw] pointer-events-auto overflow-visible"
      >
        <div className="absolute inset-y-0 left-0 w-[48vw] bg-gradient-to-r from-[#050508] via-[#050508]/85 to-transparent pointer-events-none z-10 [mask-image:linear-gradient(to_bottom,transparent_0%,black_72px,black_calc(100%-72px),transparent_100%)]" />

        <div
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', minHeight: '100vh', zIndex: 30 }}
          className="absolute inset-0 w-full h-full min-h-screen select-none overflow-visible flex items-center justify-center pointer-events-none z-30"
        >
          <MemoOrbitalWheelGallery />
        </div>

        <div className="relative z-40 max-w-xl pointer-events-none space-y-4 text-left w-fit pt-0 px-0 max-lg:pt-12">
          <div className="space-y-2 pointer-events-auto">
            <h2 className="anime-title text-5xl sm:text-7xl md:text-8xl lg:text-9xl text-white tracking-wide max-w-[8.5ch]">
              {data.bigScreenSection.headline}
            </h2>
            <div
              className="brush-text text-2xl sm:text-4xl md:text-5xl"
              style={{ color: primaryAccent }}
            >
              {data.bigScreenSection.brushSubtitle}
            </div>
          </div>

          <p className="text-sm sm:text-base md:text-lg text-[#F5F0E6]/90 font-outfit leading-relaxed pointer-events-auto max-w-lg mx-auto md:mx-0">
            {data.bigScreenSection.description}
          </p>
        </div>
      </section>

      {/* Section Divider 2 */}
      <MemoShaderDivider
        accentColor={dividerColor}
        direction="rtl"
        prevSectionId="section-02"
        nextSectionId="section-03"
      />

      {/* ========================================================================= */}
      {/* SECTION 3: LATEST WORLDS -> 2-Layer Crossfade Preview + Now Streaming      */}
      {/* ========================================================================= */}
      <section
        ref={section3ContainerRef}
        id="section-03"
        className="relative min-h-screen my-0 pt-28 pb-52 flex flex-col justify-start px-[6vw] pointer-events-auto overflow-visible"
      >
        <div className="absolute inset-y-0 right-0 w-full md:w-4/5 lg:w-3/5 bg-gradient-to-l from-[#050508]/95 via-[#050508]/80 to-transparent pointer-events-none [mask-image:linear-gradient(to_bottom,transparent_0%,black_72px,black_calc(100%-72px),transparent_100%)]" />

        <div className="relative z-10 w-full flex flex-col md:flex-row items-start justify-between gap-8 md:gap-[5vw] overflow-visible">
          {/* LEFT SIDE: 2-Layer GPU Preview Showcase Card (Ref translate3d follow on ALL devices & enlarged on 1920px+) */}
          {activeSeries && (
            <div
              ref={previewColumnRef}
              className="streaming-preview-col self-start h-fit flex flex-col max-lg:w-[32vw] max-lg:max-w-[260px] md:w-[38vw] md:max-w-[560px] min-[1920px]:w-[45vw] min-[1920px]:max-w-[760px] shrink-0 relative select-none z-20 will-change-transform"
            >
              <div
                onClick={() => handleOpenSeriesSafe(activeSeries)}
                className="relative w-full aspect-video rounded-xl overflow-hidden bg-[#07070D] border border-white/10 shadow-[0_25px_80px_rgba(0,0,0,0.95)] cursor-pointer select-none group"
              >
                {/* Outgoing previous image (fades out) */}
                {prevSeries && prevSeries.id !== activeSeries.id && (
                  <img
                    key={`prev-${prevSeries.id}`}
                    src={prevSeries.previewImage || ''}
                    alt=""
                    decoding="async"
                    className="absolute inset-0 w-full h-full object-cover opacity-0 scale-105 transition-all duration-500 ease-out pointer-events-none"
                  />
                )}

                {/* Active foreground image */}
                <img
                  key={`active-${activeSeries.id}`}
                  src={activeSeries.previewImage || ''}
                  alt={activeSeries.title}
                  decoding="async"
                  className="absolute inset-0 w-full h-full object-cover opacity-100 scale-100 transition-all duration-500 ease-out animate-fadeIn"
                />

                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(to top, rgba(5,5,8,0.92) 0%, rgba(5,5,8,0.45) 45%, transparent 75%)',
                  }}
                />

                <div className="preview-card-caption absolute bottom-5 left-6 right-6 pointer-events-none select-none z-10 flex flex-col justify-end">
                  <h3 className="preview-card-title font-shoulders font-black text-3xl sm:text-4xl lg:text-5xl min-[1920px]:text-6xl text-white tracking-wider uppercase leading-none drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)]">
                    {activeSeries.title}
                  </h3>
                </div>
              </div>

              {/* WebGL Shader Link Bridge & Dark Smoked-Glass Gradient Well */}
              <div className="relative w-full -mt-2 min-h-[85px] lg:min-h-[105px] flex flex-col justify-start overflow-visible">
                <MemoPreviewLinkShader
                  color={activeSeries.color}
                  triggerKey={activeSeries.id}
                  className="absolute inset-0 w-full h-full"
                />

                <div
                  key={activeSeries.id}
                  className="relative z-10 bg-gradient-to-b from-[#050508]/95 via-[#050508]/82 to-transparent backdrop-blur-md max-lg:backdrop-blur-none px-5 py-4 pointer-events-none transition-all duration-300 animate-fadeIn rounded-b-xl"
                >
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[7.5px] max-lg:text-[7.5px] lg:text-[11px] tracking-[0.06em] lg:tracking-wider leading-tight font-bold uppercase mb-1 font-outfit">
                    <span style={{ color: activeSeries.color }}>
                      {activeSeries.category}
                    </span>
                    <span className="text-white/40">—</span>
                    <span className="text-white/70">
                      {activeSeries.episodesOrLength}
                    </span>
                    {activeSeries.partnerOrCredit && (
                      <>
                        <span className="text-white/40">—</span>
                        <span className="text-white/70">
                          {activeSeries.partnerOrCredit}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="preview-synopsis max-lg:hidden text-white/85 text-[10px] lg:text-sm min-[1920px]:text-base min-[1920px]:max-w-lg leading-relaxed font-outfit max-w-md line-clamp-4 lg:line-clamp-5">
                    {activeSeries.synopsis}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* RIGHT SIDE: Now Streaming Titles */}
          <div className="relative w-full md:w-[44vw] max-w-[600px] shrink-0 pointer-events-auto space-y-4 text-left">
            <div className="space-y-1">
              <h2 className="anime-title text-5xl sm:text-7xl md:text-8xl lg:text-9xl text-white">
                {data.streamingSection.headline}
              </h2>
              <div
                className="brush-text text-2xl sm:text-4xl"
                style={{ color: secondaryAccent }}
              >
                {data.streamingSection.brushSubtitle}
              </div>
            </div>

            <p className="text-sm sm:text-base text-[#F5F0E6]/90 font-outfit">
              {data.streamingSection.description}
            </p>

            <div
              ref={rightListRef}
              onMouseLeave={handleListMouseLeave}
              className="series-list-container flex flex-col gap-3 pt-2 opacity-100"
              style={{ opacity: 1, visibility: 'visible' }}
            >
              {seriesList.map((item) => (
                <SeriesTitleButton
                  key={item.id}
                  series={item}
                  isActive={activeSeries?.id === item.id}
                  onHover={handleSeriesHover}
                  onClick={handleTitleClick}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section Divider 3 */}
      <MemoShaderDivider
        accentColor={dividerColor}
        direction="ltr"
        prevSectionId="section-03"
        nextSectionId="section-04"
      />

      {/* ========================================================================= */}
      {/* SECTION 4: CALL TO ACTION                                                 */}
      {/* ========================================================================= */}
      <section
        id="section-04"
        className="relative min-h-screen my-0 pt-28 pb-20 flex flex-col items-center justify-center px-[6vw] py-14 pointer-events-auto"
      >
        <div className="absolute inset-0 bg-gradient-to-t from-[#050508] via-[#050508]/88 to-transparent pointer-events-none" />

        <div className="relative z-10 w-full max-w-4xl flex flex-col items-center justify-center text-center mx-auto pointer-events-auto">
          <div
            onClick={onOpenContact}
            className="group cursor-pointer space-y-3 transition-transform duration-300 hover:scale-[1.02] origin-center select-none flex flex-col items-center text-center"
          >
            <h2 className="anime-title text-6xl sm:text-8xl md:text-9xl text-white group-hover:text-[#E61E32] transition-colors duration-300 group-hover:scale-[1.02] transition-transform drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)] text-center">
              {data.contactSection.headline}
            </h2>
            <div
              className="brush-text text-3xl sm:text-5xl group-hover:!text-white transition-colors text-center"
              style={{ color: secondaryAccent }}
            >
              {data.contactSection.brushSubtitle}
            </div>

            <p className="text-base sm:text-lg text-[#F5F0E6]/90 max-w-xl font-outfit leading-relaxed pt-1 text-center">
              {data.contactSection.description}
            </p>
          </div>
        </div>

        <div className="relative z-10 mt-16 sm:mt-24 text-center pointer-events-none select-none">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/30">
            Sample for layout demonstration only — Live demo showcase
          </p>
        </div>
      </section>
    </main>
  );
};

export default StudioOverlay;
