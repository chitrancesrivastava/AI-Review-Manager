export type SentimentType = 'Positive' | 'Negative' | 'Neutral';
export type DetectedLanguage = 'English' | 'Hindi' | 'Hinglish';
export type UrgencyLevel = 'Low' | 'Medium' | 'High' | 'Critical';
export type RiskLevel = 'low' | 'medium' | 'high';
export type TaskPriority = 'critical' | 'high' | 'medium' | 'low';
export interface ReviewAnalysis { sentiment: SentimentType; emotions: string[]; mainComplaint: string | null; secondaryComplaints: string[]; detectedLanguage: DetectedLanguage; urgency: UrgencyLevel; riskLevel: RiskLevel; riskReasons: string[]; requiresManualApproval: boolean; recommendedActions: Array<{ problemDescription: string; suggestedSolution: string; department: string; priority: TaskPriority }>; analyzedAt: string; }
export interface CustomerReview { reviewerName: string; rating: number; comment: string; analysis?: ReviewAnalysis; }

export type ReplyTargetLanguage =
  | DetectedLanguage
  | 'Tamil'
  | 'Telugu'
  | 'Kannada'
  | 'Marathi'
  | 'Bengali'
  | 'Gujarati'
  | 'Spanish'
  | 'Arabic';

const HINGLISH_STRONG_TOKENS = new Set([
  'bhai',
  'yaar',
  'achha',
  'accha',
  'bahut',
  'bohot',
  'thanda',
  'ganda',
  'gandagi',
  'safai',
  'khana',
  'khaana',
  'paani',
  'nahi',
  'nhi',
  'nai',
  'mein',
  'humne',
  'hamara',
  'hamari',
  'hamare',
  'aapka',
  'aapki',
  'aapke',
  'aap',
  'karwaya',
  'karne',
  'karna',
  'karen',
  'karein',
  'ekdum',
  'badhiya',
  'mast',
  'bekar',
  'thoda',
  'zyada',
  'jyada',
  'shukriya',
  'dhanyavaad',
  'maafi',
  'badtameez',
  'dhang',
  'mushkil',
  'behtar',
  'mehenga',
  'paise',
  'wapas',
  'lekin',
  'magar',
  'kyunki',
  'chahiye',
]);

const HINGLISH_CONTEXT_TOKENS = [
  'tha',
  'thi',
  'hai',
  'hain',
  'hota',
  'hoti',
  'aaya',
  'aaye',
  'gaya',
  'gaye',
  'bola',
  'bole',
  'kiya',
  'karo',
  'raha',
  'rahe',
  'rahi',
  'bhi',
  'toh',
  'aur',
  'par',
  'pe',
  'se',
  'ko',
  'ki',
  'ka',
  'ke',
  'hum',
  'kya',
  'kaise',
  'kaisa',
  'baat',
  'baad',
  'pehle',
  'bilkul',
  'bura',
  'kafi',
  'saath',
  'lag',
  'laga',
  'sahi',
  'galat',
  'dekhna',
  'dekhni',
  'milega',
  'log',
  'yahan',
  'wahan',
];

const HIGH_RISK_PATTERNS: Array<{ regex: RegExp; reason: string; dept: string }> = [
  {
    regex:
      /\b(food\s*poisoning|stomach\s*cramps|vomit\w*|diarrh\w*|hospital\w*|expired|contaminated|cockroach|insect|worm|hair\s+in\s+food)\b/i,
    reason: 'Food poisoning / health & hygiene risk',
    dept: 'Hygiene & QA',
  },
  {
    regex:
      /\b(fssai|consumer\s*(court|forum)|police|lawyer|legal|sue|lawsuit|complaint\s*authority|health\s*department)\b/i,
    reason: 'Regulatory / legal escalation threat',
    dept: 'Management & Legal',
  },
  {
    regex:
      /\b(medical\s*negligence|wrong\s*medicine|infection|injury|bleeding|unsafe|harass\w*|assault)\b/i,
    reason: 'Medical / physical safety concern',
    dept: 'Management & Safety',
  },
  {
    regex:
      /\b(double\s*charged|refund|chargeback|scam|fraud|stolen|overcharged|bank\s*dispute|upi\s*fail\w*)\b/i,
    reason: 'Refund dispute / financial claim',
    dept: 'Billing & Management',
  },
];

interface IssueDetector {
  id: string;
  match: (text: string, rating: number) => boolean;
  issue: string;
  department: string;
  priority: TaskPriority;
  solution: string;
  shortLabel: {
    en: string;
    hi: string;
    hinglish: string;
  };
}

