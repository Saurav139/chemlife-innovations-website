"use client";

import { useEffect, useRef, useState } from "react";

// The bar that follows the visitor down a product page: the page's parts with the one being read marked, and,
// once the page's own enquiry button has scrolled away, an enquiry button that stays in reach. It sits under
// the site header from tablet width up; on a phone the two together would take a third of the screen, so
// there it stays in place.

/** The site header's height: the bar stops under it. */
const HEADER = 112;
/** Where a section counts as "being read": just under the header and this bar. */
const READING_LINE = HEADER + 56 + 48;

export default function SectionNav({ label, sections, cta }: { label: string; sections: { id: string; label: string }[]; cta: { href: string; label: string } }) {
  const [active, setActive] = useState(sections[0].id);
  // Whether the bar has reached the header and is following the visitor: the top of the page, with its own
  // enquiry button, is out of sight by then.
  const [following, setFollowing] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLAnchorElement>(null);
  // The enquiry button gives way when the links need its room (long words, as in Tamil, or a narrow window).
  const [roomy, setRoomy] = useState(true);
  const buttonWidth = useRef(0);

  useEffect(() => {
    const el = row.current;
    const ul = list.current;
    if (!el || !ul || !("ResizeObserver" in window)) return;
    const fit = () => {
      if (button.current?.offsetWidth) buttonWidth.current = button.current.offsetWidth;
      const style = getComputedStyle(el);
      const inside = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      // The links' own width (the list itself stretches to fill the bar).
      const last = ul.lastElementChild as HTMLElement | null;
      const links = last ? last.offsetLeft + last.offsetWidth : 0;
      setRoomy(links + 24 + buttonWidth.current <= inside);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    // The links are wider once the site font has loaded.
    document.fonts?.ready.then(fit);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = sections[0].id;
      for (const section of sections) {
        const el = document.getElementById(section.id);
        if (el && el.getBoundingClientRect().top <= READING_LINE) current = section.id;
      }
      setActive(current);
      if (nav.current) setFollowing(nav.current.getBoundingClientRect().top <= HEADER + 1);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [sections]);

  // On a narrow bar the links scroll sideways: keep the current one in view (moving the list, not the page).
  useEffect(() => {
    const ul = list.current;
    const link = ul?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!ul || !link || ul.scrollWidth <= ul.clientWidth) return;
    ul.scrollTo({ left: link.offsetLeft - (ul.clientWidth - link.offsetWidth) / 2, behavior: "smooth" });
  }, [active]);

  return (
    <nav ref={nav} aria-label={label} className="relative z-30 border-b border-cl-charcoal/10 bg-white/95 backdrop-blur-sm md:sticky md:top-28">
      <div ref={row} className="mx-auto flex max-w-[1200px] items-center gap-6 px-6">
        {/* Links that still don't fit scroll sideways; the fading edge shows there are more. */}
        <ul ref={list} className="relative flex flex-1 gap-x-7 overflow-x-auto overflow-y-hidden [mask-image:linear-gradient(to_right,#000_calc(100%-1.5rem),transparent)] [scrollbar-width:none] lg:gap-x-8">
          {sections.map((section) => (
            <li key={section.id} className="flex-shrink-0 last:pr-6">
              <a
                href={`#${section.id}`}
                aria-current={active === section.id ? "true" : undefined}
                className="inline-flex h-14 items-center whitespace-nowrap border-b-[3px] border-transparent text-[0.9375rem] font-semibold text-cl-charcoal/70 transition-colors hover:text-cl-blue aria-[current]:border-cl-blue aria-[current]:text-cl-blue"
              >
                {section.label}
              </a>
            </li>
          ))}
        </ul>
        {/* Keeps its place while hidden, so the links don't move when it fades in. Hidden, it can't be clicked or tabbed to. */}
        <a
          ref={button}
          href={cta.href}
          className={`hidden min-h-10 flex-shrink-0 items-center justify-center rounded-full bg-cl-orange-aa px-5 text-sm font-semibold text-white transition-[opacity,transform,visibility,background-color] duration-300 hover:bg-cl-orange-aa-hover motion-reduce:transition-none ${roomy ? "lg:inline-flex" : ""} ${following ? "" : "invisible translate-y-1 opacity-0"}`}
        >
          {cta.label}
        </a>
      </div>
    </nav>
  );
}
