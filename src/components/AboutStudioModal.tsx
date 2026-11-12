import React, { useEffect, useRef, useState, useCallback } from 'react';
import { X } from 'lucide-react';
import gsap from 'gsap';
import { PopupWebGLBackdrop } from './PopupWebGLBackdrop';
import { useSiteData } from '../context/SiteDataContext';

interface AboutStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenContact?: () => void;
}

export const AboutStudioModal: React.FC<AboutStudioModalProps> = ({
  isOpen,
  onClose,
  onOpenContact,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const [revealVal, setRevealVal] = useState(0);
  const [isClosing, setIsClosing] = useState(false);
  const { data, themeColors } = useSiteData();

  const about = data.aboutStudio;

  // Graceful Animated Exit Choreography: uReveal 1.0 -> 0.0 before unmounting!
  const handleClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);

    const revealObj = { val: 1 };
    gsap.to(revealObj, {
      val: 0,
      duration: 0.45,
      ease: 'power3.inOut',
      onUpdate: () => setRevealVal(revealObj.val),
    });

    if (modalRef.current) {
      gsap.to(modalRef.current, {
        scale: 0.88,
        opacity: 0,
        filter: 'blur(10px)',
        duration: 0.45,
        ease: 'power3.inOut',
        onComplete: () => {
          onClose();
          setIsClosing(false);
        },
      });
    } else {
      onClose();
      setIsClosing(false);
    }
  }, [isClosing, onClose]);

  // Smooth switch to Contact Modal on "Start a Project" click
  const handleStartProject = () => {
    handleClose();
    setTimeout(() => {
      onOpenContact?.();
    }, 280);
  };

  // Graceful Animated Enter Choreography: uReveal 0.0 -> 1.0
  useEffect(() => {
    if (isOpen) {
      setIsClosing(false);
      setRevealVal(0);

      const revealObj = { val: 0 };
      gsap.to(revealObj, {
        val: 1,
        duration: 0.68,
        ease: 'expo.out',
        onUpdate: () => setRevealVal(revealObj.val),
      });

      if (modalRef.current) {
        gsap.fromTo(
          modalRef.current,
          { scale: 0.86, y: 28, opacity: 0, filter: 'blur(14px)' },
          { scale: 1, y: 0, opacity: 1, filter: 'blur(0px)', duration: 0.68, ease: 'expo.out' }
        );
      }
    }
  }, [isOpen]);

  // Escape key handler & scroll freeze
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  return (
    <div
      data-lenis-prevent="true"
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[300] flex items-center justify-center p-3 sm:p-6 select-none"
    >
      {/* Dynamic Procedural WebGL Volumetric Mist & Ember Backdrop */}
      <PopupWebGLBackdrop
        accentColor={themeColors.primaryAccent}
        reveal={revealVal}
        onClose={handleClose}
      />

      {/* Main Editorial Modal Card (2-Side Split Layout) */}
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 about-modal-container max-lg:flex max-lg:flex-row max-lg:items-stretch max-lg:gap-3 max-lg:w-[86vw] max-lg:max-w-[700px] max-lg:bg-transparent max-lg:border-none max-lg:shadow-none max-lg:p-0 w-[94vw] lg:max-w-4xl max-h-[85vh] lg:bg-[#09090F] lg:border lg:border-white/10 lg:shadow-[0_25px_80px_rgba(0,0,0,0.95)] lg:rounded-2xl lg:flex lg:flex-row lg:overflow-hidden group will-change-transform"
      >
        {/* Left Side (w-[42%]): Full-Bleed Artwork */}
        <div className="w-[42%] flex-shrink-0 relative overflow-hidden max-lg:bg-[#08080c]/95 max-lg:border max-lg:border-white/10 max-lg:rounded-xl lg:border-r lg:border-white/10 lg:bg-black/40">
          <img
            src={
              (typeof __PUBLIC_ABOUT_IMAGES__ !== 'undefined' && __PUBLIC_ABOUT_IMAGES__.length > 0
                ? __PUBLIC_ABOUT_IMAGES__[0]
                : '') ||
              about.bannerImage ||
              '/about/1.jpg'
            }
            alt={about.title}
            className="w-full h-full object-cover"
          />
          {/* Subtle atmosphere gradient overlay */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: `linear-gradient(to right, transparent 60%, rgba(9,9,15,0.7) 100%), linear-gradient(to top, rgba(9,9,15,0.75) 0%, transparent 45%)`,
            }}
          />
        </div>

        {/* Right Side (w-[58%]): Studio Headline, Story, Location, & CTA */}
        <div className="w-[58%] flex-1 relative max-lg:bg-[#08080c]/95 max-lg:backdrop-blur-none max-lg:border max-lg:border-white/10 max-lg:rounded-xl p-4 lg:p-8 flex flex-col justify-center">
          {/* Close Button */}
          <button
            onClick={handleClose}
            aria-label="Close About Modal"
            className="absolute top-2.5 right-2.5 lg:top-5 lg:right-5 z-20 w-6 h-6 lg:w-10 lg:h-10 rounded-full bg-black/60 hover:bg-black/90 border border-white/15 text-white/80 hover:text-white flex items-center justify-center transition-all cursor-pointer"
          >
            <X className="w-3.5 h-3.5 lg:w-5 lg:h-5" />
          </button>

          {/* Headline & Brush Subtitle */}
          <div>
            <h2 className="font-['Big_Shoulders_Display'] text-xl lg:text-5xl font-black uppercase tracking-wider text-white drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)] leading-none">
              {about.title}
            </h2>
            <div
              className="brush-text text-xs lg:text-xl mt-1 drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]"
              style={{ color: themeColors.primaryAccent }}
            >
              {about.brushSubtitle}
            </div>
          </div>

          {/* Studio Story Paragraph */}
          <p className="text-[11px] lg:text-base leading-relaxed text-white/85 mt-2 lg:mt-4 font-outfit">
            {about.story}
          </p>

          {/* Grounded Location Line */}
          <div className="text-[10px] lg:text-sm text-white/55 mt-2 lg:mt-4 font-cabinet font-medium">
            {about.locationText || 'Based in Tokyo — Working with studios and creators worldwide.'}
          </div>

          {/* Start a Project Button */}
          <div className="mt-3 lg:mt-6">
            <button
              onClick={handleStartProject}
              className="inline-flex items-center gap-2 px-4 py-1.5 lg:px-6 lg:py-2.5 text-xs lg:text-sm font-bold uppercase tracking-wider text-white rounded-lg transition-all duration-300 cursor-pointer shadow-lg hover:scale-105"
              style={{
                backgroundColor: themeColors.primaryAccent,
                boxShadow: `0 0 20px ${themeColors.primaryAccent}66`,
              }}
            >
              <span>{about.ctaButtonText || 'Start a Project'}</span>
              <span>→</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
