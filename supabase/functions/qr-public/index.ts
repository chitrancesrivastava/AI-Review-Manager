import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  analyzeReviewText,
  generateFirstPersonReviewFromSelections,
  generateSafeReviewReply,
  sanitizeHumanReviewText,
} from "./analyzer.ts";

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

async function generateWithGeminiSecret(
  geminiKey: string,
  input: {
    businessName: string;
    businessType?: string;
    emotion: string;
    rating: number;
    experiences: Array<{ label: string; sentiment: "positive" | "neutral" | "negative" }>;
    language: "English" | "Hindi" | "Hinglish";
  }
): Promise<string | null> {
  const posList = input.experiences
    .filter((e) => e.sentiment === "positive")
    .map((e) => e.label);
  const neuList = input.experiences
    .filter((e) => e.sentiment === "neutral")
    .map((e) => e.label);
  const negList = input.experiences
    .filter((e) => e.sentiment === "negative")
    .map((e) => e.label);

  const langInstruction =
    input.language === "Hindi"
      ? "Write strictly in natural everyday Devanagari Hindi, like an Indian customer texting or leaving a quick Google review."
      : input.language === "Hinglish"
        ? "Write strictly in natural everyday Romanized Hinglish (simple Hindi words mixed with English in Latin script, how people casually review on Google)."
        : "Write strictly in simple, everyday conversational English, like a real customer typing on Google Maps on their phone.";

  const prompt = `Write a short, natural first-person Google review (2 to 3 short sentences, plain text only) for "${input.businessName}" (${input.businessType || "Local Business"}).

Customer Selections (stick strictly to these facts, do NOT invent details):
- Emotion: ${input.emotion}
- Star Rating: ${input.rating}/5
- Good points: ${posList.length > 0 ? posList.join(", ") : "None specified"}
- Okay / average points: ${neuList.length > 0 ? neuList.join(", ") : "None specified"}
- Needs improvement: ${negList.length > 0 ? negList.join(", ") : "None specified"}

Strict writing style rules:
1. ${langInstruction}
2. Sound completely human and casual, NOT like an AI assistant or marketing copy.
3. NEVER use em-dashes (—), en-dashes (–), hyphens as pauses ( - ), semicolons (;), hashtags, emojis, bullet points, or quotation marks.
4. Keep commas minimal and natural. Prefer short direct sentences instead of long comma-heavy clauses.
5. NEVER use stiff AI phrases like "Overall", "However", "Furthermore", "truly stood out", "made my visit memorable", "fell below expectations", "needs attention", or "worth noting".
6. NEVER include rating text like "(4/5 stars)" or "5 out of 5" in the review body.
7. Mention both good and negative points honestly if both are present.
8. NEVER invent dish names, staff names, wait times, prices, or events that were not listed above.`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      geminiKey
    )}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.65,
          maxOutputTokens: 220,
        },
      }),
    }
  );

  if (!res.ok) return null;
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  return text ? sanitizeHumanReviewText(text) : null;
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

  let payload: Record<string, unknown>;
  try {
    payload = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const action = typeof payload.action === "string" ? payload.action : "";

  if (action === "generate-review") {
    const businessName =
      typeof payload.businessName === "string" ? payload.businessName.trim().slice(0, 120) : "our store";
    const businessType =
      typeof payload.businessType === "string" ? payload.businessType.trim().slice(0, 60) : "Local Business";
    const emotion =
      typeof payload.emotion === "string" ? payload.emotion.trim().slice(0, 40) : "Satisfied";
    const parsedRating = Number(payload.rating);
    if (!Number.isFinite(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      return jsonResponse({ error: "Valid rating (1-5) is required" }, 400);
    }
    const rating = Math.round(parsedRating);
    const rawLang = payload.language;
    const language: "English" | "Hindi" | "Hinglish" =
      rawLang === "Hindi" || rawLang === "Hinglish" ? rawLang : "English";

    const rawExp = Array.isArray(payload.experiences) ? payload.experiences : [];
    const experiences = rawExp
      .slice(0, 10)
      .map((item) => {
        const obj = (item || {}) as Record<string, unknown>;
        const label = typeof obj.label === "string" ? obj.label.trim().slice(0, 60) : "";
        const sentiment: "positive" | "neutral" | "negative" =
          obj.sentiment === "negative" || obj.sentiment === "neutral" ? obj.sentiment : "positive";
        return { label, sentiment };
      })
      .filter((e) => e.label.length > 0);

    const variation = Number.isFinite(Number(payload.variation)) ? Number(payload.variation) : 0;

    const geminiKey = (Deno.env.get("GEMINI_API_KEY") || "").trim();
    if (geminiKey) {
      try {
        const aiText = await generateWithGeminiSecret(geminiKey, {
          businessName,
          businessType,
          emotion,
          rating,
          experiences,
          language,
        });
        if (aiText) {
          return jsonResponse({ reviewText: aiText, usedLiveGemini: true });
        }
      } catch {
        // Fall through cleanly to deterministic zero-fabrication generator
      }
    }

    const reviewText = generateFirstPersonReviewFromSelections({
      businessName,
      businessType,
      emotion,
      rating,
      experiences,
      language,
      variation,
    });
    return jsonResponse({ reviewText, usedLiveGemini: false });
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  if (action === "scan") {
    const slug = typeof payload.slug === "string" ? payload.slug.trim() : "";
    if (!slug || slug.length > 120) {
      return jsonResponse({ error: "Invalid QR slug" }, 400);
    }
    const { error } = await supabaseAdmin.rpc("increment_qr_scan", { p_slug: slug });
    if (error) return jsonResponse({ error: error.message }, 500);
    return jsonResponse({ ok: true });
  }

  if (action === "update-feedback") {
    const submissionId = typeof payload.submissionId === "string" ? payload.submissionId.trim() : "";
    const feedbackText = typeof payload.feedbackText === "string" ? payload.feedbackText.trim() : "";
    if (!UUID_REGEX.test(submissionId) || !feedbackText || feedbackText.length > 4000) {
      return jsonResponse({ error: "Invalid submissionId or feedbackText" }, 400);
    }
    const { error } = await supabaseAdmin
      .from("qr_voice_submissions")
      .update({ feedback_text: feedbackText })
      .eq("id", submissionId);
    if (error) return jsonResponse({ error: error.message }, 500);
    return jsonResponse({ ok: true });
  }

  if (action === "continued") {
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

  if (action === "promote") {
    const submissionId = typeof payload.submissionId === "string" ? payload.submissionId.trim() : "";
    if (!UUID_REGEX.test(submissionId)) {
      return jsonResponse({ error: "Invalid submissionId" }, 400);
    }
    const parsedRating = Number(payload.rating ?? 5);
    const safeRating = Number.isFinite(parsedRating)
      ? Math.max(1, Math.min(5, Math.round(parsedRating)))
      : 5;

    const updatedFeedbackText =
      typeof payload.feedbackText === "string" ? payload.feedbackText.trim() : "";
    if (updatedFeedbackText && updatedFeedbackText.length <= 4000) {
      await supabaseAdmin
        .from("qr_voice_submissions")
        .update({ feedback_text: updatedFeedbackText })
        .eq("id", submissionId);
    }

    const { error: promoteErr } = await supabaseAdmin.rpc("promote_qr_submission_to_review", {
      p_submission_id: submissionId,
      p_rating: safeRating,
    });
    if (promoteErr) return jsonResponse({ error: promoteErr.message }, 500);

    const { data: subRow } = await supabaseAdmin
      .from("qr_voice_submissions")
      .select("business_id, feedback_text, customer_name, original_language, rating")
      .eq("id", submissionId)
      .maybeSingle();

    if (subRow) {
      const { data: bizRow } = await supabaseAdmin
        .from("businesses")
        .select("business_name, default_reply_tone")
        .eq("id", subRow.business_id)
        .maybeSingle();

      const reviewRating = Number(subRow.rating || safeRating);
      const reviewerName = (subRow.customer_name || "").trim() || "QR Customer";
      const comment = String(subRow.feedback_text || "");

      const analysis = analyzeReviewText({
        reviewerName,
        rating: reviewRating,
        comment,
      });

      const { reply } = generateSafeReviewReply(
        {
          reviewerName,
          rating: reviewRating,
          comment,
          analysis,
        },
        {
          tone: bizRow?.default_reply_tone || "warm_professional",
          matchCustomerLanguage: true,
          businessName: bizRow?.business_name || undefined,
        }
      );

      await supabaseAdmin
        .from("reviews")
        .update({
          rating: reviewRating,
          comment,
          sentiment: analysis.sentiment,
          emotions: analysis.emotions,
          main_complaint: analysis.mainComplaint,
          secondary_complaints: analysis.secondaryComplaints,
          detected_language: analysis.detectedLanguage,
          urgency: analysis.urgency,
          risk_level: analysis.riskLevel,
          risk_reasons: analysis.riskReasons,
          requires_manual_approval: analysis.requiresManualApproval,
          recommended_actions: analysis.recommendedActions,
          analyzed_at: analysis.analyzedAt,
          ai_draft_reply: reply,
          reply_status: "draft_ready",
          updated_at: new Date().toISOString(),
        })
        .eq("business_id", subRow.business_id)
        .eq("google_review_id", `qr-${submissionId}`);
    }

    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: "Unsupported action" }, 400);
});
