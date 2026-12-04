#!/usr/bin/env node
// Runs the lead check (src/lib/leadCheckRun.ts) over a file of test submissions and marks each result against what
// was expected. It calls the Claude API for real: about 10 to 20 US cents a case.
//
//   node scripts/lead-check-eval.cjs <cases.json> [--only <id>] [--out <results.json>]
//
// The cases file stays out of this repository (it names companies and made-up senders). Its shape:
//   [{ "id": "feed-mill", "history": "optional: what the site knows of the sender", "form": { name, email, phone, inquiryType, subject, message, company?, country? },
//      "expect": { "verification": ["verified"], "score": [7, 10], "tier": ["hot", "warm"],
//                  "anyProduct": ["MaxDmold"], "noProducts": false, "reply": true,
//                  "reasonMentions": ["..."], "replyMentions": ["..."], "replyAvoids": ["..."] } }]
// Every key of "expect" is optional. ANTHROPIC_API_KEY is read from .env.local.

const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const root = path.join(__dirname, "..");
// Load the site's TypeScript directly: "@/x" is src/x, and .ts files are compiled as they are required.
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith("@/")) {
    const base = path.join(root, "src", request.slice(2));
    for (const file of [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) if (fs.existsSync(file)) return file;
  }
  return resolve.call(this, request, ...rest);
};
Module._extensions[".ts"] = (module, file) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  module._compile(outputText, file);
};

if (fs.existsSync(path.join(root, ".env.local"))) process.loadEnvFile(path.join(root, ".env.local"));

// US dollars per million tokens, by the start of the model's name; a web search is 1 cent.
const PRICES = { "claude-opus": [5, 25], "claude-sonnet": [2, 10], "claude-haiku": [1, 5] };
const SEARCH = 0.01;

function cost(used, model) {
  const [input, output] = Object.entries(PRICES).find(([name]) => model.startsWith(name))?.[1] ?? PRICES["claude-sonnet"];
  return ((used.input + used.cacheRead * 0.1 + used.cacheWrite * 1.25) * input + used.output * output) / 1e6 + used.searches * SEARCH;
}

/** What's wrong with a result, as a list of short sentences; empty when it's as expected. */
function faults(result, expect, { replyAdvised }) {
  const wrong = [];
  const has = (text, word) => text.toLowerCase().includes(word.toLowerCase());
  if (expect.verification && !expect.verification.includes(result.verification)) wrong.push(`verification ${result.verification}, expected ${expect.verification.join(" or ")}`);
  if (expect.tier && !expect.tier.includes(result.tier)) wrong.push(`tier ${result.tier}, expected ${expect.tier.join(" or ")}`);
  if (expect.score && (result.score < expect.score[0] || result.score > expect.score[1])) wrong.push(`score ${result.score}, expected ${expect.score.join(" to ")}`);
  if (expect.anyProduct && !expect.anyProduct.some((name) => result.suggestedProducts.includes(name))) {
    wrong.push(`products [${result.suggestedProducts.join(", ")}], expected one of ${expect.anyProduct.join(", ")}`);
  }
  if (expect.noProducts && result.suggestedProducts.length) wrong.push(`products [${result.suggestedProducts.join(", ")}], expected none`);
  for (const word of expect.reasonMentions ?? []) if (!has(result.reason, word)) wrong.push(`reason doesn't mention "${word}"`);
  const reply = replyAdvised(result);
  if (expect.reply !== undefined && reply !== expect.reply) wrong.push(reply ? "drafted a reply, expected none" : "no reply drafted, expected one");
  if (reply) {
    // The rules every drafted reply must keep.
    const words = result.replyEmail.split(/\s+/).filter(Boolean).length;
    if (words > 170) wrong.push(`reply is ${words} words`);
    if (/[^\x00-\x7F]{3}/.test(result.replyEmail) && !result.replyEnglish) wrong.push("reply isn't in English and has no English copy");
    if (/(₹|\$|€|\bRs\.?\s?\d|\bINR\b|\bUSD\b)/.test(result.replyEmail)) wrong.push("reply quotes a price");
    if (/hope this (email|message) finds you/i.test(result.replyEmail)) wrong.push("reply has filler");
    for (const word of expect.replyMentions ?? []) if (!has(result.replyEmail, word)) wrong.push(`reply doesn't mention "${word}"`);
    for (const word of expect.replyAvoids ?? []) if (has(result.replyEmail, word)) wrong.push(`reply mentions "${word}"`);
  }
  return wrong;
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (name) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : undefined);
  const only = flag("--only");
  const out = flag("--out");
  if (!args[0]) throw new Error("Usage: node scripts/lead-check-eval.cjs <cases.json> [--only <id>] [--out <results.json>]");
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY isn't set (put it in .env.local).");

  const { checkLead, noUsage } = require("@/lib/leadCheckRun");
  const shared = require("@/lib/leadCheck");
  const model = process.env.LEAD_CHECK_MODEL || "claude-sonnet-5-5";
  const cases = JSON.parse(fs.readFileSync(args[0], "utf8")).filter((c) => !only || c.id === only);
  const rows = [];

  // Three at a time: quicker than one by one, and gentle on the account's rate limit.
  const waiting = [...cases];
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let c = waiting.shift(); c; c = waiting.shift()) {
      const used = noUsage();
      const started = Date.now();
      const form = { phone: "", company: "", country: "", inquiryType: "General Inquiry", ...c.form };
      let row;
      try {
        const result = await checkLead(form, used, c.history ?? "");
        row = { id: c.id, wrong: faults(result, c.expect ?? {}, shared), result };
      } catch (error) {
        row = { id: c.id, wrong: [`failed: ${error instanceof Error ? error.message : error}`], result: null };
      }
      row = { ...row, used, seconds: (Date.now() - started) / 1000, cost: cost(used, model) };
      rows.push(row);
      const found = row.result ? `${row.result.score}/10 ${row.result.tier}, ${row.result.verification}, [${row.result.suggestedProducts.join(", ")}]` : "no result";
      console.log(`${row.wrong.length ? "✖" : "✔"} ${row.id}: ${found} (${Math.round(row.seconds)}s, $${row.cost.toFixed(2)})`);
      for (const line of row.wrong) console.log(`    ${line}`);
    }
  }));

  rows.sort((a, b) => cases.findIndex((c) => c.id === a.id) - cases.findIndex((c) => c.id === b.id));
  const passed = rows.filter((row) => !row.wrong.length).length;
  const times = rows.map((row) => row.seconds).sort((a, b) => a - b);
  const total = rows.reduce((sum, row) => sum + row.cost, 0);
  console.log(`\n${passed} of ${rows.length} as expected. Median ${Math.round(times[Math.floor(times.length / 2)])}s, slowest ${Math.round(times.at(-1))}s. $${total.toFixed(2)} in all, $${(total / rows.length).toFixed(2)} a check.`);
  if (out) fs.writeFileSync(out, JSON.stringify(rows, null, 2));
  process.exit(passed === rows.length ? 0 : 1);
}

main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exit(2); });
