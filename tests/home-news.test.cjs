const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// The news slide on the homepage hero (src/lib/home-news.ts), which links to one of the site's own articles.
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

const { articlePath } = load('src/lib/articles.ts');
const { SITE_ARTICLES } = load('src/lib/site-articles.ts');
const { HOME_NEWS } = load('src/lib/home-news.ts');

const publicFile = (src) => path.resolve(__dirname, '..', 'public', src.replace(/^\//, ''));

test("the homepage's news slide leads to an article that exists, with both of its pictures", () => {
  if (!HOME_NEWS) return;
  assert.ok(SITE_ARTICLES.some((article) => articlePath(article) === HOME_NEWS.path), `${HOME_NEWS.path} is one of the site's articles`);
  assert.ok(fs.existsSync(publicFile(HOME_NEWS.card)));
  assert.ok(fs.existsSync(publicFile(HOME_NEWS.banner)));
});
