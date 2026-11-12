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

  // Animate In: Fluid spring scale & WebGL backdrop reveal
  useEffect(() => {
    if (isOpen) {
      setIsClosing(false);
      const revealObj = { val: 0 };
      gsap.to(revealObj, {
        val: 1,
        duration: 0.65,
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
        className="relative z-10 showreel-modal-container aspect-video max-lg:h-[68dvh] max-lg:w-auto max-lg:max-w-[70vw] lg:w-full lg:max-w-4xl bg-[#07070D] border border-white/10 shadow-[0_25px_80px_rgba(0,0,0,0.95)] rounded-xl lg:rounded-2xl overflow-hidden group select-none will-change-transform"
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
