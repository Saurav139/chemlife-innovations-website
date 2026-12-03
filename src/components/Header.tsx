"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { useTheme } from "@/context/VariantContext";
import { usePathname } from "next/navigation";
import { Images } from "@/lib/assets";
import { previewsAllowed } from "@/lib/previews";
import { useHref, useLocale, useT } from "@/i18n/LocaleProvider";
import { splitLocale } from "@/i18n/config";
import LanguageSwitcher from "./LanguageSwitcher";

const NAV = [
  { key: "home", href: "/" },
  { key: "about", href: "/about" },
  { key: "products", href: "/products" },
  { key: "research", href: "/research" },
  { key: "insights", href: "/insights" },
  { key: "careers", href: "/careers" },
  { key: "contact", href: "/contact" },
] as const;

/** The bar and the logo are the same size at every scroll position, and the bar is always on screen: the logo is 104px
 *  tall, the smallest its name can be read at, and the bar is 112px, the logo with 4px clear above and below it.
 *
 *  `over`: what the page opens on, under the header. Given, the header is see-through until the page is scrolled, so
 *  the top of the page shows behind the menu instead of being cut off by a white bar: "photo" for a picture (the menu
 *  gets a soft shade behind it), "band" for a plain dark band (which needs none). Left out, on the pages with a light
 *  top, the header is the white bar throughout. */
