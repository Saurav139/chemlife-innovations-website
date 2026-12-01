"use client";

import { useEffect, useRef, useState } from "react";

// The bar that follows the visitor down a product page: the page's parts with the one being read marked, how
// far through the page they are, and the enquiry button always in reach. It sits under the site header from
// tablet width up; on a phone the two together would take a third of the screen, so there it stays in place.

/** Where a section counts as "being read": just under the 128px header and this bar. */
const READING_LINE = 128 + 56 + 48;

export default function SectionNav({ label, sections, cta }: { label: string; sections: { id: string; label: string }[]; cta: { href: string; label: string } }) {
  const [active, setActive] = useState(sections[0].id);
  const list = useRef<HTMLUListElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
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
      // How far the reading line has travelled from the first section's top to the last one's end.
      const first = document.getElementById(sections[0].id);
      const last = document.getElementById(sections[sections.length - 1].id);
      if (first && last && bar.current) {
        const start = first.getBoundingClientRect().top - READING_LINE;
        const end = last.getBoundingClientRect().bottom - READING_LINE;
        const done = end === start ? 0 : Math.min(1, Math.max(0, -start / (end - start)));
        bar.current.style.transform = `scaleX(${done})`;
      }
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
    <nav aria-label={label} className="relative z-30 border-b border-cl-charcoal/10 bg-white/95 backdrop-blur-sm md:sticky md:top-32">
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
        <a
          ref={button}
          href={cta.href}
          className={`hidden min-h-10 flex-shrink-0 items-center justify-center rounded-full bg-cl-orange-aa px-5 text-sm font-semibold text-white transition-colors hover:bg-cl-orange-aa-hover ${roomy ? "lg:inline-flex" : ""}`}
        >
          {cta.label}
        </a>
      </div>
      {/* Reading progress: the one orange line on the bar. */}
      <span ref={bar} aria-hidden="true" style={{ transform: "scaleX(0)" }} className="absolute inset-x-0 -bottom-px hidden h-0.5 origin-left bg-cl-orange md:block" />
    </nav>
  );
}
