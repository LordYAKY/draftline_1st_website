import React, { useState, useEffect, useRef, Suspense } from 'react';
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
import { siteConfig } from './config/siteConfig';
import { LandscapeGate } from './components/LandscapeGate';

gsap.registerPlugin(ScrollTrigger);

export function App() {
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isExploded, setIsExploded] = useState(false);
  const [isBurnStarted, setIsBurnStarted] = useState(false);
  const [tintColor, setTintColor] = useState('#E61E32');

  // Distinct modal interactive states
  const [isShowreelOpen, setIsShowreelOpen] = useState(false);
  const [selectedSeries, setSelectedSeries] = useState<SeriesDetail | null>(null);
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);

  const lenisRef = useRef<Lenis | null>(null);

  // Initialize Lenis Smooth Scroll
  useEffect(() => {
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
  }, []);

  // Freeze background page & 3D scroll camera whenever ANY popup/modal is open
  useEffect(() => {
    const isAnyModalOpen = isShowreelOpen || selectedSeries !== null || isContactOpen || isAboutOpen;
    if (isAnyModalOpen) {
      document.body.style.overflow = 'hidden';
      if (lenisRef.current) {
        lenisRef.current.stop();
      }
    } else {
      document.body.style.overflow = '';
      if (lenisRef.current) {
        lenisRef.current.start();
      }
    }
  }, [isShowreelOpen, selectedSeries, isContactOpen, isAboutOpen]);

  return (
    <div className="relative w-full min-h-screen bg-[#0B0B10] text-[#F5F0E6] overflow-x-hidden selection:bg-[#E61E32] selection:text-white">
      {/* 0. Landscape Gate Screen for Portrait Touch Devices */}
      <LandscapeGate />

      {/* ========================================================================= */}
      {/* 1. SEAMLESS SINGLE-CANVAS 3D SCENE (With 3D Character Zoom & Shaders)     */}
      {/* ========================================================================= */}
      <Suspense fallback={null}>
        <AnimeScene
          scrollProgress={scrollProgress}
          tintColor={tintColor}
          isExploded={isExploded}
        />
      </Suspense>

      {/* ========================================================================= */}
      {/* 2. ISOLATED SOLID BLACK PRELOADER (100% Solid Opaque -> 0.7s GSAP Burst)   */}
      {/* ========================================================================= */}
      {!isExploded && (
        <Preloader
          onBurnStart={() => setIsBurnStarted(true)}
          onComplete={() => setIsExploded(true)}
        />
      )}

      {/* ========================================================================= */}
      {/* 3. FOREGROUND EDITORIAL CONTENT (Revealed cleanly during burn wave)       */}
      {/* ========================================================================= */}
      <div
        className="transition-opacity duration-300 landscape-cinema-content"
        style={{
          opacity: isBurnStarted ? 1 : 0,
          pointerEvents: isExploded ? 'auto' : 'none',
        }}
      >
        {/* Top Navbar with Dark Black Gradient Backdrop */}
        <header className="fixed top-0 left-0 right-0 z-50 bg-gradient-to-b from-[#050508]/85 via-[#050508]/40 to-transparent border-none px-6 sm:px-10 py-4 sm:py-6 flex items-center justify-between pointer-events-auto select-none">
          <div className="flex items-center gap-2 sm:gap-4 md:gap-6 flex-shrink-0 select-none">
            <a
              href="#section-01"
              className="flex items-center gap-2 group cursor-pointer select-none"
            >
              <Logo3D />
            </a>

            {/* Clean Architectural Live Demo & Creator Bar */}
            {siteConfig.promoBanner?.enabled && (
              <div className="flex items-center gap-3 pl-4 border-l border-white/15 font-['Plus_Jakarta_Sans']">
                {/* Subtle Live Demo Status */}
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[10px] font-semibold uppercase tracking-widest text-white/70 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E61E32] animate-pulse" />
                  Live Demo
                </span>
                <span className="text-xs text-white/60 font-medium whitespace-nowrap hidden sm:inline">
                  by <strong className="text-white font-semibold">{siteConfig.promoBanner.creatorText.replace(/^by\s+/i, '')}</strong>
                </span>
                {/* Clean, High-Contrast Professional Contra CTA Button */}
                <a
                  href={siteConfig.promoBanner.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-center gap-1.5 px-3 py-1 rounded bg-white text-[#050508] hover:bg-[#E61E32] hover:text-white text-[11px] font-bold tracking-wide transition-all duration-300 whitespace-nowrap shadow-[0_0_20px_rgba(255,255,255,0.15)] hover:shadow-[0_0_25px_rgba(230,30,50,0.5)]"
                >
                  <span>Commission on Contra</span>
                  <svg
                    className="w-3 h-3 stroke-current stroke-[2.5] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <path d="M7 17L17 7M17 7H8M17 7V16" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </a>
              </div>
            )}
          </div>

          {/* Awwwards Stationary Top Nav Links: Behind the Scene, Works, Who Are We? */}
          <nav className="flex items-center gap-3 sm:gap-6 flex-shrink-0 select-none whitespace-nowrap">
            <RollingNavButton
              label="BEHIND THE SCENE"
              accentColor="#FF1E38"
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
              accentColor="#FFB800"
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
              accentColor="#FF1E38"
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
          onHoverSeries={(color) => setTintColor(color)}
        />
      </div>

      {/* ========================================================================= */}
      {/* 5. SECTION 1: CINEMA SHOWREEL MODAL (Real Video Player + Timer + Quality) */}
      {/* ========================================================================= */}
      <ShowreelModal
        isOpen={isShowreelOpen}
        onClose={() => setIsShowreelOpen(false)}
      />

      {/* ========================================================================= */}
      {/* 6. SECTION 3: CENTER-SCREEN EXPLOSIVE SERIES MODALS (Hover Trailer)       */}
      {/* ========================================================================= */}
      <SeriesModal
        series={selectedSeries}
        isOpen={!!selectedSeries}
        onClose={() => setSelectedSeries(null)}
        onOpenContact={() => {
          setSelectedSeries(null);
          setIsContactOpen(true);
        }}
      />

      {/* ========================================================================= */}
      {/* 7. SECTION 4 & FOOTER: CENTER-SCREEN EXPLOSIVE CONTACT MODAL              */}
      {/* ========================================================================= */}
      <ContactModal
        isOpen={isContactOpen}
        onClose={() => setIsContactOpen(false)}
      />

      {/* ========================================================================= */}
      {/* 8. NAVBAR: UNIQUE ABOUT DRAFTLINE STUDIO MODAL (Editorial Overview)       */}
      {/* ========================================================================= */}
      <AboutStudioModal
        isOpen={isAboutOpen}
        onClose={() => setIsAboutOpen(false)}
        onOpenContact={() => {
          setIsAboutOpen(false);
          setIsContactOpen(true);
        }}
      />
    </div>
  );
}
