/**
 * Unit tests for src/hooks/useDebounce.js
 * Tests CURRENT behavior of the useDebounce hook.
 *
 * The standalone hook (useDebounce.js) has a default delay of 500ms.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useDebounce } from '../../../src/hooks/useDebounce.js'

describe('useDebounce', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // -------------------------------------------------------------------------
  // Initial value
  // -------------------------------------------------------------------------
  it('returns the initial value immediately on mount', () => {
    const { result } = renderHook(() => useDebounce('initial', 500))
    expect(result.current).toBe('initial')
  })

  it('returns numeric initial value immediately', () => {
    const { result } = renderHook(() => useDebounce(42, 300))
    expect(result.current).toBe(42)
  })

  it('returns null initial value immediately', () => {
    const { result } = renderHook(() => useDebounce(null, 300))
    expect(result.current).toBeNull()
  })

  // -------------------------------------------------------------------------
  // Debounce behaviour — value does NOT update before delay
  // -------------------------------------------------------------------------
  it('does not update the debounced value before the delay expires', () => {
    const { result, rerender } = renderHook(
      ({ value, delay }) => useDebounce(value, delay),
      { initialProps: { value: 'first', delay: 500 } }
    )

    rerender({ value: 'second', delay: 500 })

    // Before the timer fires the returned value should still be 'first'
    expect(result.current).toBe('first')
  })

  // -------------------------------------------------------------------------
  // Debounce behaviour — value updates after delay
  // -------------------------------------------------------------------------
  it('updates the debounced value after the specified delay', () => {
    const { result, rerender } = renderHook(
      ({ value, delay }) => useDebounce(value, delay),
      { initialProps: { value: 'first', delay: 500 } }
    )

    rerender({ value: 'second', delay: 500 })

    act(() => {
      vi.advanceTimersByTime(500)
    })

    expect(result.current).toBe('second')
  })

  it('respects a custom delay value', () => {
    const { result, rerender } = renderHook(
      ({ value, delay }) => useDebounce(value, delay),
      { initialProps: { value: 'a', delay: 1000 } }
    )

    rerender({ value: 'b', delay: 1000 })

    // Advance by less than the delay — should still show old value
    act(() => {
      vi.advanceTimersByTime(999)
    })
    expect(result.current).toBe('a')

    // Advance the remaining 1 ms — now it should update
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(result.current).toBe('b')
  })

  // -------------------------------------------------------------------------
  // Timer reset on rapid changes
  // -------------------------------------------------------------------------
  it('resets the timer when value changes rapidly and only emits the latest value', () => {
    const { result, rerender } = renderHook(
      ({ value, delay }) => useDebounce(value, delay),
      { initialProps: { value: 'a', delay: 500 } }
    )

    rerender({ value: 'b', delay: 500 })
    act(() => { vi.advanceTimersByTime(200) })

    rerender({ value: 'c', delay: 500 })
    act(() => { vi.advanceTimersByTime(200) })

    rerender({ value: 'd', delay: 500 })
    // Only 400 ms total elapsed since last change — value should still be 'a'
    expect(result.current).toBe('a')

    // Advance the full 500 ms from the last update
    act(() => { vi.advanceTimersByTime(500) })
    expect(result.current).toBe('d')
  })

  // -------------------------------------------------------------------------
  // Clean-up on unmount
  // -------------------------------------------------------------------------
  it('clears the pending timer when the component unmounts (no state update after unmount)', () => {
    const { result, rerender, unmount } = renderHook(
      ({ value, delay }) => useDebounce(value, delay),
      { initialProps: { value: 'start', delay: 500 } }
    )

    rerender({ value: 'updated', delay: 500 })

    // Unmount before the timer fires
    unmount()

    // Advancing the timer after unmount should NOT cause any errors
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(500)
      })
    }).not.toThrow()

    // The value at time of unmount was still 'start'
    expect(result.current).toBe('start')
  })

  // -------------------------------------------------------------------------
  // Default delay (500 ms as per the standalone hook)
  // -------------------------------------------------------------------------
  it('uses the default delay of 500ms when no delay argument is provided', () => {
    const { result, rerender } = renderHook(
      ({ value }) => useDebounce(value),
      { initialProps: { value: 'x' } }
    )

    rerender({ value: 'y' })

    // 499 ms — not yet updated
    act(() => { vi.advanceTimersByTime(499) })
    expect(result.current).toBe('x')

    // Remaining 1 ms — now updated
    act(() => { vi.advanceTimersByTime(1) })
    expect(result.current).toBe('y')
  })
})
