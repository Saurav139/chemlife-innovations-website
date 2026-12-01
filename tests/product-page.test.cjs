const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// The product pages: the inclusion rates as numbers, the evidence beside the approved data, and the questions
// each page answers (src/lib/productDosing.ts, src/lib/productEvidence.ts, products/[slug]/faq.ts).
const root = path.resolve(__dirname, '..');
const cache = new Map();
function load(file) {
  const filename = path.resolve(root, file);
  if (cache.has(filename)) return cache.get(filename).exports;
  const js = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    fileName: filename,
  }).outputText;
  const module = { exports: {} };
  cache.set(filename, module);
  // "@/lib/x" is src/lib/x.ts; "./x" is the file beside this one.
  const local = (id) => {
    if (id.startsWith('@/')) return load(`src/${id.slice(2)}.ts`);
    if (id.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(filename), `${id}.ts`)));
    return require(id);
  };
  new Function('require', 'module', 'exports', js)(local, module, module.exports);
  return module.exports;
}

const { PRODUCTS, RESEARCH_TOPICS } = load('src/lib/catalog.ts');
const { PRODUCT_DATA } = load('src/lib/productData.ts');
const { DOSES, amount, rateSpan, doseLines } = load('src/lib/productDosing.ts');
const { PLATES, TRIALS, RELATED_RESEARCH } = load('src/lib/productEvidence.ts');
const { productFaqs, fill } = load('src/app/[locale]/products/[slug]/faq.ts');
const sheets = load('src/lib/datasheets.ts');
const { zip, crc32 } = load('src/lib/zip.ts');
const codes = load('src/lib/emailCode.ts');
const { sheetsInterest } = load('src/lib/dossier.ts');
const { LOCALES } = load('src/i18n/config.ts');
const messages = Object.fromEntries(LOCALES.map((locale) => [locale, load(`src/i18n/messages/${locale}.ts`).default.products]));
const en = messages.en;
const names = PRODUCTS.map((product) => product.name);
const textOf = (name, locale = 'en') => messages[locale].items[names.indexOf(name)];

test('every inclusion rate, plate, trial and research link is filed under a product that exists', () => {
  for (const name of [...Object.keys(DOSES), ...Object.keys(PLATES), ...Object.keys(TRIALS), ...Object.keys(RELATED_RESEARCH)]) {
    assert.ok(names.includes(name), `${name} is not a product in catalog.ts`);
  }
});

