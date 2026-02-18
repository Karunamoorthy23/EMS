import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@services/axios'
import { queryKeys } from '@services/react-query'

export const useProjects = (filters = {}) => {
  return useQuery({
    queryKey: queryKeys.projects.list(filters),
    queryFn: async () => {
      const params = new URLSearchParams()
      
      if (filters.offset) params.append('offset', filters.offset)
      if (filters.limit) params.append('limit', filters.limit)
      if (filters.search) params.append('search', filters.search)
      if (filters.status) params.append('status', filters.status)
      if (filters.customer) params.append('customer', filters.customer)
      
      const response = await apiClient.get(`/api/projects?${params.toString()}`)
      
      return {
        projects: response.data.projects || [],
        total: response.data.total || 0,
        hasMore: response.data.has_more || false,
      }
    },
  })
}

export const useProject = (id) => {
  return useQuery({
    queryKey: queryKeys.projects.detail(id),
    queryFn: async () => {
      const response = await apiClient.get(`/api/projects/${id}`)
      return response.data.project
    },
    enabled: !!id,
  })
}

export const useProjectAllocations = (filters = {}) => {
  return useQuery({
    queryKey: queryKeys.projects.allocations(filters),
    queryFn: async () => {
      const params = new URLSearchParams()
      
      if (filters.projectId) params.append('project_id', filters.projectId)
      if (filters.employeeId) params.append('employee_id', filters.employeeId)
      if (filters.startDate) params.append('start_date', filters.startDate)
      if (filters.endDate) params.append('end_date', filters.endDate)
      
      const response = await apiClient.get(`/api/allocations?${params.toString()}`)
      return response.data.allocations || []
    },
  })
}

export const useCreateProject = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async (projectData) => {
      const response = await apiClient.post('/api/projects', projectData)
      return response.data.project
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all })
    },
  })
}

export const useUpdateProject = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async ({ id, updates }) => {
      const response = await apiClient.put(`/api/projects/${id}`, updates)
      return response.data.project
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.detail(variables.id) })
    },
  })
}

export const useDeleteProject = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async (id) => {
      await apiClient.delete(`/api/projects/${id}`)
      return id
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all })
    },
  })
}

export const useCreateAllocation = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async (allocationData) => {
      const response = await apiClient.post('/api/allocations', allocationData)
      return response.data.allocation
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.allocations({}) })
    },
  })
}

export const useUpdateAllocation = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async ({ id, updates }) => {
      const response = await apiClient.put(`/api/allocations/${id}`, updates)
      return response.data.allocation
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.allocations({}) })
    },
  })
}

export const useDeleteAllocation = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async (id) => {
      await apiClient.delete(`/api/allocations/${id}`)
      return id
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.allocations({}) })
    },
  })
}
