/**
 * Unit tests for src/hooks/useFilters.js
 * Tests CURRENT behavior of the standalone useFilters hook.
 * Note: useCommon.js also exports a useFilters variant — these tests target
 * the standalone hook from src/hooks/useFilters.js which additionally exports
 * clearFilter.
 */

import { describe, it, expect } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useFilters } from '../../../src/hooks/useFilters.js'

describe('useFilters (standalone hook)', () => {
  // -------------------------------------------------------------------------
  // Initial state
  // -------------------------------------------------------------------------
  describe('initial state', () => {
    it('initialises with an empty object when no initialFilters are provided', () => {
      const { result } = renderHook(() => useFilters())
      expect(result.current.filters).toEqual({})
    })

    it('initialises with the provided initial filters', () => {
      const initial = { department: 'Engineering', status: 'active' }
      const { result } = renderHook(() => useFilters(initial))
      expect(result.current.filters).toEqual(initial)
    })

    it('exposes updateFilter, updateFilters, resetFilters, and clearFilter', () => {
      const { result } = renderHook(() => useFilters())
      expect(typeof result.current.updateFilter).toBe('function')
      expect(typeof result.current.updateFilters).toBe('function')
      expect(typeof result.current.resetFilters).toBe('function')
      expect(typeof result.current.clearFilter).toBe('function')
    })
  })

  // -------------------------------------------------------------------------
  // updateFilter
  // -------------------------------------------------------------------------
  describe('updateFilter', () => {
    it('adds a new key-value pair to filters', () => {
      const { result } = renderHook(() => useFilters())

      act(() => {
        result.current.updateFilter('search', 'alice')
      })

      expect(result.current.filters.search).toBe('alice')
    })

    it('updates an existing filter key without removing other filters', () => {
      const { result } = renderHook(() => useFilters({ status: 'active' }))

      act(() => {
        result.current.updateFilter('status', 'inactive')
      })

      expect(result.current.filters.status).toBe('inactive')
    })

    it('preserves other existing filter keys when updating one key', () => {
      const { result } = renderHook(() =>
        useFilters({ department: 'HR', location: 'NYC' })
      )

      act(() => {
        result.current.updateFilter('department', 'Finance')
      })

      expect(result.current.filters.department).toBe('Finance')
      expect(result.current.filters.location).toBe('NYC')
    })

    it('can set a filter value to null', () => {
      const { result } = renderHook(() => useFilters({ status: 'active' }))

      act(() => {
        result.current.updateFilter('status', null)
      })

      expect(result.current.filters.status).toBeNull()
    })
  })

  // -------------------------------------------------------------------------
  // updateFilters (batch)
  // -------------------------------------------------------------------------
  describe('updateFilters', () => {
    it('merges multiple new filters into existing state at once', () => {
      const { result } = renderHook(() => useFilters({ existing: 'keep' }))

      act(() => {
        result.current.updateFilters({ search: 'bob', department: 'IT' })
      })

      expect(result.current.filters.existing).toBe('keep')
      expect(result.current.filters.search).toBe('bob')
      expect(result.current.filters.department).toBe('IT')
    })

    it('overwrites existing keys that appear in the new batch', () => {
      const { result } = renderHook(() => useFilters({ status: 'active', page: 1 }))

      act(() => {
        result.current.updateFilters({ status: 'inactive' })
      })

      expect(result.current.filters.status).toBe('inactive')
      expect(result.current.filters.page).toBe(1)
    })

    it('handles an empty object without changing existing state', () => {
      const { result } = renderHook(() => useFilters({ a: 1 }))

      act(() => {
        result.current.updateFilters({})
      })

      expect(result.current.filters).toEqual({ a: 1 })
    })
  })

  // -------------------------------------------------------------------------
  // resetFilters
  // -------------------------------------------------------------------------
  describe('resetFilters', () => {
    it('resets filters back to the initial value provided at mount', () => {
      const initial = { status: 'active' }
      const { result } = renderHook(() => useFilters(initial))

      act(() => {
        result.current.updateFilter('search', 'something')
        result.current.updateFilter('department', 'IT')
      })

      act(() => {
        result.current.resetFilters()
      })

      expect(result.current.filters).toEqual(initial)
    })

    it('resets to empty object when no initial filters were provided', () => {
      const { result } = renderHook(() => useFilters())

      act(() => {
        result.current.updateFilter('x', 1)
      })

      act(() => {
        result.current.resetFilters()
      })

      expect(result.current.filters).toEqual({})
    })
  })

  // -------------------------------------------------------------------------
  // clearFilter
  // -------------------------------------------------------------------------
  describe('clearFilter', () => {
    it('removes the specified key from filters', () => {
      const { result } = renderHook(() =>
        useFilters({ search: 'alice', department: 'HR' })
      )

      act(() => {
        result.current.clearFilter('search')
      })

      expect(result.current.filters).not.toHaveProperty('search')
    })

    it('does not affect other filter keys when clearing one key', () => {
      const { result } = renderHook(() =>
        useFilters({ search: 'alice', department: 'HR' })
      )

      act(() => {
        result.current.clearFilter('search')
      })

      expect(result.current.filters.department).toBe('HR')
    })

    it('does not throw when clearing a key that does not exist', () => {
      const { result } = renderHook(() => useFilters({ a: 1 }))

      expect(() => {
        act(() => {
          result.current.clearFilter('nonexistent')
        })
      }).not.toThrow()
    })

    it('clears the only key resulting in an empty object', () => {
      const { result } = renderHook(() => useFilters({ solo: 'value' }))

      act(() => {
        result.current.clearFilter('solo')
      })

      expect(result.current.filters).toEqual({})
    })
  })
})
