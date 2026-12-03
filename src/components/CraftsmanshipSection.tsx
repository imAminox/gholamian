import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useStore } from '../context/StoreContext';
import { StudioImage } from './StudioImage';

gsap.registerPlugin(ScrollTrigger);

export function SiteFooter() {
  const { navigate, currentPath } = useStore();

  const footerLinkClass = (active = false) =>
    `relative py-0.5 transition-colors duration-200 after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-[1px] after:bg-[#171614] after:origin-left after:transition-transform after:duration-200 ${
      active
        ? 'text-[#171614] font-semibold after:scale-x-100'
        : 'hover:text-[#171614] after:scale-x-0 hover:after:scale-x-100'
    }`;

  const goHomeSection = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    if (currentPath !== '/') {
      navigate('/');
      window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      }, 280);
    } else {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <footer className="bg-[#EAE5DC] py-12 border-t border-[#171614]/12">
      <div className="max-w-[1320px] mx-auto px-6 md:px-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="font-display text-lg font-bold tracking-[0.2em] text-[#171614]"
          >
            GHOLAMIAN
          </a>
          <p className="text-xs text-[#5C574F] mt-1">
            Tailored Menswear · Suits, Shirts, Trousers, Outerwear & Fine Leather
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 sm:gap-6 text-xs text-[#5C574F]">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className={footerLinkClass(currentPath === '/')}
          >
            Home
          </a>
          <a
            href="/shop"
            onClick={(e) => {
              e.preventDefault();
              navigate('/shop');
            }}
            className={footerLinkClass(currentPath.startsWith('/shop'))}
          >
            Shop
          </a>
          <a
            href="#showcase-3d"
            onClick={(e) => goHomeSection(e, 'showcase-3d')}
            className={footerLinkClass(false)}
          >
            3D Showcase
          </a>
          <a
            href="/contact"
            onClick={(e) => {
              e.preventDefault();
              navigate('/contact');
            }}
            className={footerLinkClass(currentPath.startsWith('/contact'))}
          >
            Contact Us
          </a>
          <a
            href="/account"
            onClick={(e) => {
              e.preventDefault();
              navigate('/account');
            }}
            className={footerLinkClass(currentPath.startsWith('/account'))}
          >
            Customer Account
          </a>
          <a
            href="/admin"
            onClick={(e) => {
              e.preventDefault();
              navigate('/admin');
            }}
            className={footerLinkClass(currentPath.startsWith('/admin'))}
          >
            Store Admin
          </a>
        </div>

        <p className="text-xs text-[#5C574F]">
          © {new Date().getFullYear()} Gholamian Menswear. All rights reserved.
        </p>
      </div>
    </footer>
  );
}

export function CraftsmanshipSection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const imageWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !sectionRef.current || !imageWrapRef.current) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        imageWrapRef.current,
        { yPercent: 6, rotateY: -4 },
        {
          yPercent: -6,
          rotateY: 3,
          ease: 'none',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.8,
          },
        }
      );

      gsap.from('.craft-reveal', {
        y: 22,
        opacity: 0,
        duration: 0.7,
        stagger: 0.12,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: sectionRef.current,
          start: 'top 78%',
          once: true,
        },
      });
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  return (
    <>
      <section
        id="craftsmanship"
        ref={sectionRef}
        className="py-20 md:py-28 bg-[#DFD8CC] border-b border-[#171614]/12 overflow-hidden"
      >
        <div className="max-w-[1320px] mx-auto px-6 md:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
            <div className="lg:col-span-6 perspective-stage flex items-center">
              <div
                ref={imageWrapRef}
                className="group preserve-3d w-full aspect-[4/3] overflow-hidden border border-[#171614]/15 shadow-[0_26px_55px_-22px_rgba(23,22,20,0.3)] bg-[#EAE5DC]"
              >
                <StudioImage
                  src="/src/assets/images/gholamian_suits_studio_1796145653416.jpg"
                  alt="Gholamian half-canvas charcoal wool tailoring craftsmanship"
                  className="transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                  fallbackTitle="Gholamian Tailoring Atelier"
                />
              </div>
            </div>

            <div className="lg:col-span-6 bg-[#171614] text-[#F4F0E8] p-8 md:p-12 flex flex-col justify-between gap-8">
              <div>
                <p className="craft-reveal text-xs tracking-[0.2em] uppercase text-[#8B7152] font-semibold">
                  Material & Fit
                </p>
                <h2 className="craft-reveal font-editorial italic text-3xl md:text-5xl font-medium mt-3 leading-[1.1] [text-wrap:balance]">
                  Reliable Fabrics, Everyday Tailoring
                </h2>
                <p className="craft-reveal text-sm md:text-base text-[#EAE5DC]/80 leading-relaxed mt-5">
                  Every garment in our collection is selected from trusted Turkish and American menswear makers, focusing on natural wool and cotton blends, neat stitching, comfortable collar construction, and consistent sizing for work and daily wear.
                </p>
              </div>

              <div className="craft-reveal grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-[#F4F0E8]/15">
                {[
                  { stat: '70%+', desc: 'Wool & cotton natural fiber blends' },
                  { stat: '46–54', desc: 'Standard formal & casual sizing' },
                  { stat: '100%', desc: 'Turkish & American menswear brands' },
                ].map((item) => (
                  <div
                    key={item.stat}
                    className="transition-transform duration-250 hover:-translate-y-0.5"
                  >
                    <p className="font-display text-2xl font-bold tabular-nums text-[#F4F0E8]">
                      {item.stat}
                    </p>
                    <p className="text-xs text-[#EAE5DC]/70 mt-1">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <SiteFooter />
    </>
  );
}
