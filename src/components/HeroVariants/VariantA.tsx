"use client";

import { useState, useEffect, useRef } from "react";
import Image, { getImageProps } from "next/image";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Images } from "@/lib/assets";
import { HOME_NEWS } from "@/lib/home-news";
import { useHref, useT } from "@/i18n/LocaleProvider";
import { playOnPage, youtubeWatchUrl } from "@/lib/youtube";

// The award photo uses separate landscape and portrait crops to keep faces clear.
const LANDSCAPE_SHAPE = "(min-aspect-ratio: 1/1)";
const LANDSCAPE_SIZES = "(min-aspect-ratio: 3/2) 100vw, 150vh";
const PORTRAIT_SIZES = "(min-aspect-ratio: 11/20) 100vw, 55vh";
// The part of the award photo that stays in view when the screen crops it.
const AWARD_POSITION = "object-[75%_50%] [@media(min-aspect-ratio:1/1)]:object-[75%_40%]";
// The news slide's picture is a framed card: beside the headline on screens wider than tall, under it on the rest.
const NEWS_CARD_SIZES = "(orientation: landscape) min(46vw, 880px), 92vw";

type Crop = ReturnType<typeof getImageProps>["props"];

/** A photo with a landscape and a portrait crop, faded in when it's its slide's turn. */
function CroppedPhoto({ landscape, portrait, shown }: { landscape: Crop; portrait: Crop; shown: boolean }) {
  return (
    <div className={`absolute inset-0 transition-opacity duration-1000 motion-reduce:transition-none ${shown ? "opacity-100" : "opacity-0"}`} aria-hidden={!shown}>
      <picture>
        <source media={LANDSCAPE_SHAPE} srcSet={landscape.srcSet} sizes={landscape.sizes} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img {...portrait} alt={portrait.alt} />
      </picture>
    </div>
  );
}

const otherPhotos = [
  { src: Images.heroes.chicken, alt: "Poultry farming", sizes: "(min-aspect-ratio: 3/2) 100vw, 150vh" },
  { src: Images.heroes.dairy, alt: "Dairy farming", sizes: "(min-aspect-ratio: 3/2) 100vw, 150vh" },
  { src: Images.heroes.slide76, alt: "ChemLife animal nutrition", sizes: "(min-aspect-ratio: 2/1) 100vw, 200vh" },
  { src: Images.heroes.slide87, alt: "ChemLife innovation", sizes: "(min-aspect-ratio: 2/1) 100vw, 200vh" },
];

const STORY_VIDEO_ID = "-amOgNcjYNg";

// Larger on desktop, so the buttons hold their own under the big headline.
const primaryCtaClass =
  "inline-flex items-center justify-center gap-2 min-h-12 lg:min-h-14 px-7 lg:px-9 py-3 rounded-full text-sm lg:text-base font-semibold bg-brand-orange-aa border-2 border-brand-orange-aa text-white hover:bg-white hover:text-brand-orange-aa shadow-md hover:shadow-xl transition-all duration-300 transform hover:-translate-y-0.5";
const secondaryCtaClass =
  "inline-flex items-center justify-center gap-2 min-h-12 lg:min-h-14 px-7 lg:px-9 py-3 rounded-full text-sm lg:text-base font-semibold border-2 border-white/80 text-white hover:bg-white hover:text-brand-navy transition-all duration-300 transform hover:-translate-y-0.5";

// Labels are in the language file (home.stats), in this order.
const stats = [
  { value: 30, suffix: "+" },
  { value: 16, suffix: "+" },
  { value: 22, suffix: "+" },
  { value: 7, suffix: "+" },
];

