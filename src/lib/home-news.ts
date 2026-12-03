import { Images } from "@/lib/assets";

// The news on the homepage hero: its first slide, with its own picture (a framed card on a dark backdrop), headline
// and a "Read more" button to the article (one of src/lib/site-articles.ts). The slide's words are in the language files
// (home.news).
// To take the news off the hero, set HOME_NEWS to null: the hero then opens on the award photo, as before.
// This file is part of the hero's browser code, so it names the article by its path rather than importing the articles.

export interface HomeNews {
  /** The article's page on this site. */
  path: string;
  /** The card's picture, shown whole (1600x1192). */
  card: string;
  /** A wide banner (1600x471), shown instead where the room under the headline is a low strip (short phones). */
  banner: string;
}

export const HOME_NEWS: HomeNews | null = {
  path: "/insights/chemlife-forbes-india-dgems-2026-select-200",
  card: Images.heroes.dgemsSelect200,
  banner: Images.heroes.dgemsBanner,
};
