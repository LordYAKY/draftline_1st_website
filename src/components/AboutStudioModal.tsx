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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 select-none"
    >
      {/* Dynamic Procedural WebGL Volumetric Mist & Ember Backdrop */}
      <PopupWebGLBackdrop
        accentColor={themeColors.primaryAccent}
        reveal={revealVal}
        onClose={handleClose}
      />

      {/* Main Editorial Modal Card */}
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 landscape-cinema-modal w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#09090F] border border-white/10 shadow-[0_25px_80px_rgba(0,0,0,0.95)] flex flex-col pointer-events-auto"
        style={{
          boxShadow: `0 0 70px ${themeColors.primaryAccent}22, 0 35px 90px rgba(0,0,0,0.95)`,
        }}
      >
        {/* Close Button */}
        <button
          onClick={handleClose}
          aria-label="Close About Modal"
          className="absolute top-5 right-5 z-20 w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 border border-white/15 text-white/80 hover:text-white flex items-center justify-center transition-all duration-200 focus:outline-none cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Top Header Banner Image with Red Glow Gradient Overlay */}
        <div className="relative w-full h-56 sm:h-72 overflow-hidden flex-shrink-0">
          <img
            src={about.bannerImage}
            alt={about.title}
            className="w-full h-full object-cover"
          />
          {/* Studio Atmosphere Color Overlay */}
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(to bottom, ${themeColors.primaryAccent}55 0%, rgba(9,9,15,0.7) 60%, #09090F 100%)`,
            }}
          />

          {/* Banner Title & Brush Subtitle */}
          <div className="absolute bottom-6 left-6 sm:left-10 right-6 z-10">
            <h2 className="font-['Big_Shoulders_Display'] text-4xl sm:text-6xl font-black uppercase tracking-wider text-white drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)]">
              {about.title}
            </h2>
            <div
              className="brush-text text-xl sm:text-2xl mt-1 drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]"
              style={{ color: themeColors.primaryAccent }}
            >
              {about.brushSubtitle}
            </div>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-6 sm:p-10 space-y-8 flex-1">
          {/* Main Studio Story Paragraph */}
          <p className="text-base sm:text-lg text-white/90 leading-relaxed font-outfit max-w-3xl">
            {about.story}
          </p>

          {/* Department / What We Build Section */}
          <div className="pt-4 border-t border-white/10 space-y-4">
            <h3
              className="text-xs font-bold uppercase tracking-[0.2em]"
              style={{ color: themeColors.primaryAccent }}
            >
              {about.whatWeBuildTitle}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {about.whatWeBuild.map((dept, idx) => (
                <div
                  key={idx}
                  className="space-y-2 p-4 rounded-xl bg-white/[0.03] border border-white/5"
                >
                  <h4 className="font-['Big_Shoulders_Display'] text-xl font-bold uppercase tracking-wider text-white">
                    {dept.title}
                  </h4>
                  <p className="text-xs sm:text-sm text-white/65 leading-relaxed font-outfit">
                    {dept.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom Call to Action Bar */}
          <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-sm text-white/60 font-outfit">
              {about.ctaText}
            </div>

            <button
              onClick={handleStartProject}
              className="w-full sm:w-auto px-6 py-3 font-bold text-xs uppercase tracking-wider text-white rounded-lg transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer shadow-lg"
              style={{
                backgroundColor: themeColors.primaryAccent,
                boxShadow: `0 0 20px ${themeColors.primaryAccent}66`,
              }}
            >
              <span>{about.ctaButtonText}</span>
              <span>→</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
