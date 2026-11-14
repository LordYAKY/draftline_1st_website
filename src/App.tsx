import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import * as THREE from 'three';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AnimeScene } from './components/AnimeScene';
import { StudioOverlay } from './components/StudioOverlay';
import { Preloader } from './components/Preloader';
import { Logo3D } from './components/Logo3D';
import { RollingNavButton } from './components/RollingNavButton';
import { ShowreelModal } from './components/ShowreelModal';
import { SeriesModal, SeriesDetail } from './components/SeriesModal';
import { ContactModal } from './components/ContactModal';
import { AboutStudioModal } from './components/AboutStudioModal';
import { SharedPopupWebGLBackdrop } from './components/PopupWebGLBackdrop';
import { LandscapeGate } from './components/LandscapeGate';
import { PageMiniScroller } from './components/PageMiniScroller';
import { SiteDataProvider, useSiteData } from './context/SiteDataContext';
import { SetupAdmin } from './components/SetupAdmin';
import { useLockedScreenHeight } from './utils/useLockedScreenHeight';
import { notifyPreloaderFinished } from './utils/gpuTier';

gsap.registerPlugin(ScrollTrigger);

export function App() {
  const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');

  return (
    <SiteDataProvider>
      <AppContent />
      {/* Setup Admin is 100% locked to localhost .bat launch only — never accessible on Netlify */}
      {isLocalhost && <SetupAdmin />}
    </SiteDataProvider>
  );
}

