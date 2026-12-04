const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// The leads dashboard (/admin/leads): its filters, its CSV export, and that the forms save without waiting on the
// database.

const root = path.resolve(__dirname, '..');

function load(file) {
  const filename = path.join(root, file);
  const js = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    fileName: filename,
  }).outputText;
  const module = { exports: {} };
  // "@/lib/x" is the site's own src/lib/x.ts, loaded the same way.
  const local = (name) => (name.startsWith('@/') ? load(`src/${name.slice(2)}.ts`) : require(name));
  new Function('require', 'module', 'exports', js)(local, module, module.exports);
  return module.exports;
}

const leads = load('src/lib/leads.ts');
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).toISOString();
const contact = (over) => ({
  id: 1, name: 'Asha Rao', email: 'asha@example.com', phone: '', company: '', country: '', inquiryType: 'General Inquiry', subject: 'Samples',
  message: 'Please send samples.', createdAt: at(2026, 11, 10), handledAt: null, note: '', ...over,
});

test('search matches every word, in any field, ignoring case and accents', () => {
  const list = [contact({ id: 1 }), contact({ id: 2, name: 'José Pérez', message: 'Bulk order for Café Farms' })];
  const ids = (search) => leads.filterLeads(list, { ...leads.NO_FILTERS, search }).map((l) => l.id);
  assert.deepEqual(ids('jose cafe'), [2]);
  assert.deepEqual(ids('SAMPLES'), [1, 2]);
  assert.deepEqual(ids('jose samples nowhere'), []);
});

test('date filters include both days, and type and status filter too', () => {
  const list = [
    contact({ id: 1, createdAt: at(2026, 11, 1, 0) }),
    contact({ id: 2, createdAt: at(2026, 11, 5, 23), inquiryType: 'Talk to a Nutritionist' }),
    contact({ id: 3, createdAt: at(2026, 11, 6, 0), handledAt: at(2026, 11, 7) }),
  ];
  const ids = (f) => leads.filterLeads(list, { ...leads.NO_FILTERS, ...f }).map((l) => l.id);
  assert.deepEqual(ids({ from: '2026-11-01', to: '2026-11-05' }), [1, 2]);
  assert.deepEqual(ids({ from: '2026-11-06' }), [3]);
  assert.deepEqual(ids({ type: 'Talk to a Nutritionist' }), [2]);
  assert.deepEqual(ids({ status: 'new' }), [1, 2]);
  assert.deepEqual(ids({ status: 'handled' }), [3]);
});

test('CSV quotes commas, quotes and line breaks, and defuses spreadsheet formulas', () => {
  const csv = leads.contactCsv([contact({ name: '=HYPERLINK("x")', subject: 'Price, please', message: 'Line 1\nSaid "hi"' })]);
  assert.ok(csv.startsWith('﻿Received,Name,Email'));
  const row = csv.split('\r\n')[1];
  assert.ok(row.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(row.includes('"Price, please"'));
  assert.ok(csv.includes('"Line 1\nSaid ""hi"""'));
  assert.ok(row.includes(',New,'));
});

test('the CSV carries the lead check, and a "no reply" draft stays out of it', () => {
  const result = {
    verification: 'verified', verificationNotes: '', company: 'Asha Feeds', score: 8, tier: 'warm', reason: 'Feed mill.',
    companySummary: '', recentNews: '', talkingPoints: [], suggestedProducts: ['MaxDmold', 'SynDmold'], confidence: null, nextStep: 'Call.', sources: [], replyEnglish: '', replySubject: 'Re: Samples', replyEmail: 'Hi Asha',
  };
  const checked = (over) => contact({ check: { status: 'done', at: at(2026, 11, 10), error: '', result: { ...result, ...over } } });
  const [header, good, spam, unchecked] = leads.contactCsv([checked(), checked({ verification: 'spam', replyEmail: 'No reply recommended.' }), contact({ check: null })]).split('\r\n');
  assert.ok(header.endsWith('Company (given),Country (given),Company (found),Sender check,Lead score,Lead rating,Why,Next step,Products that fit,Drafted reply'));
  assert.ok(good.endsWith(',,Asha Feeds,Verified,8,Warm,Feed mill.,Call.,"MaxDmold, SynDmold",Hi Asha'));
  assert.ok(spam.endsWith('Asha Feeds,Spam,8,Warm,Feed mill.,Call.,"MaxDmold, SynDmold",'));
  assert.ok(unchecked.endsWith(',,,,,,,,,,'));
});

test('messages filter by lead rating and sort best first', () => {
  const rated = (id, tier, score) => contact({ id, check: { status: 'done', at: at(2026, 11, 10), error: '', result: { tier, score } } });
  const list = [rated(1, 'cold', 4), rated(2, 'hot', 9), contact({ id: 3, check: null }), rated(4, 'hot', 10), contact({ id: 5, check: { status: 'failed', at: at(2026, 11, 10), error: 'x', result: null } })];
  const ids = (rating) => leads.filterLeads(list, { ...leads.NO_FILTERS, rating }).map((l) => l.id);
  assert.deepEqual(ids('hot'), [2, 4]);
  assert.deepEqual(ids('unchecked'), [3, 5]);
  assert.deepEqual(leads.byScore(list).map((l) => l.id), [4, 2, 1, 3, 5]);
});

test('the dashboard accepts only a true/false tick and a short note', () => {
  assert.deepEqual(leads.parseLeadChanges({ handled: true, note: '  called  ' }), { handled: true, note: 'called' });
  assert.equal(typeof leads.parseLeadChanges({ handled: 'yes' }), 'string');
  assert.equal(typeof leads.parseLeadChanges({ note: 'x'.repeat(leads.NOTE_LIMIT + 1) }), 'string');
  assert.equal(typeof leads.parseLeadChanges({}), 'string');
});

test('both forms save after answering the visitor, so the database never blocks the email', () => {
  for (const [file, save] of [['src/app/api/contact/route.ts', 'saveContactMessage'], ['src/app/api/dossier/route.ts', 'saveDossierDownload']]) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    const sent = source.indexOf('if (!sent) return fail("send_failed"');
    const saved = source.indexOf(`after(() => ${save}(`);
    assert.ok(sent > 0 && saved > sent, `${file} should save inside after(), once the email has gone`);
  }
});

test('the dashboard never opens in demo mode', () => {
  const page = fs.readFileSync(path.join(root, 'src/app/admin/leads/page.tsx'), 'utf8');
  const api = fs.readFileSync(path.join(root, 'src/app/api/admin/leads/[kind]/[id]/route.ts'), 'utf8');
  assert.ok(!page.includes('demoMode'));
  assert.ok(api.includes('allowDemo: false'));
});