function AnimatedCounter({ value, suffix }: { value: number; suffix: string }) {
  // Starts at the real value so the server-rendered HTML (search engines, slow connections)
  // shows it. The count-up from 0 runs only once the browser is running JavaScript and the number is on screen.
  const [count, setCount] = useState(value);
  const ref = useRef<HTMLSpanElement>(null);
  const counted = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !counted.current) {
          counted.current = true;
          const duration = 1500;
          const steps = 60;
          const increment = value / steps;
          let current = 0;
          setCount(0);
          timer = setInterval(() => {
            current += increment;
            if (current >= value) {
              setCount(value);
              clearInterval(timer);
            } else {
              setCount(Math.floor(current));
            }
          }, duration / steps);
        }
      },
      { threshold: 0.5 }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      clearInterval(timer);
    };
  }, [value]);

  return (
    <span ref={ref} className="font-heading text-xl md:text-3xl font-bold leading-none tracking-tight text-brand-navy tabular-nums">
      {count}<span className="text-teal-aa">{suffix}</span>
    </span>
  );
}

export default function HeroVariantA() {
  // One position for both: each headline has its photo, so the dots change the photo along with the headline.
  const [photo, setPhoto] = useState(0);
  const [storyOpen, setStoryOpen] = useState(false);
  const t = useT();
  const href = useHref();
  const taglines = t.home.taglines;
  // The news slide, when there is one, comes first; the award photo and the other photos follow, each with a tagline.
  const news = HOME_NEWS;
  const awardAt = news ? 1 : 0;
  const slideCount = otherPhotos.length + 1 + awardAt;
  const newsShown = !!news && photo === 0;
  const slide = newsShown ? 0 : (photo - awardAt) % taglines.length;
  const tagline = taglines[slide];
  // Only the award photo's tagline needs the compact top layout to leave the people unobstructed (the news slide has its own).
  const awardLayout = photo === awardAt;
  // The first slide's photo is the page's largest paint, so it alone loads with priority.
  const crop = (src: string, sizes: string, alt: string, position: string, lead: boolean) =>
    getImageProps({ src, alt, fill: true, sizes, ...(lead ? { priority: true } : { loading: "eager" as const }), className: `object-cover animate-ken-burns ${position}` }).props;
  const award = {
    landscape: crop(Images.heroes.awardsLandscape, LANDSCAPE_SIZES, t.home.heroAlt, AWARD_POSITION, !news),
    portrait: crop(Images.heroes.awardsPortrait, PORTRAIT_SIZES, t.home.heroAlt, AWARD_POSITION, !news),
  };
  // The news card's two pictures, from the organisers' media kit and always shown whole (they carry other
  // organisations' logos): the Select 200 card, and the wide banner for when the room under the headline is a low
  // strip (short phones).
  const newsCard = news && {
    card: getImageProps({ src: news.card, alt: t.home.news.alt, width: 1600, height: 1192, sizes: NEWS_CARD_SIZES, priority: true, className: "block w-full h-auto" }).props,
    banner: getImageProps({ src: news.banner, alt: t.home.news.bannerAlt, width: 1600, height: 471, sizes: "92vw", loading: "lazy", className: "block w-full h-auto" }).props,
  };

  useEffect(() => {
    if (!storyOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setStoryOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [storyOpen]);

  // The other photos aren't shown for 6 s, so they load once the page has: before that they'd share the connection
  // with the first photo and slow it down on phones. The slideshow starts once they're loading.
  const [othersReady, setOthersReady] = useState(false);
  useEffect(() => {
    const ready = () => setOthersReady(true);
    if (document.readyState === "complete") return ready();
    window.addEventListener("load", ready, { once: true });
    return () => window.removeEventListener("load", ready);
  }, []);

  // Restarts on every change, so a slide picked from the dots also stays up for the full 6 s. It waits while the
  // pointer or the keyboard is on the buttons, so a button (the news slide has its own) doesn't change under a click.
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!othersReady || held) return;
    const timer = setTimeout(() => setPhoto((p) => (p + 1) % slideCount), 6000);
    return () => clearTimeout(timer);
  }, [photo, othersReady, slideCount, held]);

  // Picking a dot before the page has finished loading starts the other photos loading straight away.
  const goTo = (i: number) => {
    setOthersReady(true);
    setPhoto(i);
  };

  // While the numbers' strip is behind the floating search and chat buttons (at the bottom of the screen on arrival),
  // they sit centred on it, at its two ends, beside the figures; once it scrolls past, they settle back.
  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const root = document.documentElement;
    const wide = window.matchMedia("(min-width: 768px)");
    const laptop = window.matchMedia("(min-width: 1024px)");
    let frame = 0;
    const update = () => {
      frame = 0;
      const { top, bottom } = strip.getBoundingClientRect();
      const view = window.innerHeight;
      // The buttons' band, up from the bottom of the screen: 16px (24px from tablets up) below a 60px bubble (72px
      // from laptops up).
      const gap = wide.matches ? 24 : 16;
      const tallest = laptop.matches ? 72 : 60;
      const behind = top < view - gap && bottom > view - gap - tallest;
      root.style.setProperty("--float-lift", `${behind ? Math.round(view - gap - tallest / 2 - (top + bottom) / 2) : 0}px`);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      root.style.removeProperty("--float-lift");
    };
  }, []);

  // min-h-svh: the screen height with the browser's toolbars showing, so on phones the stats aren't hidden under them.
  return (
    <section className="relative min-h-svh flex flex-col overflow-hidden bg-brand-navy">
      {/* The photo, behind the headline and actions; the numbers' strip sits below it. */}
      <div className="relative flex-1 flex flex-col">
      {/* Deep Navy Backdrop Base */}
      <div className="absolute inset-0 bg-brand-navy z-0" />

      {/* The first slide's photo, preloaded since it's the page's largest paint: the news card's, or else the award
          photo's crop for the screen's shape. */}
      {newsCard ? (
        <link rel="preload" as="image" imageSrcSet={newsCard.card.srcSet} imageSizes={newsCard.card.sizes} fetchPriority="high" />
      ) : (<>
        <link rel="preload" as="image" imageSrcSet={award.landscape.srcSet} imageSizes={award.landscape.sizes} media={LANDSCAPE_SHAPE} fetchPriority="high" />
        <link rel="preload" as="image" imageSrcSet={award.portrait.srcSet} imageSizes={award.portrait.sizes} media="not all and (min-aspect-ratio: 1/1)" fetchPriority="high" />
      </>)}
      <div className="absolute inset-0 z-10">
        {/* Behind the news slide the award photo waits with the others, so it doesn't slow the first photo down. */}
        {(!news || othersReady) && <CroppedPhoto {...award} shown={photo === awardAt} />}
        {othersReady && otherPhotos.map((image, index) => (
          <div key={image.src} className={`absolute inset-0 transition-opacity duration-1000 motion-reduce:transition-none ${photo === index + 1 + awardAt ? "opacity-100" : "opacity-0"}`} aria-hidden={photo !== index + 1 + awardAt}>
            <Image src={image.src} alt={image.alt} fill sizes={image.sizes} loading="eager" className="object-cover animate-ken-burns" />
          </div>
        ))}
      </div>

      {/* A fade from the left behind the left-aligned headline, on every photo (keeps the rest of the photo's colours). */}
      <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent z-20" />
      <div className="absolute inset-0 bg-black/10 z-20" />

      {/* The news slide has no full-screen photo: its backdrop (near-black with a field of dots, like the media
          kit's own graphics; see globals.css) covers the photos and their fade while it is up, and its picture is a
          card beside the headline. */}
      {news && <div aria-hidden="true" className={`hero-news-backdrop pointer-events-none absolute inset-0 z-[21] transition-opacity duration-1000 motion-reduce:transition-none ${newsShown ? "opacity-100" : "opacity-0"}`} />}

      {/* The headline and actions; the headline dots sit at their right. While the news slide is up, its photo card
          takes the room beside them (screens wider than tall) or under them (the rest). */}
      <div className={`relative z-30 flex-1 ${newsShown ? "grid grid-rows-[auto_minmax(104px,1fr)] landscape:grid-rows-1 landscape:grid-cols-[auto_minmax(0,1fr)]" : "flex"}`}>
      {/* Not held to the 1200px column: the headline sits a fixed margin in from the screen's left edge. */}
      <div className={`px-6 md:px-12 lg:px-16 xl:px-20 w-full flex flex-col justify-start md:justify-center pt-36 pb-6 md:pt-40 md:pb-8 short:pt-40 short:pb-4 short-phone:pt-36 short-phone:pb-2`}>
        {/* w-full: without it, this box has no explicit width, so its auto side margins (for centering)
            stop it from stretching and it shrinks to fit whichever tagline is showing — moving and
            resizing the buttons below it from one slide to the next. */}
        {/* Phones: at the top, under the header, leaving the photo below in view. Wider screens: centred in the height
            above the numbers' strip, on every photo. (Upright tablets on the news slide: at the top too, since the
            slide's layout gives this column only its own height, with the photo card under it.) */}
        <div className="w-full max-w-3xl flex-1 flex flex-col text-left items-start justify-start md:justify-center">
          <div className="flex flex-col items-start text-left w-full md:min-h-[340px] short:min-h-0 justify-start md:justify-center">
            {/* The page's heading stays the first tagline while the news slide is up: it is what the page is about. */}
            {newsShown && <h1 className="sr-only">{taglines[0].join(" ")}</h1>}
            {/* Keep the initial headline visible during hydration. */}
            <AnimatePresence mode="wait" initial={false}>
              {newsShown ? (
              <motion.div
                key="news"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.6, ease: [0.25, 0.1, 0, 1] }}
                className="mb-5 sm:mb-8 short:mb-5 short-phone:mb-3"
              >
                {/* Who gave the recognition, above the headline that says what it is. */}
                <p className="inline-flex items-center gap-2 mb-3 sm:mb-5 short-phone:mb-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[length:clamp(9px,2.9vw,11px)] sm:text-xs 2xl:text-sm font-semibold uppercase tracking-[0.12em] sm:tracking-[0.16em] text-white backdrop-blur-sm">
                  <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-brand-orange" />
                  {t.home.news.kicker}
                </p>
                {/* Smaller than the taglines, so the photo card beside it keeps a good share of the width (and, on the
                    narrowest screens, so its lines still fit). */}
                <p className="font-heading text-[length:clamp(18px,8.8vw_-_4.5px,34px)] sm:text-4xl xl:text-5xl 2xl:text-[3.5rem] md:max-lg:portrait:text-5xl leading-[1.1] text-white font-bold text-left">
                  {t.home.news.headline[0]}<br />
                  <span className="text-brand-orange">{t.home.news.headline[1]}</span><br />
                  {t.home.news.headline[2]}
                </p>
                {/* What the list recognised, under the headline. Beside the photo card it is no wider than the headline
                    ("w-0 min-w-full": it adds nothing to the column's width, so the card keeps its room); above the
                    card it may run the screen's width, to stay on one line. */}
                <p className="landscape:w-0 landscape:min-w-full mt-2 sm:mt-4 text-[length:clamp(11.5px,3.5vw,14px)] sm:text-base xl:text-lg leading-snug text-white/75">
                  {t.home.news.reason}
                </p>
              </motion.div>
              ) : (
              /* On phones the size follows the screen width so every tagline fits on its three lines, which keeps
                 the buttons below in the same place on every slide. */
              <motion.h1
                key={slide}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ duration: 0.6, ease: [0.25, 0.1, 0, 1] }}
                className={`font-heading text-[length:clamp(24px,8.8vw_-_4.5px,34px)] sm:text-5xl md:text-6xl leading-[1.1] text-white font-bold text-left ${awardLayout ? "2xl:text-7xl mb-5 sm:mb-8" : "lg:text-7xl mb-8 sm:mb-16"} short:text-5xl short:mb-5 short-phone:mb-4`}
              >
                {tagline[0]}<br />
                <span className="text-teal-400">{tagline[1]}</span><br />
                {tagline[2]}
              </motion.h1>
              )}
            </AnimatePresence>

            {/* The news slide has one button, to its article; on phones the dots sit beside it, which leaves the
                photo card under them more height. On the other slides this box is not there ("contents"). */}
            <div className={newsShown ? "w-full flex flex-row flex-wrap items-center gap-x-2 md:flex-col md:items-start" : "contents"}>
            {/* Phones: stacked, both as wide as the longer label. Wider screens: side by side. */}
            <div
              className={`grid justify-start gap-3 sm:flex sm:flex-row sm:flex-wrap sm:items-center sm:gap-4 mt-2 ${newsShown ? "md:w-full" : "w-full"}`}
              onMouseEnter={() => setHeld(true)}
              onMouseLeave={() => setHeld(false)}
              onFocus={() => setHeld(true)}
              onBlur={() => setHeld(false)}
            >
              {news && newsShown ? (<>
              <Link href={href(news.path)} className={primaryCtaClass}>
                <span>{t.home.news.readMore}<span className="sr-only">: {t.home.news.about}</span></span>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
              </Link>
              </>) : (<>
              <Link href={href("/products")} className={primaryCtaClass}>
                {t.home.findProduct}
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
              </Link>
              <Link href={href("/contact?type=nutritionist")} className={secondaryCtaClass}>
                {t.home.talkToNutritionist}
              </Link>
              </>)}
            </div>

            <a
              href={youtubeWatchUrl(STORY_VIDEO_ID)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => playOnPage(e, () => setStoryOpen(true))}
              className={`tap-target inline-flex items-center gap-2 text-sm lg:text-base font-semibold text-white/85 hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer ${newsShown ? "max-md:hidden mt-4 lg:mt-5" : awardLayout ? "mt-4 lg:mt-5" : "mt-5 lg:mt-6"} short:mt-3 short-phone:mt-2`}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                <path d="M8 5v14l11-7z" />
              </svg>
              {t.home.watchStory}
            </a>

            {/* Phones: the headline dots under the buttons (wider screens have them down the right side).
                A 44px-tall tap area around each dot, at least 24px wide (WCAG 2.5.8), so the row stays compact. */}
            <div className={`flex md:hidden ${newsShown ? "mt-2" : "mt-3 short-phone:mt-0"}`}>
              {Array.from({ length: slideCount }, (_, i) => (
                <button
                  key={i}
                  onClick={() => goTo(i)}
                  className="py-[18px] px-2 flex items-center justify-center"
                  aria-label={`${t.home.goToSlide} ${i + 1}`}
                  aria-current={i === photo ? "true" : undefined}
                >
                  <span className={`h-2 rounded-full transition-all duration-300 ${i === photo ? "w-6 bg-teal-400" : "w-2 bg-white/40"}`} />
                </button>
              ))}
            </div>
            </div>
          </div>
        </div>

      </div>

        {/* The news slide's picture, as a framed card in the room the headline leaves: the kit's Select 200 card, as
            large as fits whole; or, where that room is a low strip (short phones: wider than 9:4, where the card
            would be under three-fifths of the width), the kit's wide banner. Leaving
            the slide, it fades out where it stands ("popLayout") while the layout returns to the other slides'. The
            right-hand room is the dots'. */}
        <AnimatePresence initial={false} mode="popLayout">
          {newsCard && newsShown && (
            <motion.div
              key="news-card"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.8 }}
              className="[container-type:size] min-w-0 flex items-start justify-center px-6 pb-4 md:pl-12 md:pr-[124px] md:pb-8 lg:pl-16 lg:pr-[132px] landscape:items-center landscape:pl-0 landscape:pt-[168px] landscape:pb-10 short:landscape:pt-[152px] short:landscape:pb-6"
            >
              {/* Widths: all of the box's, or as much as its height allows at the picture's own shape. */}
              <div className="max-w-full w-[min(100cqw,134.2cqh)] landscape:max-w-[880px] overflow-hidden rounded-xl md:rounded-2xl bg-black ring-1 ring-white/15 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.8)] portrait:[@container(min-aspect-ratio:9/4)]:hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...newsCard.card} alt={newsCard.card.alt} />
              </div>
              <div className="hidden portrait:[@container(min-aspect-ratio:9/4)]:block max-w-full w-[min(100cqw,339.7cqh)] overflow-hidden rounded-xl bg-[#202020] ring-1 ring-white/15 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.8)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...newsCard.banner} alt={newsCard.banner.alt} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Tablets and wider: the headline dots in a column down the right side, set in from the edge so they clear
            the Rate Us tab. A 44px-wide tap area around each dot, at least 24px tall. */}
        <div className="hidden md:flex flex-col absolute right-14 lg:right-16 top-1/2 -translate-y-1/2 py-1 rounded-full bg-black/30 backdrop-blur-sm" role="group" aria-label={t.home.goToSlide}>
          {Array.from({ length: slideCount }, (_, i) => (
            <button
              key={i}
              onClick={() => goTo(i)}
              className="px-[18px] py-2 flex items-center justify-center cursor-pointer"
              aria-label={`${t.home.goToSlide} ${i + 1}`}
              aria-current={i === photo ? "true" : undefined}
            >
              <span className={`w-2 rounded-full transition-all duration-300 ${i === photo ? "h-6 bg-teal-400" : "h-2 bg-white/60"}`} />
            </button>
          ))}
        </div>
      </div>

      </div>

      {/* The numbers on a light strip along the bottom of the hero, below the photo, so they never blend into it: navy
          figures with a teal "+", small grey labels and hairline dividers (between pairs below 1280px). The same room at
          both ends, as wide as the chat bubble (on the right) needs, keeps the figures centred on the page; the floating
          search button (left) and chat bubble sit there on arrival. */}
      <div ref={stripRef} className="relative z-30 bg-white/95 backdrop-blur-md shadow-[0_-10px_30px_rgba(0,0,0,0.18)]">
        <div className="px-[104px] md:px-[116px] lg:px-[312px]">
          <dl className="max-w-[1000px] mx-auto py-2 md:py-4 grid grid-cols-2 xl:grid-cols-4 gap-y-1.5 md:gap-y-3 xl:divide-x divide-slate-200">
            {stats.map((stat, idx) => (
              <div key={idx} className={`flex flex-col-reverse items-center justify-center text-center px-2 ${idx % 2 === 1 ? "max-xl:border-l max-xl:border-slate-200" : ""}`}>
                <dt className="text-slate-500 text-[10px] md:text-[11px] font-semibold md:uppercase tracking-normal md:tracking-[0.22em] leading-[1.15] mt-1 md:mt-1.5">{t.home.stats[idx]}</dt>
                <dd><AnimatedCounter value={stat.value} suffix={stat.suffix} /></dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Story video plays on the page, with the hero actions underneath */}
      <AnimatePresence>
        {storyOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex overflow-y-auto bg-black/95 p-4"
            onClick={() => setStoryOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label={t.home.storyVideo}
          >
            {/* m-auto centres the content when it fits and lets the overlay scroll when it does not */}
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              transition={{ duration: 0.3 }}
              className="m-auto w-full max-w-4xl flex flex-col items-center gap-6"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Video width is capped by the screen height (minus the close button and buttons below) so it fits on landscape phones */}
              <div className="w-full flex flex-col gap-2" style={{ width: "min(100%, calc((100dvh - 10rem) * 16 / 9))" }}>
                <button
                  onClick={() => setStoryOpen(false)}
                  className="self-end w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer border border-white/20"
                  aria-label={t.home.closeVideo}
                  autoFocus
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
                <div className="w-full aspect-video bg-black rounded-3xl overflow-hidden shadow-2xl border border-white/10">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${STORY_VIDEO_ID}?autoplay=1&rel=0`}
                    title="ChemLife Innovations story"
                    allow="accelerometer; autoplay; clipboard-write; compute-pressure; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    className="w-full h-full"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-4 justify-center">
                <Link href={href("/products")} className={primaryCtaClass}>
                  {t.home.findProduct}
                </Link>
                <Link href={href("/contact?type=nutritionist")} className={secondaryCtaClass}>
                  {t.home.talkToNutritionist}
                </Link>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
