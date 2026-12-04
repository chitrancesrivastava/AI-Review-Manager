import { GoogleGenAI, Type } from '@google/genai';
import { config, isGeminiConfigured } from '../config.js';
import type {
  BusinessProfile,
  CustomerReview,
  DetectedLanguage,
  ReviewAnalysis,
  RiskLevel,
  SentimentType,
  TaskPriority,
  UrgencyLevel,
  WeeklyReport,
} from '../../shared/types.js';

let aiClient: GoogleGenAI | null = null;

function getClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: config.geminiApiKey });
  }
  return aiClient;
}

const HIGH_RISK_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /food\s*poison|stomach|vomit|diarrhea|hospital|sick|illness|expired|cockroach|insect|hair in|worm/i,
    reason: 'Potential food poisoning / health or contamination hazard',
  },
  {
    pattern: /medical|doctor|prescription|wrong\s*medicine|allergy|bleeding|infection|negligence|clinic/i,
    reason: 'Medical / clinical safety concern',
  },
  {
    pattern: /legal|lawyer|court|police|consumer\s*forum|fssai|sue|complaint\s*authority|fraud|scam/i,
    reason: 'Legal, regulatory, or formal escalation threat',
  },
  {
    pattern: /safety|unsafe|harass|assault|theft|stolen|fire|injury|slip|burn/i,
    reason: 'Customer safety or security incident',
  },
  {
    pattern: /refund|double\s*charg|overcharg|chargeback|bank\s*dispute|paise\s*wapas|kat\s*gaye|upi\s*fail/i,
    reason: 'Refund or billing dispute requiring financial verification',
  },
];

function detectRiskHeuristics(text: string): {
  riskLevel: RiskLevel;
  riskReasons: string[];
  requiresManualApproval: boolean;
} {
  const matchedReasons = HIGH_RISK_PATTERNS.filter((p) => p.pattern.test(text)).map((p) => p.reason);
  if (matchedReasons.length > 0) {
    return {
      riskLevel: 'high',
      riskReasons: matchedReasons,
      requiresManualApproval: true,
    };
  }
  if (/billing|extra|wrong\s*bill|wait|rude|badtameez/i.test(text)) {
    return {
      riskLevel: 'medium',
      riskReasons: ['Service quality or billing accuracy concern'],
      requiresManualApproval: false,
    };
  }
  return {
    riskLevel: 'low',
    riskReasons: [],
    requiresManualApproval: false,
  };
}

function detectLanguageHeuristic(text: string): DetectedLanguage {
  if (/[\u0900-\u097F]/.test(text)) return 'Hindi';
  const hinglishWords =
    /\b(hai|nahi|tha|thi|the|bahut|bhi|aaya|kiya|karne|mein|kya|aur|par|toh|achha|bura|khana|paani|bhai|yaar|bilkul|shukriya|dhanyavaad|maafi|thanda|ganda|bekar|mast|ekdum|zyada|thoda|mushkil|behtar)\b/i;
  if (hinglishWords.test(text)) return 'Hinglish';
  return 'English';
}

function fallbackAnalyzeReview(review: CustomerReview): ReviewAnalysis {
  const text = review.comment || '';
  const detectedLanguage = detectLanguageHeuristic(text);
  const risk = detectRiskHeuristics(text);

  let sentiment: SentimentType = 'Neutral';
  if (review.rating >= 4) sentiment = 'Positive';
  else if (review.rating <= 2) sentiment = 'Negative';

  const emotions: string[] = [];
  if (sentiment === 'Positive') emotions.push('Satisfied', 'Appreciative');
  else if (risk.riskLevel === 'high') emotions.push('Alarmed', 'Angry');
  else if (sentiment === 'Negative') emotions.push('Frustrated', 'Disappointed');
  else emotions.push('Mixed');

  const urgency: UrgencyLevel =
    risk.riskLevel === 'high'
      ? 'Critical'
      : sentiment === 'Negative'
        ? 'High'
        : sentiment === 'Neutral'
          ? 'Medium'
          : 'Low';

  const mainComplaint =
    sentiment === 'Positive'
      ? null
      : text.length > 90
        ? `${text.slice(0, 88).trim()}...`
        : text;

  const recommendedActions =
    sentiment === 'Positive'
      ? []
      : [
          {
            problemDescription: mainComplaint || 'Customer dissatisfaction reported in review',
            suggestedSolution:
              risk.riskLevel === 'high'
                ? 'Escalate immediately to store owner and QA lead for root-cause audit.'
                : 'Review shift logs with floor manager and brief team during daily huddle.',
            department: risk.riskLevel === 'high' ? 'Management & QA' : 'Operations & Service',
            priority: (risk.riskLevel === 'high' ? 'critical' : 'high') as TaskPriority,
          },
        ];

  return {
    sentiment,
    emotions,
    mainComplaint,
    secondaryComplaints: [],
    detectedLanguage,
    urgency,
    riskLevel: risk.riskLevel,
    riskReasons: risk.riskReasons,
    requiresManualApproval: risk.requiresManualApproval,
    recommendedActions,
    analyzedAt: new Date().toISOString(),
  };
}

