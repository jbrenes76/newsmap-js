import { XMLParser, XMLValidator } from "fast-xml-parser";

export const LABELS = Object.freeze({
  world: "Mundo", nation: "República Dominicana", business: "Economía",
  technology: "Tecnología", entertainment: "Cultura y espectáculos",
  sports: "Deportes", science: "Ciencia y ambiente", health: "Salud"
});
export const FEEDS = Object.freeze([
  { id: "dl-portada", publisher: "diario-libre", name: "Diario Libre", host: "diariolibre.com", url: "https://www.diariolibre.com/rss/portada.xml" },
  { id: "dl-economia", publisher: "diario-libre", name: "Diario Libre", host: "diariolibre.com", url: "https://www.diariolibre.com/rss/economia.xml", category: "business" },
  { id: "dl-planeta", publisher: "diario-libre", name: "Diario Libre", host: "diariolibre.com", url: "https://www.diariolibre.com/rss/planeta.xml" },
  { id: "el-nacional", publisher: "el-nacional", name: "El Nacional", host: "elnacional.com.do", url: "https://elnacional.com.do/rss/home.xml" },
  { id: "noticias-sin", publisher: "noticias-sin", name: "Noticias SIN", host: "noticiassin.com", url: "https://noticiassin.com/feed/" },
  { id: "cdn", publisher: "cdn", name: "CDN", host: "cdn.com.do", url: "https://cdn.com.do/feed/" }
]);
const MAX_FEED = 1_500_000, MAX_ITEMS = 65, MAX_AGE = 72 * 60 * 60 * 1000;
const FRESH_MS = 5 * 60 * 1000, MAX_STALE_MS = 30 * 60 * 1000;
const parser = new XMLParser({ ignoreAttributes: false, parseTagValue: false, processEntities: false, trimValues: true });

