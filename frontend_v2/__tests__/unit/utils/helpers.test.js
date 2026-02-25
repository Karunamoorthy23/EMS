/**
 * Unit tests for src/utils/helpers.js
 * Tests CURRENT behavior of exported helper functions.
 * External dependencies (document.cookie, window.atob) are provided by jsdom.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  parseJwt,
  getCookie,
  formatUserDisplayName,
  getUserInitials,
  handleApiError,
} from '../../../src/utils/helpers.js'

// ---------------------------------------------------------------------------
// Helpers to build test JWT tokens
// ---------------------------------------------------------------------------

/**
 * Build a minimal base64url-encoded JWT with the given payload.
 * NOTE: This mirrors the decoding logic used inside parseJwt — it only needs a
 * valid header.payload structure; the signature can be anything.
 */
const buildJwt = (payload) => {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

  const encodedPayload = btoa(unescape(encodeURIComponent(JSON.stringify(payload))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

  return `${header}.${encodedPayload}.fakesignature`
}

// ---------------------------------------------------------------------------
// parseJwt
// ---------------------------------------------------------------------------
describe('parseJwt', () => {
  it('returns null for null input', () => {
    expect(parseJwt(null)).toBeNull()
  })

  it('returns null for undefined input', () => {
    expect(parseJwt(undefined)).toBeNull()
  })

  it('returns null for empty string', () => {
    expect(parseJwt('')).toBeNull()
  })

  it('returns the decoded payload for a valid JWT', () => {
    const payload = { sub: '123', email: 'user@example.com', exp: 9999999999 }
    const token = buildJwt(payload)
    const result = parseJwt(token)
    expect(result).not.toBeNull()
    expect(result.sub).toBe('123')
    expect(result.email).toBe('user@example.com')
  })

  it('returns the exp field from the payload', () => {
    const futureExp = Math.floor(Date.now() / 1000) + 3600
    const token = buildJwt({ exp: futureExp })
    const result = parseJwt(token)
    expect(result.exp).toBe(futureExp)
  })

  it('returns null for a malformed token (missing segments)', () => {
    expect(parseJwt('notavalidtoken')).toBeNull()
  })

  it('returns null for a token with invalid base64 in the payload segment', () => {
    // header.!!!invalid_base64!!!.signature
    const malformed = 'eyJhbGciOiJIUzI1NiJ9.!!INVALID!!.sig'
    expect(parseJwt(malformed)).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// getCookie
// ---------------------------------------------------------------------------
describe('getCookie', () => {
  // Reset document.cookie before each test using jsdom's cookie support
  beforeEach(() => {
    // Clear all cookies by expiring them
    document.cookie.split(';').forEach((c) => {
      document.cookie = c
        .replace(/^ +/, '')
        .replace(/=.*/, '=;expires=Thu, 01 Jan 1970 00:00:00 UTC;path=/')
    })
  })

  it('returns the value of an existing cookie', () => {
    document.cookie = 'auth_token=abc123; path=/'
    expect(getCookie('auth_token')).toBe('abc123')
  })

  it('returns undefined for a cookie that does not exist', () => {
    expect(getCookie('nonexistent_cookie')).toBeUndefined()
  })

  it('returns the correct cookie when multiple cookies are set', () => {
    document.cookie = 'first=one; path=/'
    document.cookie = 'second=two; path=/'
    expect(getCookie('first')).toBe('one')
    expect(getCookie('second')).toBe('two')
  })

  it('handles cookie names with special characters in the value', () => {
    document.cookie = 'token=abc%3Ddef; path=/'
    // getCookie returns raw value (no decoding applied internally)
    expect(getCookie('token')).toBe('abc%3Ddef')
  })
})

// ---------------------------------------------------------------------------
// formatUserDisplayName
// ---------------------------------------------------------------------------
describe('formatUserDisplayName', () => {
  it('returns "Unknown User" when user is null', () => {
    expect(formatUserDisplayName(null)).toBe('Unknown User')
  })

  it('returns "Unknown User" when user is undefined', () => {
    expect(formatUserDisplayName(undefined)).toBe('Unknown User')
  })

  it('returns user.name when present', () => {
    expect(formatUserDisplayName({ name: 'Alice Smith' })).toBe('Alice Smith')
  })

  it('returns "given_name family_name" when name is absent but given/family are present', () => {
    expect(
      formatUserDisplayName({ given_name: 'John', family_name: 'Doe' })
    ).toBe('John Doe')
  })

  it('prefers user.name over given_name/family_name', () => {
    expect(
      formatUserDisplayName({ name: 'Full Name', given_name: 'John', family_name: 'Doe' })
    ).toBe('Full Name')
  })

  it('falls back to email prefix when no name fields are present', () => {
    expect(
      formatUserDisplayName({ email: 'jsmith@example.com' })
    ).toBe('jsmith')
  })

  it('returns "User" when no identifying fields are present', () => {
    expect(formatUserDisplayName({})).toBe('User')
  })
})

// ---------------------------------------------------------------------------
// getUserInitials
// ---------------------------------------------------------------------------
describe('getUserInitials', () => {
  it('returns "?" for null', () => {
    expect(getUserInitials(null)).toBe('?')
  })

  it('returns "?" for undefined', () => {
    expect(getUserInitials(undefined)).toBe('?')
  })

  it('returns initials from given_name and family_name', () => {
    expect(
      getUserInitials({ given_name: 'Alice', family_name: 'Jones' })
    ).toBe('AJ')
  })

  it('uppercases initials from given/family name', () => {
    expect(
      getUserInitials({ given_name: 'alice', family_name: 'jones' })
    ).toBe('AJ')
  })

  it('returns initials from user.name when given/family names are absent', () => {
    expect(getUserInitials({ name: 'Bob Smith' })).toBe('BS')
  })

  it('returns first character from email when name is single word', () => {
    // name split gives single part → returns first char
    expect(getUserInitials({ email: 'admin@example.com' })).toBe('A')
  })

  it('uses only the first two name parts when name has multiple words', () => {
    expect(getUserInitials({ name: 'Mary Jane Watson' })).toBe('MJ')
  })

  it('returns first character uppercased when name is a single word', () => {
    expect(getUserInitials({ name: 'alice' })).toBe('A')
  })

  it('prefers given_name/family_name over name', () => {
    const user = { given_name: 'X', family_name: 'Y', name: 'Full Name' }
    expect(getUserInitials(user)).toBe('XY')
  })
})

// ---------------------------------------------------------------------------
// handleApiError
// ---------------------------------------------------------------------------
describe('handleApiError', () => {
  it('returns network error message when error has no response property', () => {
    const error = new Error('Network failed')
    const result = handleApiError(error)
    expect(result).toBe('Network error. Please check your connection.')
  })

  it('returns 401 message for Unauthorized status', () => {
    const error = { response: { status: 401, data: {} } }
    expect(handleApiError(error)).toBe('Authentication failed. Please login again.')
  })

  it('returns 403 message for Forbidden status', () => {
    const error = { response: { status: 403, data: {} } }
    expect(handleApiError(error)).toBe("Access denied. You don't have permission for this action.")
  })

  it('returns 404 message for Not Found status', () => {
    const error = { response: { status: 404, data: {} } }
    expect(handleApiError(error)).toBe('The requested resource was not found.')
  })

  it('returns 429 message for Too Many Requests status', () => {
    const error = { response: { status: 429, data: {} } }
    expect(handleApiError(error)).toBe('Too many requests. Please try again later.')
  })

  it('returns 500 message for Internal Server Error status', () => {
    const error = { response: { status: 500, data: {} } }
    expect(handleApiError(error)).toBe('Server error. Please try again later.')
  })

  it('returns data.message for unhandled status codes', () => {
    const error = { response: { status: 422, data: { message: 'Validation error' } } }
    expect(handleApiError(error)).toBe('Validation error')
  })

  it('returns data.error when data.message is absent for unhandled status codes', () => {
    const error = { response: { status: 503, data: { error: 'Service unavailable' } } }
    expect(handleApiError(error)).toBe('Service unavailable')
  })

  it('returns generic message when data has no message or error for unhandled status', () => {
    const error = { response: { status: 418, data: {} } }
    expect(handleApiError(error)).toBe("An unexpected error occurred.")
  })
})
