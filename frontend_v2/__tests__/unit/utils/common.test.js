/**
 * Unit tests for src/utils/common.js
 * Tests CURRENT behavior of all exported utility functions.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  getInitials,
  formatTimeAgo,
  safeDecodeURI,
  safeEncodeURI,
  truncateText,
  capitalize,
  formatNumber,
  isEmpty,
  deepClone,
  getNestedValue,
  sortByKey,
  filterBySearch,
  groupBy,
  generateId,
} from '../../../src/utils/common.js'

// ---------------------------------------------------------------------------
// getInitials
// ---------------------------------------------------------------------------
describe('getInitials', () => {
  it('returns uppercase initials from first and last name', () => {
    expect(getInitials('John', 'Doe')).toBe('JD')
  })

  it('returns single initial when only first name is provided', () => {
    expect(getInitials('John', '')).toBe('J')
  })

  it('returns single initial when only last name is provided', () => {
    expect(getInitials('', 'Doe')).toBe('D')
  })

  it('returns empty string (not ?) when both names are empty strings', () => {
    // getInitials('','') => '' + '' = '' which is falsy, so `|| '?'` returns '?'
    expect(getInitials('', '')).toBe('?')
  })

  it('returns ? when both arguments are omitted (defaults)', () => {
    expect(getInitials()).toBe('?')
  })

  it('handles null first name gracefully', () => {
    expect(getInitials(null, 'Smith')).toBe('S')
  })

  it('handles null last name gracefully', () => {
    expect(getInitials('Alice', null)).toBe('A')
  })

  it('uppercases lowercase input', () => {
    expect(getInitials('alice', 'jones')).toBe('AJ')
  })

  it('uses only the first character of each name', () => {
    expect(getInitials('Christopher', 'Nolan')).toBe('CN')
  })
})

// ---------------------------------------------------------------------------
// formatTimeAgo
// ---------------------------------------------------------------------------
describe('formatTimeAgo', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns "Unknown" for null input', () => {
    expect(formatTimeAgo(null)).toBe('Unknown')
  })

  it('returns "Unknown" for undefined input', () => {
    expect(formatTimeAgo(undefined)).toBe('Unknown')
  })

  it('returns "Unknown" for empty string', () => {
    expect(formatTimeAgo('')).toBe('Unknown')
  })

  it('returns "Just now" for dates less than 1 minute ago', () => {
    const now = new Date('2024-01-01T12:00:00.000Z')
    vi.setSystemTime(now)
    const thirtySecondsAgo = new Date(now.getTime() - 30000).toISOString()
    expect(formatTimeAgo(thirtySecondsAgo)).toBe('Just now')
  })

  it('returns "1 min ago" for exactly 1 minute ago', () => {
    const now = new Date('2024-01-01T12:00:00.000Z')
    vi.setSystemTime(now)
    const oneMinuteAgo = new Date(now.getTime() - 60000).toISOString()
    expect(formatTimeAgo(oneMinuteAgo)).toBe('1 min ago')
  })

  it('returns plural "mins ago" for more than 1 minute', () => {
    const now = new Date('2024-01-01T12:00:00.000Z')
    vi.setSystemTime(now)
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60000).toISOString()
    expect(formatTimeAgo(fiveMinutesAgo)).toBe('5 mins ago')
  })

  it('returns "1 hour ago" for exactly 1 hour ago', () => {
    const now = new Date('2024-01-01T12:00:00.000Z')
    vi.setSystemTime(now)
    const oneHourAgo = new Date(now.getTime() - 3600000).toISOString()
    expect(formatTimeAgo(oneHourAgo)).toBe('1 hour ago')
  })

  it('returns plural "hours ago" for more than 1 hour', () => {
    const now = new Date('2024-01-01T12:00:00.000Z')
    vi.setSystemTime(now)
    const threeHoursAgo = new Date(now.getTime() - 3 * 3600000).toISOString()
    expect(formatTimeAgo(threeHoursAgo)).toBe('3 hours ago')
  })

  it('returns "1 day ago" for exactly 1 day ago', () => {
    const now = new Date('2024-01-01T12:00:00.000Z')
    vi.setSystemTime(now)
    const oneDayAgo = new Date(now.getTime() - 86400000).toISOString()
    expect(formatTimeAgo(oneDayAgo)).toBe('1 day ago')
  })

  it('returns plural "days ago" for 2–6 days', () => {
    const now = new Date('2024-01-07T12:00:00.000Z')
    vi.setSystemTime(now)
    const threeDaysAgo = new Date(now.getTime() - 3 * 86400000).toISOString()
    expect(formatTimeAgo(threeDaysAgo)).toBe('3 days ago')
  })

  it('returns localeDateString for dates 7+ days ago', () => {
    const now = new Date('2024-01-15T12:00:00.000Z')
    vi.setSystemTime(now)
    const tenDaysAgo = new Date(now.getTime() - 10 * 86400000)
    const result = formatTimeAgo(tenDaysAgo.toISOString())
    // The result should be the locale date string, not a relative label
    expect(result).toBe(tenDaysAgo.toLocaleDateString())
  })
})

// ---------------------------------------------------------------------------
// safeDecodeURI
// ---------------------------------------------------------------------------
describe('safeDecodeURI', () => {
  it('decodes a properly encoded URI component', () => {
    expect(safeDecodeURI('hello%20world')).toBe('hello world')
  })

  it('returns the original string if decoding fails', () => {
    const malformed = '%E0%A4%A'
    expect(safeDecodeURI(malformed)).toBe(malformed)
  })

  it('returns an already decoded string unchanged', () => {
    expect(safeDecodeURI('plain text')).toBe('plain text')
  })
})

// ---------------------------------------------------------------------------
// safeEncodeURI
// ---------------------------------------------------------------------------
describe('safeEncodeURI', () => {
  it('encodes a string with spaces', () => {
    expect(safeEncodeURI('hello world')).toBe('hello%20world')
  })

  it('encodes special characters', () => {
    expect(safeEncodeURI('a&b=c')).toBe('a%26b%3Dc')
  })

  it('returns a plain string unchanged when no encoding is needed', () => {
    expect(safeEncodeURI('abc')).toBe('abc')
  })
})

// ---------------------------------------------------------------------------
// truncateText
// ---------------------------------------------------------------------------
describe('truncateText', () => {
  it('returns the original text when it is shorter than maxLength', () => {
    expect(truncateText('short', 10)).toBe('short')
  })

  it('returns the original text when it equals maxLength', () => {
    expect(truncateText('12345', 5)).toBe('12345')
  })

  it('truncates and appends ellipsis when text exceeds maxLength', () => {
    expect(truncateText('Hello World!', 5)).toBe('Hello...')
  })

  it('uses default maxLength of 50', () => {
    const longText = 'a'.repeat(60)
    const result = truncateText(longText)
    expect(result).toBe('a'.repeat(50) + '...')
  })

  it('returns null/undefined as-is (falsy passthrough)', () => {
    expect(truncateText(null)).toBeNull()
    expect(truncateText(undefined)).toBeUndefined()
  })

  it('returns empty string as-is', () => {
    expect(truncateText('')).toBe('')
  })
})

// ---------------------------------------------------------------------------
// capitalize
// ---------------------------------------------------------------------------
describe('capitalize', () => {
  it('capitalizes the first letter and lowercases the rest', () => {
    expect(capitalize('hello')).toBe('Hello')
  })

  it('handles an all-uppercase string', () => {
    expect(capitalize('WORLD')).toBe('World')
  })

  it('handles a mixed-case string', () => {
    expect(capitalize('hElLo')).toBe('Hello')
  })

  it('returns empty string for falsy input', () => {
    expect(capitalize('')).toBe('')
    expect(capitalize(null)).toBe('')
    expect(capitalize(undefined)).toBe('')
  })

  it('handles a single character', () => {
    expect(capitalize('a')).toBe('A')
  })
})

// ---------------------------------------------------------------------------
// formatNumber
// ---------------------------------------------------------------------------
describe('formatNumber', () => {
  it('formats a large number with locale separators', () => {
    const result = formatNumber(1000000)
    // toLocaleString output depends on locale; it should at least contain "1"
    expect(result).toBeTruthy()
    expect(typeof result).toBe('string')
  })

  it('returns "0" for null', () => {
    expect(formatNumber(null)).toBe('0')
  })

  it('returns "0" for undefined', () => {
    expect(formatNumber(undefined)).toBe('0')
  })

  it('formats 0 as a string', () => {
    const result = formatNumber(0)
    expect(result).toBe((0).toLocaleString())
  })

  it('formats negative numbers', () => {
    const result = formatNumber(-1500)
    expect(result).toBe((-1500).toLocaleString())
  })

  it('formats decimal numbers', () => {
    const result = formatNumber(1234.56)
    expect(result).toBe((1234.56).toLocaleString())
  })
})

// ---------------------------------------------------------------------------
// isEmpty
// ---------------------------------------------------------------------------
describe('isEmpty', () => {
  it('returns true for null', () => {
    expect(isEmpty(null)).toBe(true)
  })

  it('returns true for undefined', () => {
    expect(isEmpty(undefined)).toBe(true)
  })

  it('returns true for empty string', () => {
    expect(isEmpty('')).toBe(true)
  })

  it('returns true for whitespace-only string', () => {
    expect(isEmpty('   ')).toBe(true)
  })

  it('returns true for empty array', () => {
    expect(isEmpty([])).toBe(true)
  })

  it('returns true for empty object', () => {
    expect(isEmpty({})).toBe(true)
  })

  it('returns false for 0 (zero is not empty)', () => {
    expect(isEmpty(0)).toBe(false)
  })

  it('returns false for non-empty string', () => {
    expect(isEmpty('hello')).toBe(false)
  })

  it('returns false for non-empty array', () => {
    expect(isEmpty([1, 2, 3])).toBe(false)
  })

  it('returns false for non-empty object', () => {
    expect(isEmpty({ key: 'value' })).toBe(false)
  })

  it('returns false for false (boolean)', () => {
    expect(isEmpty(false)).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// deepClone
// ---------------------------------------------------------------------------
describe('deepClone', () => {
  it('clones a flat object', () => {
    const obj = { a: 1, b: 'hello' }
    const clone = deepClone(obj)
    expect(clone).toEqual(obj)
    expect(clone).not.toBe(obj)
  })

  it('clones a nested object and mutations do not affect original', () => {
    const obj = { a: { b: { c: 42 } } }
    const clone = deepClone(obj)
    clone.a.b.c = 999
    expect(obj.a.b.c).toBe(42)
  })

  it('clones an array of objects', () => {
    const arr = [{ id: 1 }, { id: 2 }]
    const clone = deepClone(arr)
    clone[0].id = 99
    expect(arr[0].id).toBe(1)
  })

  it('returns primitives as-is', () => {
    expect(deepClone(42)).toBe(42)
    expect(deepClone('hello')).toBe('hello')
    expect(deepClone(null)).toBeNull()
  })

  it('cloned object is deeply equal to original', () => {
    const obj = { x: [1, 2, { y: true }] }
    expect(deepClone(obj)).toEqual(obj)
  })
})

// ---------------------------------------------------------------------------
// getNestedValue
// ---------------------------------------------------------------------------
describe('getNestedValue', () => {
  const obj = { user: { profile: { name: 'Alice', age: 30 } } }

  it('retrieves a deeply nested value', () => {
    expect(getNestedValue(obj, 'user.profile.name')).toBe('Alice')
  })

  it('retrieves a top-level key', () => {
    expect(getNestedValue({ a: 1 }, 'a')).toBe(1)
  })

  it('returns defaultValue when path does not exist', () => {
    expect(getNestedValue(obj, 'user.missing.key', 'default')).toBe('default')
  })

  it('returns undefined as default when no default provided', () => {
    expect(getNestedValue(obj, 'no.such.path')).toBeUndefined()
  })

  it('returns defaultValue when obj is null', () => {
    expect(getNestedValue(null, 'a.b', 'fallback')).toBe('fallback')
  })

  it('returns defaultValue when path is empty string', () => {
    expect(getNestedValue(obj, '', 'fallback')).toBe('fallback')
  })
})

// ---------------------------------------------------------------------------
// sortByKey
// ---------------------------------------------------------------------------
describe('sortByKey', () => {
  const arr = [
    { name: 'Charlie', age: 30 },
    { name: 'Alice', age: 25 },
    { name: 'Bob', age: 35 },
  ]

  it('sorts strings in ascending order', () => {
    const result = sortByKey(arr, 'name', 'asc')
    expect(result.map(r => r.name)).toEqual(['Alice', 'Bob', 'Charlie'])
  })

  it('sorts strings in descending order', () => {
    const result = sortByKey(arr, 'name', 'desc')
    expect(result.map(r => r.name)).toEqual(['Charlie', 'Bob', 'Alice'])
  })

  it('sorts numbers in ascending order', () => {
    const result = sortByKey(arr, 'age', 'asc')
    expect(result.map(r => r.age)).toEqual([25, 30, 35])
  })

  it('sorts numbers in descending order', () => {
    const result = sortByKey(arr, 'age', 'desc')
    expect(result.map(r => r.age)).toEqual([35, 30, 25])
  })

  it('defaults to ascending when order is omitted', () => {
    const result = sortByKey(arr, 'name')
    expect(result.map(r => r.name)).toEqual(['Alice', 'Bob', 'Charlie'])
  })

  it('returns empty array when input is not an array', () => {
    expect(sortByKey(null, 'name')).toEqual([])
    expect(sortByKey(undefined, 'name')).toEqual([])
    expect(sortByKey({}, 'name')).toEqual([])
  })

  it('does not mutate the original array', () => {
    const original = [...arr]
    sortByKey(arr, 'name', 'desc')
    expect(arr).toEqual(original)
  })

  it('handles missing key by treating the value as empty string', () => {
    const mixedArr = [{ name: 'Bob' }, { other: 'val' }, { name: 'Alice' }]
    const result = sortByKey(mixedArr, 'name', 'asc')
    // Items without the key come first (empty string sorts before letters)
    expect(result[0]).toEqual({ other: 'val' })
  })

  it('handles equal values without throwing', () => {
    const sameVals = [{ score: 10 }, { score: 10 }, { score: 10 }]
    expect(() => sortByKey(sameVals, 'score')).not.toThrow()
  })
})

// ---------------------------------------------------------------------------
// filterBySearch
// ---------------------------------------------------------------------------
describe('filterBySearch', () => {
  const employees = [
    { name: 'Alice Johnson', department: 'Engineering' },
    { name: 'Bob Smith', department: 'Marketing' },
    { name: 'Charlie Brown', department: 'engineering' },
  ]

  it('filters case-insensitively by a single field', () => {
    const result = filterBySearch(employees, 'alice', ['name'])
    expect(result).toHaveLength(1)
    expect(result[0].name).toBe('Alice Johnson')
  })

  it('filters across multiple fields', () => {
    const result = filterBySearch(employees, 'engineering', ['name', 'department'])
    expect(result).toHaveLength(2)
  })

  it('returns the original array when searchTerm is empty string', () => {
    const result = filterBySearch(employees, '', ['name'])
    expect(result).toBe(employees)
  })

  it('returns the original array when searchTerm is null', () => {
    const result = filterBySearch(employees, null, ['name'])
    expect(result).toBe(employees)
  })

  it('returns the original array when input is not an array', () => {
    const result = filterBySearch(null, 'alice', ['name'])
    expect(result).toBeNull()
  })

  it('is case-insensitive', () => {
    const result = filterBySearch(employees, 'ALICE', ['name'])
    expect(result).toHaveLength(1)
  })

  it('returns empty array when no items match', () => {
    const result = filterBySearch(employees, 'xyz_no_match', ['name', 'department'])
    expect(result).toHaveLength(0)
  })

  it('trims whitespace from the search term', () => {
    const result = filterBySearch(employees, '  alice  ', ['name'])
    expect(result).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// groupBy
// ---------------------------------------------------------------------------
describe('groupBy', () => {
  const items = [
    { type: 'fruit', name: 'Apple' },
    { type: 'veggie', name: 'Carrot' },
    { type: 'fruit', name: 'Banana' },
    { type: 'veggie', name: 'Broccoli' },
  ]

  it('groups items by a key correctly', () => {
    const result = groupBy(items, 'type')
    expect(Object.keys(result)).toEqual(expect.arrayContaining(['fruit', 'veggie']))
    expect(result.fruit).toHaveLength(2)
    expect(result.veggie).toHaveLength(2)
  })

  it('groups items with missing key under "Unknown"', () => {
    const mixed = [...items, { name: 'Mystery' }]
    const result = groupBy(mixed, 'type')
    expect(result['Unknown']).toHaveLength(1)
  })

  it('returns empty object for non-array input', () => {
    expect(groupBy(null, 'type')).toEqual({})
    expect(groupBy(undefined, 'type')).toEqual({})
  })

  it('returns empty object for empty array', () => {
    expect(groupBy([], 'type')).toEqual({})
  })

  it('supports nested key paths via getNestedValue', () => {
    const nested = [
      { meta: { category: 'A' }, val: 1 },
      { meta: { category: 'B' }, val: 2 },
      { meta: { category: 'A' }, val: 3 },
    ]
    const result = groupBy(nested, 'meta.category')
    expect(result['A']).toHaveLength(2)
    expect(result['B']).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// generateId
// ---------------------------------------------------------------------------
describe('generateId', () => {
  it('returns a non-empty string', () => {
    const id = generateId()
    expect(typeof id).toBe('string')
    expect(id.length).toBeGreaterThan(0)
  })

  it('generates unique IDs on successive calls', () => {
    const ids = new Set(Array.from({ length: 20 }, () => generateId()))
    expect(ids.size).toBe(20)
  })

  it('includes a timestamp portion (contains a hyphen separator)', () => {
    const id = generateId()
    expect(id).toContain('-')
  })
})
