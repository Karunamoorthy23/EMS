/**
 * Unit tests for src/utils/dateUtils.js
 * Tests CURRENT behavior of all exported date utility functions.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  parseDateToStorage,
  formatDateForDisplay,
  formatDateToMonthFormat,
} from '../../../src/utils/dateUtils.js'

// ---------------------------------------------------------------------------
// parseDateToStorage
// ---------------------------------------------------------------------------
describe('parseDateToStorage', () => {
  // --- null / undefined / empty guards ---
  it('returns null for null input', () => {
    expect(parseDateToStorage(null)).toBeNull()
  })

  it('returns null for undefined input', () => {
    expect(parseDateToStorage(undefined)).toBeNull()
  })

  it('returns null for empty string', () => {
    expect(parseDateToStorage('')).toBeNull()
  })

  it('returns null for whitespace-only string', () => {
    expect(parseDateToStorage('   ')).toBeNull()
  })

  it('returns null for a non-string value', () => {
    expect(parseDateToStorage(20240101)).toBeNull()
  })

  // --- ISO YYYY-MM-DD (already in storage format) ---
  it('returns the date unchanged when already in YYYY-MM-DD format', () => {
    expect(parseDateToStorage('2024-07-15')).toBe('2024-07-15')
  })

  it('returns null for out-of-range month in YYYY-MM-DD format', () => {
    expect(parseDateToStorage('2024-13-01')).toBeNull()
  })

  it('returns null for invalid day in YYYY-MM-DD format', () => {
    // April has 30 days
    expect(parseDateToStorage('2024-04-31')).toBeNull()
  })

  it('handles leap year 29 Feb correctly', () => {
    expect(parseDateToStorage('2024-02-29')).toBe('2024-02-29')
  })

  it('returns null for non-leap year Feb 29', () => {
    expect(parseDateToStorage('2023-02-29')).toBeNull()
  })

  // --- dd-mm-yyyy format ---
  it('parses dd-mm-yyyy when day > 12 (unambiguous)', () => {
    expect(parseDateToStorage('25-07-2024')).toBe('2024-07-25')
  })

  it('parses mm-dd-yyyy when part1 <= 12', () => {
    // 05-20-2024: part1=5 (≤12), part2=20 → month=5, day=20
    expect(parseDateToStorage('05-20-2024')).toBe('2024-05-20')
  })

  it('returns null for an invalid dd-mm-yyyy date', () => {
    expect(parseDateToStorage('32-01-2024')).toBeNull()
  })

  // --- dd/mm/yyyy format ---
  it('parses dd/mm/yyyy when day > 12 (unambiguous)', () => {
    expect(parseDateToStorage('25/07/2024')).toBe('2024-07-25')
  })

  it('parses mm/dd/yyyy when part1 <= 12', () => {
    // 03/15/2024: part1=3 ≤ 12, part2=15 → month=3, day=15
    expect(parseDateToStorage('03/15/2024')).toBe('2024-03-15')
  })

  it('returns null for an invalid slash-format date', () => {
    expect(parseDateToStorage('31/13/2024')).toBeNull()
  })

  // --- "dd MMM" / "dd MMMM" format (no year — uses current year) ---
  it('parses "09 Jul" format using the current year', () => {
    const currentYear = new Date().getFullYear()
    const result = parseDateToStorage('09 Jul')
    expect(result).toBe(`${currentYear}-07-09`)
  })

  it('parses "09 July" (full month name) format using the current year', () => {
    const currentYear = new Date().getFullYear()
    const result = parseDateToStorage('09 July')
    expect(result).toBe(`${currentYear}-07-09`)
  })

  it('parses "1 Jan" format', () => {
    const currentYear = new Date().getFullYear()
    const result = parseDateToStorage('1 Jan')
    expect(result).toBe(`${currentYear}-01-01`)
  })

  it('is case-insensitive for month names', () => {
    const currentYear = new Date().getFullYear()
    const result = parseDateToStorage('15 mar')
    expect(result).toBe(`${currentYear}-03-15`)
  })

  // --- boundary / edge ---
  it('returns null for a date outside the valid year range (before 1900)', () => {
    expect(parseDateToStorage('1899-12-31')).toBeNull()
  })

  it('returns null for a date outside the valid year range (after 2100)', () => {
    expect(parseDateToStorage('2101-01-01')).toBeNull()
  })

  it('handles month-end boundary for 31-day months', () => {
    expect(parseDateToStorage('2024-01-31')).toBe('2024-01-31')
  })

  it('returns null for day 32 in any month', () => {
    expect(parseDateToStorage('2024-01-32')).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// formatDateForDisplay
// ---------------------------------------------------------------------------
describe('formatDateForDisplay', () => {
  // --- null / empty guards ---
  it('returns empty string for null', () => {
    expect(formatDateForDisplay(null)).toBe('')
  })

  it('returns empty string for undefined', () => {
    expect(formatDateForDisplay(undefined)).toBe('')
  })

  it('returns empty string for empty string', () => {
    expect(formatDateForDisplay('')).toBe('')
  })

  it('returns empty string for whitespace-only string', () => {
    expect(formatDateForDisplay('   ')).toBe('')
  })

  // --- YYYY-MM-DD → dd-mm-yyyy ---
  it('converts YYYY-MM-DD to dd-mm-yyyy display format', () => {
    expect(formatDateForDisplay('2024-07-25')).toBe('25-07-2024')
  })

  it('converts a date with single-digit month and day', () => {
    expect(formatDateForDisplay('2024-01-05')).toBe('05-01-2024')
  })

  // --- already in dd-mm-yyyy (display format) ---
  it('returns the date unchanged when already in dd-mm-yyyy format', () => {
    expect(formatDateForDisplay('25-07-2024')).toBe('25-07-2024')
  })

  // --- other parseable formats convert via parseDateToStorage first ---
  it('converts a dd/mm/yyyy input to dd-mm-yyyy display format', () => {
    // 25/07/2024 → parseDateToStorage → '2024-07-25' → '25-07-2024'
    expect(formatDateForDisplay('25/07/2024')).toBe('25-07-2024')
  })

  // --- unparseable fallback ---
  it('returns the original string for an unparseable date', () => {
    expect(formatDateForDisplay('not-a-date')).toBe('not-a-date')
  })

  // --- leap year ---
  it('handles leap year Feb 29', () => {
    expect(formatDateForDisplay('2024-02-29')).toBe('29-02-2024')
  })
})

// ---------------------------------------------------------------------------
// formatDateToMonthFormat
// ---------------------------------------------------------------------------
describe('formatDateToMonthFormat', () => {
  // --- null / empty guards ---
  it('returns empty string for null', () => {
    expect(formatDateToMonthFormat(null)).toBe('')
  })

  it('returns empty string for undefined', () => {
    expect(formatDateToMonthFormat(undefined)).toBe('')
  })

  it('returns empty string for empty string', () => {
    expect(formatDateToMonthFormat('')).toBe('')
  })

  // --- valid YYYY-MM-DD input ---
  it('formats "2024-07-09" to "09 Jul"', () => {
    expect(formatDateToMonthFormat('2024-07-09')).toBe('09 Jul')
  })

  it('formats "2024-01-01" to "01 Jan"', () => {
    expect(formatDateToMonthFormat('2024-01-01')).toBe('01 Jan')
  })

  it('formats "2024-12-31" to "31 Dec"', () => {
    expect(formatDateToMonthFormat('2024-12-31')).toBe('31 Dec')
  })

  it('zero-pads single-digit days', () => {
    expect(formatDateToMonthFormat('2024-03-05')).toBe('05 Mar')
  })

  // --- other parseable input formats ---
  it('accepts a dd/mm/yyyy input and formats to "dd MMM"', () => {
    // 25/07/2024 → parseDateToStorage → '2024-07-25' → '25 Jul'
    expect(formatDateToMonthFormat('25/07/2024')).toBe('25 Jul')
  })

  // --- unparseable fallback ---
  it('returns the original string for an unparseable date', () => {
    expect(formatDateToMonthFormat('not-a-date')).toBe('not-a-date')
  })

  // --- all 12 month abbreviations ---
  it.each([
    ['2024-01-15', 'Jan'],
    ['2024-02-15', 'Feb'],
    ['2024-03-15', 'Mar'],
    ['2024-04-15', 'Apr'],
    ['2024-05-15', 'May'],
    ['2024-06-15', 'Jun'],
    ['2024-07-15', 'Jul'],
    ['2024-08-15', 'Aug'],
    ['2024-09-15', 'Sep'],
    ['2024-10-15', 'Oct'],
    ['2024-11-15', 'Nov'],
    ['2024-12-15', 'Dec'],
  ])('formats %s with month abbreviation %s', (input, expectedMonth) => {
    const result = formatDateToMonthFormat(input)
    expect(result).toContain(expectedMonth)
  })
})
