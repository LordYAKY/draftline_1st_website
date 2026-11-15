import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, Check, ChevronDown } from 'lucide-react';
import gsap from 'gsap';
import { PopupWebGLBackdrop, setSharedBackdropReveal } from './PopupWebGLBackdrop';
import { useSiteData } from '../context/SiteDataContext';

interface ContactModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const STUDIO_PROJECT_OPTIONS = [
  'Original Anime Series',
  'Game Opening / Cinematic Trailer',
  'Manga & Webtoon',
  'Character Design',
  'Music Video / Commercial',
  '2D / 3D Action & VFX',
  'Co-Production',
  'Something Else',
];

export const ContactModal: React.FC<ContactModalProps> = ({ isOpen, onClose }) => {
  const { data, themeColors } = useSiteData();
  const secondaryAccent = themeColors?.secondaryAccent || '#FFB800';

  const projectOptions =
    data.contactSection.projectCategories?.length > 0
      ? data.contactSection.projectCategories
      : STUDIO_PROJECT_OPTIONS;

  const modalRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const revealObjRef = useRef({ val: 0 });
  const isClosingRef = useRef(false);

  const [projectType, setProjectType] = useState(projectOptions[0]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<{ email?: string; message?: string }>({});
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!projectOptions.includes(projectType)) {
      setProjectType(projectOptions[0]);
    }
  }, [projectOptions, projectType]);

  useEffect(() => {
    if (!isDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isDropdownOpen]);

  const handleClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setIsDropdownOpen(false);

    gsap.killTweensOf(revealObjRef.current);
    if (modalRef.current) {
      gsap.killTweensOf(modalRef.current);
      gsap.to(modalRef.current, {
        opacity: 0,
        scale: 0.94,
        duration: 0.2,
        ease: 'power2.in',
      });
    }

    gsap.to(revealObjRef.current, {
      val: 0,
      duration: 0.28,
      delay: 0.14,
      ease: 'power3.inOut',
      onUpdate: () => setSharedBackdropReveal(revealObjRef.current.val),
      onComplete: () => {
        isClosingRef.current = false;
        onClose();
      },
    });
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    isClosingRef.current = false;
    revealObjRef.current.val = 0;
    setSharedBackdropReveal(0);
    setIsDropdownOpen(false);
    setSubmitted(false);
    setIsSubmitting(false);
    setSubmitError(null);
    setProjectType(projectOptions[0]);
    setEmail('');
    setMessage('');
    setErrors({});

    gsap.to(revealObjRef.current, {
      val: 1,
      duration: 0.34,
      ease: 'power3.out',
      onUpdate: () => setSharedBackdropReveal(revealObjRef.current.val),
    });

    if (modalRef.current) {
      gsap.fromTo(
        modalRef.current,
        { opacity: 0, scale: 0.92, y: 16 },
        { opacity: 1, scale: 1.0, y: 0, duration: 0.36, delay: 0.28, ease: 'back.out(1.3)' }
      );
    }

    const revealTarget = revealObjRef.current;
    const modalEl = modalRef.current;
    return () => {
      gsap.killTweensOf(revealTarget);
      if (modalEl) gsap.killTweensOf(modalEl);
    };

  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isDropdownOpen) {
          setIsDropdownOpen(false);
        } else {
          handleClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.documentElement.classList.add('modal-lock');
    document.body.classList.add('modal-lock');
    document.body.style.overflow = 'hidden';
    (window as any).__lenis?.stop();

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.documentElement.classList.remove('modal-lock');
      document.body.classList.remove('modal-lock');
      document.body.style.overflow = '';
      (window as any).__lenis?.start();
    };
  }, [isOpen, isDropdownOpen, handleClose]);

  const handleSelectOption = (opt: string) => {
    setProjectType(opt);
    setIsDropdownOpen(false);
    if (opt === 'Something Else') {
      setTimeout(() => {
        messageInputRef.current?.focus();
      }, 60);
    }
  };

  const validate = () => {
    const errs: { email?: string; message?: string } = {};
    if (!email) {
      errs.email = 'Email address is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errs.email = 'Please provide a valid corporate or studio email';
    }
    if (!message || message.trim().length < 10) {
      errs.message = 'Please provide a brief project summary (at least 10 characters)';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate() || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);

    const customEndpoint = data.contactSection?.customFormEndpoint?.trim();
    const recipientEmail = data.contactSection?.recipientEmail?.trim();
    const studioName = data.brand?.studioName || 'Draftline Studio';

    try {
      if (customEndpoint) {
        let endpoint = customEndpoint;
        let bodyPayload: Record<string, any> = {
          projectType,
          email,
          message,
          _subject: `New Project Inquiry — ${studioName}`,
        };
        if (!endpoint.startsWith('http://') && !endpoint.startsWith('https://')) {
          endpoint = 'https://api.web3forms.com/submit';
          bodyPayload.access_key = customEndpoint;
        }
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(bodyPayload),
        });
        if (!res.ok) throw new Error('Endpoint submission failed');
        setSubmitted(true);
      } else if (recipientEmail) {
        const res = await fetch(
          `https://formsubmit.co/ajax/${encodeURIComponent(recipientEmail)}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              projectType,
              email,
              message,
              _subject: `New Project Inquiry — ${studioName}`,
              _template: 'table',
              _captcha: 'false',
            }),
          }
        );
        if (!res.ok) throw new Error('FormSubmit failed');
        setSubmitted(true);
      } else {
        const mailtoUrl = `mailto:${encodeURIComponent('contact@draftlinestudio.com')}?subject=${encodeURIComponent(
          `New Project Inquiry: ${projectType} — ${studioName}`
        )}&body=${encodeURIComponent(
          `Project Type: ${projectType}\nEmail: ${email}\n\nMessage:\n${message}`
        )}`;
        window.location.href = mailtoUrl;
        setSubmitted(true);
      }
    } catch (err) {
      if (recipientEmail) {
        const mailtoUrl = `mailto:${encodeURIComponent(recipientEmail)}?subject=${encodeURIComponent(
          `New Project Inquiry: ${projectType} — ${studioName}`
        )}&body=${encodeURIComponent(
          `Project Type: ${projectType}\nEmail: ${email}\n\nMessage:\n${message}`
        )}`;
        window.location.href = mailtoUrl;
        setSubmitted(true);
      } else {
        setSubmitError('Could not send message right now. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      data-lenis-prevent="true"
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
      className="fixed inset-0 z-[300] flex items-center justify-center p-4 sm:p-6 select-none"
    >

      <PopupWebGLBackdrop accentColor={secondaryAccent} reveal={0} onClose={handleClose} />

      <div
        ref={modalRef}
        data-lenis-prevent="true"
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 contact-modal-container max-lg:w-[86vw] max-lg:max-w-[720px] max-lg:max-h-[84dvh] max-lg:p-4 w-[94vw] lg:max-w-xl max-h-[86vh] overflow-y-auto overscroll-contain rounded-2xl p-6 sm:p-7 md:p-8 bg-gradient-to-b from-[#18120c]/[0.95] via-[#0c0a0e]/[0.96] to-[#130d09]/[0.97] lg:from-[#1a130b]/85 lg:via-[#0c0a0e]/90 lg:to-[#140d08]/94 lg:backdrop-blur-md border border-amber-400/20 shadow-[0_25px_90px_rgba(0,0,0,0.88),0_0_70px_-10px_rgba(245,158,11,0.22),inset_0_1px_24px_rgba(255,190,90,0.08)] select-none will-change-transform scrollbar-thin scrollbar-thumb-white/20"
      >

        <div className="flex lg:hidden justify-end w-full mb-1 flex-shrink-0">
          <button
            type="button"
            onClick={handleClose}
            className="w-7 h-7 rounded-full bg-white/[0.08] hover:bg-[#E61E32] hover:scale-110 text-white flex items-center justify-center transition-all cursor-pointer shadow-md"
            title="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleClose}
          className="hidden lg:flex absolute top-5 right-5 w-9 h-9 rounded-full bg-white/[0.06] hover:bg-[#E61E32] hover:scale-110 text-white items-center justify-center transition-all cursor-pointer shadow-md z-20"
          title="Close"
        >
          <X className="w-4 h-4" />
        </button>

        {submitted ? (
          <div className="py-10 text-center space-y-4">
            <div className="w-16 h-16 bg-[#E61E32] text-white rounded-full flex items-center justify-center mx-auto shadow-[0_0_30px_rgba(230,30,50,0.6)]">
              <Check className="w-8 h-8" />
            </div>
            <h3 className="anime-title text-4xl sm:text-5xl text-white">
              MESSAGE SENT!
            </h3>
            <p className="font-outfit text-sm sm:text-base text-white/80 max-w-md mx-auto leading-relaxed">
              Thank you for reaching out. We will reply as soon as possible.
            </p>
          </div>
        ) : (
          <form
            noValidate
            onSubmit={handleSubmit}
            className="max-lg:grid max-lg:grid-cols-12 max-lg:gap-4 max-lg:items-stretch lg:space-y-3.5 xl:space-y-4"
          >

            <div className="max-lg:col-span-5 flex flex-col justify-between max-lg:space-y-2 lg:space-y-3 xl:space-y-4">
              <div className="space-y-0.5 lg:space-y-1 lg:pr-8">
                <div
                  className="brush-text text-base sm:text-lg lg:text-2xl tracking-wide mb-0.5 lg:mb-1"
                  style={{ color: secondaryAccent }}
                >
                  Start a Conversation
                </div>
                <h2 className="contact-modal-title anime-title text-2xl sm:text-3xl lg:text-3xl xl:text-4xl 2xl:text-5xl text-white tracking-tight leading-none">
                  {data.contactSection.modalTitle}
                </h2>
                <p className="font-outfit text-[11px] lg:text-xs xl:text-sm text-white/70 line-clamp-1 lg:line-clamp-none mt-1">
                  {data.contactSection.modalSubtitle}
                </p>
              </div>

              <div ref={dropdownRef} className="space-y-1 text-left relative z-30">
                <label className="block text-[10px] lg:text-xs font-cabinet font-semibold uppercase tracking-wider text-white/70">
                  Project Type
                </label>

                <button
                  type="button"
                  onClick={() => setIsDropdownOpen((prev) => !prev)}
                  className={`w-full flex items-center justify-between bg-[#12121E]/95 border rounded-xl text-white font-sans text-xs lg:text-sm p-2.5 lg:p-3 outline-none cursor-pointer transition-all ${
                    isDropdownOpen
                      ? 'border-amber-400/80 shadow-[0_0_15px_rgba(251,191,36,0.25)]'
                      : 'border-white/15 hover:border-white/30'
                  }`}
                >
                  <span className="truncate">{projectType}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 lg:w-4 lg:h-4 text-white/60 transition-transform duration-300 ${
                      isDropdownOpen ? 'rotate-180 text-amber-400' : ''
                    }`}
                  />
                </button>

                {isDropdownOpen && (
                  <div
                    style={{ backgroundColor: '#0d0a08' }}
                    className="absolute top-full left-0 right-0 mt-1.5 z-50 bg-[#0d0a08] border border-amber-500/30 rounded-xl shadow-[0_25px_70px_rgba(0,0,0,0.98)] py-1 max-h-40 lg:max-h-72 overflow-y-auto scrollbar-thin scrollbar-thumb-white/20"
                  >
                    {projectOptions.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleSelectOption(opt)}
                        style={{
                          backgroundColor:
                            projectType === opt ? 'rgba(245, 158, 11, 0.22)' : 'transparent',
                        }}
                        className={`w-full text-left px-3 py-2 lg:px-4 lg:py-2.5 text-xs lg:text-sm transition-colors cursor-pointer flex items-center justify-between ${
                          projectType === opt
                            ? 'text-amber-200 font-semibold'
                            : 'text-white/85 hover:bg-amber-500/15 hover:text-white'
                        }`}
                      >
                        <span>{opt}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1 text-left">
                <label className="block text-[10px] lg:text-xs font-cabinet font-semibold uppercase tracking-wider text-white/70">
                  Your Email
                </label>
                <input
                  type="email"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  className={`w-full bg-[#12121E]/90 border rounded-xl text-white font-sans text-xs lg:text-sm p-2.5 lg:p-3 outline-none transition-all ${
                    errors.email
                      ? 'border-[#E61E32]'
                      : 'border-white/15 focus:border-amber-400/70 focus:shadow-[0_0_15px_rgba(251,191,36,0.2)]'
                  }`}
                />
                {errors.email && (
                  <p className="text-[#E61E32] text-[10px] lg:text-xs font-sans tracking-wide mt-0.5">
                    {errors.email}
                  </p>
                )}
              </div>
            </div>

            <div className="max-lg:col-span-7 flex flex-col justify-between max-lg:space-y-2 lg:space-y-3 xl:space-y-4 pt-0 lg:pt-1">
              <div className="space-y-1 text-left flex-1 flex flex-col">
                <label className="block text-[10px] lg:text-xs font-cabinet font-semibold uppercase tracking-wider text-white/70">
                  Tell us about your project
                </label>
                <textarea
                  ref={messageInputRef}
                  rows={3}
                  placeholder={
                    projectType === 'Something Else'
                      ? 'Tell us about your project, idea, or custom collaboration...'
                      : 'Describe your vision, target timeline, format, or creative goals...'
                  }
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    if (errors.message) setErrors((prev) => ({ ...prev, message: undefined }));
                  }}
                  className={`w-full flex-1 min-h-[75px] lg:min-h-[85px] xl:min-h-[105px] bg-[#12121E]/90 border rounded-xl text-white font-sans text-xs lg:text-sm p-2.5 lg:p-3 outline-none resize-none transition-all ${
                    errors.message
                      ? 'border-[#E61E32]'
                      : 'border-white/15 focus:border-amber-400/70 focus:shadow-[0_0_15px_rgba(251,191,36,0.2)]'
                  }`}
                />
                {errors.message && (
                  <p className="text-[#E61E32] text-[10px] lg:text-xs font-sans tracking-wide mt-0.5">
                    {errors.message}
                  </p>
                )}
              </div>

              <div className="pt-1 space-y-2">
                {submitError && (
                  <p className="text-[#E61E32] text-xs font-sans tracking-wide text-center">
                    {submitError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`w-full py-2.5 lg:py-3 xl:py-3.5 bg-gradient-to-r from-[#E61E32] via-[#FF6B00] to-amber-500 hover:brightness-110 text-white font-cabinet font-bold text-xs uppercase tracking-widest rounded-xl shadow-[0_0_25px_rgba(230,30,50,0.45)] transition-all cursor-pointer ${
                    isSubmitting ? 'opacity-70 cursor-not-allowed' : ''
                  }`}
                >
                  {isSubmitting ? 'SENDING...' : 'SEND MESSAGE'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default ContactModal;
