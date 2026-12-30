/**
 * UbjCommerce — Validação de licença server-side
 *
 * GET/POST { company_key?: string, company_id?: string }
 * Usa service role para ler public.company_licenses
 *
 * Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (auto em Edge)
 */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function daysUntil(endDate: string): number {
  const [y, m, d] = endDate.slice(0, 10).split("-").map(Number);
  const end = new Date(y, m - 1, d, 0, 0, 0, 0);
  const n = new Date();
  const t = new Date(n.getFullYear(), n.getMonth(), n.getDate(), 0, 0, 0, 0);
  return Math.round((end.getTime() - t.getTime()) / 86400000);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }

  if (!req.headers.get("Authorization")?.startsWith("Bearer ")) {
    return json(401, { error: "missing_authorization" });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !serviceKey) {
    return json(503, { error: "supabase_env_missing" });
  }

  let companyKey = "";
  let companyId = "";
  try {
    if (req.method === "GET") {
      const u = new URL(req.url);
      companyKey = u.searchParams.get("company_key") || "";
      companyId = u.searchParams.get("company_id") || "";
    } else {
      const body = await req.json().catch(() => ({}));
      companyKey = String(body.company_key || body.companyKey || "");
      companyId = String(body.company_id || body.companyId || "");
    }
  } catch {
    return json(400, { error: "invalid_body" });
  }

  if (!companyKey && !companyId) {
    return json(400, { error: "company_key_or_id_required" });
  }

  const admin = createClient(supabaseUrl, serviceKey);
  let q = admin.from("company_licenses").select("*").limit(1);
  if (companyKey) q = q.eq("company_key", companyKey);
  else q = q.eq("company_id", companyId);

  const { data, error } = await q.maybeSingle();
  if (error) {
    return json(500, { error: "query_failed", message: error.message });
  }

  if (!data) {
    return json(200, {
      source: "server",
      found: false,
      level: "ok",
      message: "Sem registro de licença no servidor (modo local/legado).",
      daysRemaining: null,
      endDate: null,
      status: null,
      enforce: false,
    });
  }

  const end = data.contract_end as string | null;
  const status = String(data.status || "active");
  let level: "ok" | "warning" | "blocked" = "ok";
  let daysRemaining: number | null = end ? daysUntil(end) : null;
  let message = "Licença ativa.";

  if (status === "suspended") {
    level = "blocked";
    message = "Contrato suspenso no servidor.";
  } else if (status === "expired" || (daysRemaining !== null && daysRemaining <= 0)) {
    level = "blocked";
    message =
      daysRemaining === 0
        ? "Contrato vence hoje (servidor)."
        : `Contrato vencido no servidor${end ? ` em ${end}` : ""}.`;
  } else if (daysRemaining !== null && daysRemaining <= 3) {
    level = "warning";
    message = `Contrato vence em ${daysRemaining} dia(s) (servidor).`;
  } else if (end) {
    message = `Contrato válido até ${end} (${daysRemaining} dias).`;
  }

  return json(200, {
    source: "server",
    found: true,
    level,
    message,
    daysRemaining,
    endDate: end,
    status,
    planCode: data.plan_code,
    maxBranches: data.max_branches,
    maxTerminals: data.max_terminals,
    enforce: true,
    companyId: data.company_id,
    companyKey: data.company_key,
  });
});
