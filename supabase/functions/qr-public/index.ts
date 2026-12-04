import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Server configuration missing" }, 500);
  }

  let payload: {
    action?: string;
    slug?: string;
    submissionId?: string;
    rating?: number;
  };

  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  if (payload.action === "scan") {
    const slug = typeof payload.slug === "string" ? payload.slug.trim() : "";
    if (!slug || slug.length > 120) {
      return jsonResponse({ error: "Invalid QR slug" }, 400);
    }
    const { error } = await supabaseAdmin.rpc("increment_qr_scan", { p_slug: slug });
    if (error) return jsonResponse({ error: error.message }, 500);
    return jsonResponse({ ok: true });
  }

  if (payload.action === "continued") {
    const submissionId = typeof payload.submissionId === "string" ? payload.submissionId.trim() : "";
    if (!UUID_REGEX.test(submissionId)) {
      return jsonResponse({ error: "Invalid submissionId" }, 400);
    }
    const { error } = await supabaseAdmin.rpc("mark_qr_continued_to_google", {
      p_submission_id: submissionId,
    });
    if (error) return jsonResponse({ error: error.message }, 500);
    return jsonResponse({ ok: true });
  }

  if (payload.action === "promote") {
    const submissionId = typeof payload.submissionId === "string" ? payload.submissionId.trim() : "";
    if (!UUID_REGEX.test(submissionId)) {
      return jsonResponse({ error: "Invalid submissionId" }, 400);
    }
    const parsedRating = Number(payload.rating ?? 5);
    const safeRating = Number.isFinite(parsedRating)
      ? Math.max(1, Math.min(5, Math.round(parsedRating)))
      : 5;

    const { error } = await supabaseAdmin.rpc("promote_qr_submission_to_review", {
      p_submission_id: submissionId,
      p_rating: safeRating,
    });
    if (error) return jsonResponse({ error: error.message }, 500);
    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: "Unsupported action" }, 400);
});
