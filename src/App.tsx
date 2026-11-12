import React, { useState, useEffect, useRef, Suspense } from 'react';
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
import { LandscapeGate } from './components/LandscapeGate';
import { SiteDataProvider, useSiteData } from './context/SiteDataContext';
import { SetupAdmin } from './components/SetupAdmin';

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

  const lenisRef = useRef<Lenis | null>(null);

  // Check touch device
  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches));

  // Initialize Lenis Smooth Scroll on Desktop PC vs Smooth Capped Touch Scroller on Mobile Phones
  useEffect(() => {
    if (isTouchDevice) {
      (window as any).__lenis = null;
      lenisRef.current = null;

      let targetScrollY = window.scrollY;
      let currentScrollY = window.scrollY;
      let lastTouchY = 0;
      let touchVelocity = 0;
      let isTouching = false;
      let animId = 0;
      let lastTime = performance.now();

      const getMaxScroll = () =>
        Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

      const onTouchStart = (e: TouchEvent) => {
        if (e.touches.length === 0) return;
        lastTouchY = e.touches[0].clientY;
        targetScrollY = window.scrollY;
        currentScrollY = window.scrollY;
        touchVelocity = 0;
        isTouching = true;
      };

      const onTouchMove = (e: TouchEvent) => {
        if (!isTouching || e.touches.length === 0) return;
        const isAnyModalOpen =
          isShowreelOpen || selectedSeries !== null || isContactOpen || isAboutOpen;
        if (isAnyModalOpen) return;

        const clientY = e.touches[0].clientY;
        const rawDeltaY = lastTouchY - clientY;
        lastTouchY = clientY;

        // Clamp touchmove delta to [-32, +32] pixels per event
        const clampedDeltaY = THREE.MathUtils.clamp(rawDeltaY, -32, 32);
        targetScrollY = THREE.MathUtils.clamp(targetScrollY + clampedDeltaY, 0, getMaxScroll());
        touchVelocity = clampedDeltaY;

        if (e.cancelable) {
          e.preventDefault();
        }
      };

      const onTouchEnd = () => {
        isTouching = false;
        // Smoothly extend flick with clamped momentum (max 180px)
        const momentum = THREE.MathUtils.clamp(touchVelocity * 5.0, -180, 180);
        targetScrollY = THREE.MathUtils.clamp(targetScrollY + momentum, 0, getMaxScroll());
      };

      const updateScroll = (now: number) => {
        animId = requestAnimationFrame(updateScroll);
        const isAnyModalOpen =
          isShowreelOpen || selectedSeries !== null || isContactOpen || isAboutOpen;
        if (isAnyModalOpen) return;

        const dt = Math.min((now - lastTime) * 0.001, 0.033);
        lastTime = now;

        const max = getMaxScroll();
        targetScrollY = THREE.MathUtils.clamp(targetScrollY, 0, max);

        const diff = targetScrollY - currentScrollY;
        if (Math.abs(diff) > 0.4) {
          // Strictly clamped to 36px per frame max on mobile:
          const maxStep = 36;
          const lerpStep = diff * (1.0 - Math.exp(-14.0 * dt));
          const step = THREE.MathUtils.clamp(lerpStep, -maxStep, maxStep);
          currentScrollY += step;
          window.scrollTo(0, currentScrollY);

          if (max > 0) {
            setScrollProgress(currentScrollY / max);
            ScrollTrigger.update();
          }
        }
      };

      window.addEventListener('touchstart', onTouchStart, { passive: true });
      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('touchend', onTouchEnd, { passive: true });
      animId = requestAnimationFrame(updateScroll);

      return () => {
        window.removeEventListener('touchstart', onTouchStart);
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', onTouchEnd);
        cancelAnimationFrame(animId);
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
  }, [isTouchDevice, isShowreelOpen, selectedSeries, isContactOpen, isAboutOpen]);

  // Freeze background page & 3D scroll camera whenever ANY popup/modal is open
  useEffect(() => {
    const isAnyModalOpen = isShowreelOpen || selectedSeries !== null || isContactOpen || isAboutOpen;
    if (isAnyModalOpen) {
      document.body.style.overflow = 'hidden';
      if (lenisRef.current) {
        lenisRef.current.stop();
      }
    } else {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
      if (lenisRef.current) {
        lenisRef.current.start();
      }
    }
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

      {/* Full-Screen Subtle Dark Radial Vignette Overlay Between 3D Canvas and UI */}
      <div className="pointer-events-none fixed inset-0 z-[2] bg-[radial-gradient(circle_at_center,rgba(5,5,8,0.35)_0%,rgba(5,5,8,0.78)_100%)]" />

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
        className="transition-opacity duration-300 landscape-cinema-content relative z-10 w-full pointer-events-auto"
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
