// GET /token/card?a=<token>: the picture that X, Telegram and Discord show for a link to a token's page. Drawn when it's
// asked for, from the pool's figures at that moment, so a token made a minute ago has one too. Kept for ten minutes.
// If anything goes wrong, Reef's usual picture is used instead.
import { openKit, draw } from "./draw.js";
import { tokenOf, readToken, picture } from "./about.js";

const KEEP_SECONDS = 600, LOGO = "https://logos.reefdex.fyi/logo/1404/";
let kit = null; // the fixed parts, read once per running copy

async function logoOf(token) { // 404 for a token without a logo: it gets a coloured ball with its first letter, as on the site
  try {
    const r = await fetch(`${LOGO}${token}/card`, { signal: AbortSignal.timeout(2500) });
    return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  } catch (e) { return null; }
}

export async function onRequestGet({ request, env, waitUntil }) {
  const url = new URL(request.url), token = tokenOf(url);
  const usual = () => new Response(null, { status: 302, headers: { location: "/assets/og-image.jpg?v=5", "cache-control": "public, max-age=60" } });
  if (!token) return usual();
  const store = typeof caches !== "undefined" ? caches.default : null, key = new Request(`https://reefdex.fyi/token/card/${token}`);
  const hit = store && (await store.match(key).catch(() => null));
  if (hit) return hit;
  try {
    const [t, logo] = await Promise.all([readToken(token), logoOf(token),
      kit || env.ASSETS.fetch(new URL("/assets/token-card.bin", url)).then((r) => { if (!r.ok) throw new Error("no kit"); return r.arrayBuffer(); }).then((b) => { kit = openKit(b); })]);
    if (!t) return usual();
    const res = new Response(draw(kit, { ...picture(t), logo }), { headers: { "content-type": "image/png", "cache-control": `public, max-age=${KEEP_SECONDS}` } });
    if (store) waitUntil(store.put(key, res.clone()).catch(() => {}));
    return res;
  } catch (e) { return usual(); }
}

// Some apps first ask only whether the picture is there. Without this they were told "not found".
export async function onRequestHead(context) {
  const { status, headers } = await onRequestGet(context);
  return new Response(null, { status, headers });
}
