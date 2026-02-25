/**
 * Unit tests for src/hooks/usePagination.js
 * Tests CURRENT behavior of the usePagination hook.
 *
 * Exported API: { page, limit, offset, nextPage, prevPage, goToPage, resetPagination, changeLimit }
 * Default initialPage = 0, default initialLimit = 50.
 */

import { describe, it, expect } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { usePagination } from '../../../src/hooks/usePagination.js'

describe('usePagination', () => {
  // -------------------------------------------------------------------------
  // Initial state
  // -------------------------------------------------------------------------
  describe('initial state', () => {
    it('starts at page 0 and limit 50 by default', () => {
      const { result } = renderHook(() => usePagination())
      expect(result.current.page).toBe(0)
      expect(result.current.limit).toBe(50)
    })

    it('starts at the provided initialPage', () => {
      const { result } = renderHook(() => usePagination(2))
      expect(result.current.page).toBe(2)
    })

    it('starts at the provided initialLimit', () => {
      const { result } = renderHook(() => usePagination(0, 25))
      expect(result.current.limit).toBe(25)
    })

    it('computes offset as page * limit', () => {
      const { result } = renderHook(() => usePagination(3, 10))
      // page=3, limit=10 → offset=30
      expect(result.current.offset).toBe(30)
    })

    it('has offset of 0 on the first page', () => {
      const { result } = renderHook(() => usePagination())
      expect(result.current.offset).toBe(0)
    })

    it('exposes nextPage, prevPage, goToPage, resetPagination, changeLimit', () => {
      const { result } = renderHook(() => usePagination())
      expect(typeof result.current.nextPage).toBe('function')
      expect(typeof result.current.prevPage).toBe('function')
      expect(typeof result.current.goToPage).toBe('function')
      expect(typeof result.current.resetPagination).toBe('function')
      expect(typeof result.current.changeLimit).toBe('function')
    })
  })

  // -------------------------------------------------------------------------
  // nextPage
  // -------------------------------------------------------------------------
  describe('nextPage', () => {
    it('increments page by 1', () => {
      const { result } = renderHook(() => usePagination())

      act(() => {
        result.current.nextPage()
      })

      expect(result.current.page).toBe(1)
    })

    it('increments page multiple times', () => {
      const { result } = renderHook(() => usePagination())

      act(() => {
        result.current.nextPage()
        result.current.nextPage()
        result.current.nextPage()
      })

      expect(result.current.page).toBe(3)
    })

    it('updates the offset after moving to the next page', () => {
      const { result } = renderHook(() => usePagination(0, 10))

      act(() => {
        result.current.nextPage()
      })

      // page=1, limit=10 → offset=10
      expect(result.current.offset).toBe(10)
    })
  })

  // -------------------------------------------------------------------------
  // prevPage
  // -------------------------------------------------------------------------
  describe('prevPage', () => {
    it('decrements page by 1 when not on the first page', () => {
      const { result } = renderHook(() => usePagination(3))

      act(() => {
        result.current.prevPage()
      })

      expect(result.current.page).toBe(2)
    })

    it('does not go below page 0 (boundary condition)', () => {
      const { result } = renderHook(() => usePagination(0))

      act(() => {
        result.current.prevPage()
      })

      expect(result.current.page).toBe(0)
    })

    it('does not go below page 0 on repeated calls', () => {
      const { result } = renderHook(() => usePagination(0))

      act(() => {
        result.current.prevPage()
        result.current.prevPage()
        result.current.prevPage()
      })

      expect(result.current.page).toBe(0)
    })

    it('updates the offset correctly when moving back', () => {
      const { result } = renderHook(() => usePagination(2, 10))

      act(() => {
        result.current.prevPage()
      })

      // page=1, limit=10 → offset=10
      expect(result.current.offset).toBe(10)
    })
  })

  // -------------------------------------------------------------------------
  // goToPage
  // -------------------------------------------------------------------------
  describe('goToPage', () => {
    it('navigates to the specified page number', () => {
      const { result } = renderHook(() => usePagination())

      act(() => {
        result.current.goToPage(5)
      })

      expect(result.current.page).toBe(5)
    })

    it('does not allow negative page numbers (clamps to 0)', () => {
      const { result } = renderHook(() => usePagination())

      act(() => {
        result.current.goToPage(-3)
      })

      expect(result.current.page).toBe(0)
    })

    it('goes to page 0 when called with 0', () => {
      const { result } = renderHook(() => usePagination(4))

      act(() => {
        result.current.goToPage(0)
      })

      expect(result.current.page).toBe(0)
    })

    it('computes correct offset after goToPage', () => {
      const { result } = renderHook(() => usePagination(0, 20))

      act(() => {
        result.current.goToPage(3)
      })

      // page=3, limit=20 → offset=60
      expect(result.current.offset).toBe(60)
    })
  })

  // -------------------------------------------------------------------------
  // resetPagination
  // -------------------------------------------------------------------------
  describe('resetPagination', () => {
    it('resets page to the initialPage provided at mount', () => {
      const { result } = renderHook(() => usePagination(0))

      act(() => {
        result.current.nextPage()
        result.current.nextPage()
      })

      act(() => {
        result.current.resetPagination()
      })

      expect(result.current.page).toBe(0)
    })

    it('resets to the custom initialPage', () => {
      const { result } = renderHook(() => usePagination(2))

      act(() => {
        result.current.goToPage(10)
      })

      act(() => {
        result.current.resetPagination()
      })

      expect(result.current.page).toBe(2)
    })
  })

  // -------------------------------------------------------------------------
  // changeLimit
  // -------------------------------------------------------------------------
  describe('changeLimit', () => {
    it('updates the limit to the new value', () => {
      const { result } = renderHook(() => usePagination())

      act(() => {
        result.current.changeLimit(25)
      })

      expect(result.current.limit).toBe(25)
    })

    it('resets page to 0 when limit changes', () => {
      const { result } = renderHook(() => usePagination(3))

      act(() => {
        result.current.changeLimit(100)
      })

      expect(result.current.page).toBe(0)
    })

    it('recomputes offset to 0 after limit change (page reset to 0)', () => {
      const { result } = renderHook(() => usePagination(2, 10))

      act(() => {
        result.current.changeLimit(50)
      })

      // page reset to 0, limit=50 → offset=0
      expect(result.current.offset).toBe(0)
    })
  })

  // -------------------------------------------------------------------------
  // Offset computation
  // -------------------------------------------------------------------------
  describe('offset computation', () => {
    it('is always page * limit', () => {
      const { result } = renderHook(() => usePagination(0, 15))

      act(() => {
        result.current.goToPage(4)
      })

      expect(result.current.offset).toBe(4 * 15)
    })
  })
})
