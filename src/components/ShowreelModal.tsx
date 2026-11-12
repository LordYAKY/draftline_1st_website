import React, { useEffect, useRef, useState, useCallback } from 'react';
import gsap from 'gsap';
import { PopupWebGLBackdrop } from './PopupWebGLBackdrop';
import { CustomVideoPlayer } from './CustomVideoPlayer';
import { useSiteData } from '../context/SiteDataContext';

interface ShowreelModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShowreelModal: React.FC<ShowreelModalProps> = ({ isOpen, onClose }) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const [revealVal, setRevealVal] = useState(0);
  const [isClosing, setIsClosing] = useState(false);

  const { data, themeColors } = useSiteData();

  // Graceful Animated Exit Choreography: Card out first (0.00s-0.20s), background collapse (0.16s-0.45s)
  const handleClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);

    if (modalRef.current) {
      gsap.to(modalRef.current, {
        opacity: 0,
        scale: 0.94,
        duration: 0.20,
        ease: 'power2.in',
      });
    }

    const revealObj = { val: 1 };
    gsap.to(revealObj, {
      val: 0,
      duration: 0.28,
      delay: 0.16,
      ease: 'power3.inOut',
      onUpdate: () => setRevealVal(revealObj.val),
      onComplete: () => {
        onClose();
        setIsClosing(false);
      },
    });
  }, [isClosing, onClose]);

  // Animate In: Background first (0.00s-0.34s), Popup Card second (0.32s-0.68s)
  useEffect(() => {
    if (isOpen) {
      setIsClosing(false);
      setRevealVal(0);

      const revealObj = { val: 0 };
      gsap.to(revealObj, {
        val: 1,
        duration: 0.34,
        ease: 'power3.out',
        onUpdate: () => setRevealVal(revealObj.val),
      });

      if (modalRef.current) {
        gsap.fromTo(
          modalRef.current,
          { opacity: 0, scale: 0.92, y: 16 },
          { opacity: 1, scale: 1.0, y: 0, duration: 0.36, delay: 0.32, ease: 'back.out(1.3)' }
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
      document.documentElement.classList.add('modal-lock');
      document.body.classList.add('modal-lock');
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.documentElement.classList.remove('modal-lock');
      document.body.classList.remove('modal-lock');
      document.body.style.overflow = '';
    };
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  return (
    <div
      data-lenis-prevent="true"
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
      className="fixed inset-0 z-[300] flex items-center justify-center p-3 sm:p-6 select-none"
    >
      {/* Live Volumetric WebGL Corona */}
      <PopupWebGLBackdrop
        accentColor={themeColors?.primaryAccent || '#E61E32'}
        reveal={revealVal}
        onClose={handleClose}
      />

      {/* Cinema Video Window */}
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="relative max-lg:w-[44vw] max-lg:max-w-[350px] max-lg:h-auto lg:w-full lg:max-w-4xl rounded-xl bg-[#08080c] border border-white/15 shadow-2xl overflow-visible"
      >
        <CustomVideoPlayer
          youtubeUrl={data.navbar.showreelYoutubeUrl}
          fallbackVideoUrl={data.navbar.showreelFallbackVideoUrl}
          posterUrl={data.aboutStudio.bannerImage || '/about/1.jpg'}
          title={data.navbar.showreelTitle}
          accentColor={themeColors?.primaryAccent || '#E61E32'}
          onClose={handleClose}
        />
      </div>
    </div>
  );
};

export default ShowreelModal;
