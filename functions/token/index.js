// GET /token/: the page as it is. When X, Telegram, Discord or a search engine asks for a link to a token, the page's
// title, description and picture are about that token, so a shared link says what it is before anyone opens it. People
// always get the plain page, which reads the token itself.
// Who is a person: every current browser says "I'm opening a page" in a header of its own (sec-fetch-dest). Apps that
// only want a preview don't send it, whatever they call themselves, so none of them has to be on a list.
import { tokenOf, readToken, words } from "./about.js";

const BOT = /bot|crawl|spider|facebookexternalhit|whatsapp|slack|skype|embed|preview/i;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function withPreview(html, { title, text }, link, image, shared = link) {
  const put = (h, k, v) => h.replace(new RegExp(`(<meta (?:name|property)="${k}" content=")[^"]*`), (_, a) => a + esc(v));
  let h = html.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)}</title>`).replace(/(<link rel="canonical" href=")[^"]*/, (_, a) => a + esc(link));
  for (const [k, v] of [["description", text], ["og:title", title], ["og:description", text], ["og:url", shared], ["og:image", image]]) h = put(h, k, v);
  // Said in full for X, and with the picture's size for the apps that won't show one until they know it.
  const more = [["name", "twitter:title", title], ["name", "twitter:description", text], ["name", "twitter:image", image], ["property", "og:image:type", "image/png"], ["property", "og:image:width", "1200"], ["property", "og:image:height", "630"], ["property", "og:image:alt", text], ["name", "twitter:image:alt", text]];
  return h.replace(/<meta name="twitter:card"[^>]*>/, (m) => m + more.map(([a, k, v]) => `<meta ${a}="${k}" content="${esc(v)}">`).join(""));
}

export async function onRequestGet({ request, next }) {
  const url = new URL(request.url), token = tokenOf(url), page = await next();
  const asked = !request.headers.has("sec-fetch-dest") || BOT.test(request.headers.get("user-agent") || "") || request.headers.has("x-link-preview"); // the last one is for trying it by hand
  if (!token || !asked || !page.ok) return page;
  const t = await readToken(token).catch(() => null);
  if (!t) return page;
  // Apps keep what they first saw at an address. The page's own Share buttons put the day in the link (&d=26dec), and the
  // picture's address has it too, so a link shared on another day gets that day's figures.
  const day = (url.searchParams.get("d") || "").match(/^\d{1,2}[a-z]{3,4}$/), link = `https://reefdex.fyi/token/?a=${token}`, image = `https://reefdex.fyi/token/card?a=${token}&d=${new Date().toISOString().slice(0, 10)}`;
  const headers = new Headers(page.headers);
  for (const k of ["content-length", "etag", "last-modified"]) headers.delete(k);
  headers.set("vary", "Sec-Fetch-Dest, User-Agent"); // only for whoever asked: people get the plain page at the same address
  return new Response(withPreview(await page.text(), words(t), link, image, day ? `${link}&d=${day[0]}` : link), { status: 200, headers });
}
