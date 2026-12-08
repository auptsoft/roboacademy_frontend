// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const requestReauth = vi.fn<() => Promise<boolean>>()
vi.mock('@/store/reauth', () => ({ requestReauth: () => requestReauth() }))

import { apiFetch, authedFetch, refreshSession } from './client'
import { getAccessToken, getRefreshToken, setSession, setStoredUser } from './session'

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const tokenBody = (n: number) => ({ access_token: `access-${n}`, refresh_token: `refresh-${n}`, expires_in: 3600, token_type: 'Bearer', scope: '' })
const ok = (data: unknown) => json(200, { isSuccessful: true, message: '', data })

let calls: { url: string; auth: string | null; body: string | null }[]
let handler: (url: string, auth: string | null) => Response | Promise<Response>

beforeEach(() => {
  localStorage.clear()
  calls = []
  requestReauth.mockReset()
  setSession({ accessToken: 'access-0', refreshToken: 'refresh-0', expiresAt: Date.now() + 3_600_000 })
  setStoredUser({ userId: 'u', email: 'a@b.c', fullName: 'A', roles: [], permissions: [] })
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers)
    calls.push({ url, auth: headers.get('Authorization'), body: init.body ? String(init.body) : null })
    return handler(url, headers.get('Authorization'))
  })
})

const isToken = (url: string) => url.endsWith('/connect/token')

describe('refreshSession', () => {
  it('shares one token request between concurrent callers', async () => {
    handler = () => json(200, tokenBody(1))
    const results = await Promise.all([refreshSession(), refreshSession(), refreshSession()])
    expect(results).toEqual([true, true, true])
    expect(calls.filter((c) => isToken(c.url))).toHaveLength(1)
    expect(getAccessToken()).toBe('access-1')
    expect(getRefreshToken()).toBe('refresh-1')
  })

  it('sends the refresh grant', async () => {
    handler = () => json(200, tokenBody(1))
    await refreshSession()
    const body = new URLSearchParams(calls[0].body!)
    expect(body.get('grant_type')).toBe('refresh_token')
    expect(body.get('refresh_token')).toBe('refresh-0')
  })

  it('resolves false when the refresh token is refused', async () => {
    handler = () => json(400, { error: 'invalid_grant' })
    expect(await refreshSession()).toBe(false)
  })

  it('accepts a refusal when another tab already stored a newer refresh token', async () => {
    handler = () => {
      setSession({ accessToken: 'access-9', refreshToken: 'refresh-9', expiresAt: Date.now() + 3_600_000 })
      return json(400, { error: 'invalid_grant' })
    }
    expect(await refreshSession()).toBe(true)
  })

  it('rejects, rather than reporting a bad session, on a server error', async () => {
    handler = () => json(503, {})
    await expect(refreshSession()).rejects.toMatchObject({ status: 503 })
  })
})

describe('authedFetch', () => {
  it('refreshes on a 401 and retries with the new token', async () => {
    handler = (url, auth) => (isToken(url) ? json(200, tokenBody(1)) : auth === 'Bearer access-1' ? ok({ n: 1 }) : json(401, {}))
    expect(await apiFetch('/api/x')).toEqual({ n: 1 })
    expect(requestReauth).not.toHaveBeenCalled()
  })

  it('renews an access token that is about to expire before sending', async () => {
    setSession({ accessToken: 'access-0', refreshToken: 'refresh-0', expiresAt: Date.now() + 5_000 })
    handler = (url) => (isToken(url) ? json(200, tokenBody(1)) : ok(null))
    await apiFetch('/api/x')
    expect(calls.map((c) => c.auth)).toEqual([null, 'Bearer access-1'])
  })

  it('asks for the password when the refresh is refused, then retries', async () => {
    requestReauth.mockImplementation(async () => {
      setSession({ accessToken: 'access-2', refreshToken: 'refresh-2', expiresAt: Date.now() + 3_600_000 })
      return true
    })
    handler = (url, auth) => (isToken(url) ? json(400, { error: 'invalid_grant' }) : auth === 'Bearer access-2' ? ok({ n: 2 }) : json(401, {}))
    expect(await apiFetch('/api/x')).toEqual({ n: 2 })
    expect(requestReauth).toHaveBeenCalledTimes(1)
  })

  it('asks for the password when the renewed token is still rejected', async () => {
    requestReauth.mockImplementation(async () => {
      setSession({ accessToken: 'access-2', refreshToken: 'refresh-2', expiresAt: Date.now() + 3_600_000 })
      return true
    })
    handler = (url, auth) => (isToken(url) ? json(200, tokenBody(1)) : auth === 'Bearer access-2' ? ok({ n: 2 }) : json(401, {}))
    expect(await apiFetch('/api/x')).toEqual({ n: 2 })
    expect(requestReauth).toHaveBeenCalledTimes(1)
  })

  it('signs the user out when they decline the password prompt', async () => {
    requestReauth.mockResolvedValue(false)
    handler = (url) => (isToken(url) ? json(400, { error: 'invalid_grant' }) : json(401, {}))
    await expect(apiFetch('/api/x')).rejects.toMatchObject({ status: 401 })
    expect(getAccessToken()).toBeNull()
  })

  it('does not sign out or prompt when the refresh fails for lack of a connection', async () => {
    handler = (url) => (isToken(url) ? json(503, {}) : json(401, {}))
    await expect(authedFetch('/api/x')).rejects.toMatchObject({ status: 503 })
    expect(requestReauth).not.toHaveBeenCalled()
    expect(getAccessToken()).toBe('access-0')
  })
})
