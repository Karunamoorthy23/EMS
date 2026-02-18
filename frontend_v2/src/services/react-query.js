import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      cacheTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      retry: 1,
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
    },
    mutations: {
      retry: 0,
    },
  },
})

export const queryKeys = {
  employees: {
    all: ['employees'],
    list: (filters) => ['employees', 'list', filters],
    detail: (id) => ['employees', 'detail', id],
    locations: ['employees', 'locations'],
    departments: ['employees', 'departments'],
    designations: ['employees', 'designations'],
  },
  projects: {
    all: ['projects'],
    list: (filters) => ['projects', 'list', filters],
    detail: (id) => ['projects', 'detail', id],
    allocations: (filters) => ['projects', 'allocations', filters],
  },
  skills: {
    all: ['skills'],
    list: (filters) => ['skills', 'list', filters],
    detail: (id) => ['skills', 'detail', id],
    categories: ['skills', 'categories'],
  },
  auth: {
    user: ['auth', 'user'],
    permissions: ['auth', 'permissions'],
  },
  kra: {
    all: ['kra'],
    list: (filters) => ['kra', 'list', filters],
    assignments: (filters) => ['kra', 'assignments', filters],
  },
  culture: {
    morale: (filters) => ['culture', 'morale', filters],
    performance: (filters) => ['culture', 'performance', filters],
  },
}
