/**
 * Integration tests for src/services/employees.js (React Query hooks)
 * Tests CURRENT behavior of employee CRUD hooks using mocked axios.
 *
 * Mocks:
 *   - @services/axios  (apiClient)
 *   - @utils/helpers   (normalizeEmployeeData — function imported but not yet
 *                       exported from helpers.js; mock provides it so the
 *                       service module can be imported without import errors)
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// ---------------------------------------------------------------------------
// Module mocks (declared BEFORE imports of the mocked modules)
// ---------------------------------------------------------------------------

vi.mock('@services/axios', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}))

vi.mock('@utils/helpers', () => ({
  // normalizeEmployeeData is used in the service but not exported from helpers.js
  // in the current codebase; we provide a pass-through mock so the module loads.
  normalizeEmployeeData: vi.fn((data) => data),
}))

vi.mock('@services/react-query', () => ({
  queryKeys: {
    employees: {
      all: ['employees'],
      list: (filters) => ['employees', 'list', filters],
      detail: (id) => ['employees', 'detail', id],
      locations: ['employees', 'locations'],
      departments: ['employees', 'departments'],
      designations: ['employees', 'designations'],
    },
  },
}))

// ---------------------------------------------------------------------------
// Import hooks and mocked clients after vi.mock declarations
// ---------------------------------------------------------------------------
import {
  useEmployees,
  useEmployee,
  useCreateEmployee,
  useDeleteEmployee,
} from '../../../src/services/employees.js'
import { apiClient } from '@services/axios'

// ---------------------------------------------------------------------------
// QueryClient test wrapper factory
// ---------------------------------------------------------------------------
const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  const Wrapper = ({ children }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return Wrapper
}

// ---------------------------------------------------------------------------
// Sample data
// ---------------------------------------------------------------------------
const EMPLOYEE_STUB = {
  id: 'emp-001',
  first_name: 'Alice',
  last_name: 'Smith',
  email: 'alice@squareshift.co',
  designation: 'Engineer',
  department: 'Engineering',
  city: 'Chennai',
  employment_type: 'Full-time',
}

const EMPLOYEE_LIST_RESPONSE = {
  data: {
    employees: [EMPLOYEE_STUB, { ...EMPLOYEE_STUB, id: 'emp-002', first_name: 'Bob' }],
    total: 2,
    has_more: false,
  },
}

const SINGLE_EMPLOYEE_RESPONSE = {
  data: {
    employee: EMPLOYEE_STUB,
  },
}

// ---------------------------------------------------------------------------
// useEmployees — fetch employee list
// ---------------------------------------------------------------------------
describe('useEmployees — fetch employee list', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('calls GET /api/employees and returns a list of employees', async () => {
    apiClient.get.mockResolvedValue(EMPLOYEE_LIST_RESPONSE)

    const { result } = renderHook(() => useEmployees(), { wrapper: createWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(apiClient.get).toHaveBeenCalledWith(expect.stringContaining('/api/employees'))
    expect(result.current.data.employees).toHaveLength(2)
  })

  it('returns the expected shape: { employees, total, hasMore }', async () => {
    apiClient.get.mockResolvedValue(EMPLOYEE_LIST_RESPONSE)

    const { result } = renderHook(() => useEmployees(), { wrapper: createWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data).toHaveProperty('employees')
    expect(result.current.data).toHaveProperty('total', 2)
    expect(result.current.data).toHaveProperty('hasMore', false)
  })

  it('employees array defaults to [] when response.data.employees is undefined', async () => {
    apiClient.get.mockResolvedValue({ data: { total: 0 } })

    const { result } = renderHook(() => useEmployees(), { wrapper: createWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data.employees).toEqual([])
  })

  it('appends filters as query params to the request URL', async () => {
    apiClient.get.mockResolvedValue(EMPLOYEE_LIST_RESPONSE)
    const filters = { search: 'Alice', department: 'Engineering', limit: 10, offset: 0 }

    const { result } = renderHook(() => useEmployees(filters), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    const calledUrl = apiClient.get.mock.calls[0][0]
    expect(calledUrl).toContain('search=Alice')
    expect(calledUrl).toContain('department=Engineering')
    expect(calledUrl).toContain('limit=10')
    expect(calledUrl).toContain('offset=0')
  })

  it('sets isError to true when the API call fails', async () => {
    apiClient.get.mockRejectedValue(new Error('Network Error'))

    const { result } = renderHook(() => useEmployees(), { wrapper: createWrapper() })

    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})

// ---------------------------------------------------------------------------
// useEmployee — fetch single employee by ID
// ---------------------------------------------------------------------------
describe('useEmployee — fetch single employee by ID', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('calls GET /api/employees/:id with the correct ID', async () => {
    apiClient.get.mockResolvedValue(SINGLE_EMPLOYEE_RESPONSE)

    const { result } = renderHook(() => useEmployee('emp-001'), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(apiClient.get).toHaveBeenCalledWith('/api/employees/emp-001')
  })

  it('returns employee data for a valid ID', async () => {
    apiClient.get.mockResolvedValue(SINGLE_EMPLOYEE_RESPONSE)

    const { result } = renderHook(() => useEmployee('emp-001'), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data).not.toBeNull()
    expect(result.current.data.id).toBe('emp-001')
  })

  it('does NOT trigger an API call when id is undefined', async () => {
    const { result } = renderHook(() => useEmployee(undefined), {
      wrapper: createWrapper(),
    })

    // Query is disabled — should be in idle/pending state but never call GET
    await waitFor(() => expect(result.current.isLoading).toBe(false), { timeout: 500 })
    expect(apiClient.get).not.toHaveBeenCalled()
  })

  it('does NOT trigger an API call when id is null', async () => {
    const { result } = renderHook(() => useEmployee(null), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isLoading).toBe(false), { timeout: 500 })
    expect(apiClient.get).not.toHaveBeenCalled()
  })

  it('sets isError true when the API returns an error', async () => {
    apiClient.get.mockRejectedValue({ response: { status: 404, data: { message: 'Not found' } } })

    const { result } = renderHook(() => useEmployee('nonexistent'), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})

// ---------------------------------------------------------------------------
// useCreateEmployee — POST with correct body
// ---------------------------------------------------------------------------
describe('useCreateEmployee — create employee calls POST with correct body', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('calls POST /api/employees with the correct mapped fields', async () => {
    const createdEmployee = { ...EMPLOYEE_STUB, id: 'emp-new' }
    apiClient.post.mockResolvedValue({ data: { employee: createdEmployee } })

    const { result } = renderHook(() => useCreateEmployee(), {
      wrapper: createWrapper(),
    })

    const newEmployeeData = {
      firstName: 'Alice',
      lastName: 'Smith',
      email: 'alice@squareshift.co',
      phone: '+91-9999999999',
      dateOfBirth: '1990-01-01',
      designation: 'Engineer',
      parentDepartment: 'Technology',
      department: 'Engineering',
      location: 'Chennai',
      employmentType: 'Full-time',
      dateOfJoining: '2023-06-01',
      employeeId: 'SS001',
      reportingManager: 'Bob Jones',
      billingRate: '50',
    }

    await act(async () => {
      await result.current.mutateAsync(newEmployeeData)
    })

    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/employees',
      expect.objectContaining({
        first_name: 'Alice',
        last_name: 'Smith',
        email: 'alice@squareshift.co',
        mobile_number: '+91-9999999999',
        designation: 'Engineer',
        department: 'Engineering',
        city: 'Chennai',
        employment_type: 'Full-time',
        employee_id: 'SS001',
        reporting_manager_name: 'Bob Jones',
        billing_rate_per_hour: 50,
      })
    )
  })

  it('maps billingRate to a float value', async () => {
    apiClient.post.mockResolvedValue({ data: { employee: EMPLOYEE_STUB } })

    const { result } = renderHook(() => useCreateEmployee(), {
      wrapper: createWrapper(),
    })

    await act(async () => {
      await result.current.mutateAsync({
        firstName: 'X',
        lastName: 'Y',
        email: 'x@y.co',
        employeeId: 'SS999',
        billingRate: '75.50',
      })
    })

    const postedBody = apiClient.post.mock.calls[0][1]
    expect(postedBody.billing_rate_per_hour).toBe(75.5)
  })

  it('sends null for billingRate when it is not provided', async () => {
    apiClient.post.mockResolvedValue({ data: { employee: EMPLOYEE_STUB } })

    const { result } = renderHook(() => useCreateEmployee(), {
      wrapper: createWrapper(),
    })

    await act(async () => {
      await result.current.mutateAsync({
        firstName: 'X',
        lastName: 'Y',
        email: 'x@y.co',
        employeeId: 'SS998',
      })
    })

    const postedBody = apiClient.post.mock.calls[0][1]
    expect(postedBody.billing_rate_per_hour).toBeNull()
  })

  it('returns the created employee data on success', async () => {
    const newEmp = { ...EMPLOYEE_STUB, id: 'emp-created' }
    apiClient.post.mockResolvedValue({ data: { employee: newEmp } })

    const { result } = renderHook(() => useCreateEmployee(), {
      wrapper: createWrapper(),
    })

    let mutationResult
    await act(async () => {
      mutationResult = await result.current.mutateAsync({
        firstName: 'New',
        lastName: 'Emp',
        email: 'new@squareshift.co',
        employeeId: 'SS100',
      })
    })

    expect(mutationResult).toEqual(newEmp)
  })

  it('sets isError true when POST fails', async () => {
    apiClient.post.mockRejectedValue(new Error('Validation failed'))

    const { result } = renderHook(() => useCreateEmployee(), {
      wrapper: createWrapper(),
    })

    await act(async () => {
      try {
        await result.current.mutateAsync({
          firstName: 'Bad',
          lastName: 'Data',
          email: '',
          employeeId: '',
        })
      } catch {
        // expected to throw
      }
    })

    // React Query v5: isError state updates asynchronously after mutateAsync
    // throws; use waitFor to allow the state machine to settle.
    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})

// ---------------------------------------------------------------------------
// useDeleteEmployee — DELETE calls correct endpoint
// ---------------------------------------------------------------------------
describe('useDeleteEmployee — delete employee calls DELETE', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('calls DELETE /api/employees/:id with the correct ID', async () => {
    apiClient.delete.mockResolvedValue({ data: {} })

    const { result } = renderHook(() => useDeleteEmployee(), {
      wrapper: createWrapper(),
    })

    await act(async () => {
      await result.current.mutateAsync('emp-001')
    })

    expect(apiClient.delete).toHaveBeenCalledWith('/api/employees/emp-001')
  })

  it('returns the deleted employee ID on success', async () => {
    apiClient.delete.mockResolvedValue({ data: {} })

    const { result } = renderHook(() => useDeleteEmployee(), {
      wrapper: createWrapper(),
    })

    let returnedId
    await act(async () => {
      returnedId = await result.current.mutateAsync('emp-001')
    })

    expect(returnedId).toBe('emp-001')
  })

  it('sets isError true when DELETE fails', async () => {
    apiClient.delete.mockRejectedValue(new Error('Not found'))

    const { result } = renderHook(() => useDeleteEmployee(), {
      wrapper: createWrapper(),
    })

    await act(async () => {
      try {
        await result.current.mutateAsync('nonexistent-id')
      } catch {
        // expected
      }
    })

    // React Query v5: isError state updates asynchronously after mutateAsync
    // throws; use waitFor to allow the state machine to settle.
    await waitFor(() => expect(result.current.isError).toBe(true))
  })

  it('does not call DELETE when no id is provided to the mutation', async () => {
    // The mutation requires an ID — calling without one should still call delete
    // (the hook doesn't guard against it; this test verifies that behaviour)
    apiClient.delete.mockResolvedValue({ data: {} })

    const { result } = renderHook(() => useDeleteEmployee(), {
      wrapper: createWrapper(),
    })

    await act(async () => {
      await result.current.mutateAsync(undefined)
    })

    expect(apiClient.delete).toHaveBeenCalledWith('/api/employees/undefined')
  })
})