test("the calculator's figures are the ones the page states in words", () => {
  for (const [name, dose] of Object.entries(DOSES)) {
    const stated = [...textOf(name).inclusionRate.matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
    for (const rate of dose.rates) {
      assert.ok(rate.min <= rate.max, `${name}: a rate's range runs backwards`);
      // 500 g may be written "500 g" or "0.5 kg".
      for (const figure of [rate.min, rate.max]) {
        assert.ok(stated.includes(figure) || stated.includes(figure / 1000), `${name}: ${figure} ${dose.unit} is not in "${textOf(name).inclusionRate}"`);
      }
    }
  }
});

test('every rate has its words in English: what is entered, what it is measured against, and its name', () => {
  for (const [name, dose] of Object.entries(DOSES)) {
    assert.ok(en.page.dose.basis[dose.basis], `${name}: basis`);
    assert.ok(en.page.dose.per[dose.basis], `${name}: per`);
    if (dose.rates.length > 1) {
      const labels = dose.rates.map((rate) => (rate.key ? en.page.dose.rates[rate.key] : rate.name));
      assert.ok(labels.every(Boolean), `${name}: a rate has no name`);
      assert.equal(new Set(labels).size, labels.length, `${name}: two rates share a name`);
    }
  }
});

test('amounts switch to kilograms and litres at a thousand', () => {
  assert.equal(amount(250, 250, 'g'), '250 g');
  assert.equal(amount(2500, 5000, 'g'), '2.5–5 kg');
  assert.equal(amount(1000, 2000, 'mL'), '1–2 L');
  assert.equal(rateSpan(DOSES.MaxDmold), '25 g');
  assert.equal(rateSpan(DOSES.MethioWiz), '0.5–2 kg');
  assert.equal(rateSpan(DOSES.GutproGenie), '1–4 mL');
});

test('an inclusion rate reads as a figure, rows, headings and a note', () => {
  assert.deepEqual(doseLines(textOf('MaxDmold').inclusionRate), [
    { kind: 'lead', text: '25 g/MT of feed' },
    { kind: 'note', text: 'Or as recommended by the Nutritionist' },
  ]);
  const gut = doseLines(textOf('GutproGenie').inclusionRate);
  assert.deepEqual(gut.map((line) => line.kind), ['row', 'row', 'row', 'note']);
  assert.deepEqual(gut[0], { kind: 'row', label: 'Chicks', value: '2-4 mL / L of water' });
  const choli = doseLines(textOf('CholiWiz').inclusionRate);
  assert.ok(choli.some((line) => line.kind === 'head' && line.text === 'Feed inclusion'));
  assert.deepEqual(doseLines(textOf('MinBioZen').inclusionRate), [{ kind: 'lead', text: 'As recommended by the Nutritionist' }]);
});

test('every language shows each inclusion rate in full, in the same layout as English', () => {
  for (const locale of LOCALES) {
    names.forEach((name) => {
      const text = textOf(name, locale).inclusionRate;
      const lines = doseLines(text);
      assert.ok(lines.length > 0, `${locale} ${name}: nothing to show`);
      assert.deepEqual(lines.map((line) => line.kind), doseLines(textOf(name).inclusionRate).map((line) => line.kind), `${locale} ${name}: laid out differently from English`);
      // Nothing dropped: every figure in the text is on a line.
      const shown = lines.map((line) => (line.kind === 'row' ? `${line.label} ${line.value}` : line.text)).join(' ');
      for (const figure of text.match(/\d+(?:\.\d+)?/g) ?? []) assert.ok(shown.includes(figure), `${locale} ${name}: ${figure} is missing`);
    });
  }
});

test('each plate photograph belongs to a measured organism, and its file exists', () => {
  for (const [name, plates] of Object.entries(PLATES)) {
    const organisms = PRODUCT_DATA[name].efficacy.inVitro.map(([organism]) => organism);
    for (const [organism, file] of Object.entries(plates)) {
      assert.ok(organisms.includes(organism), `${name}: no in-vitro result for ${organism}`);
      assert.ok(fs.existsSync(path.join(root, 'public', file)), `${file} is missing`);
    }
  }
  for (const name of Object.keys(TRIALS)) assert.ok(PRODUCT_DATA[name].efficacy.inVivo, `${name}: trial figures without an in-vivo trial`);
});

test('related research points at a research topic', () => {
  for (const [name, id] of Object.entries(RELATED_RESEARCH)) assert.ok(RESEARCH_TOPICS.some((topic) => topic.id === id), `${name}: no research topic ${id}`);
});

test('a product with technical data answers eight questions; one without answers what its own text can', () => {
  const subject = (name) => ({ name, ...textOf(name), data: PRODUCT_DATA[name] });
  const full = productFaqs(subject('MaxDmold'), en.page);
  assert.equal(full.length, 8);
  assert.equal(full[0].q, 'What is the recommended inclusion rate of MaxDmold?');
  assert.equal(full[0].a, textOf('MaxDmold').inclusionRate);
  assert.ok(full.find((faq) => faq.q.includes('shelf life')).a.startsWith('24 months. Store in a cool, dry place'));
  assert.ok(full.find((faq) => faq.q.includes('stable')).a.includes('pelleting'));
  assert.ok(full.find((faq) => faq.q.includes('made')).a.includes('FAMI-QS-certified facility'));

  // No stability line on LivproGenie's data sheet: that question is left out.
  assert.equal(productFaqs(subject('LivproGenie'), en.page).length, 7);

  const plain = productFaqs(subject('SynDmold'), en.page);
  assert.deepEqual(plain.map((faq) => faq.q), ['What is the recommended inclusion rate of SynDmold?', 'What pack sizes does SynDmold come in?', 'How do I get the technical data sheet and safety data sheet for SynDmold?']);
  assert.ok(plain[2].a.includes('innovate@chemlifeinnovations.com') && plain[2].a.includes('+91 95358 62570'));

  const variants = productFaqs(subject('MinBioZen'), en.page);
  assert.ok(variants.some((faq) => faq.q === 'Which variants of MinBioZen are available?' && faq.a.includes('MinBioZen-Zn: Zinc 20%')));

  for (const name of names) for (const faq of productFaqs(subject(name), en.page)) assert.ok(faq.q && faq.a && !/\{\w+\}/.test(faq.q + faq.a), `${name}: an unfinished question`);
});

test('placeholders are filled, and unknown ones are left alone', () => {
  assert.equal(fill('{name} acts in {count} ways', { name: 'MaxDmold', count: 5 }), 'MaxDmold acts in 5 ways');
  assert.equal(fill('{name} and {other}', { name: 'A' }), 'A and {other}');
});

// ---------- "Download the TDS and SDS" ----------

test('only products with approved technical data have data sheets to download, each under a plain file name', () => {
  assert.equal(sheets.hasDataSheets('MaxDmold Spray'), true);
  assert.equal(sheets.hasDataSheets('SynDmold'), false);
  assert.equal(sheets.hasDataSheets('constructor'), false);
  assert.ok(sheets.sheetPath('MaxDmold Spray', 'tds').endsWith(path.join('datasheets', 'maxdmold-spray-tds.pdf')));
  assert.equal(sheets.sheetDownloadName('MaxDmold Spray', 'sds'), 'MaxDmold-Spray-Safety-Data-Sheet.pdf');
  assert.equal(sheets.sheetsZipName('MBioWiz Plus'), 'MBioWiz-Plus-TDS-and-SDS.zip');
  // Filed under the product in the leads dashboard, within its 60-character column.
  for (const name of Object.keys(PRODUCT_DATA)) assert.ok(sheetsInterest(name).length <= 60, name);
});

test('the data sheets are kept out of this public repository and out of public/', () => {
  const ignored = fs.readFileSync(path.join(root, '.gitignore'), 'utf8').split('\n');
  assert.ok(ignored.includes('/datasheets/'), 'datasheets/ must be ignored by git');
  assert.ok(!sheets.sheetsDir().includes(`${path.sep}public${path.sep}`));
  const stray = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).filter((file) => /-(tds|sds)\.pdf$/i.test(String(file))) : []);
  assert.deepEqual([...stray(path.join(root, 'public')), ...stray(path.join(root, 'src'))], []);
});

