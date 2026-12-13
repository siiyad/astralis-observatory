/**
 * ASTRALIS — /api/live-space
 * ---------------------------------------------------------------------------
 * Vercel Serverless Function (Node 20+, ES module).
 *
 *  GET  ?mode=telemetry  → real-time ISS orbit, NOAA SWPC space weather and
 *                          Spaceflight News headlines, cached for 60 s.
 *  POST { query, targetName, telemetry }
 *                        → Gemini 2.5 Flash with Google Search grounding.
 *                          Falls back to NVIDIA NIM when Gemini is missing or
 *                          unhealthy. Keys never leave this process.
 *
 * Every upstream request has a hard 5 s abort budget and a graceful failure
 * path, so a dead feed can never take the observatory offline.
 *
 * The AI prompt is always grounded in the server's real UTC instant and the
 * true subsolar point, computed from the same JPL ephemeris the client uses.
 */
import { solarEphemeris, moonPhase, worldContextString } from '../cosmos/ephemeris.js';

const TELEMETRY_TTL_MS = 60_000;
const AI_TTL_MS = 45_000;
const UPSTREAM_TIMEOUT_MS = 5_000;

const ISS_URL = 'https://api.wheretheiss.at/v1/satellites/25544';
const KP_URL = 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json';
// NOAA retired the /products/solar-wind/ directory. The summary feed is the
// current 1-minute DSCOVR/ACE solar-wind speed product.
const SOLAR_WIND_URL = 'https://services.swpc.noaa.gov/products/summary/solar-wind-speed.json';
const NEWS_URL = 'https://api.spaceflightnewsapi.net/v4/articles/?limit=6';
// Public mirror of Open Notify's astros feed (the original only serves HTTP).
const PEOPLE_URL = 'https://corquaid.github.io/international-space-station-APIs/JSON/people-in-space.json';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
const NVIDIA_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';

const telemetryCache = { payload: null, storedAt: 0 };
const aiCache = new Map();

/* ------------------------------------------------------------------ *
 *  Utilities
 * ------------------------------------------------------------------ */
function clampNumber(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

async function fetchJson(url, { timeout = UPSTREAM_TIMEOUT_MS, headers = {} } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ASTRALIS-Observatory/2.0 (+https://astralis.space)',
        ...headers
      }
    });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function postJson(url, body, { timeout = 20_000, headers = {} } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'ASTRALIS-Observatory/2.0',
        ...headers
      },
      body: JSON.stringify(body)
    });
    const raw = await response.text();
    let parsed = null;
    try { parsed = raw ? JSON.parse(raw) : null; } catch { parsed = null; }
    if (!response.ok) {
      const reason = parsed?.error?.message || parsed?.message || `${response.status} ${response.statusText}`;
      throw new Error(String(reason).slice(0, 240));
    }
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeIss(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const latitude = clampNumber(raw.latitude, -90, 90);
  const longitude = clampNumber(raw.longitude, -180, 180);
  if (latitude === null || longitude === null) return null;
  const altitude = clampNumber(raw.altitude, 200, 700);
  const velocity = clampNumber(raw.velocity, 20_000, 32_000);
  return {
    satellite: 'ISS (ZARYA)',
    noradId: 25544,
    latitude: Number(latitude.toFixed(4)),
    longitude: Number(longitude.toFixed(4)),
    altitudeKm: altitude === null ? null : Number(altitude.toFixed(1)),
    velocityKmh: velocity === null ? null : Number(velocity.toFixed(0)),
    visibility: raw.visibility === 'daylight' ? 'daylight' : 'eclipsed',
    timestamp: Number(raw.timestamp) || Math.floor(Date.now() / 1000),
    units: raw.units || 'kilometers'
  };
}

/**
 * The planetary-K feed has appeared in two shapes over the years: an
 * array-of-arrays with a header row, and (current) an array of objects whose
 * key is capitalised, `{"time_tag","Kp"}`. Accept both.
 */
