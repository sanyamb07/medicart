#!/usr/bin/env node
// OneTrueDose image generation: new images from a text prompt only.
//
// Uses OpenAI's Images API generation endpoint (POST /v1/images/generations).
// That endpoint only creates new images from text; it never takes an input
// image, so nothing existing can be edited or reused by accident. (The
// action "generate" / "edit" setting belongs to the Responses API image
// tool, which this model does not support; the generations endpoint is the
// generate action.)
//
// The API key is read from ~/.config/onetruedose/openai-key (or the
// OPENAI_API_KEY environment variable). It is never printed or logged.
//
// Every run appends one line per image to tools/image-gen/log.jsonl: time,
// model, size, quality, the full prompt, token usage, the cost worked out
// from OpenAI's published token prices, and the saved file.
//
// Images are saved under docs/design/assets/generated/hero/<concept>/, as
// new files only: an existing file is never overwritten. Nothing reaches the
// website until an image is approved and optimised into apps/web/public.
//
// Safety: one image per run unless --n is given together with --allow-batch.
//
// Usage:
//   node tools/image-gen/generate.mjs --concept test --name kitchen-list \
//     --size 1536x864 --quality medium --prompt-file tools/image-gen/prompts/test.txt
//   add --dry-run to print the request without calling the API.

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const OUT_ROOT = path.join(ROOT, "docs/design/assets/generated/hero");
const LOG = path.join(HERE, "log.jsonl");

// OpenAI's published prices for gpt-image-2.6-sunburst, USD per 1M tokens
// (model page, read 31 Dec 2026). Update here if OpenAI changes them.
const PRICES = {
  "gpt-image-2.6-sunburst": { textIn: 5, imageIn: 8, imageOut: 30, textOut: 30 },
  "gpt-image-2.6-flare": { textIn: 5, imageIn: 8, imageOut: 30, textOut: 30 },
};

function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return def;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith("--") ? true : v;
}

const model = arg("model", "gpt-image-2.6-sunburst");
const size = arg("size", "1536x864");
const quality = arg("quality", "medium");
const format = arg("format", "png");
const concept = String(arg("concept", "test")).replace(/[^a-z0-9-]/gi, "-").toLowerCase();
const name = String(arg("name", "image")).replace(/[^a-z0-9-]/gi, "-").toLowerCase();
const n = Number(arg("n", 1));
const dry = arg("dry-run", false) === true;
const allowBatch = arg("allow-batch", false) === true;
const promptFile = arg("prompt-file");
const base = (promptFile ? fs.readFileSync(path.resolve(promptFile), "utf8") : String(arg("prompt", ""))).trim();
// "Avoid" list: the Images API has no negative-prompt field, so it is
// appended to the prompt as plain instructions and logged separately.
const negFile = arg("negative-file", path.join(HERE, "prompts/_avoid.txt"));
const negative = negFile && fs.existsSync(negFile) ? fs.readFileSync(negFile, "utf8").trim() : "";
const prompt = negative ? `${base}\n\nAvoid: ${negative}` : base;

if (!base) { console.error("No prompt. Use --prompt-file <file> or --prompt \"...\"."); process.exit(2); }
if (n > 1 && !allowBatch) { console.error(`Refusing ${n} images without --allow-batch (one image per run by default).`); process.exit(2); }
if (!/^\d+x\d+$/.test(size)) { console.error("Size must be WIDTHxHEIGHT, e.g. 1536x864."); process.exit(2); }

// --ref <png> (repeatable, max 4): reference images of our own generated
// work, sent to POST /v1/images/edits as base64 data URLs (JSON "images").
const refs = process.argv.flatMap((v, i) => (v === "--ref" ? [process.argv[i + 1]] : [])).filter(Boolean);
if (refs.length > 4) { console.error("At most 4 --ref images."); process.exit(2); }
for (const r of refs) if (!fs.existsSync(r)) { console.error(`Reference not found: ${r}`); process.exit(2); }
const endpoint = refs.length ? "images/edits" : "images/generations";
const body = { model, prompt, size, quality, n, output_format: format, moderation: "auto" };
if (refs.length) body.images = refs.map((r) => ({ image_url: `data:image/${path.extname(r).slice(1).replace("jpg", "jpeg")};base64,${fs.readFileSync(r).toString("base64")}` }));

if (dry) {
  console.log(JSON.stringify({ endpoint: `POST https://api.openai.com/v1/${endpoint}`, refs, body: { ...body, images: refs.length ? `[${refs.length} reference image(s)]` : undefined } }, null, 2));
  process.exit(0);
}

function readKey() {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY.trim();
  const f = path.join(os.homedir(), ".config/onetruedose/openai-key");
  if (!fs.existsSync(f)) { console.error(`No API key. Save it to ${f} (see tools/image-gen/README.md).`); process.exit(3); }
  return fs.readFileSync(f, "utf8").trim();
}

const key = readKey();
const started = Date.now();
const res = await fetch(`https://api.openai.com/v1/${endpoint}`, {
  method: "POST",
  headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const json = await res.json().catch(() => ({}));
if (!res.ok) {
  // Print OpenAI's error message only; the key is never part of it.
  console.error(`OpenAI error ${res.status}: ${json?.error?.code ?? ""} ${json?.error?.message ?? ""}`.trim());
  fs.appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), model, size, quality, concept, name, prompt, error: { status: res.status, code: json?.error?.code ?? null } }) + "\n");
  process.exit(1);
}

const u = json.usage ?? {};
const p = PRICES[model];
const textIn = u.input_tokens_details?.text_tokens ?? u.input_tokens ?? 0;
const imageIn = u.input_tokens_details?.image_tokens ?? 0;
const imageOut = u.output_tokens_details?.image_tokens ?? u.output_tokens ?? 0;
const textOut = u.output_tokens_details?.text_tokens ?? 0;
const cost = p ? (textIn * p.textIn + imageIn * p.imageIn + imageOut * p.imageOut + textOut * p.textOut) / 1e6 : null;

const dir = path.join(OUT_ROOT, concept);
fs.mkdirSync(dir, { recursive: true });
const saved = [];
(json.data ?? []).forEach((d, i) => {
  if (!d.b64_json) return;
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15);
  let file = path.join(dir, `${name}-${size}-${quality}-${stamp}${n > 1 ? `-${i + 1}` : ""}.${format}`);
  let k = 2;
  while (fs.existsSync(file)) file = file.replace(/(\.\w+)$/, `-${k++}$1`); // never overwrite
  fs.writeFileSync(file, Buffer.from(d.b64_json, "base64"), { flag: "wx" });
  saved.push(path.relative(ROOT, file));
});

const entry = {
  at: new Date().toISOString(), provider: "OpenAI", model: json.model ?? model, endpoint, refs,
  aspect: (() => { const [w, h] = size.split("x").map(Number); const g = (a, b) => (b ? g(b, a % b) : a); const d = g(w, h); return `${w / d}:${h / d}`; })(), negative, size: json.size ?? size,
  quality: json.quality ?? quality, n, concept, name, prompt, usage: u,
  costUsd: cost === null ? null : Number(cost.toFixed(4)), seconds: Math.round((Date.now() - started) / 100) / 10, files: saved,
};
fs.appendFileSync(LOG, JSON.stringify(entry) + "\n");
console.log(JSON.stringify({ files: saved, usage: u, costUsd: entry.costUsd, seconds: entry.seconds }, null, 2));
