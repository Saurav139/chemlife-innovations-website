const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// The articles written on this site itself (src/lib/site-articles.ts).
const loaded = new Map();
function load(file) {
  const filename = path.resolve(__dirname, '..', file.endsWith('.ts') ? file : `${file}.ts`);
  if (loaded.has(filename)) return loaded.get(filename).exports;
  const module = { exports: {} };
  loaded.set(filename, module);
  const js = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  }).outputText;
  // The site's own files, by the @/ alias or a relative path; anything else is a package.
  const resolve = (name) => (name.startsWith('@/') ? load(`src/${name.slice(2)}`) : name.startsWith('.') ? load(path.resolve(path.dirname(filename), name)) : require(name));
  new Function('require', 'module', 'exports', js)(resolve, module, module.exports);
  return module.exports;
}

const { articlePath, articleSlug, isoDate } = load('src/lib/articles.ts');
const { SITE_ARTICLES, siteArticle } = load('src/lib/site-articles.ts');

const publicFile = (src) => path.resolve(__dirname, '..', 'public', src.replace(/^\//, ''));

test('an article written on this site has its own page, named in its address', () => {
  assert.equal(articlePath({ type: 'Blog', linkUrl: 'https://chemlifeinnovations.com/insights/some-news' }), '/insights/some-news');
  assert.equal(articlePath({ type: 'Blog', linkUrl: 'https://www.chemlifeinnovations.com/insights/some-news/' }), '/insights/some-news');
});

test("the site's other pages are not articles", () => {
  assert.equal(articleSlug('https://chemlifeinnovations.com/products/maxdmold'), null);
  assert.equal(articleSlug('https://chemlifeinnovations.com/insights'), null);
  assert.equal(articleSlug('https://chemlifeinnovations.com/insights/topic/feed-hygiene'), null);
  assert.equal(articleSlug('https://chemlifeinnovations.com.example.org/insights/some-news'), null);
});

for (const article of SITE_ARTICLES) {
  test(`"${article.title}" is a complete article`, () => {
    const slug = articleSlug(article.linkUrl);
    assert.ok(slug, 'its address gives it a page');
    assert.equal(siteArticle(slug), article);
    assert.equal(article.type, 'Blog');
    assert.ok(isoDate(article.date), 'its date can be read');
    assert.ok(article.description.length <= 160, 'its summary fits a search result');
    assert.ok(fs.existsSync(publicFile(article.imageUrl)), 'its card picture exists');
    // Every picture in the text exists and says what it shows.
    const pictures = [...article.html.matchAll(/<img\b[^>]*>/g)].map(([tag]) => tag);
    for (const tag of pictures) {
      const src = tag.match(/\bsrc="([^"]+)"/)?.[1];
      assert.ok(src && fs.existsSync(publicFile(src)), `picture ${src} exists`);
      assert.match(tag, /\balt="[^"]{20,}"/, `picture ${src} is described`);
      assert.match(tag, /\bwidth="\d+" height="\d+"/, `picture ${src} has its size`);
    }
    // The plain text (for the site search) says what the page does: each paragraph of one is in the other.
    const shown = article.html.replace(/<figure>[\s\S]*?<\/figure>/g, '').replace(/<\/?(?:strong|em|a)\b[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
    for (const line of article.content.split(/\n+/).map((text) => text.replace(/^•\s*/, '').trim()).filter(Boolean)) {
      assert.ok(shown.includes(line), `in the page too: ${line.slice(0, 60)}`);
    }
  });
}

test('article addresses are unique', () => {
  const slugs = SITE_ARTICLES.map((article) => articleSlug(article.linkUrl));
  assert.equal(new Set(slugs).size, slugs.length);
});