test("a download pass for one product's data sheets opens nothing else", () => {
  const secret = Buffer.from('test-secret');
  const now = Date.now();
  const pass = codes.issueDownloadToken(secret, now, 'MaxDmold');
  assert.deepEqual(codes.readDownloadToken(pass, secret, now), { product: 'MaxDmold' });
  assert.equal(codes.readDownloadToken(pass, secret, now + 31 * 60_000), null);
  assert.equal(codes.readDownloadToken(pass, Buffer.from('other'), now), null);
  // Not the dossier, and the dossier's pass is not for data sheets.
  assert.equal(codes.checkDownloadToken(pass, secret, now), false);
  assert.deepEqual(codes.readDownloadToken(codes.issueDownloadToken(secret, now), secret, now), { product: '' });
  // The product is signed with the pass: changing it breaks the signature.
  const [payload, sig] = pass.split('.');
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url').toString()), product: 'CholiWiz' })).toString('base64url');
  assert.equal(codes.readDownloadToken(`${forged}.${sig}`, secret, now), null);
});

test('both sheets travel in one zip that any unzip tool reads', () => {
  assert.equal(crc32(Buffer.from('hello')), 0x3610a686);
  const files = [
    { name: 'MaxDmold-Technical-Data-Sheet.pdf', data: Buffer.from('%PDF-1.7 first') },
    { name: 'MaxDmold-Safety-Data-Sheet.pdf', data: Buffer.from('%PDF-1.7 second, longer') },
  ];
  const archive = zip(files, new Date(2026, 11, 1, 10, 30, 0));
  // The end record, then each file where the directory says it is, stored as it was.
  const end = archive.length - 22;
  assert.equal(archive.readUInt32LE(end), 0x06054b50);
  assert.equal(archive.readUInt16LE(end + 10), 2);
  let at = archive.readUInt32LE(end + 16);
  for (const file of files) {
    assert.equal(archive.readUInt32LE(at), 0x02014b50);
    const nameLength = archive.readUInt16LE(at + 28);
    assert.equal(archive.subarray(at + 46, at + 46 + nameLength).toString(), file.name);
    assert.equal(archive.readUInt32LE(at + 16), crc32(file.data));
    const local = archive.readUInt32LE(at + 42);
    assert.equal(archive.readUInt32LE(local), 0x04034b50);
    const start = local + 30 + archive.readUInt16LE(local + 26);
    assert.deepEqual(archive.subarray(start, start + file.data.length), file.data);
    at += 46 + nameLength;
  }
});

test('off the live site a missing sheet comes as a one-page stand-in; the live site only hands out real files', async () => {
  assert.equal(sheets.standInsAllowed('chemlifeinnovations.com'), false);
  assert.equal(sheets.standInsAllowed('www.chemlifeinnovations.com'), false);
  assert.equal(sheets.standInsAllowed('staging.chemlifeinnovations.com'), true);
  assert.equal(sheets.standInsAllowed('localhost:3000'), true);

  // A folder with no sheets in it, as on a server where they haven't been uploaded.
  const before = process.env.DATASHEETS_DIR;
  process.env.DATASHEETS_DIR = path.join(root, 'tests', 'no-such-folder');
  try {
    assert.equal(await sheets.sheetsAvailable('MaxDmold'), false);
    assert.equal(await sheets.sheetsAvailable('MaxDmold', true), true);
    assert.equal(await sheets.sheetsAvailable('SynDmold', true), false);
    await assert.rejects(sheets.readSheet('MaxDmold', 'tds'));
    const pdf = (await sheets.readSheet('MaxDmold Spray', 'sds', true)).toString('latin1');
    assert.ok(pdf.startsWith('%PDF-1.4'));
    assert.ok(pdf.includes('PLACEHOLDER') && pdf.includes('MaxDmold Spray: Safety Data Sheet'));
    // A reader finds the page through the table at the end: it must be where the file says it is.
    const table = Number(pdf.match(/startxref\n(\d+)\n%%EOF/)[1]);
    assert.equal(pdf.slice(table, table + 4), 'xref');
    const first = Number(pdf.slice(table).split('\n')[3].slice(0, 10));
    assert.equal(pdf.slice(first, first + 7), '1 0 obj');
  } finally {
    if (before === undefined) delete process.env.DATASHEETS_DIR;
    else process.env.DATASHEETS_DIR = before;
  }
});