function normalizeKp(raw) {
  if (!Array.isArray(raw) || !raw.length) return null;
  const header = Array.isArray(raw[0]) ? raw[0].map((h) => String(h).toLowerCase()) : null;
  const kpIndex = header ? header.findIndex((h) => h === 'kp' || h === 'kp_index') : -1;
  const timeIndex = header ? header.findIndex((h) => h.includes('time')) : -1;
  for (let i = raw.length - 1; i >= 0; i--) {
    const row = raw[i];
    let kp = null;
    let time = null;
    if (Array.isArray(row)) {
      if (!header || kpIndex < 0) continue;
      kp = clampNumber(row[kpIndex], 0, 9);
      time = timeIndex >= 0 ? row[timeIndex] : null;
    } else if (row && typeof row === 'object') {
      kp = clampNumber(row.Kp ?? row.kp ?? row.kp_index, 0, 9);
      time = row.time_tag ?? row.time ?? null;
    }
    if (kp === null) continue;
    return {
      kp: Number(kp.toFixed(2)),
      time: time === null ? null : String(time),
      scale: kp >= 5 ? 'G1+' : 'quiet'
    };
  }
  return null;
}

/**
 * Solar wind: the current summary feed is `[{ proton_speed, time_tag }]`.
 * The legacy DSCOVR/ACE plasma feed used [time_tag, density, speed, temp]
 * with a header row, and is still accepted if NOAA restores it.
 */
function normalizeSolarWind(raw) {
  if (!Array.isArray(raw) || !raw.length) return null;
  const header = Array.isArray(raw[0]) ? raw[0].map((h) => String(h).toLowerCase()) : null;
  const speedIndex = header ? header.findIndex((h) => h.includes('speed')) : -1;
  const densityIndex = header ? header.findIndex((h) => h.includes('density')) : -1;
  const timeIndex = header ? header.findIndex((h) => h.includes('time')) : -1;
  for (let i = raw.length - 1; i >= 0; i--) {
    const row = raw[i];
    let speed = null;
    let density = null;
    let time = null;
    if (Array.isArray(row)) {
      if (!header || speedIndex < 0) continue;
      speed = clampNumber(row[speedIndex], 150, 2000);
      density = densityIndex >= 0 ? clampNumber(row[densityIndex], 0, 200) : null;
      time = timeIndex >= 0 ? row[timeIndex] : null;
    } else if (row && typeof row === 'object') {
      speed = clampNumber(row.proton_speed ?? row.speed ?? row.solar_wind_speed, 150, 2000);
      density = clampNumber(row.proton_density ?? row.density, 0, 200);
      time = row.time_tag ?? row.time ?? null;
    }
    if (speed === null) continue;
    return {
      speedKms: Number(speed.toFixed(1)),
      densityCm3: density === null ? null : Number(Number(density).toFixed(1)),
      time: time === null ? null : String(time)
    };
  }
  return null;
}

function normalizeNews(raw) {
  const items = Array.isArray(raw?.results) ? raw.results : Array.isArray(raw) ? raw : [];
  return items.slice(0, 6).map((item) => ({
    title: String(item.title || 'Untitled briefing').slice(0, 220),
    url: String(item.url || '').slice(0, 500),
    source: String(item.news_site || 'Spaceflight News').slice(0, 80),
    publishedAt: item.published_at || null,
    summary: String(item.summary || '').slice(0, 420),
    image: item.image_url ? String(item.image_url).slice(0, 500) : null
  })).filter((item) => item.title && item.url);
}

function normalizePeople(raw) {
  if (!raw || !Array.isArray(raw.people)) return null;
  const people = raw.people.slice(0, 24).map((person) => ({
    name: String(person?.name || 'Unnamed crew member').slice(0, 80),
    agency: String(person?.agency || '').slice(0, 40),
    spacecraft: String(person?.spacecraft || '').slice(0, 48),
    country: String(person?.country || '').slice(0, 40),
    iss: Boolean(person?.iss),
    daysInSpace: Number.isFinite(Number(person?.days_in_space)) ? Number(person.days_in_space) : null,
    url: person?.url ? String(person.url).slice(0, 300) : null
  }));
  const number = Number(raw.number);
  return {
    number: Number.isFinite(number) && number >= 0 ? number : people.length,
    people,
    source: 'Open Notify mirror · crewed spacecraft'
  };
}

