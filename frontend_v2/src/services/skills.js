import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@services/axios'
import { queryKeys } from '@services/react-query'

export const useSkills = (filters = {}) => {
  return useQuery({
    queryKey: queryKeys.skills.list(filters),
    queryFn: async () => {
      const params = new URLSearchParams()
      
      if (filters.category) params.append('category', filters.category)
      if (filters.search) params.append('search', filters.search)
      
      const response = await apiClient.get(`/api/skills?${params.toString()}`)
      return response.data.skills || []
    },
  })
}

export const useSkillCategories = () => {
  return useQuery({
    queryKey: queryKeys.skills.categories,
    queryFn: async () => {
      const response = await apiClient.get('/api/skills/categories')
      return response.data.categories || []
    },
  })
}

export const useEmployeeSkills = (employeeId) => {
  return useQuery({
    queryKey: ['employee-skills', employeeId],
    queryFn: async () => {
      const response = await apiClient.get(`/api/employees/${employeeId}/skills`)
      return response.data.skills || []
    },
    enabled: !!employeeId,
  })
}

export const useAddEmployeeSkill = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async ({ employeeId, skillData }) => {
      const response = await apiClient.post(`/api/employees/${employeeId}/skills`, skillData)
      return response.data.skill
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['employee-skills', variables.employeeId] })
    },
  })
}

export const useUpdateEmployeeSkill = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async ({ employeeId, skillId, updates }) => {
      const response = await apiClient.put(`/api/employees/${employeeId}/skills/${skillId}`, updates)
      return response.data.skill
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['employee-skills', variables.employeeId] })
    },
  })
}

export const useDeleteEmployeeSkill = () => {
  const queryClient = useQueryClient()
  
  return useMutation({
    mutationFn: async ({ employeeId, skillId }) => {
      await apiClient.delete(`/api/employees/${employeeId}/skills/${skillId}`)
      return skillId
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['employee-skills', variables.employeeId] })
    },
  })
}
