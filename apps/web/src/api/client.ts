import {
  clearSession,
  getAccessToken,
  getExpiresAt,
  getRefreshToken,
  getStoredTenantId,
  getStoredUser,
  setSession,
} from '@/api/session'
import { getEnv } from '@/lib/runtime-env'
import { requestReauth } from '@/store/reauth'

const API_BASE_URL = getEnv('VITE_API_BASE_URL')
const PLATFORM_TENANT_ID = getEnv('VITE_PLATFORM_TENANT_ID')

// The tenant to address is captured from ?t=<slug> or ?tenantId= on any URL (see
// lib/tenant-from-url.ts, run by the router) and persisted to localStorage, so it sticks across
// navigation regardless of the current URL.
export function getTenantId(): string {
  return getStoredTenantId() || PLATFORM_TENANT_ID
}

export class ApiError extends Error {
  status: number
  fieldErrors?: Record<string, string[]>

  // Plan-entitlement failures (limit_exceeded / feature_unavailable). The message is replaced
  // with learner-facing wording - a learner can't upgrade a plan, only ask their school.
  planErrorCode?: string

  // Any other stable error code the API put in data.code (e.g. payment_required), with the rest
  // of that payload, for callers that branch on it.
  code?: string
  details?: Record<string, unknown>

  constructor(status: number, message: string, fieldErrors?: Record<string, string[]>, planErrorCode?: string) {
    super(describePlanError(planErrorCode) ?? message)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
    this.planErrorCode = planErrorCode
  }
}

function describePlanError(code: string | undefined): string | null {
  if (code === 'limit_exceeded') {
    return "Your school isn't able to add more accounts right now. Please contact your school."
  }
  if (code === 'feature_unavailable') {
    return "This isn't available at your school. Please contact your school if you think it should be."
  }
  if (code === 'subscription_expired') {
    return "Your school's access is paused. Please contact your school administrator."
  }
  // AI features (see the backend's AI gateway). ai_limit_exceeded is limit_exceeded on an AI
  // allowance, told apart by its key, so it doesn't read as "no more accounts".
  if (code === 'ai_limit_exceeded') {
    return "Your school's AI allowance for this month has been used. It renews on the 1st."
  }
  if (code === 'ai_disabled') {
    return 'AI features are turned off for your school.'
  }
  if (code === 'ai_feature_cap_reached') {
    return 'Your school has paused this AI feature for the rest of the month.'
  }
  if (code === 'ai_unavailable') {
    return 'AI is not available right now. Please try again later.'
  }
  return null
}

// The school's subscription lapsed past its grace period (see the backend's
// SubscriptionAccessMiddleware): every call will now fail, so end the session and let the login
// page explain, rather than leaving the learner on a page full of errors.
function endSessionForLockedSchool(): void {
  clearSession()
  if (window.location.pathname !== '/auth') {
    window.location.assign('/auth?locked=1')
  }
}

const AI_ERROR_CODES = ['ai_disabled', 'ai_feature_cap_reached', 'ai_unavailable']

export function planErrorCodeOf(data: unknown): string | undefined {
  if (data && typeof data === 'object' && 'code' in data) {
    const { code, key } = data as { code: unknown; key?: unknown }
    if (code === 'limit_exceeded' && typeof key === 'string' && key.startsWith('max_ai_')) return 'ai_limit_exceeded'
    if (code === 'limit_exceeded' || code === 'feature_unavailable' || code === 'subscription_expired') return code
    if (typeof code === 'string' && AI_ERROR_CODES.includes(code)) return code
  }
  return undefined
}

export interface PageMeta {
  page: number
  pageSize: number
  totalCount: number
  totalPages: number
}

interface ApiEnvelope<T> {
  isSuccessful: boolean
  message: string
  data: T | { errors?: Record<string, string[]> } | null
  meta?: PageMeta
}

async function parseEnvelope(response: Response): Promise<ApiEnvelope<unknown> | null> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text) as ApiEnvelope<unknown>
  } catch {
    return null
  }
}

function handleUnauthorized(): void {
  clearSession()
  window.location.href = '/auth'
}

// Renew the access token this long before it expires, so requests rarely meet a 401 at all.
const REFRESH_LEEWAY_MS = 30_000

let refreshing: Promise<boolean> | null = null

async function requestRefresh(): Promise<boolean> {
  const refreshToken = getRefreshToken()
  if (!refreshToken) return false
  try {
    const tokens = await postToken(
      new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken, client_id: 'roboacademy-spa' }),
    )
    setSession({
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || refreshToken,
      expiresAt: Date.now() + tokens.expires_in * 1000,
    })
    return true
  } catch (error) {
    if (error instanceof ApiError && (error.status === 400 || error.status === 401)) {
      // The refresh token was refused. Refresh tokens rotate, so another tab may have just spent
      // it and stored its replacement; that session is as good as ours.
      const current = getRefreshToken()
      return current !== null && current !== refreshToken
    }
    // Offline or a server error says nothing about the session, so don't treat it as one.
    throw error
  }
}

