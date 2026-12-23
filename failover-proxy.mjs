#!/usr/bin/env node
/**
 * failover-proxy.mjs — Proxy OpenAI-compatible lokal dengan failover otomatis:
 *   1. Google Gemini Free Tier (GEMINI_API_KEY)
 *   2. Groq (GROQ_API_KEY)
 *   3. OpenRouter :free (OPENROUTER_API_KEY)
 *   4. Ollama lokal (http://localhost:11434/v1)
 *
 * Tidak ada API key yang ditulis di file ini; semua dibaca dari environment.
 * Jalankan: node failover-proxy.mjs
 */
import http from "node:http";

const PORT = Number(process.env.FAILOVER_PORT || 8787);
const HOST = process.env.FAILOVER_HOST || "127.0.0.1";
const TIMEOUT_MS = Number(process.env.FAILOVER_TIMEOUT_MS || 60000);
const MAX_BODY_BYTES = Number(process.env.FAILOVER_MAX_BODY || 10 * 1024 * 1024);
const OLLAMA_BASE = (process.env.OLLAMA_BASE_URL || "http://localhost:11434/v1").replace(/\/+$/, "");
const OLLAMA_TAGS_URL = process.env.OLLAMA_TAGS_URL || "http://localhost:11434/api/tags";
const OLLAMA_DEFAULT = process.env.OLLAMA_MODEL || "qwen2.5-coder:7b";

const PROVIDERS = [
  {
    id: "gemini",
    label: "Google Gemini Free Tier",
    envKey: "GEMINI_API_KEY",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
  },
  {
    id: "groq",
    label: "Groq",
    envKey: "GROQ_API_KEY",
    baseURL: "https://api.groq.com/openai/v1",
    model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
  },
  {
    id: "openrouter",
    label: "OpenRouter (:free)",
    envKey: "OPENROUTER_API_KEY",
    baseURL: "https://openrouter.ai/api/v1",
    model: process.env.OPENROUTER_MODEL || "meta-llama/llama-3.1-8b-instruct:free",
    extraHeaders: {
      "HTTP-Referer": process.env.OPENROUTER_SITE_URL || "http://localhost:8787",
      "X-Title": process.env.OPENROUTER_TITLE || "ZhKas Free Failover",
    },
  },
  {
    id: "ollama",
    label: "Ollama Lokal",
    envKey: null,
    baseURL: OLLAMA_BASE,
    model: OLLAMA_DEFAULT,
  },
];

let ollamaCache = { at: 0, models: [] };

async function listOllamaModels() {
  if (Date.now() - ollamaCache.at < 15000) return ollamaCache.models;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(OLLAMA_TAGS_URL, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const models = Array.isArray(data?.models) ? data.models.map((m) => m?.name).filter(Boolean) : [];
    ollamaCache = { at: Date.now(), models };
    return models;
  } catch {
    ollamaCache = { at: Date.now(), models: [] };
    return [];
  }
}

async function providerState(provider) {
  const key = provider.envKey ? String(process.env[provider.envKey] || "").trim() : "";
  const configured = provider.envKey ? Boolean(key) : true;
  let model = provider.model;
  let ollamaModels = null;
  if (provider.id === "ollama") {
    ollamaModels = await listOllamaModels();
    if (!process.env.OLLAMA_MODEL && ollamaModels.length > 0) model = ollamaModels[0];
  }
  return { key, configured, model, ollamaModels };
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Body terlalu besar"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function isAutoModel(model) {
  return !model || /^(?:auto(?:-free)?|failover\/.*)$/i.test(String(model).trim());
}

function buildPayload(body, provider, model) {
  const payload = { ...body };
  if (isAutoModel(body?.model)) payload.model = model;
  return payload;
}

