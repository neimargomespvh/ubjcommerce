/**
 * UbjCommerce — Proxy fiscal (Focus NFe + Nuvem Fiscal)
 *
 * Secrets:
 *   FOCUSNFE_TOKEN
 *   NUVEMFISCAL_CLIENT_ID
 *   NUVEMFISCAL_CLIENT_SECRET
 *   NUVEMFISCAL_TOKEN (opcional)
 *
 * Paths (after /functions/v1/fiscal-proxy):
 *   /focus/homo/v2/...
 *   /focus/prod/v2/...
 *   /nuvem/sandbox/...
 *   /nuvem/prod/...
 *   /nuvem/auth/oauth/token
 */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-upstream-authorization",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function restAfterMarker(pathname: string, marker: string): string[] {
  const parts = pathname.split("/").filter(Boolean);
  const idx = parts.findIndex((p) => p === marker);
  return idx >= 0 ? parts.slice(idx + 1) : parts;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }

  if (!req.headers.get("Authorization")?.startsWith("Bearer ")) {
    return json(401, { error: "missing_authorization" });
  }

  const url = new URL(req.url);
  const rest = restAfterMarker(url.pathname, "fiscal-proxy");
  if (rest.length < 2) {
    return json(400, {
      error: "bad_path",
      hint: "/focus/homo/v2/..., /nuvem/prod/..., /nuvem/auth/oauth/token",
    });
  }

  const [provider, second, ...tail] = rest;

  try {
    if (provider === "focus") {
      const token = Deno.env.get("FOCUSNFE_TOKEN")?.trim();
      if (!token) return json(503, { error: "focus_token_not_configured" });
      if (second !== "homo" && second !== "prod") {
        return json(400, { error: "focus_env_invalid", expected: "homo|prod" });
      }
      const host =
        second === "prod"
          ? "https://api.focusnfe.com.br"
          : "https://homologacao.focusnfe.com.br";
      const sub = tail.length ? "/" + tail.join("/") : "";
      const target = `${host}${sub}${url.search}`;
      const body = ["POST", "PUT", "PATCH"].includes(req.method)
        ? await req.text()
        : undefined;
      const upstream = await fetch(target, {
        method: req.method,
        headers: {
          Authorization: "Basic " + btoa(token + ":"),
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body,
      });
      const text = await upstream.text();
      return new Response(text, {
        status: upstream.status,
        headers: {
          ...cors,
          "Content-Type":
            upstream.headers.get("Content-Type") || "application/json",
        },
      });
    }

    if (provider === "nuvem") {
      if (second === "auth") {
        const clientId = Deno.env.get("NUVEMFISCAL_CLIENT_ID")?.trim();
        const clientSecret = Deno.env.get("NUVEMFISCAL_CLIENT_SECRET")?.trim();
        if (!clientId || !clientSecret) {
          return json(503, { error: "nuvem_oauth_not_configured" });
        }
        let scope = "nfce nfe empresa";
        try {
          const ct = req.headers.get("content-type") || "";
          if (ct.includes("application/x-www-form-urlencoded")) {
            const t = await req.text();
            const params = new URLSearchParams(t);
            scope = params.get("scope") || scope;
          }
        } catch {
          /* default scope */
        }
        const body = new URLSearchParams({
          grant_type: "client_credentials",
          client_id: clientId,
          client_secret: clientSecret,
          scope,
        });
        const upstream = await fetch(
          "https://auth.nuvemfiscal.com.br/oauth/token",
          {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body,
          },
        );
        const text = await upstream.text();
        return new Response(text, {
          status: upstream.status,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }

      if (second !== "sandbox" && second !== "prod") {
        return json(400, { error: "nuvem_env_invalid", expected: "sandbox|prod|auth" });
      }
      const host =
        second === "prod"
          ? "https://api.nuvemfiscal.com.br"
          : "https://api.sandbox.nuvemfiscal.com.br";
      const sub = tail.length ? "/" + tail.join("/") : "";
      const target = `${host}${sub}${url.search}`;
      const staticToken = Deno.env.get("NUVEMFISCAL_TOKEN")?.trim();
      const upstreamAuth =
        req.headers.get("x-upstream-authorization") ||
        (staticToken ? `Bearer ${staticToken}` : "");
      if (!upstreamAuth) {
        return json(401, {
          error: "nuvem_token_required",
          hint: "Configure NUVEMFISCAL_TOKEN or send X-Upstream-Authorization",
        });
      }
      const body = ["POST", "PUT", "PATCH"].includes(req.method)
        ? await req.text()
        : undefined;
      const upstream = await fetch(target, {
        method: req.method,
        headers: {
          Authorization: upstreamAuth,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body,
      });
      const text = await upstream.text();
      return new Response(text, {
        status: upstream.status,
        headers: {
          ...cors,
          "Content-Type":
            upstream.headers.get("Content-Type") || "application/json",
        },
      });
    }

    return json(404, { error: "unknown_provider", provider });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return json(502, { error: "upstream_failed", message: msg });
  }
});
