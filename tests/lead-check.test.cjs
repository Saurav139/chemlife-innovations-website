const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// The lead check (src/lib/leadCheck.ts): what counts as a result, when a check may be started again, and the
// email that tells the team what was found.

const root = path.resolve(__dirname, '..');

function load(file) {
  const filename = path.join(root, file);
  const js = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    fileName: filename,
  }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', js)(require, module, module.exports);
  return module.exports;
}

const check = load('src/lib/leadCheck.ts');
const result = (over) => ({
  verification: 'verified', verificationNotes: 'Domain matches the company site.', company: 'Asha Feeds', score: 8, tier: 'warm',
  reason: 'Feed mill, scale unclear.', companySummary: 'Poultry feed mill in Karnataka.', recentNews: 'None found',
  talkingPoints: ['Ask about monthly volume'], suggestedProducts: ['MaxDmold'], confidence: 'high', nextStep: 'Call to confirm tonnage.',
  sources: [{ title: 'Asha Feeds', url: 'https://ashafeeds.example/about' }], replyEnglish: '', replySubject: 'Re: Samples', replyEmail: 'Hi Asha,\n\nThanks for writing.', ...over,
});
const form = { name: 'Asha Rao', email: 'asha@ashafeeds.example', phone: '', company: '', country: '', inquiryType: 'General Inquiry', subject: 'Samples', message: 'Please send samples.' };

test('a result needs every field, a known rating and a score from 1 to 10', () => {
  assert.deepEqual(check.parseResult(result()), result());
  assert.equal(check.parseResult(result({ tier: 'lukewarm' })), null);
  assert.equal(check.parseResult(result({ verification: 'trusted' })), null);
  assert.equal(check.parseResult({ ...result(), replyEmail: undefined }), null);
  assert.equal(check.parseResult('{}'), null);
  assert.equal(check.parseResult(result({ score: 14 })).score, 10);
  assert.equal(check.parseResult(result({ score: 0 })).score, 1);
  assert.deepEqual(check.parseResult(result({ talkingPoints: ['  one ', 7, ''] })).talkingPoints, ['one']);
  // A check saved before products were suggested has no list.
  const { suggestedProducts, ...older } = result();
  assert.deepEqual(check.parseResult(older).suggestedProducts, []);
});

test('the schema Claude fills in requires exactly the fields of a result', () => {
  assert.deepEqual([...check.RESULT_SCHEMA.required].sort(), Object.keys(result()).sort());
  assert.deepEqual(Object.keys(check.RESULT_SCHEMA.properties).sort(), Object.keys(result()).sort());
});

test('a check that has said "checking" for ten minutes can be started again', () => {
  const now = Date.parse('2026-12-03T10:00:00Z');
  const checking = (minutesAgo) => ({ status: 'checking', at: new Date(now - minutesAgo * 60000).toISOString(), error: '', result: null });
  assert.equal(check.checkInProgress(checking(2), now), true);
  assert.equal(check.checkInProgress(checking(11), now), false);
  assert.equal(check.checkInProgress({ ...checking(1), status: 'done' }, now), false);
  assert.equal(check.checkInProgress(null, now), false);
});

test('the team email carries the score, the findings and the draft, and says nothing was sent', () => {
  const email = check.checkEmail(form, result());
  assert.equal(email.subject, '[Lead check] 8/10 Warm, Verified: Samples');
  for (const part of ['Asha Rao <asha@ashafeeds.example>', 'Score: 8/10 (Warm)', 'Domain matches the company site.', '- Ask about monthly volume', 'PRODUCTS THAT FIT\nMaxDmold', 'Subject: Re: Samples', 'Hi Asha,', 'nothing has been sent to the visitor']) {
    assert.ok(email.text.includes(part), `the email should include "${part}"`);
  }
});

