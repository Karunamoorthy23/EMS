import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@services/axios'
import { queryKeys } from '@services/react-query'
import { normalizeEmployeeData } from '@utils/helpers'

export const useEmployees = (filters = {}) => {
  return useQuery({
    queryKey: queryKeys.employees.list(filters),
    queryFn: async () => {
      const params = new URLSearchParams()
      
      if (filters.offset != null) params.append('offset', filters.offset)
      if (filters.limit != null) params.append('limit', filters.limit)
      if (filters.search) params.append('search', filters.search)
      if (filters.department) params.append('department', filters.department)
      if (filters.location) params.append('location', filters.location)
      if (filters.status) params.append('status', filters.status)
      
      const response = await apiClient.get(`/api/employees?${params.toString()}`)
      
      return {
        employees: response.data.employees?.map(normalizeEmployeeData) || [],
        total: response.data.total || 0,
        hasMore: response.data.has_more || false,
      }
    },
    enabled: true,
  })
}

export const useEmployee = (id) => {
  return useQuery({
    queryKey: queryKeys.employees.detail(id),
    queryFn: async () => {
      const response = await apiClient.get(`/api/employees/${id}`)
      return normalizeEmployeeData(response.data.employee)
    },
    enabled: !!id,
  })
}

export const useEmployeeLocations = () => {
  return useQuery({
    queryKey: queryKeys.employees.locations,
    queryFn: async () => {
      const response = await apiClient.get('/api/employees/locations')
      return response.data.locations || []
    },
  })
}

export const useEmployeeDepartments = () => {
  return useQuery({
    queryKey: queryKeys.employees.departments,
    queryFn: async () => {
      const response = await apiClient.get('/api/departments?minimal=true')
      return response.data.departments || []
    },
  })
}

export const useEmployeeDesignations = () => {
  return useQuery({
    queryKey: queryKeys.employees.designations,
    queryFn: async () => {
      const response = await apiClient.get('/api/employees/roles')
      return response.data.roles || []
    },
  })
}

export const useCreateEmployee = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async (employeeData) => {
      const backendData = {
        first_name: employeeData.firstName,
        last_name: employeeData.lastName,
        email: employeeData.email,
        mobile_number: employeeData.phone || null,
        date_of_birth: employeeData.dateOfBirth || null,
        designation: employeeData.designation || null,
        parent_department: employeeData.parentDepartment || null,
        department: employeeData.department || null,
        city: employeeData.location || null,
        employment_type: employeeData.employmentType || null,
        date_of_joining: employeeData.dateOfJoining || null,
        employee_id: employeeData.employeeId,
        reporting_manager_name: employeeData.reportingManager || null,
        billing_rate_per_hour: employeeData.billingRate ? parseFloat(employeeData.billingRate) : null,
      }
      
      const response = await apiClient.post('/api/employees', backendData)
      return normalizeEmployeeData(response.data.employee)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.employees.all })
    },
  })
}

export const useUpdateEmployee = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async ({ id, updates }) => {
      const response = await apiClient.put(`/api/employees/${id}`, updates)
      return normalizeEmployeeData(response.data.employee)
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.employees.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.employees.detail(variables.id) })
    },
  })
}

export const useDeleteEmployee = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async (id) => {
      await apiClient.delete(`/api/employees/${id}`)
      return id
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.employees.all })
    },
  })
}