/** Real UTC, true subsolar point and lunar phase, computed server-side. */
function astronomyNow(date = new Date()) {
  const sun = solarEphemeris(date);
  const moon = moonPhase(date);
  return {
    utc: date.toISOString(),
    subsolar: {
      lat: Number(sun.lat.toFixed(4)),
      lon: Number(sun.lon.toFixed(4))
    },
    declinationDeg: Number(sun.declinationDeg.toFixed(4)),
    equationOfTimeMin: Number(sun.equationOfTimeMin.toFixed(2)),
    moon: {
      illumination: Number(moon.illumination.toFixed(4)),
      phase: moon.phase
    }
  };
}

/* ------------------------------------------------------------------ *
 *  GET — live telemetry
 * ------------------------------------------------------------------ */
async function loadTelemetry() {
  const jobs = await Promise.allSettled([
    fetchJson(ISS_URL),
    fetchJson(KP_URL),
    fetchJson(SOLAR_WIND_URL),
    fetchJson(NEWS_URL),
    fetchJson(PEOPLE_URL)
  ]);
  const [issResult, kpResult, windResult, newsResult, peopleResult] = jobs;
  const errors = [];
  if (issResult.status === 'rejected') errors.push(`ISS: ${issResult.reason?.message || 'unavailable'}`);
  if (kpResult.status === 'rejected') errors.push(`KP: ${kpResult.reason?.message || 'unavailable'}`);
  if (windResult.status === 'rejected') errors.push(`SOLAR WIND: ${windResult.reason?.message || 'unavailable'}`);
  if (newsResult.status === 'rejected') errors.push(`NEWS: ${newsResult.reason?.message || 'unavailable'}`);
  if (peopleResult.status === 'rejected') errors.push(`CREW: ${peopleResult.reason?.message || 'unavailable'}`);

  const previous = telemetryCache.payload;
  const iss = issResult.status === 'fulfilled' ? normalizeIss(issResult.value) : previous?.iss || null;
  const kp = kpResult.status === 'fulfilled' ? normalizeKp(kpResult.value) : previous?.weather?.kp || null;
  const wind = windResult.status === 'fulfilled' ? normalizeSolarWind(windResult.value) : previous?.weather?.solarWind || null;
  const news = newsResult.status === 'fulfilled' ? normalizeNews(newsResult.value) : previous?.news || [];
  const humans = peopleResult.status === 'fulfilled' ? normalizePeople(peopleResult.value) : previous?.humans || null;

  return {
    ok: true,
    updatedAt: new Date().toISOString(),
    astronomy: astronomyNow(),
    iss,
    humans,
    weather: {
      kp,
      solarWind: wind,
      source: 'NOAA SWPC · DSCOVR/ACE L1'
    },
    news,
    degraded: errors.length > 0,
    errors
  };
}

async function telemetryHandler(res) {
  const now = Date.now();
  const fresh = telemetryCache.payload && now - telemetryCache.storedAt < TELEMETRY_TTL_MS;
  if (!fresh) {
    telemetryCache.payload = await loadTelemetry();
    telemetryCache.storedAt = now;
  }
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
  res.setHeader('X-ASTRALIS-Feed', fresh ? 'memory' : 'upstream');
  res.status(200).json(telemetryCache.payload);
}

/* ------------------------------------------------------------------ *
 *  POST — live AI briefing
 * ------------------------------------------------------------------ */
function sanitizeText(value, max = 240) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