const ISSUE_DETECTORS: IssueDetector[] = [
  {
    id: 'staff',
    match: (text) =>
      /\b(rude|impolite|arrogant|unfriendly|bad\s*attitude|poor\s*attitude|disrespect\w*|misbehav\w*|shouted|badtameez\w*|inattentive|ignored|unhelpful|dhang\s*se|bura\s*vyavahar)\b|स्टाफ.*खराब|बदतमीज|रूखा/i.test(
        text
      ) ||
      (/\b(staff|waiter|server|reception\w*|manager|cashier)\b/i.test(text) &&
        /\b(rude|attitude|behav\w*|slow|unwelcoming|careless|impolite)\b/i.test(text)),
    issue: 'Unprofessional or rude staff behaviour',
    department: 'Staff & Hospitality',
    priority: 'high',
    solution:
      'Coach front-line staff on courteous guest communication and review shift conduct with the floor supervisor.',
    shortLabel: {
      en: 'staff attitude',
      hi: 'स्टाफ का व्यवहार',
      hinglish: 'staff behaviour',
    },
  },
  {
    id: 'cleanliness',
    match: (text, rating) => {
      if (
        /\b(dirty|unclean|filthy|messy|untidy|stain\w*|stink\w*|smelly|foul\s*smell|dusty|sticky|ganda|gandagi|kachra)\b|गंदा|गंदगी/i.test(
          text
        )
      ) {
        return true;
      }
      const mentionsCleaning =
        /\b(clean|cleaning|cleanliness|hygien\w*|washroom|restroom|toilet|sanitiz\w*|safai)\b|सफाई|स्वच्छता/i.test(
          text
        );
      if (!mentionsCleaning) return false;
      const clearPraise =
        /\b(very|super|really|spotless|neat\s+and|extremely|well)\s+(clean|hygienic|maintained)\b|\b(clean|hygiene)\s+(was|is)\s+(great|good|awesome|nice|spotless|top)\b/i.test(
          text
        );
      if (clearPraise) return false;
      const negativeOrImproveCue =
        /\b(not|no|need|needs|see|check|improve|poor|bad|lack|less|issue|problem|attention|work\s+on|nahi|kam)\b|नहीं|कम|सुधार/i.test(
          text
        );
      return negativeOrImproveCue || rating <= 3;
    },
    issue: 'Cleanliness & hygiene standards need attention',
    department: 'Housekeeping & Hygiene',
    priority: 'high',
    solution:
      'Audit dining, table, and washroom cleaning checklists and schedule hourly sanitization rounds.',
    shortLabel: {
      en: 'cleanliness',
      hi: 'साफ-सफाई',
      hinglish: 'cleaning aur hygiene',
    },
  },
  {
    id: 'wait_time',
    match: (text) => {
      if (/\b(no\s+wait|zero\s+wait|worth\s+the\s+wait|fast\s+service|quick\s+service)\b/i.test(text)) {
        return false;
      }
      return /\b(wait\w*|slow\s+service|service\s+(was|is)\s+slow|very\s+slow|delay\w*|late\s+order|took\s+forever|\d+\s*(min|mins|minute|minutes|hr|hour)\s*wait|der\s+se|ghanta|bahut\s+slow)\b|देर|इंतजार|धीमी\s*सेवा/i.test(
        text
      );
    },
    issue: 'Extended waiting time / slow service pace',
    department: 'Operations & Service',
    priority: 'high',
    solution:
      'Audit peak-hour turnaround times and deploy backup floor/pass support during busy slots.',
    shortLabel: {
      en: 'service wait time',
      hi: 'प्रतीक्षा समय',
      hinglish: 'waiting time',
    },
  },
  {
    id: 'food_quality',
    match: (text) =>
      /\b(cold\s+(food|starter|dish|coffee|tea|meal|pizza|pasta|naan)|stale|bland|too\s+salty|tasteless|overcooked|undercooked|burnt|raw|spoiled|thanda\s+(khana|starter|aaya)|baasi|swad\s*nahi)\b|ठंडा|बासी|खराब\s*खाना/i.test(
        text
      ) ||
      (/\b(food|coffee|tea|drink|starter|meal|dish|taste)\b/i.test(text) &&
        /\b(bad|poor|terrible|worst|awful|mediocre|disappoint\w*|below\s+average|not\s+good|bekar|kharab)\b/i.test(
          text
        )),
    issue: 'Food / beverage quality or serving temperature inconsistency',
    department: 'Kitchen & Quality',
    priority: 'high',
    solution:
      'Audit kitchen pass-check temperature, freshness standards, and portion consistency before serving.',
    shortLabel: {
      en: 'food quality',
      hi: 'भोजन की गुणवत्ता',
      hinglish: 'food quality',
    },
  },
  {
    id: 'billing',
    match: (text) =>
      /\b(wrong\s+order|missing\s+item|mistake\s+in\s+bill|extra\s+bottl\w*|extra\s+charg\w*|billing\s+(issue|error|mistake)|overpric\w*|too\s+expensive|mehenga|galat\s+bill)\b|बिल|महंगा/i.test(
        text
      ),
    issue: 'Billing accuracy or pricing clarity concern',
    department: 'Billing & Management',
    priority: 'medium',
    solution:
      'Reconcile POS bills against served items before check presentation and brief billing staff.',
    shortLabel: {
      en: 'billing accuracy',
      hi: 'बिलिंग',
      hinglish: 'billing check',
    },
  },
  {
    id: 'facility',
    match: (text) =>
      /\b(ac\s+(not|wasn't|is\s+not)|no\s+ac|not\s+cooling|too\s+hot|stuffy|humid|parking\s+(issue|problem|full|difficult)|no\s+parking|too\s+loud|noisy|cramped|uncomfortable\s+seat\w*|mosquito\w*)\b|एसी|पार्किंग/i.test(
        text
      ),
    issue: 'Facility comfort (AC cooling / parking / seating)',
    department: 'Facilities & Maintenance',
    priority: 'medium',
    solution:
      'Inspect HVAC cooling, seating comfort, ambient noise, and entrance/parking coordination.',
    shortLabel: {
      en: 'facility comfort',
      hi: 'सुविधा व्यवस्था',
      hinglish: 'AC / seating comfort',
    },
  },
];

export function detectLanguage(text: string): DetectedLanguage {
  if (!text) return 'English';
  if (/[\u0900-\u097F]/.test(text)) return 'Hindi';

  const lower = text.toLowerCase();
  let strongHits = 0;
  for (const token of HINGLISH_STRONG_TOKENS) {
    if (new RegExp(`\\b${token}\\b`, 'i').test(lower)) {
      strongHits += 1;
    }
  }
  if (strongHits >= 1) return 'Hinglish';

  const contextHits = HINGLISH_CONTEXT_TOKENS.filter((token) =>
    new RegExp(`\\b${token}\\b`, 'i').test(lower)
  ).length;
  return contextHits >= 2 ? 'Hinglish' : 'English';
}

export function detectReplyScriptLanguage(
  text: string,
  fallbackLanguage?: string
): ReplyTargetLanguage {
  if (/[\u0B80-\u0BFF]/.test(text)) return 'Tamil';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'Telugu';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'Kannada';
  if (/[\u0980-\u09FF]/.test(text)) return 'Bengali';
  if (/[\u0A80-\u0AFF]/.test(text)) return 'Gujarati';
  if (/[\u0600-\u06FF]/.test(text)) return 'Arabic';
  if (/[\u0900-\u097F]/.test(text)) {
    return fallbackLanguage === 'Marathi' ? 'Marathi' : 'Hindi';
  }
  if (/\b(gracias|muy|bueno|malo|comida|servicio|limpieza|personal|experiencia)\b/i.test(text)) {
    return 'Spanish';
  }
  const detected = detectLanguage(text);
  if (detected === 'English' && fallbackLanguage === 'Spanish') return 'Spanish';
  return detected;
}

function extractPositiveHighlights(text: string): string[] {
  const aspects: string[] = [];
  if (
    /\b(food|khana|dish|coffee|tea|starter|meal|breakfast|lunch|dinner|snacks?)\b/i.test(text) &&
    /\b(awesome|amazing|good|great|delicious|tasty|yummy|love|loved|excellent|best|mast|badhiya|nice|super|fantastic)\b/i.test(
      text
    )
  ) {
    aspects.push('food');
  }
  if (
    /\b(ambience|ambiance|atmosphere|vibe|decor|interior|place|cafe)\b/i.test(text) &&
    /\b(awesome|amazing|good|great|too\s+good|lovely|cozy|beautiful|nice|excellent|calm|best|mast|badhiya)\b/i.test(
      text
    )
  ) {
    aspects.push('ambience');
  }
  if (
    /\b(service|hospitality|staff|team|doctor|treatment)\b/i.test(text) &&
    /\b(awesome|amazing|great|friendly|polite|warm|kind|respectful|helpful|attentive|fast|quick)\b/i.test(
      text
    ) &&
    !/\b(rude|bad|poor|slow|impolite)\b/i.test(text)
  ) {
    aspects.push('service & team');
  }
  if (aspects.length === 0 && /\b(overall\s+(a\s+)?good|loved\s+it|great\s+experience|good\s+experience)\b/i.test(text)) {
    aspects.push('visit');
  }
  return aspects;
}

export function analyzeReviewText(review: {
  reviewerName: string;
  rating: number;
  comment: string;
}): ReviewAnalysis {
  const text = (review.comment || '').trim();
  const detectedLanguage = detectLanguage(text);

  const riskMatches = HIGH_RISK_PATTERNS.filter((p) => p.regex.test(text));
  const matchedRisks = riskMatches.map((p) => p.reason);

  const detectedIssues = ISSUE_DETECTORS.filter((d) => d.match(text, review.rating));
  const positiveAspects = extractPositiveHighlights(text);

  const hasPositiveWords =
    positiveAspects.length > 0 ||
    /\b(awesome|amazing|great|good|delicious|tasty|loved|excellent|friendly|kind|polite|best|nice|wonderful|badhiya|mast|shandar)\b|अच्छा|बढ़िया|शानदार/i.test(
      text
    );
  const hasNegativeWords =
    /\b(rude|bad|poor|worst|terrible|awful|dirty|cold|slow|disappoint\w*|pathetic|overpriced|issue|problem|bekar|kharab|ganda)\b|खराब|गंदा|बकवास/i.test(
      text
    );
  const hasContrastClause = /\b(but|however|though|although|except|need\s+to|needs\s+to|could\s+be|par|lekin|magar)\b|लेकिन|पर/i.test(
    text
  );

  let sentiment: SentimentType;
  if (matchedRisks.length > 0 || review.rating <= 2) {
    sentiment = 'Negative';
  } else if (detectedIssues.length > 0) {
    if (hasPositiveWords && (review.rating >= 3 || hasContrastClause)) {
      sentiment = 'Neutral';
    } else if (review.rating <= 3 && !hasPositiveWords) {
      sentiment = 'Negative';
    } else {
      sentiment = 'Neutral';
    }
  } else if (hasNegativeWords && !hasPositiveWords) {
    sentiment = 'Negative';
  } else if (review.rating === 3) {
    sentiment = hasPositiveWords ? 'Neutral' : 'Neutral';
  } else {
    sentiment = 'Positive';
  }

  const riskLevel: RiskLevel =
    matchedRisks.length > 0
      ? 'high'
      : detectedIssues.length >= 2 ||
          (review.rating <= 2 && detectedIssues.length > 0) ||
          detectedIssues.some((i) => i.id === 'staff' || i.id === 'cleanliness')
        ? 'medium'
        : 'low';

  const emotionSet = new Set<string>();
  if (riskLevel === 'high') {
    emotionSet.add('Alarmed');
    emotionSet.add('Urgent');
  }
  if (hasPositiveWords && detectedIssues.length > 0) {
    emotionSet.add('Appreciative');
    emotionSet.add('Constructive');
    if (detectedIssues.some((i) => i.id === 'staff')) emotionSet.add('Disappointed');
    else emotionSet.add('Concerned');
  } else if (sentiment === 'Negative') {
    if (detectedIssues.some((i) => i.id === 'wait_time')) emotionSet.add('Frustrated');
    if (detectedIssues.some((i) => i.id === 'staff' || i.id === 'food_quality')) {
      emotionSet.add('Disappointed');
    }
    if (detectedIssues.some((i) => i.id === 'cleanliness')) emotionSet.add('Concerned');
    if (emotionSet.size === 0) emotionSet.add('Dissatisfied');
  } else if (sentiment === 'Neutral') {
    emotionSet.add('Mixed');
    emotionSet.add('Constructive');
  } else {
    emotionSet.add('Delighted');
    emotionSet.add('Appreciative');
  }

  let mainComplaint: string | null = null;
  const secondaryComplaints: string[] = [];
  const recommendedActions: ReviewAnalysis['recommendedActions'] = [];

  if (riskMatches.length > 0) {
    mainComplaint = riskMatches[0].reason;
    if (riskMatches.length > 1) {
      secondaryComplaints.push(...riskMatches.slice(1).map((r) => r.reason));
    }
    recommendedActions.push({
      problemDescription: `${mainComplaint} reported by ${review.reviewerName}`,
      suggestedSolution:
        'Escalate immediately to branch owner & QA lead; review visit logs before approving any public reply.',
      department: riskMatches[0].dept,
      priority: 'critical',
    });
  }

  if (detectedIssues.length > 0) {
    if (!mainComplaint) {
      mainComplaint = detectedIssues[0].issue;
      secondaryComplaints.push(...detectedIssues.slice(1).map((d) => d.issue));
    } else {
      secondaryComplaints.push(...detectedIssues.map((d) => d.issue));
    }

    for (const issue of detectedIssues.slice(0, 3)) {
      if (recommendedActions.length >= 3) break;
      recommendedActions.push({
        problemDescription: `${issue.issue} noted by ${review.reviewerName}`,
        suggestedSolution: issue.solution,
        department: issue.department,
        priority: issue.priority,
      });
    }
  } else if (sentiment === 'Negative') {
    mainComplaint = 'General service & experience dissatisfaction';
    recommendedActions.push({
      problemDescription: `Low rating (${review.rating}★) or negative feedback from ${review.reviewerName}`,
      suggestedSolution:
        'Review shift logs from this visit with the floor supervisor and coach the team on service recovery.',
      department: 'Operations',
      priority: 'high',
    });
  }

  const urgency: UrgencyLevel =
    riskLevel === 'high'
      ? 'Critical'
      : sentiment === 'Negative'
        ? 'High'
        : detectedIssues.length > 0 || sentiment === 'Neutral'
          ? 'Medium'
          : 'Low';

  return {
    sentiment,
    emotions: Array.from(emotionSet),
    mainComplaint,
    secondaryComplaints: Array.from(new Set(secondaryComplaints)),
    detectedLanguage,
    urgency,
    riskLevel,
    riskReasons: matchedRisks,
    requiresManualApproval: riskLevel === 'high',
    recommendedActions,
    analyzedAt: new Date().toISOString(),
  };
}

function getSafeSalutationName(reviewerName: string): string {
  const cleaned = (reviewerName || '').trim();
  if (!cleaned || /^(qr customer|anonymous( customer)?|guest|customer)$/i.test(cleaned)) {
    return '';
  }
  return cleaned.split(/\s+/)[0] || '';
}

function joinListNatural(items: string[], conj = 'and'): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} ${conj} ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} ${conj} ${items[items.length - 1]}`;
}

export function generateSafeReviewReply(
  review: Pick<CustomerReview, 'reviewerName' | 'rating' | 'comment' | 'analysis'>,
  options?: {
    tone?: string;
    matchCustomerLanguage?: boolean;
    replyLanguage?: ReplyTargetLanguage;
    businessName?: string;
    customGuidance?: string;
  }
): { reply: string; languageUsed: DetectedLanguage; actualReplyLanguage: ReplyTargetLanguage } {
  const freshAnalysis = analyzeReviewText({
    reviewerName: review.reviewerName,
    rating: review.rating,
    comment: review.comment,
  });

  const textLang = detectReplyScriptLanguage(review.comment, review.analysis?.detectedLanguage);
  const actualReplyLanguage: ReplyTargetLanguage = options?.replyLanguage
    ? options.replyLanguage
    : options?.matchCustomerLanguage === false
      ? 'English'
      : textLang;

  const languageUsed: DetectedLanguage =
    actualReplyLanguage === 'Hindi' || actualReplyLanguage === 'Hinglish'
      ? actualReplyLanguage
      : 'English';

  const firstName = getSafeSalutationName(review.reviewerName);
  const businessLabel = options?.businessName?.trim() || 'our cafe';
  const detectedIssues = ISSUE_DETECTORS.filter((d) => d.match(review.comment, review.rating));
  const positiveAspects = extractPositiveHighlights(review.comment);
  const isHighRisk =
    (review.analysis?.riskLevel || freshAnalysis.riskLevel) === 'high';
  const tone = options?.tone || 'warm_professional';
  const guidanceNote = options?.customGuidance?.trim();

  let reply = '';

  if (actualReplyLanguage === 'Tamil') {
    const greet = firstName ? `வணக்கம் ${firstName},` : 'வணக்கம்,';
    reply =
      detectedIssues.length > 0
        ? `${greet} உங்கள் கருத்தைப் பகிர்ந்தமைக்கு நன்றி. நீங்கள் குறிப்பிட்ட குறைகளுக்கு எங்கள் நிர்வாகத்திடம் வருத்தம் தெரிவித்து, உடனடியாக நடவடிக்கை எடுத்துள்ளோம். அடுத்த முறை உங்களுக்கு சிறந்த அனுபவத்தை வழங்க ஆவலாக உள்ளோம்.`
        : `${greet} உங்கள் அன்பான பாராட்டுக்கு மிக்க நன்றி! மீண்டும் உங்களை வரவேற்க ஆவலாக உள்ளோம்.`;
  } else if (actualReplyLanguage === 'Telugu') {
    const greet = firstName ? `నమస్కారం ${firstName},` : 'నమస్కారం,';
    reply =
      detectedIssues.length > 0
        ? `${greet} మీ నిజమైన అభిప్రాయానికి ధన్యవాదాలు. మీరు తెలియజేసిన సమస్యపై మేము వెంటనే సంబంధిత బృందంతో చర్యలు తీసుకున్నాము. తదుపరి సారి మీకు మరింత మెరుగైన అనుభవం అందించాలని కోరుకుంటున్నాము.`
        : `${greet} మీ అమూల్యమైన సమీక్షకు చాలా ధన్యవాదాలు! మళ్ళీ మిమ్మల్ని స్వాగతించడానికి ఎదురు చూస్తున్నాము.`;
  } else if (actualReplyLanguage === 'Kannada') {
    const greet = firstName ? `ನಮಸ್ಕಾರ ${firstName},` : 'ನಮಸ್ಕಾರ,';
    reply =
      detectedIssues.length > 0
        ? `${greet} ನಿಮ್ಮ ಪ್ರತಿಕ್ರಿಯೆಗೆ ಧನ್ಯವಾದಗಳು. ನೀವು ತಿಳಿಸಿದ ಸಮಸ್ಯೆಯನ್ನು ನಾವು ಗಂಭೀರವಾಗಿ ಪರಿಗಣಿಸಿ ಸಂಬಂಧಿಸಿದ ತಂಡದೊಂದಿಗೆ ತಕ್ಷಣ ಸರಿಪಡಿಸುತ್ತಿದ್ದೇವೆ. ಮುಂದಿನ ಭೇಟಿಯಲ್ಲಿ ಉತ್ತಮ ಸೇವೆ ನೀಡಲು ನಾವು ಬದ್ಧರಾಗಿದ್ದೇವೆ.`
        : `${greet} ನಿಮ್ಮ ಉತ್ತಮ ಪ್ರತಿಕ್ರಿಯೆಗೆ ತುಂಬಾ ಧನ್ಯವಾದಗಳು! ಮತ್ತೆ ನಿಮ್ಮನ್ನು ಸ್ವಾಗತಿಸಲು ಎದುರು ನೋಡುತ್ತಿದ್ದೇವೆ.`;
  } else if (actualReplyLanguage === 'Marathi') {
    const greet = firstName ? `नमस्कार ${firstName} जी,` : 'नमस्कार,';
    reply =
      detectedIssues.length > 0
        ? `${greet} तुमचा प्रामाणिक अभिप्राय दिल्याबद्दल धन्यवाद आणि झालेल्या गैरसोयीबद्दल आम्ही दिलगीर आहोत. आम्ही संबंधित टीमसोबत यावर तात्काळ सुधारणा सुरू केली आहे जेणेकरून पुढच्या वेळी तुम्हाला उत्तम अनुभव मिळेल.`
        : `${greet} तुमच्या सुंदर प्रतिसादाबद्दल मनःपूर्वक धन्यवाद! लवकरच पुन्हा स्वागत करण्याची आशा करतो.`;
  } else if (actualReplyLanguage === 'Bengali') {
    const greet = firstName ? `নমস্কার ${firstName},` : 'নমস্কার,';
    reply =
      detectedIssues.length > 0
        ? `${greet} আপনার মতামতের জন্য ধন্যবাদ এবং অসুবিধার জন্য আমরা আন্তরিকভাবে দুঃখিত। আমরা সংশ্লিষ্ট টিমের সাথে বিষয়টি নিয়ে অবিলম্বে ব্যবস্থা নিয়েছি যাতে পরবর্তীতে আরও ভালো অভিজ্ঞতা দিতে পারি।`
        : `${greet} আপনার সুন্দর রিভিউয়ের জন্য অনেক ধন্যবাদ! আবারও আপনাকে স্বাগত জানাতে অপেক্ষায় রইলাম।`;
  } else if (actualReplyLanguage === 'Gujarati') {
    const greet = firstName ? `નમસ્તે ${firstName} જી,` : 'નમસ્તે,';
    reply =
      detectedIssues.length > 0
        ? `${greet} તમારો પ્રામાણિક પ્રતિભાવ આપવા બદલ આભાર અને થયેલી અસુવિધા બદલ અમે દિલગીર છીએ. અમે સંબંધિત ટીમ સાથે તરત જ સુધારાત્મક પગલાં લીધાં છે જેથી આગલી વખતે તમને ઉત્તમ અનુભવ મળે.`
        : `${greet} તમારા સુંદર પ્રતિભાવ બદલ ખૂબ ખૂબ આભાર! ફરીથી તમારું સ્વાગત કરવા આતુર છીએ.`;
  } else if (actualReplyLanguage === 'Spanish') {
    const greet = firstName ? `Hola ${firstName},` : 'Hola,';
    reply =
      detectedIssues.length > 0
        ? `${greet} muchas gracias por compartir tu opinión. Lamentamos sinceramente los inconvenientes mencionados y ya hemos compartido tus comentarios con nuestro equipo encargado para mejorar de inmediato. Esperamos atenderte mucho mejor en tu próxima visita.`
        : `${greet} ¡muchas gracias por tu reseña! Nos alegra saber que disfrutaste tu visita y esperamos darte la bienvenida muy pronto.`;
  } else if (actualReplyLanguage === 'Arabic') {
    const greet = firstName ? `مرحباً ${firstName}،` : 'مرحباً،';
    reply =
      detectedIssues.length > 0
        ? `${greet} شكراً لمشاركة رأيك الصادق ونعتذر عن أي إزعاج واجهته. لقد قمنا بمشاركة ملاحظاتك مع الفريق المختص لاتخاذ إجراء فوري وضمان تجربة أفضل في زيارتك القادمة.`
        : `${greet} شكراً جزيلاً لتقييمك الرائع! يسعدنا دائماً خدمتك ونتطلع للترحيب بك قريباً.`;
  } else if (isHighRisk) {
    if (actualReplyLanguage === 'Hinglish') {
      const greet = firstName ? `Namaste ${firstName} ji,` : 'Namaste,';
      reply = `${greet} aapke review mein batayi gayi baat ko humne bahut gambhirta se liya hai. Customer safety aur trust hamari sabse badi priority hai. Hamari senior management aur QA team turant is matter ke logs check kar rahi hai. Kripya hamare listed business number par seedha manager se sampark karein taaki hum isey priority par review kar sakein.`;
    } else if (actualReplyLanguage === 'Hindi') {
      const greet = firstName ? `नमस्ते ${firstName} जी,` : 'नमस्ते,';
      reply = `${greet} आपकी प्रतिक्रिया पढ़कर हमें अत्यंत चिंता हुई। सुरक्षा और गुणवत्ता हमारी सर्वोच्च प्राथमिकता है। हमारी प्रबंधन टीम इस मामले की तुरंत जांच कर रही है। कृपया हमारे सूचीबद्ध नंबर पर सीधे मैनेजर से संपर्क करें ताकि हम इस पर तत्काल ध्यान दे सकें।`;
    } else {
      const greet = firstName ? `Dear ${firstName},` : 'Hello,';
      reply = `${greet} we take the concern you shared with utmost seriousness. Customer safety, hygiene, and billing accuracy are our highest priorities. Our senior management team is immediately auditing the logs from your visit. Please contact our manager directly via our listed Google Business phone number so we can look into this with you promptly.`;
    }
  } else if (actualReplyLanguage === 'Hinglish') {
    const greet = firstName ? `Namaste ${firstName} ji,` : 'Namaste,';
    const praiseText =
      positiveAspects.length > 0
        ? `${joinListNatural(positiveAspects, 'aur')} ki tareef karne ke liye shukriya. `
        : '';
    if (detectedIssues.length > 0) {
      const issuePhrase = joinListNatural(
        detectedIssues.map((d) => d.shortLabel.hinglish),
        'aur'
      );
      const depts = joinListNatural(
        Array.from(new Set(detectedIssues.map((d) => d.department))),
        'aur'
      );
      const intro =
        tone === 'empathetic_apology'
          ? `${greet} ${praiseText}aapke visit par ${issuePhrase} ko lekar jo dikkat hui uske liye dil se maafi chahte hain.`
          : `${greet} ${praiseText}aapka honest feedback share karne ke liye shukriya, aur ${issuePhrase} ke liye humein khed hai.`;
      reply = `${intro} Humne ${depts} team ke saath is par turant action liya hai taaki agli baar aapko aur bhi behtar aur warm experience mile.`;
    } else if (review.rating >= 4) {
      reply = `${greet} bahut khushi hui ki aapko humara experience pasand aaya! Aapka feedback hamari team ke saath share kar rahe hain — jaldi phir milte hain!`;
    } else {
      reply = `${greet} aapka honest feedback share karne ke liye shukriya. Jo kami aapko mehsoos hui us par hum turant kaam kar rahe hain taaki agli baar aapko behtar anubhav mile.`;
    }
  } else if (actualReplyLanguage === 'Hindi') {
    const greet = firstName ? `नमस्ते ${firstName} जी,` : 'नमस्ते,';
    if (detectedIssues.length > 0) {
      const issuePhrase = joinListNatural(
        detectedIssues.map((d) => d.shortLabel.hi),
        'और'
      );
      reply = `${greet} आपकी ईमानदार प्रतिक्रिया के लिए धन्यवाद। आपको ${issuePhrase} से जुड़ी जो असुविधा हुई, उसके लिए हमें खेद है। हमने संबंधित टीम के साथ इस विषय पर तुरंत सुधार कार्य शुरू कर दिया है ताकि अगली बार आपको और भी बेहतर अनुभव मिल सके।`;
    } else if (review.rating >= 4) {
      reply = `${greet} आपके शानदार अनुभव के लिए बहुत-बहुत धन्यवाद! आपकी सराहना हमारी पूरी टीम के लिए प्रेरणा है। जल्द ही फिर से स्वागत करने की उम्मीद है!`;
    } else {
      reply = `${greet} आपकी प्रतिक्रिया के लिए धन्यवाद और हुई असुविधा के लिए हमें खेद है। हम अपनी सेवा को और बेहतर बनाने के लिए लगातार काम कर रहे हैं।`;
    }
  } else {
    // English (issue-aware & praise-aware)
    const greet = firstName
      ? tone === 'concise_polite'
        ? `Hi ${firstName},`
        : `Dear ${firstName},`
      : tone === 'concise_polite'
        ? 'Hi there,'
        : 'Hello,';

    if (detectedIssues.length > 0) {
      const praiseSentence =
        positiveAspects.length > 0
          ? `thank you for appreciating our ${joinListNatural(positiveAspects, 'and')} and for sharing your honest feedback. `
          : 'thank you for taking the time to share your honest feedback. ';
      const issuePhrase = joinListNatural(
        detectedIssues.map((d) => d.shortLabel.en),
        'and'
      );
      const depts = joinListNatural(
        Array.from(new Set(detectedIssues.map((d) => d.department))),
        'and'
      );
      const apologyLine =
        tone === 'empathetic_apology'
          ? `We sincerely apologize for the concern you experienced with ${issuePhrase} during your visit.`
          : `We truly regret that the ${issuePhrase} fell short of expectations.`;
      reply = `${greet} ${praiseSentence}${apologyLine} We have shared this directly with our ${depts} team for immediate follow-up so your next visit to ${businessLabel} is seamless and welcoming.`;
    } else if (review.rating >= 4) {
      const praiseNote =
        positiveAspects.length > 0
          ? `that you loved our ${joinListNatural(positiveAspects, 'and')}`
          : 'you had a great experience with us';
      reply = `${greet} thank you so much for your kind words! We are delighted ${praiseNote} and look forward to welcoming you back soon.`;
    } else {
      reply = `${greet} thank you for sharing your feedback. We take every comment seriously and have shared your experience with our operations lead so we can continue improving for your next visit.`;
    }
  }

  return {
    reply: guidanceNote ? `${reply} (${guidanceNote})` : reply,
    languageUsed,
    actualReplyLanguage,
  };
}

export interface GuidedReviewGenerationInput {
  businessName: string;
  businessType?: string;
  emotion: string;
  rating: number;
  experiences: Array<{ label: string; sentiment: 'positive' | 'neutral' | 'negative' }>;
  language: 'English' | 'Hindi' | 'Hinglish';
  variation?: number;
}

const EXPERIENCE_LABELS_EN_SPOKEN: Record<string, string> = {
  'Food Quality': 'food',
  'Staff Behaviour': 'staff behaviour',
  'Service Speed': 'service',
  Cleanliness: 'cleanliness',
  Ambience: 'ambience',
  'Price & Value': 'pricing',
  Location: 'location',
  'Overall Experience': 'overall experience',
  'Room Comfort': 'room comfort',
  'Check-in Speed': 'check in',
  'Treatment & Care': 'treatment and care',
  'Doctor & Staff': 'doctor and staff',
  'Waiting Time': 'waiting time',
  'Cleanliness & Hygiene': 'cleanliness',
  'Clinic Ambience': 'clinic ambience',
  'Fees & Value': 'fees',
  'Service Quality': 'service',
  'Stylist Behaviour': 'stylist behaviour',
  'Product / Service Quality': 'service quality',
};

const EXPERIENCE_LABELS_HI: Record<string, string> = {
  'Food Quality': 'खाना',
  'Staff Behaviour': 'स्टाफ का व्यवहार',
  'Service Speed': 'सर्विस',
  Cleanliness: 'साफ सफाई',
  Ambience: 'माहौल',
  'Price & Value': 'कीमत',
  Location: 'लोकेशन',
  'Overall Experience': 'पूरा अनुभव',
  'Room Comfort': 'कमरा',
  'Check-in Speed': 'चेक इन',
  'Treatment & Care': 'इलाज और देखभाल',
  'Doctor & Staff': 'डॉक्टर और स्टाफ',
  'Waiting Time': 'इंतजार का समय',
  'Cleanliness & Hygiene': 'साफ सफाई',
  'Clinic Ambience': 'क्लिनिक का माहौल',
  'Fees & Value': 'फीस',
  'Service Quality': 'सर्विस',
  'Stylist Behaviour': 'स्टाइलिस्ट का व्यवहार',
  'Product / Service Quality': 'सर्विस क्वालिटी',
};

const EXPERIENCE_LABELS_HINGLISH_SPOKEN: Record<string, string> = {
  'Food Quality': 'khana',
  'Staff Behaviour': 'staff behaviour',
  'Service Speed': 'service',
  Cleanliness: 'safai',
  Ambience: 'ambience',
  'Price & Value': 'prices',
  Location: 'location',
  'Overall Experience': 'overall experience',
  'Room Comfort': 'room',
  'Check-in Speed': 'check in',
  'Treatment & Care': 'treatment',
  'Doctor & Staff': 'doctor aur staff',
  'Waiting Time': 'waiting time',
  'Cleanliness & Hygiene': 'safai aur hygiene',
  'Clinic Ambience': 'clinic ka ambience',
  'Fees & Value': 'fees',
  'Service Quality': 'service',
  'Stylist Behaviour': 'stylist ka behaviour',
  'Product / Service Quality': 'service quality',
};

export function sanitizeHumanReviewText(raw: string): string {
  let text = raw
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\(\s*[1-5](?:\.[05])?\s*\/\s*5\s*(?:stars?|स्टार)?\s*\)/gi, '')
    .replace(/\s*[—–]+\s*/g, ', ')
    .replace(/\s+-\s+/g, ', ')
    .replace(/\s*;\s*/g, '. ')
    .replace(/\s+([,.!?\u0964])/g, '$1')
    .replace(/,\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();

  text = text.replace(/\. ([a-z])/g, (_, ch: string) => `. ${ch.toUpperCase()}`);
  return text;
}

export function generateFirstPersonReviewFromSelections(
  input: GuidedReviewGenerationInput
): string {
  const place = input.businessName.trim() || 'this place';
  const variant = Math.abs(input.variation ?? 0) % 4;
  const pos = input.experiences.filter((e) => e.sentiment === 'positive').map((e) => e.label);
  const neu = input.experiences.filter((e) => e.sentiment === 'neutral').map((e) => e.label);
  const neg = input.experiences.filter((e) => e.sentiment === 'negative').map((e) => e.label);

  const enList = (items: string[]) =>
    items.map((i) => EXPERIENCE_LABELS_EN_SPOKEN[i] || i.toLowerCase());
  const hinglishList = (items: string[]) =>
    items.map((i) => EXPERIENCE_LABELS_HINGLISH_SPOKEN[i] || i.toLowerCase());
  const hiList = (items: string[]) => items.map((i) => EXPERIENCE_LABELS_HI[i] || i);

  const isNegativeEmotion = input.emotion === 'Disappointed' || input.emotion === 'Unhappy';
  const isWarmEmotion = input.emotion === 'Very Happy' || input.emotion === 'Happy';

  if (input.language === 'Hindi') {
    const posText = joinListNatural(hiList(pos), 'और');
    const neuText = joinListNatural(hiList(neu), 'और');
    const negText = joinListNatural(hiList(neg), 'और');

    const parts: string[] = [];
    if (pos.length > 0 && neg.length === 0) {
      if (variant === 0) {
        parts.push(`${place} में बहुत अच्छा लगा। यहां ${posText} सब बढ़िया रहा।`);
      } else if (variant === 1) {
        parts.push(`${place} का अनुभव काफी अच्छा रहा। ${posText} मुझे बहुत पसंद आया।`);
      } else if (variant === 2) {
        parts.push(`${place} में अच्छा समय बीता, यहां ${posText} सच में बढ़िया लगा।`);
      } else {
        parts.push(`${place} जाकर अच्छा लगा। खासकर ${posText} काफी पसंद आया।`);
      }
      if (input.rating >= 4 || isWarmEmotion) {
        parts.push(variant % 2 === 0 ? 'आगे भी जरूर आएंगे।' : 'दूसरों को भी आने की सलाह दूंगा।');
      }
    } else if (pos.length > 0 && neg.length > 0) {
      if (variant === 0) {
        parts.push(
          `${place} में ${posText} काफी पसंद आया, बस ${negText} में थोड़ा सुधार हो सकता है।`
        );
      } else if (variant === 1) {
        parts.push(
          `यहां ${posText} बढ़िया लगा, लेकिन ${negText} पर थोड़ा ध्यान देने की जरूरत है।`
        );
      } else if (variant === 2) {
        parts.push(
          `${place} में ${posText} अच्छा रहा। सिर्फ ${negText} वाली बात थोड़ी खटकी।`
        );
      } else {
        parts.push(
          `${posText} पसंद आया, पर ${negText} को लेकर थोड़ा सुधार किया जा सकता है।`
        );
      }
    } else if (neg.length > 0) {
      if (variant === 0) {
        parts.push(
          `इस बार ${place} में अनुभव उतना अच्छा नहीं रहा। ${negText} सही नहीं लगा, इसमें सुधार होना चाहिए।`
        );
      } else if (variant === 1) {
        parts.push(
          `${place} में ${negText} से थोड़ी परेशानी हुई। उम्मीद है आगे इस पर ध्यान दिया जाएगा।`
        );
      } else if (variant === 2) {
        parts.push(
          `${place} जाकर थोड़ा निराश हुआ। ${negText} में सुधार की जरूरत है।`
        );
      } else {
        parts.push(`${place} में ${negText} को लेकर अनुभव उम्मीद के हिसाब से नहीं रहा।`);
      }
    } else if (neu.length > 0) {
      parts.push(
        variant % 2 === 0
          ? `${place} में ${neuText} ठीक लगा।`
          : `${place} में अनुभव सामान्य रहा, ${neuText} ठीक ठाक लगा।`
      );
    } else if (isNegativeEmotion || input.rating <= 2) {
      parts.push(`${place} में अनुभव इस बार उतना अच्छा नहीं रहा। उम्मीद है अगली बार बेहतर होगा।`);
    } else if (isWarmEmotion || input.rating >= 4) {
      parts.push(`${place} में बहुत अच्छा अनुभव रहा। दोबारा जरूर आएंगे।`);
    } else {
      parts.push(`${place} में कुल मिलाकर अनुभव ठीक रहा।`);
    }

    if (neu.length > 0 && (pos.length > 0 || neg.length > 0)) {
      parts.push(`${neuText} ठीक ठाक लगा।`);
    }

    return sanitizeHumanReviewText(parts.join(' '));
  }

  if (input.language === 'Hinglish') {
    const posText = joinListNatural(hinglishList(pos), 'aur');
    const neuText = joinListNatural(hinglishList(neu), 'aur');
    const negText = joinListNatural(hinglishList(neg), 'aur');

    const parts: string[] = [];
    if (pos.length > 0 && neg.length === 0) {
      if (variant === 0) {
        parts.push(`${place} kaafi achha laga. Yahan ka ${posText} sab badhiya tha.`);
      } else if (variant === 1) {
        parts.push(`${place} mein time achha guzra. ${posText} kaafi pasand aaya.`);
      } else if (variant === 2) {
        parts.push(`Bahut sahi experience raha ${place} par, ${posText} sab badhiya tha.`);
      } else {
        parts.push(`${place} visit karke achha laga. ${posText} sach mein kaafi achha tha.`);
      }
      if (input.rating >= 4 || isWarmEmotion) {
        parts.push(variant % 2 === 0 ? 'Dobara zaroor aayenge.' : 'Definitely recommend karunga.');
      }
    } else if (pos.length > 0 && neg.length > 0) {
      if (variant === 0) {
        parts.push(
          `${place} mein ${posText} toh badhiya tha, bas ${negText} thoda aur better ho sakta tha.`
        );
      } else if (variant === 1) {
        parts.push(
          `Yahan ka ${posText} pasand aaya, lekin ${negText} par thoda aur dhyan dene ki zaroorat hai.`
        );
      } else if (variant === 2) {
        parts.push(
          `${place} ka ${posText} achha hai. Bas ${negText} wala part thoda weak laga.`
        );
      } else {
        parts.push(
          `${place} par ${posText} achha raha, par ${negText} mein thoda improvement chahiye.`
        );
      }
    } else if (neg.length > 0) {
      if (variant === 0) {
        parts.push(
          `Is baar ${place} ka experience achha nahi raha. ${negText} se thodi dikkat hui, ispar kaam karna chahiye.`
        );
      } else if (variant === 1) {
        parts.push(
          `${place} mein ${negText} ki wajah se thoda disappointed feel hua. Ummeed hai agli baar better hoga.`
        );
      } else if (variant === 2) {
        parts.push(
          `Visit itni khaas nahi rahi ${place} mein. ${negText} mein improvement ki zaroorat hai.`
        );
      } else {
        parts.push(`${place} mein ${negText} utna sahi nahi laga, thoda better hona chahiye.`);
      }
    } else if (neu.length > 0) {
      parts.push(
        variant % 2 === 0
          ? `${place} par ${neuText} theek laga.`
          : `${place} mein experience average raha, ${neuText} theek tha.`
      );
    } else if (isNegativeEmotion || input.rating <= 2) {
      parts.push(`Is baar ${place} ka experience kuch khaas nahi raha. Agli baar better ki ummeed hai.`);
    } else if (isWarmEmotion || input.rating >= 4) {
      parts.push(`${place} mein kaafi achha experience raha. Dobara zaroor visit karunga.`);
    } else {
      parts.push(`${place} par visit theek tha.`);
    }

    if (neu.length > 0 && (pos.length > 0 || neg.length > 0)) {
      parts.push(`${neuText} average raha.`);
    }

    return sanitizeHumanReviewText(parts.join(' '));
  }

  // English
  const posText = joinListNatural(enList(pos), 'and');
  const neuText = joinListNatural(enList(neu), 'and');
  const negText = joinListNatural(enList(neg), 'and');

  const parts: string[] = [];
  if (pos.length > 0 && neg.length === 0) {
    if (variant === 0) {
      parts.push(`Visited ${place} recently and really liked the ${posText}.`);
    } else if (variant === 1) {
      parts.push(`Had a great time at ${place}. Really happy with the ${posText}.`);
    } else if (variant === 2) {
      parts.push(`Loved my visit to ${place}. The ${posText} made it a really good stop.`);
    } else {
      parts.push(`Stopped by ${place} and had a lovely time, especially with the ${posText}.`);
    }

    if (input.rating >= 5 || input.emotion === 'Very Happy') {
      parts.push(variant % 2 === 0 ? 'Will definitely come back.' : 'Happy to recommend it.');
    } else if (input.rating >= 4 || input.emotion === 'Happy') {
      parts.push(variant % 2 === 0 ? 'Would visit again.' : 'Worth checking out.');
    }
  } else if (pos.length > 0 && neg.length > 0) {
    if (variant === 0) {
      parts.push(
        `The ${posText} at ${place} turned out really good. Just felt the ${negText} could be better.`
      );
    } else if (variant === 1) {
      parts.push(
        `Liked the ${posText} at ${place}, though the ${negText} felt a bit off.`
      );
    } else if (variant === 2) {
      parts.push(
        `Had a mixed visit to ${place}. Loved the ${posText} while the ${negText} definitely needs some work.`
      );
    } else {
      parts.push(
        `Really liked the ${posText} at ${place}. Only downside was the ${negText} which could use a little care.`
      );
    }
  } else if (neg.length > 0) {
    if (variant === 0) {
      parts.push(
        `Not a great visit to ${place} this time. The ${negText} really let things down.`
      );
    } else if (variant === 1) {
      parts.push(
        `Left ${place} feeling a bit disappointed with the ${negText}. Hope they sort it out soon.`
      );
    } else if (variant === 2) {
      parts.push(
        `Did not have the best experience at ${place} because of the ${negText}. Needs improvement.`
      );
    } else {
      parts.push(
        `The ${negText} at ${place} was below par during my visit and really could be better.`
      );
    }
  } else if (neu.length > 0) {
    parts.push(
      variant % 2 === 0
        ? `Stopped by ${place} recently and the ${neuText} felt okay.`
        : `Visited ${place} and felt the ${neuText} was just alright.`
    );
  } else if (isNegativeEmotion || input.rating <= 2) {
    parts.push(
      variant % 2 === 0
        ? `Left ${place} disappointed this time. Hope things get better.`
        : `Did not have a great visit to ${place}.`
    );
  } else if (isWarmEmotion || input.rating >= 4) {
    parts.push(
      variant % 2 === 0
        ? `Had a really nice time at ${place}. Would gladly come back.`
        : `Really liked visiting ${place}. Good experience all around.`
    );
  } else {
    parts.push(`Stopped by ${place} recently and had an okay visit.`);
  }

  if (neu.length > 0 && (pos.length > 0 || neg.length > 0)) {
    parts.push(
      variant % 2 === 0
        ? `The ${neuText} felt pretty average.`
        : `Found the ${neuText} okay too.`
    );
  }

  return sanitizeHumanReviewText(parts.join(' '));
}
