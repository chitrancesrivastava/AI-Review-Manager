export const BUSINESS_TYPES = [
  'Restaurant',
  'Hotel',
  'Clinic',
  'Salon',
  'Local Business',
] as const;

export const REPLY_TONES = [
  'warm_professional',
  'empathetic_apology',
  'concise_polite',
] as const;

export const TASK_PRIORITIES = ['critical', 'high', 'medium', 'low'] as const;
export const TASK_STATUSES = ['pending', 'in_progress', 'completed'] as const;

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function cleanText(value: unknown, maxLength = 500): string {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_CHARS_RE, '').trim().slice(0, maxLength);
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

export function isValidEmail(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length > 3 && trimmed.length <= 254 && EMAIL_RE.test(trimmed);
}

export function validatePasswordStrength(password: string): { valid: boolean; error?: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Password must be 128 characters or fewer.' };
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return {
      valid: false,
      error: 'Password must include uppercase, lowercase, and at least one number.',
    };
  }
  return { valid: true };
}

export function validateSafeHttpUrl(
  rawUrl: unknown,
  options?: { allowLocalhostHttp?: boolean }
): { valid: boolean; url?: string; error?: string } {
  if (typeof rawUrl !== 'string') {
    return { valid: false, error: 'Please enter a valid URL.' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1000) {
    return { valid: false, error: 'URL must be between 1 and 1000 characters.' };
  }
  try {
    const parsed = new URL(trimmed);
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp =
      Boolean(options?.allowLocalhostHttp) &&
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (!isHttps && !isLocalHttp) {
      return { valid: false, error: 'URL must use secure HTTPS (https://).' };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, error: 'Please enter a valid HTTPS URL.' };
  }
}

export function validateGoogleReviewUrl(rawUrl: unknown): {
  valid: boolean;
  url?: string;
  error?: string;
} {
  const checked = validateSafeHttpUrl(rawUrl, { allowLocalhostHttp: false });
  if (!checked.valid || !checked.url) return checked;

  if (/[?&]placeid=\s*$/i.test(checked.url)) {
    return {
      valid: false,
      error: 'Please enter a complete Google Review link including your Place ID.',
    };
  }
  return checked;
}

export function validateReviewInput(input: {
  reviewerName: unknown;
  rating: unknown;
  comment: unknown;
}): { valid: boolean; data?: { reviewerName: string; rating: number; comment: string }; error?: string } {
  const reviewerName = cleanText(input.reviewerName, 100);
  const comment = cleanText(input.comment, 3000);
  const rating = Number(input.rating);

  if (!reviewerName) return { valid: false, error: 'Customer name is required.' };
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { valid: false, error: 'Rating must be an integer between 1 and 5.' };
  }
  if (comment.length < 3) {
    return { valid: false, error: 'Review comment must be at least 3 characters.' };
  }
  return { valid: true, data: { reviewerName, rating, comment } };
}

export function validateTaskInput(input: {
  title: unknown;
  problemDescription: unknown;
  suggestedSolution?: unknown;
  assignedDepartment?: unknown;
  priority?: unknown;
  deadline?: unknown;
}): {
  valid: boolean;
  data?: {
    title: string;
    problemDescription: string;
    suggestedSolution: string;
    assignedDepartment: string;
    priority: (typeof TASK_PRIORITIES)[number];
    deadline?: string;
  };
  error?: string;
} {
  const title = cleanText(input.title, 160);
  const problemDescription = cleanText(input.problemDescription, 2000);
  const suggestedSolution = cleanText(input.suggestedSolution, 2000);
  const assignedDepartment = cleanText(input.assignedDepartment, 100) || 'Operations';

  if (title.length < 3) {
    return { valid: false, error: 'Task title must be at least 3 characters.' };
  }
  if (problemDescription.length < 5) {
    return { valid: false, error: 'Problem description must be at least 5 characters.' };
  }

  const rawPriority = typeof input.priority === 'string' ? input.priority : 'medium';
  if (!TASK_PRIORITIES.includes(rawPriority as (typeof TASK_PRIORITIES)[number])) {
    return { valid: false, error: 'Invalid task priority.' };
  }

  let cleanDeadline: string | undefined;
  if (typeof input.deadline === 'string' && input.deadline.trim()) {
    if (!ISO_DATE_RE.test(input.deadline.trim())) {
      return { valid: false, error: 'Deadline must be in YYYY-MM-DD format.' };
    }
    cleanDeadline = input.deadline.trim();
  }

  return {
    valid: true,
    data: {
      title,
      problemDescription,
      suggestedSolution: suggestedSolution || 'Assign department owner and verify fix.',
      assignedDepartment,
      priority: rawPriority as (typeof TASK_PRIORITIES)[number],
      deadline: cleanDeadline,
    },
  };
}

export function validateBusinessSettingsInput(input: {
  businessName?: unknown;
  businessType?: unknown;
  city?: unknown;
  defaultReplyTone?: unknown;
  autoSyncIntervalMinutes?: unknown;
}): { valid: boolean; error?: string } {
  if (input.businessName !== undefined) {
    const name = cleanText(input.businessName, 140);
    if (name.length < 2) {
      return { valid: false, error: 'Business name must be at least 2 characters.' };
    }
  }
  if (
    input.businessType !== undefined &&
    !BUSINESS_TYPES.includes(input.businessType as (typeof BUSINESS_TYPES)[number])
  ) {
    return { valid: false, error: 'Invalid business industry selected.' };
  }
  if (
    input.defaultReplyTone !== undefined &&
    !REPLY_TONES.includes(input.defaultReplyTone as (typeof REPLY_TONES)[number])
  ) {
    return { valid: false, error: 'Invalid default reply tone selected.' };
  }
  if (input.autoSyncIntervalMinutes !== undefined) {
    const mins = Number(input.autoSyncIntervalMinutes);
    if (!Number.isInteger(mins) || mins < 5 || mins > 1440) {
      return { valid: false, error: 'Auto-sync interval must be between 5 and 1440 minutes.' };
    }
  }
  if (input.city !== undefined && cleanText(input.city, 100).length > 100) {
    return { valid: false, error: 'City must be 100 characters or fewer.' };
  }
  return { valid: true };
}