async function callProvider(provider, key, model, body, res, signal) {
  const url = `${provider.baseURL.replace(/\/+$/, "")}/chat/completions`;
  const headers = {
    "Content-Type": "application/json",
    Accept: body.stream ? "text/event-stream" : "application/json",
  };
  if (key) headers.Authorization = `Bearer ${key}`;
  if (provider.extraHeaders) Object.assign(headers, provider.extraHeaders);

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let upstream;
  try {
    upstream = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(buildPayload(body, provider, model)),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    signal.removeEventListener("abort", onAbort);
    const reason = err?.name === "AbortError" ? `timeout ${TIMEOUT_MS}ms` : err?.message || String(err);
    throw new Error(reason);
  }

  if (!upstream.ok) {
    let detail = "";
    try {
      const text = await upstream.text();
      detail = text.slice(0, 500).replace(/\s+/g, " ").trim();
    } catch {}
    clearTimeout(timer);
    signal.removeEventListener("abort", onAbort);
    throw Object.assign(new Error(`HTTP ${upstream.status}${detail ? `: ${detail}` : ""}`), {
      status: upstream.status,
    });
  }

  if (body.stream && upstream.body) {
    clearTimeout(timer);
    res.writeHead(200, {
      "Content-Type": upstream.headers.get("content-type") || "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Failover-Provider": provider.id,
      "Access-Control-Allow-Origin": "*",
    });
    try {
      for await (const chunk of upstream.body) {
        if (res.writableEnded) break;
        res.write(Buffer.from(chunk));
      }
      res.end();
    } catch (err) {
      if (!res.writableEnded) res.end();
      throw err;
    } finally {
      signal.removeEventListener("abort", onAbort);
    }
    return true;
  }

  const text = await upstream.text();
  clearTimeout(timer);
  signal.removeEventListener("abort", onAbort);
  res.writeHead(200, {
    "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(text),
    "X-Failover-Provider": provider.id,
    "Access-Control-Allow-Origin": "*",
  });
  res.end(text);
  return true;
}

async function handleChat(req, res) {
  let body;
  try {
    const raw = await readBody(req);
    body = raw ? JSON.parse(raw) : null;
  } catch (err) {
    return sendJson(res, err?.status || 400, {
      error: { message: err?.message || "Body JSON tidak valid", type: "invalid_request_error" },
    });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return sendJson(res, 400, {
      error: { message: "Body harus berupa objek JSON", type: "invalid_request_error" },
    });
  }

  const abort = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) abort.abort();
  });

  const attempts = [];
  for (const provider of PROVIDERS) {
    const state = await providerState(provider);
    if (!state.configured) {
      attempts.push({ provider: provider.id, status: "skipped", reason: `${provider.envKey} tidak diset` });
      continue;
    }
    if (provider.id === "ollama" && state.ollamaModels && state.ollamaModels.length === 0) {
      attempts.push({ provider: provider.id, status: "skipped", reason: "Ollama tidak berjalan / tidak ada model" });
      continue;
    }
    try {
      await callProvider(provider, state.key, state.model, body, res, abort.signal);
      return;
    } catch (err) {
      if (abort.signal.aborted || res.writableEnded) return;
      attempts.push({
        provider: provider.id,
        status: err?.status || "error",
        reason: String(err?.message || err).slice(0, 300),
      });
    }
  }

  sendJson(res, 503, {
    error: {
      message: "Semua provider gratis gagal. Periksa environment variable / koneksi / Ollama.",
      type: "failover_exhausted",
      attempts,
    },
  });
}

async function handleModels(res) {
  const entries = [];
  for (const provider of PROVIDERS) {
    const state = await providerState(provider);
    entries.push({
      id: provider.id,
      label: provider.label,
      configured: state.configured,
      envKey: provider.envKey || null,
      model: state.model,
      ...(provider.id === "ollama" ? { installedModels: state.ollamaModels || [] } : {}),
    });
  }
  sendJson(res, 200, {
    object: "list",
    data: [{ id: "auto-free", object: "model", owned_by: "failover-proxy" }],
    failover: entries,
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    });
    return res.end();
  }
  if (req.method === "GET" && (path === "/" || path === "/health")) {
    const providers = [];
    for (const p of PROVIDERS) {
      const state = await providerState(p);
      providers.push({
        id: p.id,
        label: p.label,
        configured: state.configured,
        model: state.model,
        ...(p.id === "ollama" ? { running: Boolean(state.ollamaModels?.length), installedModels: state.ollamaModels || [] } : {}),
      });
    }
    return sendJson(res, 200, { ok: true, service: "zhkas-failover-proxy", port: PORT, providers });
  }
  if (req.method === "GET" && path === "/v1/models") return handleModels(res);
  if (req.method === "POST" && (path === "/v1/chat/completions" || path === "/chat/completions")) {
    return handleChat(req, res);
  }
  sendJson(res, 404, { error: { message: `Endpoint tidak dikenal: ${req.method} ${path}`, type: "not_found" } });
});

server.listen(PORT, HOST, () => {
  console.log(`[failover-proxy] listening http://${HOST}:${PORT}/v1 (urutan: Gemini -> Groq -> OpenRouter :free -> Ollama)`);
});
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => server.close(() => process.exit(0)));
}
