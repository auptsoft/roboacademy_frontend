import { reactive } from 'vue'
import { postToken, refreshSession } from '@/api/client'
import { getMe } from '@/api/identity'
import { clearQueryCache } from '@/composables/useCachedQuery'
import { clearOfflineCache } from '@/lib/offline-store'
import { requestReauth } from '@/store/reauth'
import {
  clearSession,
  getExpiresAt,
  getRefreshToken,
  getStoredUser,
  setSession,
  setStoredUser,
  type AuthUser,
} from '@/api/session'

const state = reactive<{ user: AuthUser | null }>({
  user: getStoredUser(),
})

export async function login(email: string, password: string): Promise<void> {
  const tokens = await postToken(
    new URLSearchParams({
      grant_type: 'password',
      username: email,
      password,
      client_id: 'roboacademy-spa',
      scope: 'openid profile email offline_access',
    }),
  )

  setSession({
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: Date.now() + tokens.expires_in * 1000,
  })

  const me = await getMe()
  const user: AuthUser = {
    userId: me.userId,
    email: me.email,
    fullName: me.fullName,
    roles: me.roles,
    permissions: me.permissions,
  }
  setStoredUser(user)
  state.user = user
}

export function logout(): void {
  clearSession()
  clearQueryCache()
  void clearOfflineCache()
  state.user = null
}

export function isAuthenticated(): boolean {
  const expiresAt = getExpiresAt()
  return expiresAt !== null && Date.now() < expiresAt && state.user !== null
}

export function getCurrentUser(): AuthUser | null {
  return state.user
}

/**
 * Whether the user is signed in, renewing an expired access token with the refresh token first.
 * With `allowPrompt`, a session that can't be renewed asks for the password rather than failing;
 * without it that just returns false. Offline or server trouble doesn't count as signed out.
 */
export async function ensureAuthenticated(allowPrompt: boolean): Promise<boolean> {
  if (state.user === null) return false
  if (isAuthenticated()) return true
  if (getRefreshToken()) {
    try {
      if (await refreshSession()) return true
    } catch {
      return true
    }
  }
  return allowPrompt && (await requestReauth())
}

/** Signs the current user in again with their password, keeping the page and its state. */
export async function reauthenticate(password: string): Promise<void> {
  if (state.user === null) throw new Error('Not signed in.')
  const tokens = await postToken(
    new URLSearchParams({
      grant_type: 'password',
      username: state.user.email,
      password,
      client_id: 'roboacademy-spa',
      scope: 'openid profile email offline_access',
    }),
  )
  setSession({
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: Date.now() + tokens.expires_in * 1000,
  })
}

const KEEP_ALIVE_CHECK_MS = 30_000
const KEEP_ALIVE_LEAD_MS = 60_000

/** Renews the access token shortly before it expires, including when a background tab wakes. */
export function startSessionKeepAlive(): void {
  const check = () => {
    const expiresAt = getExpiresAt()
    if (state.user === null || !getRefreshToken() || expiresAt === null) return
    if (expiresAt - Date.now() < KEEP_ALIVE_LEAD_MS) {
      // A failure here is fine: the next request meets the 401 path and asks for the password.
      refreshSession().catch(() => {})
    }
  }
  setInterval(check, KEEP_ALIVE_CHECK_MS)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check()
  })
}