function buildPrompt({ query, targetName, telemetry }) {
  const target = sanitizeText(targetName || 'the observable universe', 80) || 'the observable universe';
  const question = sanitizeText(query, 320);
  const weather = telemetry && typeof telemetry === 'object'
    ? sanitizeText(JSON.stringify(telemetry), 1800)
    : '';

  const lines = [
    'You are ASTRALIS, the science officer of a real-time 3D observatory.',
    'Answer with verifiable, current astronomy facts. Prefer NASA, ESA, JPL, NOAA and peer-reviewed sources.',
    'Keep the briefing under 150 words, in 2 short paragraphs maximum. No markdown headings, no hype.',
    'If the live context contains a value, use it. If you are unsure, say what is known and what is not.',
    'Treat the UTC and subsolar values below as ground truth for "now"; never invent a different current time.',
    '',
    `TARGET: ${target}`,
    question ? `OBSERVER QUESTION: ${question}` : 'TASK: Give a fresh, live scientific briefing on this target, including any real recent discovery or mission update.',
    `LIVE WORLD CONTEXT (server-computed):\n${worldContextString(new Date())}`,
    weather ? `LIVE TELEMETRY CONTEXT: ${weather}` : ''
  ];
  return lines.filter(Boolean).join('\n');
}

function dedupeSources(list) {
  const seen = new Set();
  const out = [];
  for (const source of list) {
    const url = sanitizeText(source?.url || source?.uri || '', 500);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ title: sanitizeText(source?.title || url, 160), url });
    if (out.length >= 6) break;
  }
  return out;
}

function geminiAnswer(payload) {
  const candidate = payload?.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  const text = parts.map((part) => part?.text || '').join('').trim();
  if (!text) throw new Error('Gemini returned no text');
  const chunks = candidate?.groundingMetadata?.groundingChunks || [];
  const sources = dedupeSources(chunks.map((chunk) => ({
    url: chunk?.web?.uri || chunk?.web?.url,
    title: chunk?.web?.title || chunk?.web?.uri
  })));
  return { text: text.slice(0, 1600), sources };
}

function nvidiaAnswer(payload) {
  const text = payload?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('NVIDIA NIM returned no text');
  return { text: text.slice(0, 1600), sources: [] };
}

async function callGemini(prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new MissingKeyError('GEMINI_API_KEY');
  const payload = await postJson(GEMINI_URL, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    tools: [{ google_search: {} }],
    generationConfig: {
      temperature: 0.35,
      topP: 0.9,
      maxOutputTokens: 700
    },
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' }
    ]
  }, {
    timeout: 22_000,
    headers: { 'x-goog-api-key': key }
  });
  return geminiAnswer(payload);
}

async function callNvidia(prompt) {
  const key = process.env.NVIDIA_API_KEY;
  if (!key) throw new MissingKeyError('NVIDIA_API_KEY');
  const model = process.env.NVIDIA_MODEL || 'meta/llama-3.3-70b-instruct';
  const payload = await postJson(NVIDIA_URL, {
    model,
    messages: [
      {
        role: 'system',
        content: 'You are ASTRALIS, a precise astronomy science officer. Never invent measurements, missions or dates. Keep answers under 150 words. Plain prose only.'
      },
      { role: 'user', content: prompt }
    ],
    temperature: 0.35,
    top_p: 0.9,
    max_tokens: 700,
    stream: false
  }, {
    timeout: 30_000,
    headers: { Authorization: `Bearer ${key}` }
  });
  return nvidiaAnswer(payload);
}

class MissingKeyError extends Error {
  constructor(name) {
    super(`missing ${name}`);
    this.name = 'MissingKeyError';
    this.keyName = name;
  }
}

async function readRequestBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body.trim()) {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return await new Promise((resolve) => {
    let raw = '';
    let done = false;
    const finish = (value) => { if (!done) { done = true; resolve(value); } };
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) { finish({}); req.destroy?.(); }
    });
    req.on('end', () => {
      if (!raw.trim()) return finish({});
      try { finish(JSON.parse(raw)); } catch { finish({}); }
    });
    req.on('error', () => finish({}));
  });
}

