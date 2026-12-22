import test from "node:test";
import assert from "node:assert/strict";
import worker, { FEEDS, parseFeed, classify, groupArticles, collect, makeRss } from "./index.js";

const now = Date.parse("2026-12-22T19:00:00Z");
const date = "Tue, 22 Dec 2026 18:00:00 GMT";
const feed = FEEDS[0];
const rss = (title, url, cat="Economía", pubDate=date) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Test</title><item><title><![CDATA[${title}]]></title><link>${url}</link><pubDate>${pubDate}</pubDate><category>${cat}</category><description>Not reproduced</description></item></channel></rss>`;

test("valid RSS, normalized link, source, date and category", () => {
  const rows = parseFeed(rss("Merca &amp; economía", "https://www.diariolibre.com/test?utm_source=x&amp;a=1"), feed, now);
  assert.equal(rows.length,1);
  assert.equal(rows[0].title,"Merca & economía");
  assert.equal(rows[0].url,"https://www.diariolibre.com/test?a=1");
  assert.equal(rows[0].category,"business");
  assert.equal(rows[0].publisher,"diario-libre");
  assert.equal(rows[0].publishedAt,"2026-12-22T18:00:00.000Z");
});
test("rejects error HTML, unsafe XML, invalid URLs and old timestamps", () => {
  assert.throws(()=>parseFeed("<html><body>Sorry</body></html>",feed,now));
  assert.throws(()=>parseFeed("<!DOCTYPE rss [<!ENTITY a 'x'>]><rss><channel/></rss>",feed,now));
  assert.equal(parseFeed(rss("Title","javascript:alert(1)"),feed,now).length,0);
  assert.equal(parseFeed(rss("Title","https://example.org/not-publisher"),feed,now).length,0);
  assert.equal(parseFeed(rss("Title","https://diariolibre.com/old","Política","2020-01-01"),feed,now).length,0);
});
test("explicit category priority and fallback",()=>{
  assert.equal(classify(["Deportes"],"Partido",feed),"sports");
  assert.equal(classify(["Economía"],"Mercado",feed),"business");
  assert.equal(classify(["Nacionales"],"Hecho",feed),"nation");
  assert.equal(classify(["Economía"],"Mundo",FEEDS[1]),"business");
});
test("same publisher never artificially raises cluster weight; distinct source counts",()=>{
  const one = parseFeed(rss("Gobierno inaugura nuevo puente sobre río para conectar comunidades rurales","https://diariolibre.com/a","Nacionales"),feed,now)[0];
  const same = {...one,url:"https://diariolibre.com/b"};
  const another = {...one,publisher:"cdn",name:"CDN",url:"https://cdn.com.do/c",title:"Gobierno inaugura nuevo puente sobre río para conectar comunidades rurales"};
  const unrelated = {...one,publisher:"cdn",name:"CDN",url:"https://cdn.com.do/d",title:"Clases reinician en enero después de vacaciones"};
  const cats = groupArticles([one,same,another,unrelated]);
  assert.equal(cats.nation.articles.length,2);
  assert.equal(cats.nation.articles[0].sources.length,2);
  assert.equal(cats.nation.articles[1].sources.length,1);
});
test("partial provider failures do not become empty success across all sources",async()=>{
  const data = await collect(async u => u === feed.url ? new Response(rss("Titular real","https://diariolibre.com/a","Nacionales")) : new Response("<html>Error</html>"),now);
  assert.equal(data.partial,true);
  assert.equal(data.articleCount,1);
  assert.equal(data.sourceStatus.filter(f=>f.status==="ok").length,1);
  const xml = makeRss(data,"all","https://example.org");
  assert.match(xml,/<title>Titular real<\/title>/);
  assert.match(xml,/<source url="https:\/\/diariolibre.com\/a">Diario Libre<\/source>/);
});
test("unknown API and RSS routes do not forward to Google or arbitrary targets",async()=>{
  assert.equal((await worker.fetch(new Request("https://example.org/api/proxy?url=https://example.net"),{})).status,404);
  assert.equal((await worker.fetch(new Request("https://example.org/rss/topics/x"),{})).status,404);
  assert.equal((await worker.fetch(new Request("https://example.org/health"),{})).status,200);
  assert.equal((await worker.fetch(new Request("https://example.org/api/news",{method:"POST"}),{})).status,405);
});