function AppContent() {
  const { data, themeColors } = useSiteData();
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isExploded, setIsExploded] = useState(false);
  const [isBurnStarted, setIsBurnStarted] = useState(false);
  const [tintColor, setTintColor] = useState(themeColors.wallTint || '#8A0814');

  const handleBurnStart = useCallback(() => setIsBurnStarted(true), []);
  const handlePreloaderComplete = useCallback(() => {
    setIsExploded(true);
    notifyPreloaderFinished();
  }, []);

  // Update tintColor when themeColors change
  useEffect(() => {
    if (themeColors.wallTint) {
      setTintColor(themeColors.wallTint);
    }
  }, [themeColors.wallTint]);

  // Dynamically update document title & favicon from brand config
  useEffect(() => {
    const title = data.brand?.browserTabTitle || 'Draftline Studio';
    document.title = title;
  }, [data.brand?.browserTabTitle]);

  useEffect(() => {
    const faviconUrl = data.brand?.faviconUrl || '/favicon.png';
    let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = faviconUrl;
  }, [data.brand?.faviconUrl]);

  // Distinct modal interactive states
  const [isShowreelOpen, setIsShowreelOpen] = useState(false);
  const [selectedSeries, setSelectedSeries] = useState<SeriesDetail | null>(null);
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);

  const lockedHeight = useLockedScreenHeight();

  // Memoized modal handlers prevent child re-renders & player recreation
  const handleCloseShowreel = useCallback(() => setIsShowreelOpen(false), []);
  const handleCloseSeries = useCallback(() => setSelectedSeries(null), []);
  const handleOpenContactFromSeries = useCallback(() => {
    setSelectedSeries(null);
    setIsContactOpen(true);
  }, []);
  const handleCloseContact = useCallback(() => setIsContactOpen(false), []);
  const handleCloseAbout = useCallback(() => setIsAboutOpen(false), []);
  const handleOpenContactFromAbout = useCallback(() => {
    setIsAboutOpen(false);
    setIsContactOpen(true);
  }, []);

  const lenisRef = useRef<Lenis | null>(null);

  // Check touch device
  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches));

  // Initialize Lenis Smooth Scroll ONLY on non-touch devices (Desktop PC)
  useEffect(() => {
    if (isTouchDevice) {
      // 100% pure, untouched native browser touch scrolling on mobile phones
      (window as any).__lenis = null;
      lenisRef.current = null;

      const handleScroll = () => {
        const totalScroll = document.documentElement.scrollHeight - window.innerHeight;
        if (totalScroll <= 0) return;
        setScrollProgress(window.scrollY / totalScroll);
        ScrollTrigger.update();
      };

      window.addEventListener('scroll', handleScroll, { passive: true });
      return () => {
        window.removeEventListener('scroll', handleScroll);
      };
    }

    const lenis = new Lenis({
      duration: 1.7,
      lerp: 0.045,
      orientation: 'vertical',
      wheelMultiplier: 0.55,
      touchMultiplier: 1.2,
      smoothWheel: true,
      syncTouch: false,
    });
    lenisRef.current = lenis;
    (window as any).__lenis = lenis;

    lenis.on('scroll', ScrollTrigger.update);

    const updateLenis = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(updateLenis);
    gsap.ticker.lagSmoothing(0);

    const handleScroll = () => {
      const totalScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (totalScroll <= 0) return;
      setScrollProgress(window.scrollY / totalScroll);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScroll);
      gsap.ticker.remove(updateLenis);
      lenis.destroy();
    };
  }, [isTouchDevice]);

  // Freeze background page & 3D scroll camera whenever ANY popup/modal is open
  useEffect(() => {
    const isAnyModalOpen = isShowreelOpen || selectedSeries !== null || isContactOpen || isAboutOpen;
    if (isAnyModalOpen) {
      document.documentElement.classList.add('modal-lock');
      document.body.classList.add('modal-lock');
      document.body.style.overflow = 'hidden';
      if (lenisRef.current) {
        lenisRef.current.stop();
      }
    } else {
      document.documentElement.classList.remove('modal-lock');
      document.body.classList.remove('modal-lock');
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
      if (lenisRef.current) {
        lenisRef.current.start();
      }
    }
    return () => {
      document.documentElement.classList.remove('modal-lock');
      document.body.classList.remove('modal-lock');
    };
  }, [isShowreelOpen, selectedSeries, isContactOpen, isAboutOpen]);

  return (
    <div
      className="relative w-full min-h-screen text-[#F5F0E6] overflow-x-hidden selection:text-white transition-colors duration-500"
      style={{
        backgroundColor: themeColors.backgroundDark || '#050508',
      }}
    >
      {/* 0. Landscape Gate Screen for Portrait Touch Devices */}
      <LandscapeGate />

      {/* ========================================================================= */}
      {/* 1. SEAMLESS SINGLE-CANVAS 3D SCENE (With 3D Character Zoom & Shaders)     */}
      {/* ========================================================================= */}
      <Suspense fallback={null}>
        <AnimeScene
          scrollProgress={scrollProgress}
          tintColor={tintColor}
          rimColor={themeColors.primaryAccent}
          isExploded={isExploded}
        />
      </Suspense>

      {/* Full-Screen Subtle Dark Radial Vignette Overlay Between 3D Canvas and UI (Locked height prevents address-bar jump) */}
      <div
        className="pointer-events-none bg-[radial-gradient(circle_at_center,rgba(5,5,8,0.35)_0%,rgba(5,5,8,0.78)_100%)] will-change-transform"
        style={{
          position: 'fixed',
          top: '-140px',
          left: '-10px',
          width: 'calc(100vw + 20px)',
          height: `${lockedHeight}px`,
          pointerEvents: 'none',
          transform: 'translateZ(0)',
          WebkitTransform: 'translateZ(0)',
          zIndex: 2,
        }}
      />

      {/* ========================================================================= */}
      {/* 2. ISOLATED SOLID BLACK PRELOADER (100% Solid Opaque -> 0.7s GSAP Burst)   */}
      {/* ========================================================================= */}
      {!isExploded && (
        <Preloader
          onBurnStart={handleBurnStart}
          onComplete={handlePreloaderComplete}
        />
      )}

      {/* ========================================================================= */}
      {/* 3. FOREGROUND EDITORIAL CONTENT (Revealed cleanly during burn wave)       */}
      {/* ========================================================================= */}
      <div
        className="transition-opacity duration-300 landscape-cinema-content relative z-10 w-full pointer-events-auto"
        style={{
          opacity: isBurnStarted ? 1 : 0,
          pointerEvents: isExploded ? 'auto' : 'none',
        }}
      >
        {/* Top Navbar with Dark Black Gradient Backdrop (Zero blur across all devices) */}
        <header className="fixed top-0 left-0 right-0 z-50 bg-gradient-to-b from-[#050508]/90 via-[#050508]/50 to-transparent border-none px-6 sm:px-10 py-4 sm:py-6 flex items-center justify-between pointer-events-auto select-none">
          <div className="flex items-center gap-2 sm:gap-4 md:gap-6 flex-shrink-0 select-none">
            <a
              href="#section-01"
              className="flex items-center gap-2 group cursor-pointer select-none"
            >
              <Logo3D />
            </a>

            {/* Frameless Top-Bar Typography: Concept Demo & Contra Link */}
            {data.promoBanner.enabled && (
              <a
                href={data.promoBanner.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group relative inline-flex items-center gap-1 lg:gap-2 ml-2.5 lg:ml-6 py-0.5 lg:py-1 text-[7px] sm:text-[7.5px] lg:text-[11px] font-bold uppercase tracking-[0.06em] lg:tracking-[0.18em] text-white/55 hover:text-white transition-colors duration-300 whitespace-nowrap"
              >
                <span>{data.promoBanner.creatorText}</span>
                <span style={{ color: themeColors.primaryAccent }}>—</span>
                <span
                  className="text-white/90 transition-colors duration-300"
                  style={{ color: 'rgba(255, 255, 255, 0.9)' }}
                >
                  {data.promoBanner.ctaText}
                </span>
                {/* Sleek bottom laser line on hover */}
                <span
                  className="absolute bottom-0 left-0 w-full h-[1.5px] scale-x-0 group-hover:scale-x-100 transition-transform duration-300 origin-left"
                  style={{
                    background: `linear-gradient(to right, ${themeColors.primaryAccent}, ${themeColors.secondaryAccent}, transparent)`,
                  }}
                />
              </a>
            )}
          </div>

          {/* Awwwards Stationary Top Nav Links: Behind the Scene, Works, Who Are We? */}
          <nav className="flex items-center gap-3 sm:gap-6 flex-shrink-0 select-none whitespace-nowrap">
            <RollingNavButton
              label="BEHIND THE SCENE"
              accentColor={themeColors.primaryAccent}
              onClick={() => {
                if (lenisRef.current) {
                  lenisRef.current.scrollTo('#section-02', { offset: 0, duration: 1.6 });
                } else {
                  document.getElementById('section-02')?.scrollIntoView({ behavior: 'smooth' });
                }
              }}
            />
            <RollingNavButton
              label="WORKS"
              accentColor={themeColors.secondaryAccent}
              onClick={() => {
                if (lenisRef.current) {
                  lenisRef.current.scrollTo('#section-03', { offset: 0, duration: 1.6 });
                } else {
                  document.getElementById('section-03')?.scrollIntoView({ behavior: 'smooth' });
                }
              }}
            />
            <RollingNavButton
              label="WHO ARE WE?"
              accentColor={themeColors.primaryAccent}
              isBurning={true}
              onClick={() => setIsAboutOpen(true)}
            />
          </nav>
        </header>

        {/* FOREGROUND EDITORIAL SECTIONS (Distinct Actions per Section) */}
        <StudioOverlay
          onOpenShowreel={() => setIsShowreelOpen(true)}
          onOpenSeries={(series) => setSelectedSeries(series)}
          onOpenContact={() => setIsContactOpen(true)}
          onHoverSeries={() => {}}
        />

        {/* Sleek Right-Edge Vertical Mini-Scroller (Touchpad & Quick Jump) */}
        <PageMiniScroller />
      </div>

      {/* Shared Pre-Mounted WebGL Popup Backdrop (0ms Click Stutter) */}
      <SharedPopupWebGLBackdrop />

      {/* ========================================================================= */}
      {/* 5. SECTION 1: CINEMA SHOWREEL MODAL (Real Video Player + Timer + Quality) */}
      {/* ========================================================================= */}
      <ShowreelModal
        isOpen={isShowreelOpen}
        onClose={handleCloseShowreel}
      />

      {/* ========================================================================= */}
      {/* 6. SECTION 3: CENTER-SCREEN EXPLOSIVE SERIES MODALS (Hover Trailer)       */}
      {/* ========================================================================= */}
      <SeriesModal
        series={selectedSeries}
        isOpen={!!selectedSeries}
        onClose={handleCloseSeries}
        onOpenContact={handleOpenContactFromSeries}
      />

      {/* ========================================================================= */}
      {/* 7. SECTION 4 & FOOTER: CENTER-SCREEN EXPLOSIVE CONTACT MODAL              */}
      {/* ========================================================================= */}
      <ContactModal
        isOpen={isContactOpen}
        onClose={handleCloseContact}
      />

      {/* ========================================================================= */}
      {/* 8. NAVBAR: UNIQUE ABOUT DRAFTLINE STUDIO MODAL (Editorial Overview)       */}
      {/* ========================================================================= */}
      <AboutStudioModal
        isOpen={isAboutOpen}
        onClose={handleCloseAbout}
        onOpenContact={handleOpenContactFromAbout}
      />
    </div>
  );
}
