import * as ort from "onnxruntime-web/wasm";
import wasm from "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
import mjs from "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url";
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = {
  mjs: new URL(mjs, location.href).href,
  wasm: new URL(wasm, location.href).href,
};
const topics = {
  overdue: [
    "Who is behind on rent?",
    "Which rent payments are overdue or unpaid?",
    "Show late tenants and outstanding balances",
  ],
  collected: [
    "How much rent did I collect this month?",
    "Rent received and rental income",
    "What have I been paid?",
  ],
  next: ["When is the next payment due?", "What do I owe in rent?"],
  costs: ["Show my expenses and costs", "How much did I spend?"],
  profit: ["What is my net cash flow?", "Show profit after expenses"],
  leases: [
    "Which leases are ending soon?",
    "Upcoming lease renewals and expiration dates",
    "When does my agreement end?",
  ],
  occupancy: [
    "What is my occupancy rate?",
    "Which units are vacant or available?",
  ],
  repairs: [
    "What needs fixing?",
    "Show open maintenance requests",
    "Any urgent repairs?",
  ],
  forecast: [
    "Project income for the next year",
    "Forecast future cash flow and rental revenue",
    "How much will I make next month?",
  ],
  apps: ["Are there pending applications?", "Who applied to rent a home?"],
  docs: ["What files have I uploaded?", "Summarize my documents and receipts"],
  renters: ["Who lives at the property?", "List my current tenants"],
  summary: ["How is my portfolio doing?", "Give me a summary of my properties"],
};
let loaded;
async function initialize() {
  const [session, text] = await Promise.all([
    ort.InferenceSession.create("/semantic/model_quantized.onnx", {
      executionProviders: ["wasm"],
    }),
    fetch("/semantic/vocab.txt").then((x) => x.text()),
  ]);
  const vocab = new Map(text.split(/\r?\n/).map((w, i) => [w, i]));
  function pieces(word) {
    if (word.length > 100) return [100];
    const ids = [];
    for (let start = 0; start < word.length;) {
      let end = word.length;
      while (
        end > start &&
        !vocab.has((start ? "##" : "") + word.slice(start, end))
      )
        end--;
      if (end === start) return [100];
      ids.push(vocab.get((start ? "##" : "") + word.slice(start, end)));
      start = end;
    }
    return ids;
  }
  async function encode(sentence) {
    const words =
      sentence
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .match(/[\p{L}\p{N}]+|[^\s]/gu) || [];
    const ids = [101, ...words.slice(0, 100).flatMap(pieces).slice(0, 100), 102];
    const tensor = (a) =>
      new ort.Tensor("int64", BigInt64Array.from(a, BigInt), [1, ids.length]);
    const result = await session.run({
      input_ids: tensor(ids),
      attention_mask: tensor(ids.map(() => 1)),
      token_type_ids: tensor(ids.map(() => 0)),
    });
    const { data, dims } = result.last_hidden_state;
    const vec = new Float32Array(dims[2]);
    data.forEach((v, i) => (vec[i % vec.length] += v));
    const norm = Math.hypot(...vec);
    return vec.map((x) => x / norm);
  }
  const anchors = [];
  for (const [key, examples] of Object.entries(topics))
    for (const sentence of examples)
      anchors.push([key, await encode(sentence)]);
  return async (question, passages) => {
    const query = await encode(question);
    const examples = passages ? [] : anchors;
    if (passages)
      for (const passage of passages)
        examples.push([passage, await encode(passage)]);
    return examples
      .map(([key, v]) => ({
        key,
        score: v.reduce((n, x, i) => n + x * query[i], 0),
      }))
      .sort((a, b) => b.score - a.score)[0];
  };
}
export async function classify(question) {
  loaded ??= initialize();
  return (await loaded)(question);
}

// Shortlist overlapping passages before embedding, so a long lease never requires
// a full transformer pass over every paragraph on the browser's main thread.
export async function retrieve(question, text) {
  const chunks = [];
  for (const line of text.split(/\n+/)) {
    const words = line.trim().split(/\s+/);
    if (!line.trim()) continue;
    for (let i = 0; i < words.length; i += 40)
      chunks.push(words.slice(i, i + 55).join(" "));
  }
  const terms = new Set(question.toLowerCase().match(/[a-z0-9]{3,}/g) || []);
  const score = (s) =>
    [...terms].filter((t) => s.toLowerCase().includes(t)).length;
  const passages = chunks
    .map((key, index) => ({ key, index, score: score(key) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 32)
    .map((x) => x.key);
  if (!passages.length) return null;
  loaded ??= initialize();
  const match = await (await loaded)(question, passages);
  return match.score >= 0.29 ? match.key : null;
}
