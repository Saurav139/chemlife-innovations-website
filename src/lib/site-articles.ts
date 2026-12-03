import { Images } from "@/lib/assets";
import type { InsightItem } from "@/lib/insights";

// Articles written on this site itself: company news that belongs here rather than on the WordPress blog. Each has its
// own page, /insights/<slug>, and is listed on the Insights page with the blog articles (newest first, so a new one
// is the featured article until a newer one arrives or another is chosen in the Insights inbox). They are part of the
// code, not the inbox: to change one, edit it here.
//
// `linkUrl` is the article's own address on the live site, which is how the rest of the code recognises it (see
// articleSlug in src/lib/articles.ts). `html` is the article as its page shows it; it may use the tags the article
// page styles (h2, h3, p, ul, ol, li, strong, em, a, figure, img, figcaption, blockquote). `content` is the same text
// without formatting, for the site search.

export interface SiteArticle extends InsightItem {
  linkUrl: string;
  html: string;
}

export const SITE_ARTICLES: SiteArticle[] = [
  {
    type: "Blog",
    title: "ChemLife Innovations Named in the Forbes India DGEMS 2026 Select 200",
    description:
      "ChemLife Innovations has been named among the Select 200 companies with global business potential at DGEMS 2026, organised by D Globalist with Forbes India.",
    meta: "3 min read",
    date: "December 2, 2026",
    imageUrl: Images.news.dgemsCard,
    linkUrl: "https://chemlifeinnovations.com/insights/chemlife-forbes-india-dgems-2026-select-200",
    html: `<figure><img src="${Images.heroes.dgemsSelect200}" alt="The Select 200 eXtrepreneurs card from Forbes India and D Globalist for DGEMS 2026, with portraits of Dr. Radhakrishna P M, Dr. Sharadamma K C and Sneha Radhakrishna" width="1600" height="1192" fetchpriority="high" decoding="async"><figcaption>ChemLife's card in the Select 200. Graphic: Forbes India and D Globalist.</figcaption></figure>
<p>ChemLife Innovations has been named in <strong>Forbes India presents DGEMS 2026 – Select 200</strong>, a list of 200 companies recognised for their innovation depth and export potential. We are listed under Agriculture and Agri-Inputs. Our team received the recognition on stage at the D Globalist Entrepreneur Mobility Summit (DGEMS) 2026.</p>
<h2>What the Select 200 is</h2>
<p>DGEMS is organised by D Globalist in strategic partnership with Forbes India, and is now in its fourth year. The summit brings together enterprises, investors and business leaders to help companies expand internationally, form partnerships and reach new markets. Each year it names 200 companies it judges ready to grow beyond their home market.</p>
<p>Companies do not simply sign up. They are assessed in stages: a first review of the business model, market potential and scalability, a discussion with the founders, and a further round of evaluation before the final list is drawn up.</p>
<h2>The people behind it</h2>
<p>The list names the people behind each company, under the title eXtrepreneurs. For ChemLife they are:</p>
<ul>
<li><strong>Dr Radhakrishna PM</strong>, Chairman and Managing Director</li>
<li><strong>Dr Sharadamma KC</strong>, Director, Technical</li>
<li><strong>Sneha Radhakrishna</strong>, Director, HR and Finance</li>
</ul>
<figure><img src="${Images.news.dgemsAward}" alt="Three members of the ChemLife Innovations team hold the Select 200 scroll on stage, in front of a screen reading DGEMS 2026, Select 200 Companies with Global Business Potential" width="1082" height="912" loading="lazy" decoding="async"><figcaption>The ChemLife Innovations team receives the Select 200 recognition on stage at DGEMS 2026.</figcaption></figure>
<h2>How the list describes ChemLife</h2>
<p>Our entry in the Select 200 reads:</p>
<blockquote><p>ChemLife Innovations develops &amp; manufactures eco-friendly feed additives for poultry, swine, and ruminants, improving growth, productivity, and animal wellness. Using Ayurvedic holistic approaches and proprietary bio-transformation technology, the company integrates research, patented formulations, and scalable manufacturing. Recognised by C-CAMP’s K-SAP BIO 50 cohort, ChemLife delivers sustainable solutions from its Bengaluru facility.</p></blockquote>
<p>It also carries our impact statement:</p>
<blockquote><p>Advancing animal health worldwide through sustainable feed additive innovations, empowering farms across Asia, Africa, South America, and MENA.</p></blockquote>
<figure><img src="${Images.news.dgemsImpact}" alt="ChemLife's impact card in the Select 200: the heading The People Behind the Impact, three portraits, the label Recognised as Select 200 and the impact statement" width="1080" height="997" loading="lazy" decoding="async"><figcaption>ChemLife's impact card in the Select 200. Graphic: Forbes India and D Globalist.</figcaption></figure>
<h2>What the recognition rests on</h2>
<p>ChemLife makes functional feed additives and nutraceuticals for poultry, dairy cattle and swine at Doddaballapura, in Bengaluru Rural District. Three things sit behind every product we sell:</p>
<ul>
<li><strong>Our own technology.</strong> ANBioT (Accelerated Natural Bio Transformation), green synthesis and microencapsulation turn natural inputs into functional feed additives and carry protected bio-actives to the site of absorption.</li>
<li><strong>Independent checks.</strong> We hold FAMI-QS feed-additive quality and safety certification, and our bio-trace minerals project is supported by the Technology Development Board, Department of Science and Technology, Government of India.</li>
<li><strong>Working partnerships.</strong> We have collaborated with Huvepharma since 2018 and with EW Nutrition since 2020.</li>
</ul>
<p>A feed manufacturer asks three things before putting a new additive into a formulation: does it work, is it documented, and can it be supplied consistently? The Select 200 looks at the business behind those answers: how it differs from others, whether its market has validated it, and whether it is ready to expand abroad.</p>
<figure><img src="${Images.news.dgemsTeam}" alt="The three ChemLife team members wearing DGEMS 2026 delegate badges, standing in front of a wall of portraits at the summit" width="1600" height="721" loading="lazy" decoding="async"><figcaption>The ChemLife team at DGEMS 2026.</figcaption></figure>
<h2>Building on earlier recognition</h2>
<p>The Select 200 follows a line of support and recognition for our work in animal nutrition:</p>
<ul>
<li>The Business Decacorn at the Business Success Awards 2026</li>
<li>India's top 75 entrepreneurs during Azadi Ka Amrit Mahotsav, organised by the Department of Animal Husbandry and Dairying, Government of India, with the Confederation of Indian Industry</li>
<li>The C-CAMP K-SAP BIO 50 cohort, 2020-21</li>
<li>Support and incubation from BIRAC, Department of Biotechnology, Government of India</li>
<li>Runner-up at Elevate 2019, Government of Karnataka</li>
</ul>
<h2>What comes next</h2>
<p>The recognition is about potential, so the work is still ahead of us. Our aim is to take nature-derived feed additives, made in India and backed by data, to feed manufacturers and distributors in more markets across Asia, Africa, South America, and the Middle East and North Africa, with the same product quality and technical support our customers here rely on.</p>
<p>Thank you to our customers, partners and everyone at ChemLife who made this possible.</p>`,
    content: `ChemLife Innovations has been named in Forbes India presents DGEMS 2026 – Select 200, a list of 200 companies recognised for their innovation depth and export potential. We are listed under Agriculture and Agri-Inputs. Our team received the recognition on stage at the D Globalist Entrepreneur Mobility Summit (DGEMS) 2026.

What the Select 200 is

DGEMS is organised by D Globalist in strategic partnership with Forbes India, and is now in its fourth year. The summit brings together enterprises, investors and business leaders to help companies expand internationally, form partnerships and reach new markets. Each year it names 200 companies it judges ready to grow beyond their home market.

Companies do not simply sign up. They are assessed in stages: a first review of the business model, market potential and scalability, a discussion with the founders, and a further round of evaluation before the final list is drawn up.

The people behind it

The list names the people behind each company, under the title eXtrepreneurs. For ChemLife they are:

• Dr Radhakrishna PM, Chairman and Managing Director
• Dr Sharadamma KC, Director, Technical
• Sneha Radhakrishna, Director, HR and Finance

How the list describes ChemLife

Our entry in the Select 200 reads:

ChemLife Innovations develops & manufactures eco-friendly feed additives for poultry, swine, and ruminants, improving growth, productivity, and animal wellness. Using Ayurvedic holistic approaches and proprietary bio-transformation technology, the company integrates research, patented formulations, and scalable manufacturing. Recognised by C-CAMP’s K-SAP BIO 50 cohort, ChemLife delivers sustainable solutions from its Bengaluru facility.

It also carries our impact statement:

Advancing animal health worldwide through sustainable feed additive innovations, empowering farms across Asia, Africa, South America, and MENA.

What the recognition rests on

ChemLife makes functional feed additives and nutraceuticals for poultry, dairy cattle and swine at Doddaballapura, in Bengaluru Rural District. Three things sit behind every product we sell:

• Our own technology. ANBioT (Accelerated Natural Bio Transformation), green synthesis and microencapsulation turn natural inputs into functional feed additives and carry protected bio-actives to the site of absorption.
• Independent checks. We hold FAMI-QS feed-additive quality and safety certification, and our bio-trace minerals project is supported by the Technology Development Board, Department of Science and Technology, Government of India.
• Working partnerships. We have collaborated with Huvepharma since 2018 and with EW Nutrition since 2020.

A feed manufacturer asks three things before putting a new additive into a formulation: does it work, is it documented, and can it be supplied consistently? The Select 200 looks at the business behind those answers: how it differs from others, whether its market has validated it, and whether it is ready to expand abroad.

Building on earlier recognition

The Select 200 follows a line of support and recognition for our work in animal nutrition:

• The Business Decacorn at the Business Success Awards 2026
• India's top 75 entrepreneurs during Azadi Ka Amrit Mahotsav, organised by the Department of Animal Husbandry and Dairying, Government of India, with the Confederation of Indian Industry
• The C-CAMP K-SAP BIO 50 cohort, 2020-21
• Support and incubation from BIRAC, Department of Biotechnology, Government of India
• Runner-up at Elevate 2019, Government of Karnataka

What comes next

The recognition is about potential, so the work is still ahead of us. Our aim is to take nature-derived feed additives, made in India and backed by data, to feed manufacturers and distributors in more markets across Asia, Africa, South America, and the Middle East and North Africa, with the same product quality and technical support our customers here rely on.

Thank you to our customers, partners and everyone at ChemLife who made this possible.`,
  },
];

/** The site's own article with this slug, if there is one. */
export function siteArticle(slug: string | null): SiteArticle | undefined {
  return slug ? SITE_ARTICLES.find((article) => article.linkUrl.endsWith(`/insights/${slug}`)) : undefined;
}
