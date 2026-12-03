import { config, isGoogleOAuthConfigured } from '../config.js';

export const GBP_OAUTH_SCOPE =
  'https://www.googleapis.com/auth/business.manage openid email profile';

export interface GoogleTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
  token_type: string;
}

export interface GoogleAccountInfo {
  name: string; // e.g. "accounts/123456789"
  accountName: string;
  type: string;
  verificationState?: string;
}

export interface GoogleLocationInfo {
  accountName: string;
  locationName: string; // e.g. "locations/987654321"
  resourceName: string; // e.g. "accounts/123456789/locations/987654321"
  title: string;
  address: string;
  primaryCategory: string;
  isVerified: boolean;
}

export interface RawGoogleReview {
  googleReviewId: string;
  googleReviewName: string; // "accounts/{acc}/locations/{loc}/reviews/{rev}"
  reviewerName: string;
  reviewerPhotoUrl?: string;
  rating: number;
  comment: string;
  createTime: string;
  replyText?: string;
  replyUpdateTime?: string;
}

export function buildGoogleAuthUrl(state: string): string {
  if (!isGoogleOAuthConfigured()) {
    throw new Error(
      'Google OAuth 2.0 is not configured. Add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI to .env.'
    );
  }
  const params = new URLSearchParams({
    client_id: config.googleClientId,
    redirect_uri: config.googleRedirectUri,
    response_type: 'code',
    scope: GBP_OAUTH_SCOPE,
    access_type: 'offline',
    include_granted_scopes: 'true',
    prompt: 'consent',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeCodeForTokens(code: string): Promise<GoogleTokenResponse> {
  const body = new URLSearchParams({
    code,
    client_id: config.googleClientId,
    client_secret: config.googleClientSecret,
    redirect_uri: config.googleRedirectUri,
    grant_type: 'authorization_code',
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const data = (await res.json()) as GoogleTokenResponse & {
    error?: string;
    error_description?: string;
  };
  if (!res.ok) {
    throw new Error(data.error_description || data.error || 'Failed to exchange Google OAuth code');
  }
  return data;
}

export async function refreshGoogleAccessToken(refreshToken: string): Promise<GoogleTokenResponse> {
  const body = new URLSearchParams({
    refresh_token: refreshToken,
    client_id: config.googleClientId,
    client_secret: config.googleClientSecret,
    grant_type: 'refresh_token',
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const data = (await res.json()) as GoogleTokenResponse & {
    error?: string;
    error_description?: string;
  };
  if (!res.ok) {
    throw new Error(
      data.error_description || data.error || 'Google OAuth refresh token expired or revoked'
    );
  }
  return data;
}

export async function fetchGoogleUserEmail(accessToken: string): Promise<string | undefined> {
  const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return undefined;
  const data = (await res.json()) as { email?: string };
  return data.email;
}

async function googleApiJson<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = { raw: text };
  }
  if (!res.ok) {
    const errObj = parsed.error as { message?: string; status?: string } | undefined;
    const message =
      errObj?.message ||
      (typeof parsed.error === 'string' ? parsed.error : '') ||
      `Google Business Profile API error (${res.status})`;
    throw new Error(message);
  }
  return parsed as T;
}

export async function fetchGoogleAccounts(accessToken: string): Promise<GoogleAccountInfo[]> {
  const data = await googleApiJson<{ accounts?: GoogleAccountInfo[] }>(
    'https://mybusinessaccountmanagement.googleapis.com/v1/accounts',
    accessToken
  );
  return data.accounts || [];
}

export async function fetchGoogleLocationsForAccount(
  accessToken: string,
  accountName: string
): Promise<GoogleLocationInfo[]> {
  const readMask = 'name,title,storefrontAddress,categories,metadata';
  const url = `https://mybusinessbusinessinformation.googleapis.com/v1/${accountName}/locations?readMask=${encodeURIComponent(
    readMask
  )}&pageSize=100`;

  const data = await googleApiJson<{
    locations?: Array<{
      name: string;
      title?: string;
      storefrontAddress?: {
        addressLines?: string[];
        locality?: string;
        administrativeArea?: string;
        postalCode?: string;
      };
      categories?: {
        primaryCategory?: { displayName?: string };
      };
      metadata?: {
        hasVoiceOfMerchant?: boolean;
        canOperateHealthData?: boolean;
      };
    }>;
  }>(url, accessToken);

  return (data.locations || []).map((loc) => {
    const addrParts = [
      ...(loc.storefrontAddress?.addressLines || []),
      loc.storefrontAddress?.locality,
      loc.storefrontAddress?.administrativeArea,
      loc.storefrontAddress?.postalCode,
    ].filter(Boolean);

    // Business Information API returns name as "locations/{locationId}"
    const resourceName = loc.name.startsWith('accounts/')
      ? loc.name
      : `${accountName}/${loc.name}`;

    return {
      accountName,
      locationName: loc.name,
      resourceName,
      title: loc.title || 'Unnamed Business Location',
      address: addrParts.join(', ') || 'Address unavailable',
      primaryCategory: loc.categories?.primaryCategory?.displayName || 'Local Business',
      isVerified: Boolean(loc.metadata?.hasVoiceOfMerchant),
    };
  });
}

function mapStarRating(starRating?: string): number {
  switch (starRating) {
    case 'FIVE':
      return 5;
    case 'FOUR':
      return 4;
    case 'THREE':
      return 3;
    case 'TWO':
      return 2;
    case 'ONE':
      return 1;
    default:
      return 5;
  }
}

export async function fetchGoogleLocationReviews(
  accessToken: string,
  locationResourceName: string
): Promise<RawGoogleReview[]> {
  const reviews: RawGoogleReview[] = [];
  let pageToken: string | undefined;

  do {
    const url = new URL(
      `https://mybusiness.googleapis.com/v4/${locationResourceName}/reviews`
    );
    url.searchParams.set('pageSize', '50');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const data = await googleApiJson<{
      reviews?: Array<{
        reviewId: string;
        name: string;
        reviewer?: {
          displayName?: string;
          profilePhotoUrl?: string;
          isAnonymous?: boolean;
        };
        starRating?: string;
        comment?: string;
        createTime?: string;
        reviewReply?: {
          comment?: string;
          updateTime?: string;
        };
      }>;
      nextPageToken?: string;
    }>(url.toString(), accessToken);

    for (const item of data.reviews || []) {
      reviews.push({
        googleReviewId: item.reviewId,
        googleReviewName: item.name,
        reviewerName: item.reviewer?.displayName || 'Google Reviewer',
        reviewerPhotoUrl: item.reviewer?.profilePhotoUrl,
        rating: mapStarRating(item.starRating),
        comment: item.comment || '(Star rating without written comment)',
        createTime: item.createTime || new Date().toISOString(),
        replyText: item.reviewReply?.comment,
        replyUpdateTime: item.reviewReply?.updateTime,
      });
    }

    pageToken = data.nextPageToken;
  } while (pageToken);

  return reviews;
}

export async function publishReplyToGoogleApi(
  accessToken: string,
  googleReviewName: string,
  replyText: string
): Promise<{ comment: string; updateTime: string }> {
  const url = `https://mybusiness.googleapis.com/v4/${googleReviewName}/reply`;
  const data = await googleApiJson<{ comment: string; updateTime: string }>(url, accessToken, {
    method: 'PUT',
    body: JSON.stringify({ comment: replyText }),
  });
  return {
    comment: data.comment || replyText,
    updateTime: data.updateTime || new Date().toISOString(),
  };
}
