// Fetches Open Graph / basic metadata for a URL.
// Requires authenticated caller and blocks SSRF targets (private networks, non-http schemes).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function pick(html: string, regexes: RegExp[]): string | null {
  for (const r of regexes) {
    const m = html.match(r);
    if (m && m[1]) return m[1].trim();
  }
  return null;
}

function decode(s: string | null): string | null {
  if (!s) return s;
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 0) return true;
  if (a === 169 && b === 254) return true; // link-local (cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  // IPv6 — block any literal (covers ::1, fc00::/7, fe80::/10, etc.)
  if (h.includes(":")) return true;
  // IPv4 literal
  if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return isPrivateIPv4(h);
  return false;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    // Require authenticated caller.
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user }, error: authErr } = await supabaseUser.auth.getUser();
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { url } = await req.json();
    if (!url || typeof url !== "string") {
      return new Response(JSON.stringify({ error: "url required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    let target: URL;
    try { target = new URL(url); } catch {
      return new Response(JSON.stringify({ error: "invalid url" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // SSRF guards: only http(s), block private/loopback/link-local hosts.
    if (target.protocol !== "http:" && target.protocol !== "https:") {
      return new Response(JSON.stringify({ error: "unsupported scheme" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (isBlockedHost(target.hostname)) {
      return new Response(JSON.stringify({ error: "blocked host" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const res = await fetch(target.toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; SotasBot/1.0; +https://sotas.app)",
        "Accept": "text/html,application/xhtml+xml",
      },
      redirect: "manual", // follow manually to re-validate each hop
    });
    // If redirected, re-validate the Location header against SSRF rules (one hop allowed).
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) {
        return new Response(JSON.stringify({ error: "redirect without location" }), {
          status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      let next: URL;
      try { next = new URL(loc, target); } catch {
        return new Response(JSON.stringify({ error: "invalid redirect" }), {
          status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if ((next.protocol !== "http:" && next.protocol !== "https:") || isBlockedHost(next.hostname)) {
        return new Response(JSON.stringify({ error: "blocked redirect" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const res2 = await fetch(next.toString(), {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; SotasBot/1.0; +https://sotas.app)",
          "Accept": "text/html,application/xhtml+xml",
        },
        redirect: "manual",
      });
      // Disallow any further redirects — one validated hop only.
      if (res2.status >= 300 && res2.status < 400) {
        return new Response(JSON.stringify({ error: "too many redirects" }), {
          status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      target = next;
      const html = (await res2.text()).slice(0, 200_000);
      return buildResponse(html, target);
    }
    const html = (await res.text()).slice(0, 200_000);
    return buildResponse(html, target);
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function buildResponse(html: string, target: URL): Response {
  const title = decode(pick(html, [
    /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']+)["']/i,
    /<title[^>]*>([^<]+)<\/title>/i,
  ]));
  const description = decode(pick(html, [
    /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+name=["']twitter:description["'][^>]+content=["']([^"']+)["']/i,
  ]));
  let image = decode(pick(html, [
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
  ]));
  if (image && image.startsWith("/")) image = `${target.origin}${image}`;
  const siteName = decode(pick(html, [
    /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i,
  ])) ?? target.hostname;
  return new Response(
    JSON.stringify({ title, description, image, siteName, url: target.toString() }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}
