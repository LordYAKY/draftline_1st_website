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
import { RotateCw } from 'lucide-react';
import { LandscapeGate } from './components/LandscapeGate';

gsap.registerPlugin(ScrollTrigger);

export function App() {
  const [scrollProgress, setScrollProgress] = useState(0);
  const [forceRotated, setForceRotated] = useState(false);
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
    <div className={`relative w-full min-h-screen bg-[#0B0B10] text-[#F5F0E6] overflow-x-hidden selection:bg-[#E61E32] selection:text-white ${forceRotated ? 'force-landscape-wrapper' : ''}`}>
      {/* 0. Landscape Gate Screen for Portrait Touch Devices */}
      <LandscapeGate
        forceRotated={forceRotated}
        onToggleForceRotate={() => setForceRotated((prev) => !prev)}
      />

      {/* Floating Toggle to Exit Manual Rotation if active */}
      {forceRotated && (
        <button
          onClick={() => setForceRotated(false)}
          className="fixed bottom-4 right-4 z-[9999] px-4 py-2 bg-black/80 backdrop-blur-md border border-white/20 text-white rounded-full text-xs font-cabinet uppercase tracking-widest cursor-pointer shadow-xl flex items-center gap-2 hover:bg-[#E61E32] transition-colors"
        >
          <RotateCw className="w-3.5 h-3.5" />
          <span>Exit Rotation</span>
        </button>
      )}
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

            {/* Chamfered Awwwards Creator Signature & Contra Commission Badge */}
            {siteConfig.promoBanner?.enabled && (
              <a
                href={siteConfig.promoBanner.url}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-3 px-4 py-2 bg-[#09080e]/90 hover:bg-[#120d16]/95 backdrop-blur-md border border-amber-400/40 hover:border-[#FFB800] shadow-[0_0_15px_rgba(255,184,0,0.12)] hover:shadow-[0_0_24px_rgba(230,30,50,0.4),0_0_16px_rgba(255,184,0,0.35)] transition-all duration-300 select-none cursor-pointer group"
                style={{
                  clipPath: 'polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%)',
                }}
              >
                {/* Left side: Yaki Fuyumi in Permanent Marker brush script */}
                <span className="font-['Permanent_Marker'] text-sm sm:text-base text-[#FFB800] tracking-wide drop-shadow-sm group-hover:brightness-110 transition-all leading-none">
                  {siteConfig.promoBanner.creatorText.replace(/^by\s+/i, '') || 'Yaki Fuyumi'}
                </span>

                {/* Divider: Angled crimson slash */}
                <span className="w-[1.5px] h-3.5 bg-[#E61E32] rotate-[18deg] origin-center opacity-85 group-hover:opacity-100 transition-opacity" />

                {/* Right side: Bold uppercase COMMISSION ON CONTRA with custom inline SVG arrow */}
                <span className="font-outfit font-bold text-[11px] uppercase tracking-wider text-white/90 group-hover:text-white flex items-center gap-1.5 transition-colors leading-none">
                  <span>{siteConfig.promoBanner.ctaText.toUpperCase()}</span>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    className="w-3.5 h-3.5 text-[#FFB800] stroke-[2.5] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  >
                    <path
                      d="M7 17L17 7M17 7H9M17 7V15"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              </a>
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
