// GET /token/: the page as it is. When X, Telegram, Discord or a search engine asks for a link to a token, the page's
// title, description and picture are about that token, so a shared link says what it is before anyone opens it. People
// always get the plain page, which reads the token itself.
import { tokenOf, readToken, words } from "./about.js";

const BOT = /bot|crawl|spider|facebookexternalhit|whatsapp|slack|skype|embed|preview/i;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function withPreview(html, { title, text }, link, image) {
  const put = (h, k, v) => h.replace(new RegExp(`(<meta (?:name|property)="${k}" content=")[^"]*`), (_, a) => a + esc(v));
  let h = html.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)}</title>`).replace(/(<link rel="canonical" href=")[^"]*/, (_, a) => a + esc(link));
  for (const [k, v] of [["description", text], ["og:title", title], ["og:description", text], ["og:url", link], ["og:image", image]]) h = put(h, k, v);
  return h;
}

export async function onRequestGet({ request, next }) {
  const url = new URL(request.url), token = tokenOf(url), page = await next();
  const asked = BOT.test(request.headers.get("user-agent") || "") || request.headers.has("x-link-preview"); // the header is for trying it by hand
  if (!token || !asked || !page.ok) return page;
  const t = await readToken(token).catch(() => null);
  if (!t) return page;
  // the day in the picture's address makes X fetch a new one for a link shared on another day
  const link = `https://reefdex.fyi/token/?a=${token}`, image = `https://reefdex.fyi/token/card?a=${token}&d=${new Date().toISOString().slice(0, 10)}`;
  const headers = new Headers(page.headers);
  for (const k of ["content-length", "etag", "last-modified"]) headers.delete(k);
  headers.set("cache-control", "no-store"); // only for whoever asked: people get the plain page at the same address
  return new Response(withPreview(await page.text(), words(t), link, image), { status: 200, headers });
}