export async function analyzeReviewWithGemini(
  review: CustomerReview,
  business: BusinessProfile
): Promise<{ analysis: ReviewAnalysis; usedLiveGemini: boolean }> {
  const client = getClient();
  const heuristicRisk = detectRiskHeuristics(review.comment);

  if (!client) {
    return { analysis: fallbackAnalyzeReview(review), usedLiveGemini: false };
  }

  try {
    const prompt = `Analyze this customer review for "${business.businessName}" (Business Type: ${business.businessType}, City: ${business.city}).

Reviewer: ${review.reviewerName}
Rating: ${review.rating}/5
Review Text: """${review.comment}"""

Requirements:
1. Detect sentiment: Positive, Negative, or Neutral.
2. Identify 1-3 customer emotions (e.g., Frustrated, Delighted, Alarmed, Disappointed).
3. Extract mainComplaint (null if purely positive) and secondaryComplaints (array of short phrases).
4. Detect language accurately as "English", "Hindi" (Devanagari script), or "Hinglish" (Hindi/Urdu words written in Latin/Roman script mixed with English).
5. Assess urgency: Low, Medium, High, or Critical.
6. Smart Risk Detection: Flag riskLevel as "high" and requiresManualApproval as true if the review mentions ANY food poisoning, medical issues, safety hazards, hygiene contamination, legal/regulatory threats, or refund/payment disputes.
7. Suggest 0-2 concrete recommendedActions with problemDescription, suggestedSolution, department, and priority (critical, high, medium, low).`;

    const response = await client.models.generateContent({
      model: config.geminiModel,
      contents: prompt,
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            sentiment: { type: Type.STRING, enum: ['Positive', 'Negative', 'Neutral'] },
            emotions: { type: Type.ARRAY, items: { type: Type.STRING } },
            mainComplaint: { type: Type.STRING, nullable: true },
            secondaryComplaints: { type: Type.ARRAY, items: { type: Type.STRING } },
            detectedLanguage: { type: Type.STRING, enum: ['English', 'Hindi', 'Hinglish'] },
            urgency: { type: Type.STRING, enum: ['Low', 'Medium', 'High', 'Critical'] },
            riskLevel: { type: Type.STRING, enum: ['low', 'medium', 'high'] },
            riskReasons: { type: Type.ARRAY, items: { type: Type.STRING } },
            requiresManualApproval: { type: Type.BOOLEAN },
            recommendedActions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  problemDescription: { type: Type.STRING },
                  suggestedSolution: { type: Type.STRING },
                  department: { type: Type.STRING },
                  priority: { type: Type.STRING, enum: ['critical', 'high', 'medium', 'low'] },
                },
                required: ['problemDescription', 'suggestedSolution', 'department', 'priority'],
              },
            },
          },
          required: [
            'sentiment',
            'emotions',
            'secondaryComplaints',
            'detectedLanguage',
            'urgency',
            'riskLevel',
            'riskReasons',
            'requiresManualApproval',
            'recommendedActions',
          ],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');

    // Enforce deterministic safety floor: never downgrade a high-risk safety keyword match
    const finalRiskLevel: RiskLevel =
      heuristicRisk.riskLevel === 'high' || parsed.riskLevel === 'high'
        ? 'high'
        : parsed.riskLevel || heuristicRisk.riskLevel;
    const mergedRiskReasons = Array.from(
      new Set([...(parsed.riskReasons || []), ...heuristicRisk.riskReasons])
    );

    const analysis: ReviewAnalysis = {
      sentiment: parsed.sentiment || 'Neutral',
      emotions: Array.isArray(parsed.emotions) ? parsed.emotions : [],
      mainComplaint: parsed.mainComplaint || null,
      secondaryComplaints: Array.isArray(parsed.secondaryComplaints)
        ? parsed.secondaryComplaints
        : [],
      detectedLanguage: parsed.detectedLanguage || detectLanguageHeuristic(review.comment),
      urgency: finalRiskLevel === 'high' ? 'Critical' : parsed.urgency || 'Medium',
      riskLevel: finalRiskLevel,
      riskReasons: mergedRiskReasons,
      requiresManualApproval:
        finalRiskLevel === 'high' || Boolean(parsed.requiresManualApproval),
      recommendedActions: Array.isArray(parsed.recommendedActions)
        ? parsed.recommendedActions
        : [],
      analyzedAt: new Date().toISOString(),
    };

    return { analysis, usedLiveGemini: true };
  } catch (error) {
    if (!config.isProduction) {
      console.error(
        'Gemini analyzeReview fallback:',
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
    return { analysis: fallbackAnalyzeReview(review), usedLiveGemini: false };
  }
}

function fallbackGenerateReply(
  review: CustomerReview,
  business: BusinessProfile,
  targetLanguage: DetectedLanguage
): string {
  const firstName = review.reviewerName.split(' ')[0] || 'Guest';
  const isPositive = review.rating >= 4;

  if (targetLanguage === 'Hindi') {
    if (isPositive) {
      return `नमस्ते ${firstName} जी, ${business.businessName} में आपके शानदार अनुभव को साझा करने के लिए बहुत-बहुत धन्यवाद! आपकी सराहना हमारी पूरी टीम के लिए प्रेरणा है। जल्द ही फिर स्वागत करने की उम्मीद करते हैं।`;
    }
    return `नमस्ते ${firstName} जी, आपके अनुभव में हुई असुविधा के लिए हम हृदय से क्षमा चाहते हैं। आपने जो समस्या बताई है, उसे हमने गंभीरता से लिया है और संबंधित टीम के साथ तुरंत साझा किया है। कृपया हमारी लिस्टेड हेल्पलाइन पर संपर्क करें ताकि हम विवरण समझकर आपकी सहायता कर सकें।`;
  }

  if (targetLanguage === 'Hinglish') {
    if (isPositive) {
      return `Namaste ${firstName} ji, ${business.businessName} ko apna feedback dene ke liye bahut shukriya! Humein khushi hui ki aapko humara service aur experience pasand aaya. Agli baar phir se aapka swagat karne ka intezaar rahega.`;
    }
    return `Namaste ${firstName} ji, aapke recent visit par jo inconvenience hui uske liye hum dil se maafi chahte hain. Aapki feedback hamare liye bahut important hai — humne concerned team ko turant inform kar diya hai taaki is issue ko fix kiya ja sake. Please humare listed business number par call karein taaki hum aapse directly baat kar sakein.`;
  }

  if (isPositive) {
    return `Thank you so much, ${firstName}! We are delighted you had a great experience at ${business.businessName}. Your kind words mean a lot to our team, and we look forward to welcoming you back soon.`;
  }

  return `Dear ${firstName}, thank you for sharing your honest feedback, and we sincerely apologize that your experience at ${business.businessName} fell short of expectations. We take these concerns seriously and have shared them directly with our operations team for immediate review. Please reach out to our manager via our listed business contact so we can follow up with you personally.`;
}

export async function generateReplyWithGemini(
  review: CustomerReview,
  business: BusinessProfile,
  options?: {
    tone?: string;
    matchCustomerLanguage?: boolean;
    customGuidance?: string;
  }
): Promise<{ reply: string; languageUsed: DetectedLanguage; usedLiveGemini: boolean }> {
  const detectedLang =
    review.analysis?.detectedLanguage || detectLanguageHeuristic(review.comment);
  const targetLanguage: DetectedLanguage =
    options?.matchCustomerLanguage === false ? 'English' : detectedLang;

  const client = getClient();
  if (!client) {
    return {
      reply: fallbackGenerateReply(review, business, targetLanguage),
      languageUsed: targetLanguage,
      usedLiveGemini: false,
    };
  }

  try {
    const toneLabel = options?.tone || business.defaultReplyTone || 'warm_professional';
    const prompt = `You are writing an official Google Business Profile owner reply for "${business.businessName}" (${business.businessType} in ${business.city}).

Customer Name: ${review.reviewerName}
Star Rating: ${review.rating}/5
Review Text: """${review.comment}"""
Detected Language: ${detectedLang}
Target Reply Language: ${targetLanguage}
Tone: ${toneLabel}
${options?.customGuidance ? `Owner Custom Note: ${options.customGuidance}` : ''}

STRICT SAFETY & STYLE RULES:
- Match the Target Reply Language naturally:
  * If "Hinglish": write natural, polite Indian Hinglish in Roman script (e.g., "Namaste Rohan ji, ...").
  * If "Hindi": write polite, natural Hindi in Devanagari script.
  * If "English": write natural, empathetic English.
- Acknowledge the specific details in the customer's review without sounding robotic.
- NEVER invent or promise refunds, discounts, vouchers, free meals, complimentary services, or financial compensation.
- If the complaint is severe (food safety, medical, billing dispute), apologize empathetically, confirm internal team escalation, and invite them to contact the manager via the business's listed phone/email without admitting legal liability.
- Keep length between 45 and 95 words. Output ONLY the reply text.`;

    const response = await client.models.generateContent({
      model: config.geminiModel,
      contents: prompt,
      config: { temperature: 0.45 },
    });

    const text = (response.text || '').trim().replace(/^["']|["']$/g, '');
    if (!text) {
      throw new Error('Empty response from Gemini');
    }

    return { reply: text, languageUsed: targetLanguage, usedLiveGemini: true };
  } catch (error) {
    if (!config.isProduction) {
      console.error(
        'Gemini generateReply fallback:',
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
    return {
      reply: fallbackGenerateReply(review, business, targetLanguage),
      languageUsed: targetLanguage,
      usedLiveGemini: false,
    };
  }
}

export async function generateWeeklyReportWithGemini(
  reviews: CustomerReview[],
  business: BusinessProfile
): Promise<{
  report: Omit<WeeklyReport, 'id' | 'businessId' | 'createdAt'>;
  usedLiveGemini: boolean;
}> {
  const recent = reviews.slice(0, 25);
  const totalReviews = recent.length;
  const avgRating =
    totalReviews > 0
      ? Number((recent.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(2))
      : 0;

  const positive = recent.filter((r) => (r.analysis?.sentiment || (r.rating >= 4 ? 'Positive' : r.rating <= 2 ? 'Negative' : 'Neutral')) === 'Positive').length;
  const negative = recent.filter((r) => (r.analysis?.sentiment || (r.rating >= 4 ? 'Positive' : r.rating <= 2 ? 'Negative' : 'Neutral')) === 'Negative').length;
  const neutral = Math.max(0, totalReviews - positive - negative);

  const weekEnd = new Date().toISOString().slice(0, 10);
  const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const client = getClient();
  if (!client || totalReviews === 0) {
    const complaintMap = new Map<string, { count: number; dept: string }>();
    for (const r of recent) {
      if (r.analysis?.mainComplaint) {
        const key = r.analysis.mainComplaint;
        const dept = r.analysis.recommendedActions?.[0]?.department || 'Operations';
        const prev = complaintMap.get(key) || { count: 0, dept };
        complaintMap.set(key, { count: prev.count + 1, dept });
      }
    }

    const topComplaints = Array.from(complaintMap.entries())
      .slice(0, 3)
      .map(([topic, info]) => ({
        topic,
        count: info.count,
        department: info.dept,
        impact: 'Observed directly in recent customer reviews',
      }));

    const positiveReviews = recent.filter((r) => r.rating >= 4);
    const positiveHighlights = positiveReviews.slice(0, 2).map((r) => ({
      theme: `${r.rating}-star guest praise (${r.analysis?.detectedLanguage || 'English'})`,
      count: 1,
      quote: r.comment.slice(0, 110),
    }));

    return {
      report: {
        weekLabel: `Report (${weekStart} to ${weekEnd})`,
        weekStart,
        weekEnd,
        totalReviews,
        avgRating,
        sentimentBreakdown: { positive, neutral, negative },
        topComplaints,
        positiveHighlights,
        executiveSummary:
          totalReviews === 0
            ? 'No reviews synced yet. Connect Google Business Profile or sync reviews to generate insights.'
            : `Analyzed ${totalReviews} customer reviews for ${business.businessName} with an average rating of ${avgRating}/5 (${positive} positive, ${neutral} neutral, ${negative} negative). Prioritize resolving flagged operational complaints and maintaining high-rated hospitality standards.`,
        recommendations: [
          'Address all high-risk and critical complaints inside the Action Center within 24 hours.',
          'Monitor weekend peak-hour wait times and staff responsiveness.',
          'Approve and publish personalized replies in the customer’s native language (Hindi/Hinglish/English).',
        ],
      },
      usedLiveGemini: false,
    };
  }

  try {
    const digest = recent
      .map(
        (r) =>
          `[${r.rating}★ | ${r.analysis?.detectedLanguage || 'Unknown'} | ${r.analysis?.riskLevel || 'low'} risk] ${r.reviewerName}: ${r.comment}`
      )
      .join('\n');

    const prompt = `Generate a concise weekly business intelligence report for "${business.businessName}" (${business.businessType}) based ONLY on these actual customer reviews:

${digest}

Return structured JSON with:
- executiveSummary (2-3 sentences summarizing real patterns, never fabricate facts)
- topComplaints (up to 4 recurring issues with topic, count, department, impact)
- positiveHighlights (up to 3 strengths with theme, count, and short verbatim quote from the reviews above)
- recommendations (3-4 actionable operational improvements grounded in the reviews)`;

    const response = await client.models.generateContent({
      model: config.geminiModel,
      contents: prompt,
      config: {
        temperature: 0.25,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveSummary: { type: Type.STRING },
            topComplaints: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  topic: { type: Type.STRING },
                  count: { type: Type.INTEGER },
                  department: { type: Type.STRING },
                  impact: { type: Type.STRING },
                },
                required: ['topic', 'count', 'department', 'impact'],
              },
            },
            positiveHighlights: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  theme: { type: Type.STRING },
                  count: { type: Type.INTEGER },
                  quote: { type: Type.STRING },
                },
                required: ['theme', 'count', 'quote'],
              },
            },
            recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['executiveSummary', 'topComplaints', 'positiveHighlights', 'recommendations'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    return {
      report: {
        weekLabel: `AI Weekly Summary (${weekStart} → ${weekEnd})`,
        weekStart,
        weekEnd,
        totalReviews,
        avgRating,
        sentimentBreakdown: { positive, neutral, negative },
        topComplaints: parsed.topComplaints || [],
        positiveHighlights: parsed.positiveHighlights || [],
        executiveSummary: parsed.executiveSummary || 'Weekly report generated from synced reviews.',
        recommendations: parsed.recommendations || [],
      },
      usedLiveGemini: true,
    };
  } catch (error) {
    if (!config.isProduction) {
      console.error(
        'Gemini weekly report fallback:',
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
    return {
      report: {
        weekLabel: `Summary (${weekStart} → ${weekEnd})`,
        weekStart,
        weekEnd,
        totalReviews,
        avgRating,
        sentimentBreakdown: { positive, neutral, negative },
        topComplaints: [],
        positiveHighlights: [],
        executiveSummary: `Analyzed ${totalReviews} reviews with an average rating of ${avgRating}/5.`,
        recommendations: ['Review negative feedback in Action Center and assign owners.'],
      },
      usedLiveGemini: false,
    };
  }
}
