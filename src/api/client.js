import { buzzSaved } from '../lib/haptics'

// Point this at your backend. For local testing on a phone, use your PC's LAN IP
// (not localhost — the phone can't reach that). For production, use your live API.
const API_BASE_URL = 'https://api.nextlevel.mk/api/v1'

let accessToken = null
let refreshToken = null
let onLogout = () => {}
let onTokens = () => {}

export function setAuthTokens(access, refresh) {
  accessToken = access
  refreshToken = refresh
}

export function setLogoutHandler(fn) {
  onLogout = fn
}

/**
 * Called with every freshly minted token pair.
 *
 * The server ROTATES refresh tokens: /auth/refresh revokes the one you sent and
 * returns a new one. Keeping the new pair only in module memory — as this file
 * used to — meant the copy in storage was revoked the moment the app first
 * refreshed, so the next cold start logged the user out with a 30-day token in
 * hand. Persisting on every rotation is what makes "stay logged in" actually work.
 */
export function setTokensHandler(fn) {
  onTokens = fn
}

export class ApiError extends Error {
  constructor(message, status, code = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    // The server's stable error code (ON_TIME_OFF, BOOKING_PAST…), so a screen
    // can say it in its own words rather than echo the English message.
    this.code = code
    // 403 means the account is fine but the role isn't allowed here. Callers
    // show "not available for your account" rather than an error.
    this.isForbidden = status === 403
  }
}

const OFFLINE = 'No connection. Check your internet and try again.'

/** fetch, but a dropped connection reads as one instead of "Failed to fetch". */
async function send(url, init) {
  try {
    return await fetch(url, init)
  } catch {
    throw new ApiError(OFFLINE, 0, 'OFFLINE')
  }
}

let refreshPromise = null

const serverFault = (status) => `The server had a problem (${status}). Try again in a moment.`

async function refreshAccessToken() {
  if (!refreshToken) return null
  const res = await send(`${API_BASE_URL}/admin/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  })
  // Only the server saying no ends the session. No signal, a timeout or a server
  // fault says nothing about the token, so the session is kept for the next try.
  if ([400, 401, 403].includes(res.status)) {
    onLogout()
    return null
  }
  if (!res.ok) throw new ApiError(serverFault(res.status), res.status)
  let data
  try {
    data = await res.json()
  } catch {
    // A Wi-Fi sign-in page answering in the server's place.
    throw new ApiError(OFFLINE, 0, 'OFFLINE')
  }
  setAuthTokens(data.accessToken, data.refreshToken)
  onTokens(data.accessToken, data.refreshToken)
  return data
}

/** Force a refresh now — used at cold start to trade a stored token for a live one. */
export function refreshSession() {
  refreshPromise ??= refreshAccessToken().finally(() => { refreshPromise = null })
  return refreshPromise
}

export async function apiRequest(path, { method = 'GET', body, params, retry = true } = {}) {
  const url = new URL(`${API_BASE_URL}${path}`)
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) url.searchParams.set(key, value)
    })
  }

  const headers = { 'Content-Type': 'application/json' }
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`

  const res = await send(url.toString(), {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  if (res.status === 401 && retry) {
    const refreshed = await refreshSession()
    if (refreshed) return apiRequest(path, { method, body, params, retry: false })
  }

  if (!res.ok) {
    let message = res.status >= 500 ? serverFault(res.status) : `That did not work (${res.status}). Try again.`
    let code = null
    if (res.status === 403) message = 'Your account does not have access to this.'
    try {
      const data = await res.json()
      message = data.message || message
      code = data.code ?? null
    } catch { /* no JSON body */ }
    throw new ApiError(message, res.status, code)
  }

  // Every save the person makes is felt; signing in and push tokens are not saves.
  if (method !== 'GET' && !/^\/admin\/(auth|push)\//.test(path)) buzzSaved()

  if (res.status === 204) return null
  return res.json()
}

export { API_BASE_URL }