/**
 * Trades the refresh token for new tokens. One call at a time: concurrent callers share it, as a
 * rotating refresh token can only be spent once. Resolves false when the refresh token is
 * missing, expired or revoked (the password is needed); rejects on network and server errors.
 */
export function refreshSession(): Promise<boolean> {
  refreshing ??= requestRefresh().finally(() => {
    refreshing = null
  })
  return refreshing
}

/** The access token to send, renewed first if it's about to expire. */
export async function freshAccessToken(): Promise<string | null> {
  const expiresAt = getExpiresAt()
  if (getRefreshToken() && expiresAt !== null && Date.now() > expiresAt - REFRESH_LEEWAY_MS) {
    try {
      await refreshSession()
    } catch {
      // Send what we have; if it's rejected the 401 path takes over.
    }
  }
  return getAccessToken()
}

/**
 * fetch with the tenant and bearer headers. A 401 renews the session and retries once; if the
 * session can't be renewed, or the retry is rejected too, the user is asked for their password
 * and the request is retried after that. Only if they decline are they signed out.
 */
export async function authedFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const hasOwnAuth = new Headers(init.headers).has('Authorization')

  const send = async (): Promise<{ response: Response; token: string | null }> => {
    const headers = new Headers(init.headers)
    if (!headers.has('X-Tenant-Id')) {
      headers.set('X-Tenant-Id', getTenantId())
    }
    if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
    const token = hasOwnAuth ? null : await freshAccessToken()
    if (token) {
      headers.set('Authorization', `Bearer ${token}`)
    }
    return { response: await fetch(url, { ...init, headers }), token }
  }

  let { response, token } = await send()
  if (response.status !== 401 || hasOwnAuth || !getStoredUser()) return response

  // Signed out already, or signing in: nothing to recover.
  if (window.location.pathname === '/auth') return response

  // Another request may have renewed the session while this one was in flight.
  // A refresh that fails for lack of a connection throws: that's not a reason to sign anyone out.
  if (getAccessToken() !== token || (await refreshSession())) {
    ;({ response, token } = await send())
    if (response.status !== 401) return response
  }

  if (await requestReauth()) {
    ;({ response } = await send())
    if (response.status !== 401) return response
  }

  handleUnauthorized()
  return response
}

async function apiFetchEnvelope<T>(path: string, init: RequestInit = {}): Promise<ApiEnvelope<T>> {
  const response = await authedFetch(`${API_BASE_URL}${path}`, init)
  const envelope = await parseEnvelope(response)

  if (response.status === 401) {
    throw new ApiError(401, envelope?.message ?? 'Your session has expired.')
  }

  if (!response.ok || envelope?.isSuccessful === false) {
    const message = envelope?.message ?? response.statusText ?? 'Something went wrong.'
    const fieldErrors =
      envelope?.data && typeof envelope.data === 'object' && 'errors' in envelope.data
        ? (envelope.data as { errors?: Record<string, string[]> }).errors
        : undefined
    const planErrorCode = planErrorCodeOf(envelope?.data)
    if (response.status === 403 && planErrorCode === 'subscription_expired') {
      endSessionForLockedSchool()
    }
    const error = new ApiError(response.status, message, fieldErrors, planErrorCode)
    if (envelope?.data && typeof envelope.data === 'object' && typeof (envelope.data as { code?: unknown }).code === 'string') {
      error.code = (envelope.data as { code: string }).code
      error.details = envelope.data as Record<string, unknown>
    }
    throw error
  }

  return (envelope as ApiEnvelope<T>) ?? { isSuccessful: true, message: '', data: null }
}

// For callers that read the response body themselves (e.g. the AI tutor's event stream): the
// same base URL, tenant, auth headers and session renewal apiFetch gets, via authedFetch.
export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const envelope = await apiFetchEnvelope<T>(path, init)
  return (envelope.data as T) ?? (undefined as T)
}

export async function apiFetchPaged<T>(path: string, init: RequestInit = {}): Promise<{ data: T[]; meta: PageMeta }> {
  const envelope = await apiFetchEnvelope<T[]>(path, init)
  return {
    data: (envelope.data as T[]) ?? [],
    meta: envelope.meta ?? { page: 1, pageSize: 0, totalCount: 0, totalPages: 0 },
  }
}

export interface TokenResponse {
  access_token: string
  token_type: string
  expires_in: number
  refresh_token: string
  scope: string
  id_token?: string
}

export async function postToken(params: URLSearchParams): Promise<TokenResponse> {
  const response = await fetch(`${API_BASE_URL}/api/identity/connect/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'X-Tenant-Id': getTenantId(),
    },
    body: params,
  })

  const body = await response.json().catch(() => null)

  if (!response.ok) {
    const message = body?.error_description ?? body?.error ?? 'Invalid email or password.'
    throw new ApiError(response.status, message)
  }

  return body as TokenResponse
}
