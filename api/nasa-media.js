/**
 * ASTRALIS — /api/nasa-media
 * ---------------------------------------------------------------------------
 * Vercel Serverless Function (Node 20+, ES module).
 *
 *  GET ?q=Saturn → four public-domain NASA Image Library stills for an object
 *                  dossier. The NASA Images API needs no key.
 *
 * Responses are cached hard at the edge because the library is archival: a
 * featured image for Saturn does not change between page views.
 */

const NASA_SEARCH = 'https://images-api.nasa.gov/search';
const UPSTREAM_TIMEOUT_MS = 6_000;
const MAX_RESULTS = 4;

function sanitizeQuery(raw) {
  return String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'Earth';
}

function secureUrl(value) {
  const url = String(value ?? '').trim();
  if (!url) return null;
  if (url.startsWith('https://')) return url.slice(0, 700);
  if (url.startsWith('http://')) return `https://${url.slice(7)}`.slice(0, 700);
  return null;
}

function normalizeItem(item) {
  const data = item?.data?.[0];
  if (!data) return null;
  const id = String(data.nasa_id || '').trim();
  if (!id) return null;
  const links = Array.isArray(item.links) ? item.links : [];
  const preview = links.find((link) => link?.rel === 'preview' && link?.href);
  const canonical = links.find((link) => link?.href && (link?.rel === 'canonical' || link?.render === 'image'));
  const thumb = secureUrl(preview?.href || canonical?.href);
  if (!thumb) return null;
  const title = String(data.title || 'NASA archive image').replace(/\s+/g, ' ').trim().slice(0, 160);
  const description = String(data.description || '').replace(/\s+/g, ' ').trim().slice(0, 420);
  return {
    id: id.slice(0, 80),
    title,
    description,
    date: data.date_created || null,
    center: data.center || null,
    thumb,
    page: `https://images.nasa.gov/details/${encodeURIComponent(id)}`
  };
}

async function searchNasa(query) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const url = `${NASA_SEARCH}?q=${encodeURIComponent(query)}&media_type=image&page_size=16`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ASTRALIS-Observatory/3.0 (+https://astralis.space)'
      }
    });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    const payload = await response.json();
    const items = payload?.collection?.items;
    if (!Array.isArray(items)) return [];
    const seen = new Set();
    const images = [];
    for (const item of items) {
      const normalized = normalizeItem(item);
      if (!normalized || seen.has(normalized.thumb)) continue;
      seen.add(normalized.thumb);
      images.push(normalized);
      if (images.length >= MAX_RESULTS) break;
    }
    return images;
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');

  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, OPTIONS');
    return res.status(204).end();
  }
  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Allow', 'GET, OPTIONS');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  let query;
  try {
    const url = new URL(req.url || '/api/nasa-media', `http://${req.headers?.host || 'localhost'}`);
    query = sanitizeQuery(req.query?.q || url.searchParams.get('q'));
  } catch {
    query = 'Earth';
  }

  try {
    const images = await searchNasa(query);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800');
    res.setHeader('X-ASTRALIS-Media', images.length ? 'nasa-images' : 'empty');
    return res.status(200).json({
      ok: true,
      query,
      count: images.length,
      images,
      source: 'NASA Image and Video Library',
      license: 'NASA media is generally not copyrighted in the United States.'
    });
  } catch (error) {
    console.warn('[ASTRALIS] NASA media unavailable', error?.message || error);
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
    return res.status(200).json({
      ok: true,
      query,
      count: 0,
      images: [],
      degraded: true,
      message: 'NASA Image Library is temporarily unreachable. The dossier remains available without the photo strip.'
    });
  }
}
