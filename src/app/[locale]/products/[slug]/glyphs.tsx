// The product page's own small icons, drawn to sit beside the Phosphor duotone set in icons.tsx: the same 256px
// grid, a 16px rounded outline in the text colour, and a soft backing shape at 20% where there is one.

export type GlyphName = "pack" | "category" | "mail" | "phone" | "document" | "arrow" | "check" | "caret" | "form";

const GLYPHS: Record<GlyphName, { back?: string; lines: string }> = {
  // A carton
  pack: {
    back: "M128 24 224 78 128 132 32 78Z",
    lines: "M128 24 224 78V178L128 232 32 178V78ZM32 78l96 54 96-54M128 132V232",
  },
  // Four squares
  category: {
    back: "M40 40h72v72H40ZM144 144h72v72h-72Z",
    lines: "M40 40h72v72H40ZM144 40h72v72h-72ZM40 144h72v72H40ZM144 144h72v72h-72Z",
  },
  mail: {
    back: "M32 56H224L128 144Z",
    lines: "M32 56H224V200H32ZM32 56l96 88 96-88",
  },
  // A handset
  phone: {
    back: "M152 40a72 72 0 0 1 64 64l-40 8-24-32Z",
    lines:
      "M92 36l28 60-26 22a104 104 0 0 0 44 44l22-26 60 28a12 12 0 0 1 7 13 56 56 0 0 1-55 47A152 152 0 0 1 32 91 56 56 0 0 1 79 36a12 12 0 0 1 13 0Z",
  },
  document: {
    back: "M152 32V88h56Z",
    lines: "M152 32H56V224H200V80ZM152 32V80h48M92 136h72M92 172h72",
  },
  arrow: { lines: "M40 128H216M144 56l72 72-72 72" },
  check: { lines: "M40 136l56 56L216 72" },
  caret: { lines: "M48 96l80 80 80-80" },
  // A form to fill in
  form: {
    back: "M48 40H208V96H48Z",
    lines: "M48 40H208V216H48ZM84 132h88M84 172h56M84 80h88",
  },
};

export function Glyph({ name, className = "w-6 h-6" }: { name: GlyphName; className?: string }) {
  const { back, lines } = GLYPHS[name];
  return (
    <svg aria-hidden="true" className={`${className} flex-shrink-0`} viewBox="0 0 256 256" fill="none">
      {back && <path d={back} fill="currentColor" opacity={0.2} />}
      <path d={lines} stroke="currentColor" strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