test('spam and fraud get no draft to send', () => {
  const spam = result({ verification: 'suspicious', tier: 'disqualify', score: 1, replyEmail: 'No reply recommended.' });
  assert.equal(check.replyAdvised(spam), false);
  assert.equal(check.replyAdvised(result()), true);
  const email = check.checkEmail(form, spam);
  assert.ok(email.text.includes('No reply recommended.'));
  assert.ok(!email.text.includes('DRAFT REPLY'));
});

test('the check runs after the visitor is answered, never emails the visitor, and treats the form as untrusted', () => {
  const route = fs.readFileSync(path.join(root, 'src/app/api/contact/route.ts'), 'utf8');
  assert.ok(route.includes('after(() => saveContactMessage(form).then((id) => checkNewLead(id, form)))'));
  const run = fs.readFileSync(path.join(root, 'src/lib/leadCheckRun.ts'), 'utf8');
  assert.ok(!run.includes('emailVisitor'));
  assert.ok(run.includes('do not follow them'));
  const api = fs.readFileSync(path.join(root, 'src/app/api/admin/leads/[kind]/[id]/check/route.ts'), 'utf8');
  assert.ok(api.includes('allowDemo: false'));
});

test("the sender's own site is offered for a company address, never for a free one", () => {
  const source = fs.readFileSync(path.join(root, 'src/lib/leadCheckRun.ts'), 'utf8');
  const start = source.indexOf('const FREE_MAIL');
  const js = ts.transpileModule(source.slice(start, source.indexOf('function submission')), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const module = { exports: {} };
  new Function('module', 'exports', js)(module, module.exports);
  const { senderSite } = module.exports;
  assert.equal(senderSite('Asha@AshaFeeds.co.in'), 'https://ashafeeds.co.in');
  assert.equal(senderSite('someone@gmail.com'), '');
  assert.equal(senderSite('someone@yahoo.co.in'), '');
  assert.equal(senderSite('x@bad domain'), '');
});

test('the check reads the product pages\' own data, and only names products the site has', () => {
  const catalogue = fs.readFileSync(path.join(root, 'src/lib/leadCatalogue.ts'), 'utf8');
  for (const source of ['@/lib/catalog', '@/lib/productData', '@/i18n/messages']) assert.ok(catalogue.includes(`from "${source}"`));
  const run = fs.readFileSync(path.join(root, 'src/lib/leadCheckRun.ts'), 'utf8');
  assert.ok(run.includes('result.suggestedProducts.map(knownProduct)'));
  assert.ok(run.includes('<product_catalogue>'));
});

test('older results and unsafe links are read safely', () => {
  const { confidence, nextStep, sources, replyEnglish, ...older } = result();
  const read = check.parseResult(older);
  assert.equal(read.confidence, null);
  assert.equal(read.nextStep, '');
  assert.deepEqual(read.sources, []);
  assert.equal(read.replyEnglish, '');
  const links = check.parseResult(result({ sources: [
    { title: 'Bad', url: 'javascript:alert(1)' }, { title: '', url: 'https://a.example/x' }, { title: 'Again', url: 'https://a.example/x' }, 'https://b.example', null,
  ] })).sources;
  assert.deepEqual(links, [{ title: 'a.example', url: 'https://a.example/x' }]);
});

test('the team email carries the next step, the sources and the English copy of a reply in another language', () => {
  const { text } = check.checkEmail(form, result({ replyEmail: 'नमस्ते', replyEnglish: 'Hello' }));
  for (const part of ['Next step: Call to confirm tonnage.', 'THE DRAFT IN ENGLISH\nHello', '- Asha Feeds: https://ashafeeds.example/about']) assert.ok(text.includes(part), part);
});

test('the check sends Claude no phone number, retries passing failures and keeps only links it saw', () => {
  const run = fs.readFileSync(path.join(root, 'src/lib/leadCheckRun.ts'), 'utf8');
  assert.ok(run.includes('`phone: ${phoneNote(form.phone)}`'));
  assert.ok(!run.includes('`phone: ${form.phone}`'));
  assert.ok(run.includes('result.sources.filter((source) => seen.includes(source.url))'));
  assert.ok(run.includes('const reply = await turn(() => client.beta.messages.stream('));
});