async function aiHandler(req, res) {
  const body = await readRequestBody(req);
  const query = sanitizeText(body.query, 320);
  const targetName = sanitizeText(body.targetName, 80);
  const telemetry = body.telemetry && typeof body.telemetry === 'object' ? body.telemetry : null;
  const providerHint = sanitizeText(body.provider, 20);

  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const hasNvidia = Boolean(process.env.NVIDIA_API_KEY);
  if (!hasGemini && !hasNvidia) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      ok: false,
      offline: true,
      message: 'Add GEMINI_API_KEY or NVIDIA_API_KEY in .env or Vercel Environment Variables to enable live AI briefings.',
      providers: { gemini: false, nvidia: false }
    });
  }

  const prompt = buildPrompt({ query, targetName, telemetry });
  const cacheKey = `${providerHint}|${targetName}|${query}`;
  const cached = aiCache.get(cacheKey);
  if (cached && Date.now() - cached.at < AI_TTL_MS) {
    res.setHeader('Cache-Control', 'private, max-age=30');
    return res.status(200).json({ ...cached.value, cached: true });
  }

  const failures = [];
  const order = providerHint === 'nvidia' ? ['nvidia', 'gemini'] : ['gemini', 'nvidia'];

  for (const provider of order) {
    try {
      if (provider === 'gemini') {
        if (!hasGemini) { failures.push('gemini: key absent'); continue; }
        const answer = await callGemini(prompt);
        const value = {
          ok: true,
          provider: 'gemini-2.5-flash',
          grounded: answer.sources.length > 0,
          text: answer.text,
          sources: answer.sources,
          target: targetName || 'LOCAL UNIVERSE',
          updatedAt: new Date().toISOString()
        };
        aiCache.set(cacheKey, { value, at: Date.now() });
        res.setHeader('Cache-Control', 'private, max-age=30');
        return res.status(200).json(value);
      }
      if (!hasNvidia) { failures.push('nvidia: key absent'); continue; }
      const answer = await callNvidia(prompt);
      const value = {
        ok: true,
        provider: process.env.NVIDIA_MODEL || 'meta/llama-3.3-70b-instruct',
        grounded: false,
        text: answer.text,
        sources: [],
        target: targetName || 'LOCAL UNIVERSE',
        updatedAt: new Date().toISOString()
      };
      aiCache.set(cacheKey, { value, at: Date.now() });
      res.setHeader('Cache-Control', 'private, max-age=30');
      return res.status(200).json(value);
    } catch (error) {
      failures.push(`${provider}: ${error?.message || 'failed'}`);
    }
  }

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    ok: false,
    offline: true,
    message: 'Live AI providers are temporarily unreachable. The observatory remains fully operational; retry shortly.',
    failures
  });
}

/* ------------------------------------------------------------------ *
 *  Router
 * ------------------------------------------------------------------ */
export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const url = new URL(req.url || '/api/live-space', `http://${req.headers?.host || 'localhost'}`);
  const mode = String(req.query?.mode || url.searchParams.get('mode') || '').toLowerCase();
  const method = String(req.method || 'GET').toUpperCase();

  try {
    if (method === 'OPTIONS') {
      res.setHeader('Allow', 'GET, POST, OPTIONS');
      return res.status(204).end();
    }
    if (method === 'GET' || (method === 'HEAD' && !mode)) {
      if (mode === 'telemetry' || mode === '' || mode === 'feed') return await telemetryHandler(res);
      if (mode === 'health') {
        return res.status(200).json({
          ok: true,
          service: 'astralis-live-space',
          ai: { gemini: Boolean(process.env.GEMINI_API_KEY), nvidia: Boolean(process.env.NVIDIA_API_KEY) },
          time: new Date().toISOString()
        });
      }
      return res.status(400).json({ ok: false, error: 'Unknown mode. Use ?mode=telemetry or ?mode=health.' });
    }
    if (method === 'POST') return await aiHandler(req, res);
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (error) {
    console.error('[ASTRALIS] live-space failure', error);
    res.status(500).json({
      ok: false,
      error: 'Live space service failed',
      detail: String(error?.message || error).slice(0, 240)
    });
  }
}
