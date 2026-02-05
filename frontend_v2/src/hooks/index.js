/**
 * Centralized hooks exports
 * Import all hooks from this file for cleaner imports
 */

// Auth and permissions hooks
export { useAuth } from './useAuth'
export { usePermissions } from './usePermissions'

// Common utility hooks
export { 
  useDebounce, 
  useFilters, 
  usePagination, 
  useLoadingState,
  useMounted,
  useToggle,
  useTabState,
  usePrevious
} from './useCommon'

// API data fetching hooks with caching
export {
  useApiData,
  useProjects,
  useAllocations,
  useSkills,
  useAuditLogs,
  useEmployeesList,
  useEmployee,
  usePendingUpdatesCount,
  usePendingUpdates,
  clearApiCache
} from './useApi'