const normalize = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const array = x => x == null ? [] : Array.isArray(x) ? x : [x];
function decode(s) {
  return String(s ?? "").replace(/&(?:amp|quot|apos|lt|gt|#\d+|#x[\da-f]+);/gi, match => {
    const named = { "&amp;": "&", "&quot;": '"', "&apos;": "'", "&lt;": "<", "&gt;": ">" };
    if (named[match]) return named[match];
    const n = match.slice(2, -1);
    const code = n[0]?.toLowerCase() === "x" ? parseInt(n.slice(1), 16) : parseInt(n, 10);
    return Number.isInteger(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : match;
  });
}
const text = node => decode(typeof node === "object" ? node?.["#text"] || "" : node).replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
function safeLink(link, feed) {
  try {
    const u = new URL(link);
    if (u.protocol !== "https:" || u.username || u.password || (u.hostname !== feed.host && !u.hostname.endsWith("." + feed.host))) return "";
    u.hash = "";
    for(const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/i.test(k)) u.searchParams.delete(k);
    return u.href;
  } catch { return ""; }
}
const categoryRules = [
  ["health", /\b(salud|medicina|hospital|dengue|vacuna|enfermedad|epidemia|bienestar|medicos?)\b/],
  ["technology", /\b(tecnologia|inteligencia artificial|ciberseguridad|software|chatgpt|robotica|internet|innovacion|tecnologicas?)\b/],
  ["science", /\b(ciencia|ambiente|medio ambiente|clima|planeta|astronomia|biodiversidad|ecologia|investigacion cientifica|naturaleza)\b/],
  ["sports", /\b(deportes?|beisbol|baloncesto|futbol|pelota|lidom|mlb|nba|boxeo|tenis|voleibol)\b/],
  ["business", /\b(economia|economicas?|negocios|finanzas|bancos?|inversion|turismo|empresas?|empleo|inflacion|mercados?)\b/],
  ["entertainment", /\b(cultura|fama y vida|vida y estilo|arte|espectaculos|farandula|entretenimiento|musica|cine|revista|conciertos?)\b/],
  ["world", /\b(mundo|internacional(?:es)?|america latina|europa|estados unidos|medio oriente)\b/],
  ["nation", /\b(nacional(?:es)?|pais|politica|actualidad|ciudades|judicial|policiales)\b/]
];
export function classify(tags, title, feed) {
  if (feed.category) return feed.category;
  const tagText = normalize(tags.join(" "));
  for (const [category, pattern] of categoryRules) if (pattern.test(tagText)) return category;
  const titleText = normalize(title);
  for (const [category, pattern] of categoryRules) if (pattern.test(titleText)) return category;
  return "nation";
}

export function parseFeed(xml, feed, now = Date.now()) {
  if (typeof xml !== "string" || xml.length > MAX_FEED || /<!DOCTYPE|<!ENTITY/i.test(xml) || XMLValidator.validate(xml) !== true) throw Error("Invalid XML feed");
  const doc = parser.parse(xml);
  if (!doc.rss?.channel || Array.isArray(doc.rss.channel)) throw Error("Not an RSS channel");
  return array(doc.rss.channel.item).slice(0, MAX_ITEMS).flatMap(item => {
    const title = text(item.title).slice(0, 400);
    const url = safeLink(text(item.link), feed);
    const time = Date.parse(text(item.pubDate));
    if (!title || !url || !Number.isFinite(time) || time > now + 10 * 60 * 1000 || now - time > MAX_AGE) return [];
    const tags = array(item.category).map(text).filter(Boolean);
    return [{ title, url, publishedAt: new Date(Math.min(time, now)).toISOString(), category: classify(tags, title, feed), publisher: feed.publisher, name: feed.name }];
  });
}
const STOP = new Set("el la los las un una unos unas de del en por para con sin a al y o que se su sus es son fue ha han hoy tras ante sobre como mas".split(" "));
function tokens(t) { return new Set(normalize(t).split(" ").filter(x => x.length >= 3 && !STOP.has(x))); }
function similar(a, b) {
  if (a === b) return true;
  const aa = tokens(a), bb = tokens(b);
  if (aa.size < 5 || bb.size < 5) return false;
  const common = [...aa].filter(t => bb.has(t)).length;
  return common >= 5 && common / (aa.size + bb.size - common) >= .72;
}
function idFor(s) {
  // Deterministic non-security ID for the renderer, with canonical URL as suffix.
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0).toString(16) + ":" + s;
}
export function groupArticles(input) {
  const rows = [...input].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.url.localeCompare(b.url));
  const seen = new Set(), groups = [];
  for (const item of rows) {
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    const key = normalize(item.title);
    let group = groups.find(g => g.category === item.category && Math.abs(Date.parse(g.publishedAt) - Date.parse(item.publishedAt)) <= 24 * 3600000 && similar(g.key, key));
    const source = { id: item.publisher, name: item.name, title: item.title, url: item.url };
    if (!group) {
      group = { id: idFor(item.url), title: item.title, url: item.url, publishedAt: item.publishedAt, category: item.category, imageURL: "", sources: [source], key };
      groups.push(group);
    } else if (!group.sources.some(s => s.id === source.id)) {
      group.sources.push(source);
    }
  }
  const categories = Object.fromEntries(Object.entries(LABELS).map(([category, title]) => [category, { category, title, articles: [] }]));
  for (const { key, ...group } of groups) categories[group.category].articles.push(group);
  for (const cat of Object.values(categories)) cat.articles.sort((a, b) => b.sources.length - a.sources.length || b.publishedAt.localeCompare(a.publishedAt));
  return categories;
}
async function readBounded(response) {
  const len = Number(response.headers.get("content-length"));
  if (len > MAX_FEED || !response.body) throw Error("Feed exceeds size limit");
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let bytes = 0, value = "";
  try {
    while(true) {
      const part = await reader.read();
      if(part.done) break;
      bytes += part.value.byteLength;
      if(bytes > MAX_FEED) throw Error("Feed exceeds size limit");
      value += decoder.decode(part.value, {stream:true});
    }
    return value + decoder.decode();
  } finally { await reader.cancel().catch(() => {}); }
}
export async function collect(fetcher = fetch, now = Date.now()) {
  const results = await Promise.all(FEEDS.map(async feed => {
    try {
      const response = await fetcher(feed.url, { headers: { "Accept": "application/rss+xml, application/xml, text/xml", "User-Agent": "NewsmapRD/0.1 (RSS reader)" }, redirect: "error", signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw Error("HTTP " + response.status);
      const articles = parseFeed(await readBounded(response), feed, now);
      return { feed: feed.id, publisher: feed.name, status: "ok", count: articles.length, articles };
    } catch {
      return { feed: feed.id, publisher: feed.name, status: "unavailable", count: 0, articles: [] };
    }
  }));
  const categories = groupArticles(results.flatMap(x => x.articles));
  const sourceStatus = results.map(({articles, ...status}) => status);
  return { edition: "DO_es-419", updatedAt: new Date(now).toISOString(), partial: results.some(f => f.status !== "ok"), sourceStatus, categories, articleCount: Object.values(categories).reduce((n,c) => n + c.articles.length,0) };
}
const inflight = new Map();
const json = (data, status=200, cache="no-store") => new Response(JSON.stringify(data), {status, headers: {"content-type":"application/json; charset=utf-8","cache-control":cache,"access-control-allow-origin":"*","x-content-type-options":"nosniff"}});
async function getSnapshot(url, context) {
  const key = new Request(url.origin + "/api/news");
  const cache = globalThis.caches?.default;
  let old;
  if (cache) {
    try { old = await (await cache.match(key))?.json(); } catch {}
  }
  if (old && Date.now() - Date.parse(old.updatedAt) < (old.partial ? 60000 : FRESH_MS)) return old;
  if (!inflight.has(url.origin)) {
    const request = (async () => {
      const snapshot = await collect();
      if (!snapshot.sourceStatus.some(x => x.status === "ok") || !snapshot.articleCount) {
        if (old && Date.now() - Date.parse(old.updatedAt) < MAX_STALE_MS) return {...old, stale:true, partial:true, sourceStatus:snapshot.sourceStatus};
        throw Error("No fresh headlines");
      }
      if (cache) {
        const stored = json(snapshot, 200, "public, max-age=1800");
        const write = cache.put(key, stored).catch(() => {});
        if (context?.waitUntil) context.waitUntil(write); else await write;
      }
      return snapshot;
    })().finally(() => inflight.delete(url.origin));
    inflight.set(url.origin, request);
  }
  return inflight.get(url.origin);
}
const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"})[ch]);
export function makeRss(snapshot, category, origin) {
  const articles = category === "all" ? Object.values(snapshot.categories).flatMap(cat=>cat.articles).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)) : snapshot.categories[category].articles;
  const title = category === "all" ? "Newsmap RD" : "Newsmap RD · " + LABELS[category];
  return '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>'+esc(title)+'</title><link>'+esc(origin)+'</link><description>Agregador de titulares de medios dominicanos</description><lastBuildDate>'+new Date(snapshot.updatedAt).toUTCString()+'</lastBuildDate>'+
    articles.slice(0,100).map(a=>'<item><title>'+esc(a.title)+'</title><link>'+esc(a.url)+'</link><guid isPermaLink="true">'+esc(a.url)+'</guid><pubDate>'+new Date(a.publishedAt).toUTCString()+'</pubDate><source url="'+esc(a.url)+'">'+esc(a.sources[0].name)+'</source><category>'+esc(LABELS[a.category])+'</category></item>').join("")+"</channel></rss>";
}
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") return json({error:"method_not_allowed"},405);
    if (url.pathname === "/health") return json({status:"ok", service:"newsmap-rd",version:"0.1.0"});
    if (url.pathname === "/api/news" || url.pathname.startsWith("/rss/")) {
      const category = url.pathname === "/api/news" ? null : /^\/rss\/([a-z]+)\.xml$/.exec(url.pathname)?.[1];
      if (category === undefined || (category && category !== "all" && !Object.hasOwn(LABELS,category))) return json({error:"not_found"},404);
      try {
        const result = await getSnapshot(url,ctx);
        if (category === null) return json(result,200,result.stale?"no-store":"public, max-age=60");
        return new Response(request.method==="HEAD"?null:makeRss(result,category,url.origin),{headers:{"content-type":"application/rss+xml; charset=utf-8","cache-control":result.stale?"no-store":"public, max-age=60","access-control-allow-origin":"*","x-content-type-options":"nosniff"}});
      } catch { return json({error:"feeds_unavailable"},503); }
    }
    if (url.pathname.startsWith("/api/")) return json({error:"not_found"},404);
    return env.ASSETS.fetch(request);
  }
};
