import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, Layers, Ruler, ShieldCheck, Sparkles } from 'lucide-react';
import { HERO_RACK_IMAGE } from '../data/catalog';
import { StudioImage } from './StudioImage';

gsap.registerPlugin(ScrollTrigger);

export function HeroSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const rackRef = useRef<HTMLDivElement | null>(null);
  const headlineRef = useRef<HTMLDivElement | null>(null);
  const sunbeamRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !sectionRef.current) return;

    const cleanups: Array<() => void> = [];

    const ctx = gsap.context(() => {
      // Staggered entrance animation for hero typography
      gsap.from('.hero-stagger', {
        y: 26,
        opacity: 0,
        duration: 0.9,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      // Scroll-driven 3D rack depth and tilt
      if (rackRef.current) {
        gsap.to(rackRef.current, {
          yPercent: -6,
          scale: 1.035,
          rotateX: 3.5,
          ease: 'none',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.7,
          },
        });

        // Desktop-only pointer-reactive subtle 3D micro-tilt with zero React re-renders
        const finePointer = window.matchMedia('(pointer: fine)').matches;
        if (finePointer) {
          const rackEl = rackRef.current;
          const rotY = gsap.quickTo(rackEl, 'rotateY', { duration: 0.55, ease: 'power3.out' });
          const tiltZ = gsap.quickTo(rackEl, 'rotationZ', { duration: 0.55, ease: 'power3.out' });

          const handlePointerMove = (e: PointerEvent) => {
            const rect = rackEl.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) return;
            const normX = (e.clientX - rect.left) / rect.width - 0.5;
            const normY = (e.clientY - rect.top) / rect.height - 0.5;
            rotY(normX * 3.2);
            tiltZ(normX * normY * 1.1);
          };

          const handlePointerLeave = () => {
            rotY(0);
            tiltZ(0);
          };

          rackEl.addEventListener('pointermove', handlePointerMove, { passive: true });
          rackEl.addEventListener('pointerleave', handlePointerLeave, { passive: true });
          cleanups.push(() => {
            rackEl.removeEventListener('pointermove', handlePointerMove);
            rackEl.removeEventListener('pointerleave', handlePointerLeave);
          });
        }
      }

      // Headline gentle recede on scroll
      if (headlineRef.current) {
        gsap.to(headlineRef.current, {
          yPercent: 18,
          opacity: 0.35,
          ease: 'none',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top top',
            end: '75% top',
            scrub: 0.6,
          },
        });
      }

      // Diagonal sunbeam sweep
      if (sunbeamRef.current) {
        gsap.to(sunbeamRef.current, {
          xPercent: 14,
          opacity: 0.65,
          ease: 'none',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top top',
            end: 'bottom top',
            scrub: 0.9,
          },
        });
      }
    }, sectionRef);

    return () => {
      cleanups.forEach((fn) => fn());
      ctx.revert();
    };
  }, []);

  return (
    <section
      id="hero"
      ref={sectionRef}
      className="relative plaster-canvas pt-24 pb-12 md:pt-28 md:pb-16 overflow-hidden border-b border-[#171614]/10"
    >
      {/* Animated diagonal architectural sunlight layer */}
      <div
        ref={sunbeamRef}
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -left-24 w-[70%] h-[120%] bg-gradient-to-br from-white/40 via-white/10 to-transparent rotate-12 blur-2xl"
      />

      <div className="relative z-10 max-w-[1320px] mx-auto px-6 md:px-10">
        {/* Top Editorial Flanking Notes matching reference poster composition */}
        <div className="hero-stagger flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4 text-[11px] sm:text-xs tracking-[0.14em] sm:tracking-[0.18em] uppercase text-[#5C574F] pb-5 sm:pb-6 border-b border-[#171614]/10">
          <span>Gholamian Menswear House</span>
          <span className="hidden sm:inline text-[#171614]/30">◆</span>
          <span>Tailored Essentials · Autumn / Winter</span>
        </div>

        {/* Display Headline Block */}
        <div
          ref={headlineRef}
          className="text-center pt-8 pb-8 md:pt-10 md:pb-10 max-w-4xl mx-auto"
        >
          <h1 className="hero-stagger font-display font-bold tracking-[-0.02em] text-[#171614] uppercase leading-[0.95] text-[clamp(2.5rem,6vw,5.25rem)] [text-wrap:balance]">
            The New Collection
          </h1>
          <p className="hero-stagger mt-4 text-sm md:text-base tracking-[0.22em] uppercase text-[#5C574F]">
            Precision Tailoring. Modern Ease.
          </p>
        </div>

        {/* Centerpiece 3D Parallax Garment Rack */}
        <div className="perspective-stage max-w-[1160px] mx-auto">
          <div
            ref={rackRef}
            className="group hero-stagger preserve-3d relative aspect-[16/9] w-full overflow-hidden bg-[#DDD5C7] shadow-[0_28px_60px_-24px_rgba(23,22,20,0.28)] border border-[#171614]/10 transition-shadow duration-500 hover:shadow-[0_34px_70px_-22px_rgba(23,22,20,0.34)]"
          >
            <StudioImage
              src={HERO_RACK_IMAGE}
              alt="Gholamian menswear studio rack featuring charcoal tailored blazer, ivory formal shirt, olive sport jacket, and sand trousers"
              className="object-center transition-transform duration-700 ease-out group-hover:scale-[1.025]"
              fallbackTitle="GHOLAMIAN — Tailored Studio Rack"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#171614]/20 via-transparent to-transparent transition-opacity duration-500 group-hover:opacity-80" />
          </div>
        </div>

        {/* Bottom Editorial Pillars + Primary Shop Action matching reference footer strip */}
        <div className="hero-stagger mt-10 pt-8 border-t border-[#171614]/12 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 lg:gap-10 flex-1">
            {[
              {
                Icon: Layers,
                title: 'Natural Fabrics',
                desc: 'Wool, cotton & linen blends',
              },
              {
                Icon: ShieldCheck,
                title: 'Clean Stitching',
                desc: 'Neat collar & seam finish',
              },
              {
                Icon: Ruler,
                title: 'Modern Fit',
                desc: 'Formal & casual cuts',
              },
              {
                Icon: Sparkles,
                title: 'Accessories',
                desc: 'Cologne & leather belts',
              },
            ].map(({ Icon, title, desc }) => (
              <div
                key={title}
                className="group flex items-center gap-3 transition-transform duration-200 hover:-translate-y-0.5"
              >
                <Icon className="w-5 h-5 stroke-[1.4] text-[#171614] shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:text-[#8B7152]" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#171614]">
                    {title}
                  </p>
                  <p className="text-xs text-[#5C574F] mt-0.5">{desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 shrink-0">
            <a
              href="#showcase-3d"
              className="group inline-flex items-center gap-3 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] active:scale-[0.98] transition-all duration-200 px-6 py-3 text-xs font-semibold tracking-[0.18em] uppercase whitespace-nowrap shrink-0"
            >
              <span>Shop Now</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-250 group-hover:translate-x-1" />
            </a>
            <a
              href="#catalog"
              dir="rtl"
              className="font-persian inline-flex items-center justify-center border border-[#171614]/30 text-[#171614] hover:border-[#171614] hover:bg-[#171614]/5 active:scale-[0.98] transition-all duration-200 px-5 py-3 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              خرید مستقیم
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
