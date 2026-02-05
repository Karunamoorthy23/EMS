import { useState, useCallback } from 'react'

export const usePagination = (initialPage = 0, initialLimit = 50) => {
  const [page, setPage] = useState(initialPage)
  const [limit, setLimit] = useState(initialLimit)

  const offset = page * limit

  const nextPage = useCallback(() => {
    setPage(prev => prev + 1)
  }, [])

  const prevPage = useCallback(() => {
    setPage(prev => Math.max(0, prev - 1))
  }, [])

  const goToPage = useCallback((pageNumber) => {
    setPage(Math.max(0, pageNumber))
  }, [])

  const resetPagination = useCallback(() => {
    setPage(initialPage)
  }, [initialPage])

  const changeLimit = useCallback((newLimit) => {
    setLimit(newLimit)
    setPage(0)
  }, [])

  return {
    page,
    limit,
    offset,
    nextPage,
    prevPage,
    goToPage,
    resetPagination,
    changeLimit,
  }
}
