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

  useEffect(() => {
    if (themeColors.wallTint) {
      setTintColor(themeColors.wallTint);
    }
  }, [themeColors.wallTint]);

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

  useEffect(() => {
    const cleanSectionHash = () => {
      const hash = window.location.hash.toLowerCase();
      if (hash && hash !== '#setup' && hash !== '#admin') {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    };
    cleanSectionHash();
    window.addEventListener('hashchange', cleanSectionHash);
    return () => window.removeEventListener('hashchange', cleanSectionHash);
  }, []);

  const [isShowreelOpen, setIsShowreelOpen] = useState(false);
  const [selectedSeries, setSelectedSeries] = useState<SeriesDetail | null>(null);
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);

  const lockedHeight = useLockedScreenHeight();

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

  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches));

  useEffect(() => {
    if (isTouchDevice) {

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

      <LandscapeGate />

      <Suspense fallback={null}>
        <AnimeScene
          scrollProgress={scrollProgress}
          tintColor={tintColor}
          rimColor={themeColors.primaryAccent}
          isExploded={isExploded}
        />
      </Suspense>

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

      {!isExploded && (
        <Preloader
          onBurnStart={handleBurnStart}
          onComplete={handlePreloaderComplete}
        />
      )}

      <div
        className="transition-opacity duration-300 landscape-cinema-content relative z-10 w-full pointer-events-auto"
        style={{
          opacity: isBurnStarted ? 1 : 0,
          pointerEvents: isExploded ? 'auto' : 'none',
        }}
      >

        <header className="fixed top-0 left-0 right-0 z-50 bg-gradient-to-b from-[#050508]/90 via-[#050508]/50 to-transparent border-none px-6 sm:px-10 py-4 sm:py-6 flex items-center justify-between pointer-events-auto select-none">
          <div className="flex items-center gap-2 sm:gap-4 md:gap-6 flex-shrink-0 select-none">
            <button
              type="button"
              onClick={() => {
                if (lenisRef.current) {
                  lenisRef.current.scrollTo(0, { duration: 1.6 });
                } else {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              }}
              className="flex items-center gap-2 group cursor-pointer select-none bg-transparent border-0 p-0 m-0 focus:outline-none"
            >
              <Logo3D />
            </button>

            {data.promoBanner.enabled && (
              <a
                href={data.promoBanner.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group relative inline-flex items-center ml-2.5 lg:ml-6 py-0.5 lg:py-1 text-[7px] sm:text-[7.5px] lg:text-[11px] font-bold uppercase tracking-[0.06em] lg:tracking-[0.18em] text-white/55 hover:text-white transition-colors duration-300 whitespace-nowrap"
              >
                <span>
                  {data.promoBanner.creatorText}
                  {data.promoBanner.creatorText && data.promoBanner.ctaText ? ', ' : ''}
                  {data.promoBanner.ctaText && (
                    <span
                      className="text-white/90 transition-colors duration-300"
                      style={{ color: 'rgba(255, 255, 255, 0.9)' }}
                    >
                      {data.promoBanner.ctaText}
                    </span>
                  )}
                </span>

                <span
                  className="absolute bottom-0 left-0 w-full h-[1.5px] scale-x-0 group-hover:scale-x-100 transition-transform duration-300 origin-left"
                  style={{
                    background: `linear-gradient(to right, ${themeColors.primaryAccent}, ${themeColors.secondaryAccent}, transparent)`,
                  }}
                />
              </a>
            )}
          </div>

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

        <StudioOverlay
          onOpenShowreel={() => setIsShowreelOpen(true)}
          onOpenSeries={(series) => setSelectedSeries(series)}
          onOpenContact={() => setIsContactOpen(true)}
          onHoverSeries={() => {}}
        />

        <PageMiniScroller />
      </div>

      <SharedPopupWebGLBackdrop />

      <ShowreelModal
        isOpen={isShowreelOpen}
        onClose={handleCloseShowreel}
      />

      <SeriesModal
        series={selectedSeries}
        isOpen={!!selectedSeries}
        onClose={handleCloseSeries}
        onOpenContact={handleOpenContactFromSeries}
      />

      <ContactModal
        isOpen={isContactOpen}
        onClose={handleCloseContact}
      />

      <AboutStudioModal
        isOpen={isAboutOpen}
        onClose={handleCloseAbout}
        onOpenContact={handleOpenContactFromAbout}
      />
    </div>
  );
}
