"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { useDialogFocus } from "@/lib/useDialogFocus";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SectionWrapper from "@/components/SectionWrapper";
import { VariantProvider } from "@/context/VariantContext";
import SiteSearch from "@/components/SiteSearch";
import InsightCardContent, { INSIGHT_CARD_CLASS, InsightTagLabel, VideoPlayBadge, insightTag, isOptimizable, isSocialPost, originalLink, readLabel, readerPlayer } from "@/components/InsightCard";
import InsightVideoModal from "@/components/InsightVideoModal";
import NaturalInsightImage from "@/components/NaturalInsightImage";
import { articlePath } from "@/lib/articles";
import { Images } from "@/lib/assets";
import type { Insights, InsightItem } from "@/lib/insights";
import { CONTENT_TYPES, NO_FILTERS, filtersQuery, isFiltered, toggled, type InsightFilters } from "@/lib/insight-filters";
import { INSIGHT_TOPICS, topicName } from "@/lib/insight-topics";
import { searchScore } from "@/lib/insight-search";
import { playOnPage, youtubeWatchUrl } from "@/lib/youtube";
import { insightAnchor } from "@/lib/catalog";
import { revealElement, useHashTarget } from "@/lib/deepLink";
import { useMasonry } from "@/lib/masonry";
import InsightsFilterPanel from "./InsightsFilterPanel";

const easeOut = [0.25, 0.1, 0, 1] as const;

// Featured card image widths for the browser to pick a file size from. They follow the grid and padding below.
const FEATURED_IMAGE_SIZES = "(min-width: 1024px) 282px, (min-width: 640px) 40vw, calc(100vw - 114px)";

// The grid shows this many cards at first, and this many more each time "Load more" is pressed.
const PAGE_SIZE = 9;

const READER_IMAGE_SIZES = "(min-width: 800px) 702px, calc(100vw - 82px)";

/** A card button label that shortens on the narrowest phones (under 360px), where the full text doesn't fit
 *  beside the other button. Screen readers always get the full text. */
function ButtonLabel({ full, short }: { full: string; short: string }) {
  return (
    <>
      <span aria-hidden="true" className="min-[360px]:hidden">{short}</span>
      {/* max-[359px]:sr-only rather than sr-only + not-sr-only, which would undo the button's no-wrap and let the
          label break onto two lines just above 360px. */}
      <span className="max-[359px]:sr-only">{full}</span>
    </>
  );
}

/** The content type (a slug from CONTENT_TYPES) a post is filtered under. */
const typeOf = (item: InsightItem) => CONTENT_TYPES.find((type) => type.tag === insightTag(item))!.slug;