export default function Header({ over }: { over?: "photo" | "band" }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme } = useTheme();
  const t = useT();
  const href = useHref();
  const locale = useLocale();
  // The page's address without its language prefix, to highlight the current page.
  const pathname = splitLocale(usePathname() ?? "/").path;
  const onChat = pathname === "/chat" || pathname.startsWith("/chat/");
  const navLinks = NAV.map((link) => ({ label: t.nav[link.key], path: link.href, href: href(link.href) }));
  // Tamil's menu words are the longest: its desktop row is set smaller and closer, and starts at 1280px wide
  // rather than 1024px, where it can't fit beside the logo.
  const compact = locale === "ta";
  // Staging only: a button to the design mock-ups awaiting approval.
  const [showPreviews, setShowPreviews] = useState(false);
  useEffect(() => setShowPreviews(previewsAllowed(location.host)), []);

  // While the phone menu is open it covers the page: the page underneath stops scrolling, and Escape or
  // widening the window to the desktop nav closes it.
  useEffect(() => {
    if (!mobileOpen) return;
    const root = document.documentElement;
    root.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobileOpen(false);
    const desktop = matchMedia(`(min-width: ${compact ? 1280 : 1024}px)`);
    const onWide = () => desktop.matches && setMobileOpen(false);
    window.addEventListener("keydown", onKey);
    desktop.addEventListener("change", onWide);
    return () => {
      root.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", onWide);
    };
  }, [mobileOpen, compact]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 60);
    // A page reloaded part-way down starts scrolled.
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // See-through: before any scrolling, with the phone menu shut. The menu's words turn white; over a picture they
  // sit on a soft shade down from the top of the screen, which keeps them readable on the brighter photos.
  const clear = !!over && !scrolled && !mobileOpen;
  // Staging's design previews pin their own bars 128px down, so there the bar is 128px tall, as it was.
  const tall = pathname.startsWith("/previews");

  return (
    <header
      className={`fixed top-0 left-0 w-full ${mobileOpen ? "z-[55]" : "z-50"} transition-all duration-300 ${clear ? "bg-transparent" : "bg-white"} ${
        scrolled ? "shadow-lg shadow-black/10" : ""
      }`}
    >
      {over === "photo" && (
        <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/70 via-black/45 to-transparent transition-opacity duration-300 ${clear ? "opacity-100" : "opacity-0"}`} />
      )}
      <div className="relative max-w-[1200px] mx-auto px-6">
        <div className={`flex items-center justify-between gap-6 ${tall ? "h-32" : "h-28"}`}>
          {/* The logo file is mostly empty margin: the flask and name fill 60% of its width and 78% of its height.
              The margins are cropped away here (the box shows the file's 650×836 middle), so the mark itself is
              nearly the full height of the header and lines up with the page's left edge. */}
          <div className="relative flex-shrink-0 self-stretch flex items-center">
            {/* The logo is only ever shown on white: while the header is see-through it keeps a white tab of its own,
                the height of the header, which the white bar takes in once the page is scrolled. */}
            {over && (
              <span aria-hidden="true" className={`absolute -inset-x-3.5 inset-y-0 rounded-b-2xl bg-white transition-shadow duration-300 ${clear ? "shadow-lg shadow-black/30" : ""}`} />
            )}
            <a href={href("/")} className="relative block h-26 aspect-[650/836] overflow-hidden">
              <Image
                src={Images.branding.logo}
                alt="ChemLife Innovations"
                width={1021}
                height={1024}
                sizes="150px"
                loading="eager"
                className="absolute max-w-none h-auto mix-blend-multiply"
                style={{ width: "157.08%", left: "-28.46%", top: "-10.77%" }}
              />
            </a>
          </div>

          {/* Over a picture the keyboard outline is white (the logo, on its white tab, keeps the usual one). */}
          <nav className={`hidden items-center ${clear ? "[&_:focus-visible]:outline-white" : ""} ${compact ? `xl:flex ${showPreviews ? "gap-2" : "gap-3.5"}` : `lg:flex ${showPreviews ? "gap-3 xl:gap-7" : "gap-7 xl:gap-10"}`}`}>
            {navLinks.map((link) => {
              const isActive =
                pathname === link.path || (pathname.startsWith(link.path) && link.path !== "/");

              return (
                <a
                  key={link.path}
                  href={link.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`${locale === "en" ? "text-[17px] xl:text-[19px]" : compact ? "text-[14px]" : "text-[16px] xl:text-[17px]"} whitespace-nowrap font-semibold transition-colors ${compact ? "" : "tracking-wide"} ${
                    clear
                      ? `text-white [text-shadow:0_1px_4px_rgb(0_0_0/0.55)] underline-offset-8 decoration-2 ${isActive ? "underline decoration-brand-orange" : "hover:underline decoration-white/70"}`
                      : isActive
                        ? "text-brand-orange-aa"
                        : "text-brand-navy hover:text-brand-orange-aa"
                  }`}
                >
                  {link.label}
                </a>
              );
            })}
            {showPreviews && (
              <a
                href="/previews"
                title="Design previews"
                className={`shrink-0 whitespace-nowrap rounded-full border-2 px-3 py-1 text-[14px] font-semibold transition-colors ${clear ? "border-brand-orange-aa bg-brand-orange-aa text-white hover:bg-white hover:text-brand-orange-aa" : "border-brand-orange text-brand-orange-aa hover:bg-brand-orange-aa hover:text-white"}`}
              >
                Previews
              </a>
            )}
            <LanguageSwitcher onDark={clear} />
          </nav>

          {/* Phones and tablets: a way into the AI experts' chat that sits in the header, so it's easy to spot
              and covers nothing. Laptops get the labelled chat bubble instead. Hidden on the chat pages themselves. */}
          <div className={`${compact ? "xl:hidden" : "lg:hidden"} flex items-center gap-3 -mr-2.5 ${clear ? "[&_:focus-visible]:outline-white" : ""}`}>
          {!onChat && (
            <a
              href={href("/chat")}
              className="flex items-center gap-1.5 min-h-11 rounded-full bg-brand-orange-aa pl-1 pr-3 max-[359px]:pr-1 text-white shadow-md shadow-brand-orange/30 transition-colors hover:bg-brand-orange-aa-hover"
            >
              <span className="flex -space-x-2.5" aria-hidden="true">
                <img src={Images.mascots.poultry} alt="" className="w-8 h-8 rounded-full border-2 border-white bg-white object-contain p-px" />
                <img src={Images.mascots.dairy} alt="" className="w-8 h-8 rounded-full border-2 border-white bg-white object-contain p-px" />
              </span>
              <span className="whitespace-nowrap text-[13px] font-bold tracking-wide max-[359px]:sr-only">{t.nav.askAi}</span>
            </a>
          )}
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-menu"
            className="flex flex-col items-center justify-center gap-1.5 w-11 h-11"
            aria-label={t.nav.menu}
          >
            <span
              className={`block w-6 h-0.5 transition-all ${clear ? "bg-white shadow-[0_1px_3px_rgb(0_0_0/0.5)]" : "bg-brand-navy"} ${mobileOpen ? "rotate-45 translate-y-2" : ""}`}
            />
            <span
              className={`block w-6 h-0.5 transition-all ${clear ? "bg-white shadow-[0_1px_3px_rgb(0_0_0/0.5)]" : "bg-brand-navy"} ${mobileOpen ? "opacity-0" : ""}`}
            />
            <span
              className={`block w-6 h-0.5 transition-all ${clear ? "bg-white shadow-[0_1px_3px_rgb(0_0_0/0.5)]" : "bg-brand-navy"} ${mobileOpen ? "-rotate-45 -translate-y-2" : ""}`}
            />
          </button>
          </div>
        </div>
      </div>

       {mobileOpen && (
          // Fills the screen below the header (above the chat and search buttons), and scrolls itself if it's taller.
          <div id="mobile-menu" className={`${compact ? "xl:hidden" : "lg:hidden"} bg-white border-t border-brand-navy/10 ${tall ? "h-[calc(100dvh-8rem)]" : "h-[calc(100dvh-7rem)]"} overflow-y-auto overscroll-contain`}>
            <div className="max-w-[1200px] mx-auto px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {navLinks.map((link) => {
                const isActive =
                  pathname === link.path || (pathname.startsWith(link.path) && link.path !== "/");

                return (
                  <a
                    key={link.path}
                    href={link.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex items-center min-h-11 text-base font-medium ${
                      isActive
                        ? "text-brand-orange-aa"
                        : "text-brand-navy hover:text-brand-orange-aa"
                    }`}
                    onClick={() => setMobileOpen(false)}
                  >
                    {link.label}
                  </a>
                );
              })}
              {showPreviews && (
                <a href="/previews" className="flex items-center min-h-11 text-base font-semibold text-brand-orange-aa" onClick={() => setMobileOpen(false)}>
                  Design previews
                </a>
              )}
              <LanguageSwitcher inline />
            </div>
          </div>
        )}
    </header>
  );
}
