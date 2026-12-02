// Account sync for The Wellbeing Network.
// Stores each person's check-in history under a random access code in Netlify Blobs.
// No names, emails or IPs are stored: only quiz answers (small integers) and timestamps.
import { getStore } from "@netlify/blobs";

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0/O, 1/I to avoid confusion
const CODE_RE = /^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/;
const MAX_BYTES = 60000;
const MAX_ENTRIES = 120;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const s = Array.from(bytes, (b) => ALPHABET[b & 31]).join("");
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

// Accept only the shape the page sends: [{ t: ISO date, a: { questionId: optionIndex } }]
export function cleanHistory(history) {
  if (!Array.isArray(history)) return null;
  const out = [];
  for (const entry of history.slice(-MAX_ENTRIES)) {
    if (!entry || typeof entry !== "object") return null;
    if (typeof entry.t !== "string" || Number.isNaN(Date.parse(entry.t))) return null;
    if (!entry.a || typeof entry.a !== "object" || Array.isArray(entry.a)) return null;
    const a = {};
    for (const [k, v] of Object.entries(entry.a)) {
      if (!/^[A-Za-z]{1,24}$/.test(k) || !Number.isInteger(v) || v < 0 || v > 9) return null;
      a[k] = v;
    }
    out.push({ t: new Date(entry.t).toISOString(), a });
  }
  return out;
}

async function readBody(req) {
  const text = await req.text();
  if (text.length > MAX_BYTES) return { error: json({ error: "Too much data" }, 413) };
  try {
    return { body: JSON.parse(text) };
  } catch {
    return { error: json({ error: "Bad request" }, 400) };
  }
}

export async function handle(req, store) {
  const url = new URL(req.url);
  const code = (url.searchParams.get("code") || "").trim().toUpperCase();
  const needCode = () => (CODE_RE.test(code) ? null : json({ error: "That code doesn't look right" }, 400));

  if (req.method === "POST") {
    const { body, error } = await readBody(req);
    if (error) return error;
    const history = cleanHistory(body && body.history);
    if (!history) return json({ error: "Bad data" }, 400);
    for (let i = 0; i < 5; i++) {
      const c = newCode();
      if (await store.get(c)) continue;
      const updated = new Date().toISOString();
      await store.setJSON(c, { history, updated, created: updated });
      return json({ code: c, history, updated }, 201);
    }
    return json({ error: "Please try again" }, 500);
  }

  if (req.method === "GET") {
    const bad = needCode();
    if (bad) return bad;
    const data = await store.get(code, { type: "json" });
    if (!data) return json({ error: "No account found for that code" }, 404);
    return json({ code, history: data.history || [], updated: data.updated });
  }

  if (req.method === "PUT") {
    const bad = needCode();
    if (bad) return bad;
    const existing = await store.get(code, { type: "json" });
    if (!existing) return json({ error: "No account found for that code" }, 404);
    const { body, error } = await readBody(req);
    if (error) return error;
    const history = cleanHistory(body && body.history);
    if (!history) return json({ error: "Bad data" }, 400);
    const updated = new Date().toISOString();
    await store.setJSON(code, { ...existing, history, updated });
    return json({ code, history, updated });
  }

  if (req.method === "DELETE") {
    const bad = needCode();
    if (bad) return bad;
    await store.delete(code);
    return json({ ok: true });
  }

  return json({ error: "Method not allowed" }, 405);
}

export default async (req) => {
  try {
    const store = getStore({ name: "wellbeing-accounts", consistency: "strong" });
    return await handle(req, store);
  } catch (err) {
    console.error(err);
    return json({ error: "Something went wrong" }, 500);
  }
};

export const config = { path: "/api/account" };