export default function InsightsView({ blogs, podcasts, videos, initialFilters = NO_FILTERS }: Insights & {
  /** The filters the page's address asks for (/insights?topic=…), so a link to a filtered view opens filtered. */
  initialFilters?: InsightFilters;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState(initialFilters);
  // Phones and tablets: whether the filter panel's tick lists are showing.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [activeArticle, setActiveArticle] = useState<InsightItem | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  // Grid animation. Cards already on screen never move: only the cards "Load more" adds fade in (from `revealFrom`
  // on), a few at a time; a new filter or search fades the grid in as a whole. Nothing animates on first load.
  const reduceMotion = useReducedMotion();
  const [revealFrom, setRevealFrom] = useState(Infinity);
  const [gridVersion, setGridVersion] = useState(0);
  const loadMore = () => {
    setRevealFrom(visibleCount);
    setVisibleCount((count) => count + PAGE_SIZE);
  };
  const resetGrid = () => {
    setVisibleCount(PAGE_SIZE);
    setRevealFrom(Infinity);
    setGridVersion((v) => v + 1);
  };
  const changeFilters = (change: Partial<InsightFilters>) => {
    setFilters((current) => ({ ...current, ...change }));
    resetGrid();
    // The panel in the margin can be used from beside Featured, with the grid still below the screen: bring the grid
    // up so the change shows. The panel stays in view as the page scrolls.
    const grid = exploreRef.current;
    if (grid && window.matchMedia("(min-width: 108rem)").matches && grid.getBoundingClientRect().top > window.innerHeight * 0.6) {
      grid.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    }
  };

  // A link to another filtered view of this page (or to the plain page) while it's open brings new filters.
  const addressFilters = filtersQuery(initialFilters);
  const [seenAddressFilters, setSeenAddressFilters] = useState(addressFilters);
  if (seenAddressFilters !== addressFilters) {
    setSeenAddressFilters(addressFilters);
    setFilters(initialFilters);
    resetGrid();
  }

  // The address follows the filters, so the view can be shared or reloaded as it is.
  const query = filtersQuery(filters);
  useEffect(() => {
    if (query !== window.location.search) window.history.replaceState(null, "", `${window.location.pathname}${query}`);
  }, [query]);

  // Keyboard focus stays inside the reader while it's open, and returns to the card afterwards (the video player
  // does the same itself, in InsightVideoModal).
  const articleDialog = useDialogFocus<HTMLDivElement>(!!activeArticle);

  // Escape closes the video player or the article reader, and the page behind them doesn't scroll while one is open.
  const overlayOpen = !!activeVideoId || !!activeArticle;
  useEffect(() => {
    if (!overlayOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setActiveVideoId(null);
      setActiveArticle(null);
    };
    const root = document.documentElement;
    root.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [overlayOpen]);

  // Helper to convert date string for sorting
  const getTimestamp = (dateStr: string) => {
    try {
      return new Date(dateStr).getTime();
    } catch {
      return 0;
    }
  };

  // Sort helper to get newest list
  const getSortedItems = (items: InsightItem[]) => {
    return [...items].sort((a, b) => getTimestamp(b.date) - getTimestamp(a.date));
  };

  // Compute featured items dynamically (guaranteed latest)
  const sortedBlogs = getSortedItems(blogs);
  const sortedPodcasts = getSortedItems(podcasts);
  const sortedVideos = getSortedItems(videos);

  // The post chosen as featured in the Insights inbox, else the newest.
  // The featured written post is a WordPress article: LinkedIn and Instagram posts stay in the grid.
  const articles = sortedBlogs.filter((item) => insightTag(item) === "Blog");
  const featuredBlog = articles.find((item) => item.featured) ?? articles[0];
  // A WordPress article has its own page on this site (/insights/<slug>); anything else opens in the reader.
  const featuredBlogPath = featuredBlog ? articlePath(featuredBlog) : null;
  const featuredPodcast = sortedPodcasts.find((item) => item.featured) ?? sortedPodcasts[0];
  const featuredVideo = sortedVideos.find((item) => item.featured) ?? sortedVideos[0];

  const featuredTitles = new Set([featuredBlog, featuredVideo, featuredPodcast].filter(Boolean).map((item) => item.title));

  // One card per post: the same post on LinkedIn and on Instagram shares a title, and each channel keeps its card.
  const cardKey = (item: InsightItem) => `${insightTag(item)}|${item.title}`;
  const allItems = [...videos, ...podcasts, ...blogs].filter((item, index, self) => self.findIndex((x) => cardKey(x) === cardKey(item)) === index);

  // Whether a post passes the search and the ticked content types and topics. `except` leaves one tick list out, to
  // count what each of its options would show.
  // How well a post answers the search (0: it doesn't): its title, topics, type, summary and text are all searched.
  const scoreFor = (item: InsightItem, query: string) =>
    searchScore({ title: item.title, description: item.description, content: item.content, labels: [...(item.topics ?? []).map(topicName), insightTag(item)] }, query);
  const matches = (item: InsightItem, by: InsightFilters, except?: "types" | "topics") => {
    const topics = item.topics ?? [];
    if (scoreFor(item, by.query) === 0) return false;
    if (except !== "types" && by.types.length > 0 && !by.types.includes(typeOf(item))) return false;
    if (except !== "topics" && by.topics.length > 0 && !by.topics.some((topic) => topics.includes(topic))) return false;
    return true;
  };

  // The grid's items for a set of filters, newest first across every type. The newest blog, video and
  // podcast are already in Featured above, so they're left out, unless the visitor is searching or filtering (then
  // every match is listed) or leaving them out would empty the grid.
  const gridItemsFor = (by: InsightFilters) => {
    // A search lists its best answers first (the words in the title, then in the topics, summary and text); posts that
    // answer it equally well, and every post when there's no search, are newest first.
    const items = allItems
      .filter((item) => matches(item, by))
      .map((item) => ({ item, score: scoreFor(item, by.query) }))
      .sort((a, b) => b.score - a.score || getTimestamp(b.item.date) - getTimestamp(a.item.date))
      .map(({ item }) => item);
    const withoutFeatured = items.filter((item) => !featuredTitles.has(item.title));
    return isFiltered(by) || withoutFeatured.length === 0 ? items : withoutFeatured;
  };

  const gridItems = gridItemsFor(filters);

  // The tick lists: the content types and topics that have posts, each with how many it would show now.
  const typeOptions = CONTENT_TYPES.filter((type) => allItems.some((item) => typeOf(item) === type.slug)).map(({ slug, name }) => ({
    slug,
    name,
    count: allItems.filter((item) => typeOf(item) === slug && matches(item, filters, "types")).length,
  }));
  const topicOptions = INSIGHT_TOPICS.filter((topic) => allItems.some((item) => item.topics?.includes(topic.slug))).map(({ slug, name }) => ({
    slug,
    name,
    count: allItems.filter((item) => item.topics?.includes(slug) && matches(item, filters, "topics")).length,
  }));
  const chosenFilters = [
    ...filters.topics.map((slug) => ({ key: `topic:${slug}`, name: topicName(slug), remove: () => changeFilters({ topics: toggled(filters.topics, slug) }) })),
    ...filters.types.map((slug) => ({ key: `type:${slug}`, name: CONTENT_TYPES.find((type) => type.slug === slug)?.name ?? slug, remove: () => changeFilters({ types: toggled(filters.types, slug) }) })),
  ];

  // A tag on a card filters the grid by that topic (or stops, if it already does) and goes back to the grid's top.
  const exploreRef = useRef<HTMLDivElement>(null);
  const pickTopic = (slug: string) => {
    changeFilters({ topics: toggled(filters.topics, slug) });
    exploreRef.current?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  };

  // Opens at one item from a link such as /insights#insight-feed-bites-… (the site search): an article opens in the
  // reader; a video or podcast is scrolled to (its card in Featured, or in the grid, showing enough cards to reach it).
  useHashTarget((target) => {
    const item = [...blogs, ...videos, ...podcasts].find((entry) => insightAnchor(entry.title) === target);
    if (!item) return;
    setFilters(NO_FILTERS);
    if (item.type === "Blog") {
      const path = articlePath(item);
      if (path) router.replace(path);
      else setActiveArticle(item);
      return;
    }
    const index = gridItemsFor(NO_FILTERS).findIndex((entry) => entry.title === item.title);
    // An article left open in the reader would cover the video or podcast.
    setActiveArticle(null);
    if (index >= 0) setVisibleCount(Math.max(PAGE_SIZE, Math.ceil((index + 1) / PAGE_SIZE) * PAGE_SIZE));
    revealElement(target, 500);
  });
  const visibleItems = gridItems.slice(0, visibleCount);
  const gridRef = useRef<HTMLDivElement>(null);
  // Cards keep their columns as their pictures load; a new filter or search (gridVersion) sorts them afresh.
  useMasonry(gridRef, [visibleItems.map(cardKey).join("|")], gridVersion);

  return (
    <VariantProvider>
      <Header over="photo" />

      <main id="main" tabIndex={-1} className="bg-white min-h-screen text-brand-navy">
        {/* Hero and Featured are plain sections: they're in the first screen, so they show without waiting for a fade-in.
            The hero image is the page's largest paint (LCP), so it loads first. */}
        <section className="pt-40 md:pt-44 pb-10 md:pb-24 lg:pb-32 text-white relative overflow-hidden bg-brand-navy flex items-center">
          <div className="absolute inset-0 z-0">
            <Image
              src={Images.heroes.insights}
              alt="Biotechnology research papers and books backdrop"
              fill
              sizes="100vw"
              className="object-cover opacity-60"
              priority
              fetchPriority="high"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-brand-navy/90 via-brand-navy/60 to-brand-navy/35" />
            <div className="absolute inset-0 bg-black/10" />
          </div>

          <div className="relative z-10 max-w-[1200px] mx-auto px-6 w-full">
            <span className="text-teal-aa-light text-sm font-semibold tracking-widest uppercase block mb-3">
              Insights
            </span>
            <h1 className="font-heading text-3xl md:text-4xl lg:text-6xl font-bold leading-tight mb-3 md:mb-4 text-white max-w-4xl">
              <span className="text-teal-400">Knowledge</span> & Perspectives
            </h1>
            <p className="text-white/85 text-base md:text-lg lg:text-xl leading-relaxed max-w-3xl font-light">
              Stay updated with the latest industry trends, veterinary research, and biotechnology advancements.
            </p>
          </div>
        </section>

        {/* Featured, the channel links and the grid, with the filter panel. On a screen wide enough (1728px and up) the
            panel is a column in the margin left of the page's content, from Featured down, so the content doesn't
            move; ticking a filter there brings the grid into view. On narrower screens it's a bar just above the grid,
            with the tick lists behind its "Filters" button. Filtering changes the grid only; nothing else hides. */}
        <div className="relative">
        {/* Featured Section (Three Columns) */}
        <section className="pt-10 md:pt-16 lg:pt-24 pb-8 bg-white">
          <div className="max-w-[1200px] mx-auto px-6">
            <div className="mb-6 md:mb-10">
              <h2 className="font-heading text-3xl lg:text-4xl font-bold text-brand-navy">
                Featured
              </h2>
            </div>
            
            {/* Tablets and landscape phones (640-1023px): each card is a row, its picture beside the label, title and
                buttons, so Featured takes about one screen instead of three. Phones stack the cards.
                Desktop: each card spans the same four rows (label line, title, image, buttons) through subgrid, so the
                titles, images and buttons line up across the three cards whatever their text length.
                The two buttons in each card are always the same width: half the card on phones and desktop, 192px
                on tablets. On 1024–1279px screens, where the cards are narrowest, their text is 12px so the longest
                label ("View on Instagram") still fits. A WordPress article has one button, to its page on this site. */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 md:gap-8 lg:gap-x-6 lg:gap-y-0">
              
              {/* Featured Blog */}
              {featuredBlog && (
                <div
                  id={insightAnchor(featuredBlog.title)}
                  data-analytics-item={featuredBlog.title}
                  data-analytics-click={readLabel(featuredBlog)}
                  className="scroll-mt-40 bg-gray-55 border border-gray-200 rounded-2xl md:rounded-3xl p-5 md:p-6 lg:p-5 xl:p-6 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between sm:max-lg:grid sm:max-lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:max-lg:grid-rows-[auto_1fr_auto] sm:max-lg:gap-x-6 lg:grid lg:grid-rows-subgrid lg:row-span-4 lg:gap-y-0 group cursor-pointer"
                  onClick={() => (featuredBlogPath ? router.push(featuredBlogPath) : setActiveArticle(featuredBlog))}
                >
                  <div className="sm:contents">
                    <div className="flex items-center gap-2 mb-3 sm:max-lg:col-start-2 sm:max-lg:row-start-1">
                      <InsightTagLabel item={featuredBlog} />
                      <span className="text-xs text-gray-aa font-medium">Featured • {featuredBlog.date} • {featuredBlog.meta}</span>
                    </div>
                    <h3 className="font-heading text-lg md:text-xl lg:text-2xl font-bold text-brand-navy mb-4 lg:mb-6 group-hover:text-teal-aa transition-colors duration-300 line-clamp-3 sm:max-lg:col-start-2 sm:max-lg:row-start-2">
                      {featuredBlog.title}
                    </h3>
                    
                    {/* Blog Image Preview */}
                    {featuredBlog.imageUrl && isSocialPost(featuredBlog) && (
                      <div className="mb-4 sm:max-lg:col-start-1 sm:max-lg:row-start-1 sm:max-lg:row-span-3 sm:max-lg:self-center sm:max-lg:mb-0">
                        <div className="relative">
                          <NaturalInsightImage src={featuredBlog.imageUrl} alt={featuredBlog.title} sizes={FEATURED_IMAGE_SIZES} />
                          {featuredBlog.videoUrl && <VideoPlayBadge />}
                        </div>
                      </div>
                    )}
                    {featuredBlog.imageUrl && !isSocialPost(featuredBlog) && (
                      <div className="relative w-full aspect-video rounded-xl md:rounded-2xl overflow-hidden bg-slate-100 border border-gray-200 select-none mb-4 sm:max-lg:col-start-1 sm:max-lg:row-start-1 sm:max-lg:row-span-3 sm:max-lg:aspect-auto sm:max-lg:self-stretch sm:max-lg:min-h-36 sm:max-lg:mb-0">
                        <Image
                          src={featuredBlog.imageUrl}
                          alt={featuredBlog.title}
                          fill
                          sizes={FEATURED_IMAGE_SIZES}
                          className="object-cover group-hover:scale-102 transition-transform duration-500"
                          unoptimized={!isOptimizable(featuredBlog.imageUrl)}
                        />
                        {featuredBlog.videoUrl && <VideoPlayBadge />}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-[repeat(2,minmax(0,12rem))] lg:grid-cols-2 lg:row-start-4 items-center gap-2 sm:gap-4 lg:gap-2 pt-4 border-t border-gray-100 sm:max-lg:col-start-2 sm:max-lg:row-start-3 sm:max-lg:self-end">
                    {featuredBlogPath ? (
                    <Link
                      href={featuredBlogPath}
                      onClick={(e) => e.stopPropagation()}
                      className="col-span-2 sm:col-span-1 lg:col-span-2 inline-flex items-center justify-center min-h-11 text-center whitespace-nowrap px-2 py-2.5 rounded-full text-[13px] sm:text-sm lg:text-xs xl:text-sm leading-5 bg-teal-aa hover:bg-teal-700 text-white font-bold shadow-sm hover:shadow transition-all duration-300"
                    >
                      {readLabel(featuredBlog)}
                    </Link>
                    ) : (<>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveArticle(featuredBlog);
                      }}
                      className="inline-flex items-center justify-center min-h-11 text-center whitespace-nowrap px-2 py-2.5 rounded-full text-[13px] sm:text-sm lg:text-xs xl:text-sm leading-5 bg-teal-aa hover:bg-teal-700 text-white font-bold shadow-sm hover:shadow transition-all duration-300 cursor-pointer"
                    >
                      {readLabel(featuredBlog)}
                    </button>
                    <a
                      href={featuredBlog.linkUrl || "https://www.linkedin.com/company/chemlifeinnovations/"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center min-h-11 text-center whitespace-nowrap px-2 py-2.5 rounded-full text-[13px] sm:text-sm lg:text-xs xl:text-sm leading-5 border border-gray-200 text-gray-600 hover:bg-gray-50 hover:text-teal-aa font-bold transition-all duration-300 cursor-pointer"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <ButtonLabel full={originalLink(featuredBlog.linkUrl).full} short={originalLink(featuredBlog.linkUrl).short} />
                    </a>
                    </>)}
                  </div>
                </div>
              )}

              {/* Featured Video */}
              {featuredVideo && (
                <div
                  id={insightAnchor(featuredVideo.title)}
                  data-analytics-item={featuredVideo.title}
                  className="scroll-mt-40 bg-gray-55 border border-gray-200 rounded-2xl md:rounded-3xl p-5 md:p-6 lg:p-5 xl:p-6 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between sm:max-lg:grid sm:max-lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:max-lg:grid-rows-[auto_1fr_auto] sm:max-lg:gap-x-6 lg:grid lg:grid-rows-subgrid lg:row-span-4 lg:gap-y-0 group"
                >
                  <div className="sm:contents">
                    <div className="flex items-center gap-2 mb-3 sm:max-lg:col-start-2 sm:max-lg:row-start-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-blue-50 text-blue-700">
                        Video
                      </span>
                      <span className="text-xs text-gray-aa font-medium">Featured • {featuredVideo.date} • {featuredVideo.meta}</span>
                    </div>
                    <h3 className="font-heading text-lg md:text-xl lg:text-2xl font-bold text-brand-navy mb-4 lg:mb-6 group-hover:text-teal-aa transition-colors duration-300 line-clamp-3 sm:max-lg:col-start-2 sm:max-lg:row-start-2">
                      {featuredVideo.title}
                    </h3>
                    
                    {/* YouTube Preview Thumbnail */}
                    {featuredVideo.youtubeId && (
                      <a
                        href={youtubeWatchUrl(featuredVideo.youtubeId!)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => playOnPage(e, () => setActiveVideoId(featuredVideo.youtubeId!))}
                        aria-label={featuredVideo.title}
                        data-analytics-click="Watch Now"
                        className="block relative w-full aspect-video rounded-xl md:rounded-2xl overflow-hidden bg-slate-900 border border-slate-200/80 cursor-pointer shadow-sm group/video select-none mb-4 sm:max-lg:col-start-1 sm:max-lg:row-start-1 sm:max-lg:row-span-3 sm:max-lg:aspect-auto sm:max-lg:self-stretch sm:max-lg:min-h-36 sm:max-lg:mb-0"
                      >
                        <Image
                          src={`https://img.youtube.com/vi/${featuredVideo.youtubeId}/0.jpg`}
                          alt={featuredVideo.title}
                          fill
                          sizes={FEATURED_IMAGE_SIZES}
                          className="object-cover group-hover/video:scale-103 transition-transform duration-500 opacity-90"
                        />
                        <div className="absolute inset-0 bg-black/10 group-hover/video:bg-black/20 transition-colors" />
                        <div className="absolute inset-0 flex items-center justify-center">
                          <div className="w-14 h-10 rounded-xl bg-red-600 group-hover/video:bg-red-700 flex items-center justify-center text-white transition-all shadow-md group-hover/video:scale-110">
                            <svg className="w-5 h-5 fill-current ml-0.5" viewBox="0 0 24 24">
                              <path d="M8 5v14l11-7z" />
                            </svg>
                          </div>
                        </div>
                      </a>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-[repeat(2,minmax(0,12rem))] lg:grid-cols-2 lg:row-start-4 items-center gap-2 sm:gap-4 lg:gap-2 pt-4 border-t border-gray-100 sm:max-lg:col-start-2 sm:max-lg:row-start-3 sm:max-lg:self-end">
                    <a
                      href={youtubeWatchUrl(featuredVideo.youtubeId!)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => playOnPage(e, () => setActiveVideoId(featuredVideo.youtubeId!))}
                      className="inline-flex items-center justify-center min-h-11 text-center whitespace-nowrap px-2 py-2.5 rounded-full text-[13px] sm:text-sm lg:text-xs xl:text-sm leading-5 bg-teal-aa hover:bg-teal-700 text-white font-bold shadow-sm hover:shadow transition-all duration-300 cursor-pointer"
                    >
                      Watch Now
                    </a>
                    <a
                      href={`https://www.youtube.com/watch?v=${featuredVideo.youtubeId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center min-h-11 text-center whitespace-nowrap px-2 py-2.5 rounded-full text-[13px] sm:text-sm lg:text-xs xl:text-sm leading-5 border border-gray-200 text-gray-600 hover:bg-gray-50 hover:text-teal-aa font-bold transition-all duration-300"
                    >
                      <ButtonLabel full="Watch on YouTube" short="YouTube" />
                    </a>
                  </div>
                </div>
              )}

              {/* Featured Podcast */}
              {featuredPodcast && (
                <div
                  id={insightAnchor(featuredPodcast.title)}
                  data-analytics-item={featuredPodcast.title}
                  className="scroll-mt-40 bg-gray-55 border border-gray-200 rounded-2xl md:rounded-3xl p-5 md:p-6 lg:p-5 xl:p-6 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between sm:max-lg:grid sm:max-lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:max-lg:grid-rows-[auto_1fr_auto] sm:max-lg:gap-x-6 lg:grid lg:grid-rows-subgrid lg:row-span-4 lg:gap-y-0 group"
                >
                  <div className="sm:contents">
                    <div className="flex items-center gap-2 mb-3 sm:max-lg:col-start-2 sm:max-lg:row-start-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-red-50 text-red-700">
                        Podcast
                      </span>
                      <span className="text-xs text-gray-aa font-medium">Featured • {featuredPodcast.date} • {featuredPodcast.meta}</span>
                    </div>
                    <h3 className="font-heading text-lg md:text-xl lg:text-2xl font-bold text-brand-navy mb-4 lg:mb-6 group-hover:text-teal-aa transition-colors duration-300 line-clamp-3 sm:max-lg:col-start-2 sm:max-lg:row-start-2">
                      {featuredPodcast.title}
                    </h3>
                    
                    {/* YouTube Preview Thumbnail */}
                    {featuredPodcast.youtubeId && (
                      <a
                        href={youtubeWatchUrl(featuredPodcast.youtubeId!)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => playOnPage(e, () => setActiveVideoId(featuredPodcast.youtubeId!))}
                        aria-label={featuredPodcast.title}
                        data-analytics-click="Listen Now"
                        className="block relative w-full aspect-video rounded-xl md:rounded-2xl overflow-hidden bg-slate-900 border border-slate-200/80 cursor-pointer shadow-sm group/video select-none mb-4 sm:max-lg:col-start-1 sm:max-lg:row-start-1 sm:max-lg:row-span-3 sm:max-lg:aspect-auto sm:max-lg:self-stretch sm:max-lg:min-h-36 sm:max-lg:mb-0"
                      >
                        <Image
                          src={`https://img.youtube.com/vi/${featuredPodcast.youtubeId}/0.jpg`}
                          alt={featuredPodcast.title}
                          fill
                          sizes={FEATURED_IMAGE_SIZES}
                          className="object-cover group-hover/video:scale-103 transition-transform duration-500 opacity-90"
                        />
                        <div className="absolute inset-0 bg-black/10 group-hover/video:bg-black/20 transition-colors" />
                        <div className="absolute inset-0 flex items-center justify-center">
                          <div className="w-14 h-10 rounded-xl bg-red-600 group-hover/video:bg-red-700 flex items-center justify-center text-white transition-all shadow-md group-hover/video:scale-110">
                            <svg className="w-5 h-5 fill-current ml-0.5" viewBox="0 0 24 24">
                              <path d="M8 5v14l11-7z" />
                            </svg>
                          </div>
                        </div>
                      </a>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-[repeat(2,minmax(0,12rem))] lg:grid-cols-2 lg:row-start-4 items-center gap-2 sm:gap-4 lg:gap-2 pt-4 border-t border-gray-100 sm:max-lg:col-start-2 sm:max-lg:row-start-3 sm:max-lg:self-end">
                    <a
                      href={youtubeWatchUrl(featuredPodcast.youtubeId!)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => playOnPage(e, () => setActiveVideoId(featuredPodcast.youtubeId!))}
                      className="inline-flex items-center justify-center min-h-11 text-center whitespace-nowrap px-2 py-2.5 rounded-full text-[13px] sm:text-sm lg:text-xs xl:text-sm leading-5 bg-teal-aa hover:bg-teal-700 text-white font-bold shadow-sm hover:shadow transition-all duration-300 cursor-pointer"
                    >
                      Listen Now
                    </a>
                    <a
                      href={`https://www.youtube.com/watch?v=${featuredPodcast.youtubeId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center min-h-11 text-center whitespace-nowrap px-2 py-2.5 rounded-full text-[13px] sm:text-sm lg:text-xs xl:text-sm leading-5 border border-gray-200 text-gray-600 hover:bg-gray-50 hover:text-teal-aa font-bold transition-all duration-300"
                    >
                      <ButtonLabel full="Watch on YouTube" short="YouTube" />
                    </a>
                  </div>
                </div>
              )}

            </div>

          </div>
        </section>

        {/* Social Channel Connectors Banner. A band across the whole page, except where the filter panel is in the
            left margin (1728px and up): there it's a box within the content column, so the panel never crosses it. */}
        <SectionWrapper className="py-6 bg-slate-50 border-y border-gray-200/60 min-[108rem]:py-0 min-[108rem]:bg-transparent min-[108rem]:border-y-0">
          <div className="max-w-[1200px] mx-auto px-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-[108rem]:p-6 min-[108rem]:bg-slate-50 min-[108rem]:border min-[108rem]:border-gray-200/60 min-[108rem]:rounded-3xl">
              <a
                href="https://www.linkedin.com/company/chemlifeinnovations/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-4 p-4 bg-white rounded-2xl border border-gray-200 hover:border-blue-500 hover:shadow-xs transition-all duration-300"
              >
                <div className="w-12 h-12 bg-[#0a66c2]/10 text-[#0a66c2] rounded-xl flex items-center justify-center flex-shrink-0">
                  <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                    <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.779-1.75-1.75s.784-1.75 1.75-1.75 1.75.779 1.75 1.75-.784 1.75-1.75 1.75zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z" />
                  </svg>
                </div>
                <div>
                  <h4 className="font-bold text-brand-navy text-sm">Follow us on LinkedIn</h4>
                  <p className="text-gray-aa text-xs mt-0.5">Smarter Decisions for Better Outcomes via #FeedBites</p>
                </div>
              </a>
              <a
                href="https://www.youtube.com/@chemlifeinnovations2739"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-4 p-4 bg-white rounded-2xl border border-gray-200 hover:border-red-500 hover:shadow-xs transition-all duration-300"
              >
                <div className="w-12 h-12 bg-red-600/10 text-red-600 rounded-xl flex items-center justify-center flex-shrink-0">
                  <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
                    <path d="M23.498 6.163a3.003 3.003 0 0 0-2.11-2.108C19.52 3.5 12 3.5 12 3.5s-7.52 0-9.388.555A3.003 3.003 0 0 0 .502 6.163C0 8.07 0 12 0 12s0 3.93.502 5.837a3.003 3.003 0 0 0 2.11 2.108C4.48 20.5 12 20.5 12 20.5s7.52 0 9.388-.555a3.003 3.003 0 0 0 2.11-2.108C24 15.93 24 12 24 12s0-3.93-.502-5.837zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                  </svg>
                </div>
                <div>
                  <h4 className="font-bold text-brand-navy text-sm">Subscribe on YouTube</h4>
                  <p className="text-gray-aa text-xs mt-0.5">Watch expert talks, video insights, and podcast content</p>
                </div>
              </a>
            </div>
          </div>
        </SectionWrapper>

          <div className="max-w-[1200px] mx-auto px-6 pt-12 min-[108rem]:absolute min-[108rem]:inset-x-0 min-[108rem]:inset-y-0 min-[108rem]:pt-0 min-[108rem]:pointer-events-none">
            {/* In the margin, the panel stays in view as the page scrolls. It ends above the round search button in the
                corner, and scrolls within itself when its lists are taller than the screen. */}
            <div className={`min-[108rem]:absolute min-[108rem]:bottom-0 min-[108rem]:right-full min-[108rem]:mr-4 min-[108rem]:w-56 min-[108rem]:pointer-events-auto min-[108rem]:top-24`}>
              <div className="min-[108rem]:sticky min-[108rem]:top-36 min-[108rem]:max-h-[calc(100vh-15rem)] min-[108rem]:overflow-y-auto min-[108rem]:pr-2">
                <InsightsFilterPanel
                  filters={filters}
                  onChange={changeFilters}
                  typeOptions={typeOptions}
                  topicOptions={topicOptions}
                  open={filtersOpen}
                  onOpenChange={setFiltersOpen}
                />
              </div>
            </div>
          </div>

        {/* Explore: the grid, in the same column as Featured above it. */}
        <SectionWrapper className="pt-8 min-[108rem]:pt-12 pb-24 bg-white">
          <div ref={exploreRef} id="explore" className="scroll-mt-44 relative max-w-[1200px] mx-auto px-6">

            <div className="min-w-0">
            <div className="flex items-center gap-4 mb-6" aria-live="polite">
              <span className="text-xs font-bold text-gray-aa uppercase tracking-wider whitespace-nowrap">
                {isFiltered(filters) ? "Matching Insights" : "Explore All Insights"} ({gridItems.length})
              </span>
              <div className="w-full h-[1px] bg-gray-150" />
            </div>

            {/* The ticked filters, each removable where the visitor is looking */}
            {chosenFilters.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 mb-6">
                {chosenFilters.map((chosen) => (
                  <button
                    key={chosen.key}
                    type="button"
                    onClick={chosen.remove}
                    aria-label={`Remove filter: ${chosen.name}`}
                    className="tap-target inline-flex items-center gap-1.5 pl-3 pr-2 py-1 rounded-full bg-teal-50 border border-teal-600/20 text-teal-700 text-xs font-bold hover:bg-teal-100 transition-colors cursor-pointer"
                  >
                    {chosen.name}
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => changeFilters({ types: [], topics: [] })}
                  className="tap-target ml-1 text-xs font-bold text-gray-aa hover:text-teal-aa underline underline-offset-4 cursor-pointer"
                >
                  Clear all
                </button>
              </div>
            )}

            <motion.div
              key={gridVersion}
              initial={gridVersion === 0 || reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              ref={gridRef}
              // As on the full-image preview, each card keeps its own height, so a tall post doesn't stretch the cards
              // beside it; useMasonry packs them newest first, across the top and then down the shortest column.
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 items-start"
            >
                {visibleItems.map((item, index) => {
                  const isNew = index >= revealFrom;
                  return (
                    <motion.div
                      key={cardKey(item)}
                      // A page has one anchor per title: the first card with it.
                      id={featuredTitles.has(item.title) || visibleItems.findIndex((x) => x.title === item.title) !== index ? undefined : insightAnchor(item.title)}
                      data-analytics-item={item.title}
                      initial={isNew ? (reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }) : false}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.35, ease: easeOut, delay: isNew ? Math.min(index - revealFrom, 5) * 0.06 : 0 }}
                      className={`scroll-mt-40 ${INSIGHT_CARD_CLASS}`}
                    >
                      <InsightCardContent item={item} imageLayout={isSocialPost(item) ? "natural" : "cropped"} centerTextWithoutImage onRead={setActiveArticle} onPlay={setActiveVideoId} onTopic={pickTopic} selectedTopics={filters.topics} />
                    </motion.div>
                  );
                })}
            </motion.div>

            {gridItems.length > visibleCount && (
              <div className="mt-10 flex justify-center">
                <button
                  type="button"
                  onClick={loadMore}
                  className="inline-flex items-center justify-center min-h-12 px-8 rounded-full border-2 border-teal-aa text-teal-aa hover:bg-teal-aa hover:text-white text-sm font-bold transition-colors cursor-pointer"
                >
                  Load more ({gridItems.length - visibleCount} more)
                </button>
              </div>
            )}

            {gridItems.length === 0 && (
              <div className="text-center py-20 px-6 bg-gray-50 rounded-2xl border border-dashed border-gray-200">
                <p className="text-gray-aa text-sm">
                  {filters.query.trim()
                    ? <>Nothing found for <span className="font-semibold text-brand-navy">“{filters.query.trim()}”</span>{filters.types.length + filters.topics.length > 0 ? " with these filters" : ""}. Try fewer or different words.</>
                    : "No insights match these filters."}
                </p>
                {isFiltered(filters) && (
                  <button
                    type="button"
                    onClick={() => changeFilters({ query: "", types: [], topics: [] })}
                    className="mt-4 inline-flex items-center justify-center min-h-11 px-6 rounded-full border-2 border-teal-aa text-teal-aa hover:bg-teal-aa hover:text-white text-sm font-bold transition-colors cursor-pointer"
                  >
                    Clear all filters
                  </button>
                )}
              </div>
            )}


            </div>
          </div>
        </SectionWrapper>
        </div>
      </main>

      <InsightVideoModal videoId={activeVideoId} onClose={() => setActiveVideoId(null)} />

      {/* Blog Article Reader Modal Overlay */}
      <AnimatePresence>
        {activeArticle && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
            onClick={() => setActiveArticle(null)}
          >
            <motion.div
              ref={articleDialog}
              role="dialog"
              aria-modal="true"
              aria-labelledby="reader-dialog-title"
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              transition={{ duration: 0.3 }}
              className="relative w-full max-w-3xl bg-white rounded-3xl overflow-hidden shadow-2xl border border-gray-100 flex flex-col my-8 max-h-[85vh]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Top Sticky Header */}
              <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between z-10">
                <div className="flex items-center gap-2">
                  <InsightTagLabel item={activeArticle} />
                  <span className="text-xs text-gray-aa font-medium">
                    {activeArticle.date}
                  </span>
                </div>
                <button
                  onClick={() => setActiveArticle(null)}
                  className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-brand-navy flex items-center justify-center transition-all cursor-pointer"
                  aria-label="Close article reader"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Scrollable Article Body */}
              <div className="overflow-y-auto p-6 md:p-8 space-y-6">
                <h2 id="reader-dialog-title" className="font-heading text-2xl md:text-3xl font-bold text-brand-navy leading-tight">
                  {activeArticle.title}
                </h2>

                {/* LinkedIn's player fills its box: square on phones, where its overlays would crowd a short 16:9 one.
                    Instagram's is a fixed column (header, the 4:5 reel, then its links), so it gets a tall, narrow box. */}
                {readerPlayer(activeArticle) && (
                  <div className={`relative overflow-hidden rounded-2xl border border-gray-250 ${readerPlayer(activeArticle)!.startsWith("https://www.instagram.com/")
                    ? "mx-auto w-full max-w-[400px] aspect-[5/8] bg-white"
                    : "w-full aspect-square sm:aspect-video bg-slate-900"}`}>
                    <iframe
                      src={readerPlayer(activeArticle)}
                      title={`${activeArticle.title} (on ${insightTag(activeArticle)})`}
                      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                      allowFullScreen
                      className="absolute inset-0 w-full h-full"
                    />
                  </div>
                )}
                {!readerPlayer(activeArticle) && activeArticle.imageUrl && isSocialPost(activeArticle) && (
                  <NaturalInsightImage src={activeArticle.imageUrl} alt={activeArticle.title} sizes={READER_IMAGE_SIZES} />
                )}
                {!readerPlayer(activeArticle) && activeArticle.imageUrl && !isSocialPost(activeArticle) && (
                  <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-slate-100 border border-gray-250 select-none">
                    <Image
                      src={activeArticle.imageUrl}
                      alt={activeArticle.title}
                      fill
                      sizes={READER_IMAGE_SIZES}
                      className="object-cover"
                      unoptimized={!isOptimizable(activeArticle.imageUrl)}
                    />
                  </div>
                )}

                <div className="text-gray-600 text-sm md:text-base leading-relaxed whitespace-pre-line space-y-4">
                  {activeArticle.content}
                </div>
              </div>

              {/* Footer Action */}
              <div className="border-t border-gray-100 px-6 py-4 flex justify-between bg-gray-50 items-center">
                {activeArticle.linkUrl && (
                  <a
                    href={activeArticle.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-teal-aa hover:text-teal-700 transition-colors"
                  >
                    {originalLink(activeArticle.linkUrl).reader}
                  </a>
                )}
                <button
                  onClick={() => setActiveArticle(null)}
                  className="whitespace-nowrap px-6 py-2.5 rounded-full bg-brand-navy text-white font-bold text-sm hover:bg-teal-aa transition-colors cursor-pointer"
                >
                  Close Reader
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <Footer />
      <SiteSearch />
    </VariantProvider>
  );
}
