import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Instagram,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Send,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { StoreContactInfoDto } from '../types/store';
import { SiteFooter } from './CraftsmanshipSection';
import { LUXURY_EASE, ValidationShakeBanner } from './MotionPrimitives';

function buildSafeInstagramHref(raw: string): string | null {
  const clean = raw.trim();
  if (!clean) return null;
  if (clean.startsWith('https://')) {
    try {
      const parsed = new URL(clean);
      if (parsed.hostname.includes('instagram.com')) return parsed.toString();
    } catch {
      return null;
    }
  }
  const handle = clean.replace(/^@/, '');
  if (/^[a-zA-Z0-9._]{1,60}$/.test(handle)) {
    return `https://instagram.com/${handle}`;
  }
  return null;
}

export function ContactPage() {
  const [contactInfo, setContactInfo] = useState<StoreContactInfoDto | null>(null);
  const [infoLoading, setInfoLoading] = useState(true);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [websiteHoneypot, setWebsiteHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [submittedMsg, setSubmittedMsg] = useState('');

  const heroRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !heroRef.current) return;

    const ctx = gsap.context(() => {
      gsap.from('.contact-hero-reveal', {
        y: 22,
        opacity: 0,
        duration: 0.75,
        stagger: 0.09,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, heroRef);
    return () => ctx.revert();
  }, []);

  useEffect(() => {
    apiFetch<{ contactInfo: StoreContactInfoDto }>('/api/contact/info')
      .then((res) => setContactInfo(res.contactInfo))
      .catch(() => setContactInfo(null))
      .finally(() => setInfoLoading(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmittedMsg('');

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();

    if (cleanName.length < 2) {
      setFormError('Please enter your full name / لطفاً نام کامل خود را وارد کنید.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Please enter a valid email address / لطفاً یک ایمیل معتبر وارد کنید.');
      return;
    }
    if (cleanPhone && !/^[0-9+\-\s()]{5,32}$/.test(cleanPhone)) {
      setFormError('Phone format is invalid / فرمت شماره تماس صحیح نیست.');
      return;
    }
    if (cleanSubject.length < 2) {
      setFormError('Please enter a subject / لطفاً موضوع پیام را وارد کنید.');
      return;
    }
    if (cleanMessage.length < 5) {
      setFormError('Message must be at least 5 characters / متن پیام باید حداقل ۵ کاراکتر باشد.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({
          fullName: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          subject: cleanSubject,
          message: cleanMessage,
          website: websiteHoneypot,
        }),
      });
      setSubmittedMsg(res.message);
      setFullName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
      setWebsiteHoneypot('');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to send your message right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const instagramHref = contactInfo?.instagram
    ? buildSafeInstagramHref(contactInfo.instagram)
    : null;

  return (
    <div className="min-h-screen bg-[#EAE5DC] text-[#171614] pt-16">
      {/* A. CONTACT HERO */}
      <section
        ref={heroRef}
        className="plaster-canvas border-b border-[#171614]/12 py-14 md:py-20"
      >
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 md:px-10">
          <div className="max-w-3xl space-y-4">
            <p className="contact-hero-reveal text-xs font-semibold uppercase tracking-[0.22em] text-[#8B7152]">
              WE&apos;D LOVE TO HEAR FROM YOU
            </p>
            <h1 className="contact-hero-reveal font-display text-4xl sm:text-6xl md:text-7xl font-bold tracking-[-0.025em] uppercase leading-[0.95] text-[#171614]">
              LET&apos;S TALK.
            </h1>
            <p className="contact-hero-reveal text-sm sm:text-base md:text-lg text-[#5C574F] max-w-2xl leading-relaxed">
              For questions about your order, our collections, or anything else, we&apos;re here to help.
            </p>
          </div>
        </div>
      </section>

      {/* B. CONTACT INFORMATION & MESSAGE FORM */}
      <section className="py-12 md:py-16">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 md:px-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left Column: Structured Contact Details (Real DB settings, zero fake data) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: LUXURY_EASE }}
            className="lg:col-span-5 space-y-6"
          >
            <div className="bg-[#171614] text-[#F4F0E8] p-7 sm:p-9 space-y-6">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8B7152]">
                  Client Concierge & Atelier
                </p>
                <h2 className="font-editorial italic text-2xl sm:text-3xl font-medium mt-2">
                  Direct Channels
                </h2>
                <p dir="rtl" className="font-persian text-xs text-[#EAE5DC]/70 mt-1.5 leading-relaxed">
                  اطلاعات تماس رسمی فروشگاه و شوروم غلامیان مستقیماً از تنظیمات پنل مدیریت بارگذاری می‌شود.
                </p>
              </div>

              {infoLoading ? (
                <div className="space-y-4 py-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-12 bg-white/8 animate-pulse" />
                  ))}
                </div>
              ) : (
                <div className="divide-y divide-[#F4F0E8]/12">
                  {/* Phone */}
                  <div className="py-4 flex items-start gap-3.5">
                    <Phone className="w-4 h-4 text-[#8B7152] shrink-0 mt-1" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] uppercase tracking-[0.16em] text-[#EAE5DC]/65">
                        Phone Number
                      </p>
                      {contactInfo?.phone ? (
                        <a
                          href={`tel:${contactInfo.phone.replace(/\s+/g, '')}`}
                          dir="ltr"
                          className="inline-block mt-1 text-sm font-medium text-[#F4F0E8] hover:text-[#8B7152] transition-colors tabular-nums"
                        >
                          {contactInfo.phone}
                        </a>
                      ) : (
                        <p className="mt-1 text-xs text-[#EAE5DC]/50 italic">
                          Not configured yet
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Email */}
                  <div className="py-4 flex items-start gap-3.5">
                    <Mail className="w-4 h-4 text-[#8B7152] shrink-0 mt-1" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] uppercase tracking-[0.16em] text-[#EAE5DC]/65">
                        Email Address
                      </p>
                      {contactInfo?.email ? (
                        <a
                          href={`mailto:${contactInfo.email}`}
                          dir="ltr"
                          className="inline-block mt-1 text-sm font-medium text-[#F4F0E8] hover:text-[#8B7152] transition-colors break-all"
                        >
                          {contactInfo.email}
                        </a>
                      ) : (
                        <p className="mt-1 text-xs text-[#EAE5DC]/50 italic">
                          Not configured yet
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Physical Address */}
                  <div className="py-4 flex items-start gap-3.5">
                    <MapPin className="w-4 h-4 text-[#8B7152] shrink-0 mt-1" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] uppercase tracking-[0.16em] text-[#EAE5DC]/65">
                        Showroom & Store Address
                      </p>
                      {contactInfo?.address ? (
                        <p
                          dir="auto"
                          className="mt-1 text-sm text-[#F4F0E8] leading-relaxed"
                        >
                          {contactInfo.address}
                        </p>
                      ) : (
                        <p className="mt-1 text-xs text-[#EAE5DC]/50 italic">
                          Not configured yet
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Instagram */}
                  <div className="py-4 flex items-start gap-3.5">
                    <Instagram className="w-4 h-4 text-[#8B7152] shrink-0 mt-1" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] uppercase tracking-[0.16em] text-[#EAE5DC]/65">
                        Instagram
                      </p>
                      {contactInfo?.instagram ? (
                        instagramHref ? (
                          <a
                            href={instagramHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            dir="ltr"
                            className="inline-block mt-1 text-sm font-medium text-[#F4F0E8] hover:text-[#8B7152] transition-colors"
                          >
                            {contactInfo.instagram}
                          </a>
                        ) : (
                          <p dir="ltr" className="mt-1 text-sm text-[#F4F0E8]">
                            {contactInfo.instagram}
                          </p>
                        )
                      ) : (
                        <p className="mt-1 text-xs text-[#EAE5DC]/50 italic">
                          Not configured yet
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Working Hours */}
                  <div className="pt-4 flex items-start gap-3.5">
                    <Clock className="w-4 h-4 text-[#8B7152] shrink-0 mt-1" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] uppercase tracking-[0.16em] text-[#EAE5DC]/65">
                        Working Hours
                      </p>
                      {contactInfo?.hours ? (
                        <p
                          dir="auto"
                          className="mt-1 text-sm text-[#F4F0E8] leading-relaxed"
                        >
                          {contactInfo.hours}
                        </p>
                      ) : (
                        <p className="mt-1 text-xs text-[#EAE5DC]/50 italic">
                          Not configured yet
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {contactInfo?.responseNote && (
                <div className="pt-4 border-t border-[#F4F0E8]/12 text-xs text-[#EAE5DC]/80 leading-relaxed" dir="auto">
                  {contactInfo.responseNote}
                </div>
              )}
            </div>
          </motion.div>

          {/* Right Column: Validated Bilingual Contact Form */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, delay: 0.06, ease: LUXURY_EASE }}
            className="lg:col-span-7 bg-[#F4F0E8] border border-[#171614]/15 p-6 sm:p-9 shadow-[0_24px_55px_-28px_rgba(23,22,20,0.2)]"
          >
            <div className="pb-5 mb-6 border-b border-[#171614]/12 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8B7152]">
                  Send an Inquiry
                </p>
                <h2 className="font-display text-2xl font-bold text-[#171614] mt-1">
                  Message the Atelier
                </h2>
              </div>
              <span dir="rtl" className="font-persian text-xs text-[#5C574F]">
                پشتیبانی دو زبانه (فارسی / English)
              </span>
            </div>

            {submittedMsg ? (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-6 sm:p-8 bg-[#EAE5DC]/70 border border-[#2C5E3B]/30 space-y-4"
              >
                <div className="flex items-center gap-3 text-[#2C5E3B]">
                  <CheckCircle2 className="w-6 h-6 shrink-0" />
                  <p className="font-display text-lg font-bold text-[#171614]">
                    Message Received
                  </p>
                </div>
                <p dir="rtl" className="font-persian text-sm text-[#171614] leading-relaxed">
                  {submittedMsg}
                </p>
                <button
                  type="button"
                  onClick={() => setSubmittedMsg('')}
                  className="px-5 py-2.5 bg-[#171614] text-[#F4F0E8] text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer"
                >
                  Send Another Message
                </button>
              </motion.div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <ValidationShakeBanner message={formError} tone="error" />

                {/* Honeypot anti-spam field */}
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="contact-website">Website</label>
                  <input
                    id="contact-website"
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    value={websiteHoneypot}
                    onChange={(e) => setWebsiteHoneypot(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="contact-fullname"
                      className="flex items-center justify-between text-xs font-semibold text-[#171614] mb-1.5"
                    >
                      <span>Full Name *</span>
                      <span dir="rtl" className="font-persian text-[#5C574F] font-normal">
                        نام و نام خانوادگی
                      </span>
                    </label>
                    <input
                      id="contact-fullname"
                      type="text"
                      dir="auto"
                      required
                      maxLength={120}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your name / نام کامل"
                      className="w-full bg-white border border-[#171614]/20 px-3.5 py-2.5 text-sm text-[#171614]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="contact-email"
                      className="flex items-center justify-between text-xs font-semibold text-[#171614] mb-1.5"
                    >
                      <span>Email Address *</span>
                      <span dir="rtl" className="font-persian text-[#5C574F] font-normal">
                        ایمیل
                      </span>
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      dir="ltr"
                      required
                      maxLength={160}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      className="w-full bg-white border border-[#171614]/20 px-3.5 py-2.5 text-sm text-[#171614] text-left"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="contact-phone"
                      className="flex items-center justify-between text-xs font-semibold text-[#171614] mb-1.5"
                    >
                      <span>Phone Number (Optional)</span>
                      <span dir="rtl" className="font-persian text-[#5C574F] font-normal">
                        شماره تماس (اختیاری)
                      </span>
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      dir="ltr"
                      maxLength={32}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+98 ..."
                      className="w-full bg-white border border-[#171614]/20 px-3.5 py-2.5 text-sm text-[#171614] text-left"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="contact-subject"
                      className="flex items-center justify-between text-xs font-semibold text-[#171614] mb-1.5"
                    >
                      <span>Subject *</span>
                      <span dir="rtl" className="font-persian text-[#5C574F] font-normal">
                        موضوع پیام
                      </span>
                    </label>
                    <input
                      id="contact-subject"
                      type="text"
                      dir="auto"
                      required
                      maxLength={180}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Order inquiry, sizing, tailoring..."
                      className="w-full bg-white border border-[#171614]/20 px-3.5 py-2.5 text-sm text-[#171614]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="contact-message"
                    className="flex items-center justify-between text-xs font-semibold text-[#171614] mb-1.5"
                  >
                    <span>Message *</span>
                    <span dir="rtl" className="font-persian text-[#5C574F] font-normal">
                      متن پیام شما
                    </span>
                  </label>
                  <textarea
                    id="contact-message"
                    rows={5}
                    dir="auto"
                    required
                    maxLength={4000}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Write your question or inquiry here... / پیام خود را بنویسید..."
                    className="w-full bg-white border border-[#171614]/20 px-3.5 py-3 text-sm text-[#171614] leading-relaxed"
                  />
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
                  <p className="text-xs text-[#5C574F]">
                    Your inquiry is delivered directly to our store team.
                  </p>
                  <motion.button
                    type="submit"
                    disabled={submitting}
                    whileTap={submitting ? undefined : { scale: 0.985 }}
                    className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 bg-[#171614] text-[#F4F0E8] hover:bg-[#2E2B27] disabled:opacity-55 transition-colors text-xs font-semibold uppercase tracking-[0.16em] cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Sending...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Send Message</span>
                      </>
                    )}
                  </motion.button>
                </div>
              </form>
            )}
          </motion.div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
