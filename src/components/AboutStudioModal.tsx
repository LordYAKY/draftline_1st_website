import React, { useEffect, useRef, useState, useCallback } from 'react';
import { X } from 'lucide-react';
import gsap from 'gsap';
import { PopupWebGLBackdrop } from './PopupWebGLBackdrop';
import { siteConfig } from '../config/siteConfig';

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

  const about = siteConfig.aboutStudio;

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
      {/* Live Volumetric WebGL Corona & Bounded Swirling FBM Smoke Aura Backdrop */}
      <PopupWebGLBackdrop accentColor="#E61E32" reveal={revealVal} onClose={handleClose} />

      {/* Clean Editorial Studio Window with Full-Bleed Top Visual Banner */}
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 max-md:w-[86vw] max-md:max-h-[72dvh] max-md:my-auto max-md:p-5 overflow-y-auto w-[94vw] max-w-4xl max-h-[88vh] overscroll-contain bg-[#07070D] border border-white/10 rounded-2xl shadow-[0_25px_90px_rgba(0,0,0,0.95)] scrollbar-thin scrollbar-thumb-white/20 select-none will-change-transform flex flex-col"
      >
        {/* 1. Full-Bleed Top Visual Banner (h-64 w-full relative overflow-hidden) */}
        <div className="relative h-64 sm:h-72 max-md:h-36 w-full overflow-hidden shrink-0 select-none bg-black">
          <img
            src={about.bannerImage}
            alt={about.title}
            className="w-full h-full object-cover"
          />

          {/* Floating Round Close Button */}
          <button
            onClick={handleClose}
            className="absolute top-4 right-4 z-40 w-10 h-10 rounded-full bg-black/60 backdrop-blur-md hover:bg-[#FF1E38] hover:scale-110 text-white flex items-center justify-center transition-all cursor-pointer shadow-lg"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Dark Gradient Overlay with Title and Brush Subtitle */}
          <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#07070D] via-[#07070D]/85 to-transparent pt-24 pb-6 px-6 sm:px-10 flex flex-col justify-end">
            <h2 className="font-shoulders font-black text-4xl sm:text-6xl max-md:text-2xl text-white tracking-wide uppercase drop-shadow-lg">
              {about.title}
            </h2>
            <div className="brush-text text-2xl sm:text-3xl text-[#FF1E38] tracking-wide mt-1">
              {about.brushSubtitle}
            </div>
          </div>
        </div>

        {/* 2. Editorial Studio Story & Borderless 3-Column List */}
        <div className="p-6 sm:p-10 space-y-8">
          {/* The Studio Story (Clean Editorial Paragraphs, Zero Jargon) */}
          <p className="font-outfit text-base sm:text-lg text-white/90 leading-relaxed font-normal max-w-3xl">
            {about.story}
          </p>

          {/* Borderless 3-Column Editorial List ("What We Build" — No Boxes, No Badges, No Icons) */}
          <div className="border-t border-white/10 pt-6 mt-6">
            <h3 className="font-shoulders font-black text-xs uppercase tracking-widest text-[#FF1E38] mb-5">
              {about.whatWeBuildTitle}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
              {about.whatWeBuild.map((item, idx) => (
                <div key={idx} className="space-y-2">
                  <h4 className="font-shoulders font-black text-xl text-white uppercase tracking-wider">
                    {item.title}
                  </h4>
                  <p className="font-outfit text-sm text-white/70 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* 3. Bottom Action Bar (Seamless switch directly to Contact / Inquiry Popup) */}
          <div className="border-t border-white/10 pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="font-outfit text-sm text-white/70">
              {about.ctaText}
            </div>

            <button
              onClick={handleStartProject}
              className="inline-flex items-center gap-2.5 px-7 py-3 bg-[#FF1E38] text-white font-shoulders font-black tracking-wider text-base uppercase hover:bg-white hover:text-black transition-colors cursor-pointer rounded-none border-2 border-white shadow-[4px_4px_0px_#000000]"
            >
              <span>{about.ctaButtonText}</span>
              <span className="text-lg leading-none">→</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AboutStudioModal;
