import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Header from '../components/Header.jsx'
import ProjectGantt from '../components/ProjectGantt.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { getCookie } from '../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '../utils/constants.js'
import { usePermissions } from '../context/PermissionContext.jsx'

const ProjectDetails = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { hasPermission } = usePermissions()
  const [project, setProject] = useState(null)
  const [teamMembers, setTeamMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [activeTab, setActiveTab] = useState('summary')
  const [showEditModal, setShowEditModal] = useState(false)
  const [editingProject, setEditingProject] = useState(null)
  const [updatingProject, setUpdatingProject] = useState(false)
  const [employees, setEmployees] = useState([])
  const [customers, setCustomers] = useState([])
  const [availablePractices, setAvailablePractices] = useState([
    'Digital', 'Elastic', 'Data Engineering', 'ML', 'Agents', 
    'Looker', 'Infra', 'GenAI', 'Cloud'
  ])
  const [documentation, setDocumentation] = useState(null)
  const [savingDocumentation, setSavingDocumentation] = useState(false)
  const [expandedSections, setExpandedSections] = useState({})

  // Add refs to track if static data has been loaded
  const employeesLoadedRef = useRef(false)
  const customersLoadedRef = useRef(false)
  const practicesLoadedRef = useRef(false)

  // Memoize fetchProject with useCallback
  const fetchProject = useCallback(async () => {
    const token = getCookie(TOKEN)
    if (!token) {
      setError('Authentication required')
      return
    }

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/projects/${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        throw new Error('Failed to fetch project')
      }

      const data = await response.json()
      setProject(data.project)
    } catch (err) {
      console.error('Error fetching project:', err)
      setError('Failed to load project details')
    }
  }, [id]) // Include id in dependencies

  // Memoize fetchTeamMembers with useCallback
  const fetchTeamMembers = useCallback(async () => {
    const token = getCookie(TOKEN)
    if (!token) return

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/projects/${id}/team`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (response.ok) {
        const data = await response.json()
        setTeamMembers(data.team_members || [])
      }
    } catch (err) {
      console.error('Error fetching team members:', err)
    }
  }, [id]) // Include id in dependencies

  // Get current week date range
  const getCurrentWeekRange = () => {
    const today = new Date()
    const currentWeekStart = new Date(today)
    currentWeekStart.setDate(today.getDate() - today.getDay()) // Start of current week (Sunday)
    const currentWeekEnd = new Date(currentWeekStart)
    currentWeekEnd.setDate(currentWeekStart.getDate() + 6)
    
    return {
      start: currentWeekStart,
      end: currentWeekEnd
    }
  }

  // Process team members to show only current week and deduplicate employees
  const getCurrentWeekTeamMembers = () => {
    if (!teamMembers || teamMembers.length === 0) {
      return []
    }

    const weekRange = getCurrentWeekRange()
    
    // Check if allocation overlaps with current week
    const isAllocationInCurrentWeek = (allocation) => {
      if (!allocation.start_date || !allocation.end_date) return false
      
      const allocationStart = new Date(allocation.start_date)
      const allocationEnd = new Date(allocation.end_date)
      
      return allocationStart <= weekRange.end && allocationEnd >= weekRange.start
    }

    // Filter for current week allocations
    const currentWeekMembers = teamMembers.filter(member => 
      isAllocationInCurrentWeek(member)
    )

    // Deduplicate employees and aggregate their allocation percentages
    const employeeMap = new Map()
    
    currentWeekMembers.forEach(member => {
      const employeeId = member.employee_id
      if (employeeMap.has(employeeId)) {
        // Employee already exists, aggregate allocation percentage
        const existing = employeeMap.get(employeeId)
        existing.allocation_percentage += member.allocation_percentage || 0
        // Keep the most recent role if there are multiple
        if (member.role) {
          existing.role = member.role
        }
      } else {
        // New employee, add to map
        employeeMap.set(employeeId, {
          ...member,
          allocation_percentage: member.allocation_percentage || 0
        })
      }
    })

    return Array.from(employeeMap.values())
  }

  // Process all team members (overall allocation)
  const getAllTeamMembers = () => {
    if (!teamMembers || teamMembers.length === 0) {
      return []
    }

    // Deduplicate employees and aggregate their allocation percentages
    const employeeMap = new Map()
    
    teamMembers.forEach(member => {
      const employeeId = member.employee_id
      if (employeeMap.has(employeeId)) {
        // Employee already exists, aggregate allocation percentage
        const existing = employeeMap.get(employeeId)
        existing.allocation_percentage += member.allocation_percentage || 0
        // Keep the most recent role if there are multiple
        if (member.role) {
          existing.role = member.role
        }
      } else {
        // New employee, add to map
        employeeMap.set(employeeId, {
          ...member,
          allocation_percentage: member.allocation_percentage || 0
        })
      }
    })

    return Array.from(employeeMap.values())
  }

  // Memoize fetchEmployees - only fetch once
  const fetchEmployees = useCallback(async () => {
    // Skip if already loaded
    if (employeesLoadedRef.current) return
    
    const token = getCookie(TOKEN)
    if (!token) return

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/employees`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (response.ok) {
        const data = await response.json()
        setEmployees(data.employees || [])
        employeesLoadedRef.current = true // Mark as loaded
      }
    } catch (error) {
      console.error('Error fetching employees:', error)
    }
  }, []) // No dependencies - only fetch once

  // Memoize fetchCustomers - only fetch once
  const fetchCustomers = useCallback(async () => {
    // Skip if already loaded
    if (customersLoadedRef.current) return
    
    const token = getCookie(TOKEN)
    if (!token) return

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/customers`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (response.ok) {
        const data = await response.json()
        setCustomers(data.customers || [])
        customersLoadedRef.current = true // Mark as loaded
      }
    } catch (error) {
      console.error('Error fetching customers:', error)
    }
  }, []) // No dependencies - only fetch once

  // Memoize fetchAvailablePractices - only fetch once
  const fetchAvailablePractices = useCallback(async () => {
    // Skip if already loaded
    if (practicesLoadedRef.current) return
    
    const token = getCookie(TOKEN)
    if (!token) return

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/practices`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (response.ok) {
        const data = await response.json()
        const practiceNames = data.practices.map(practice => practice.name)
        setAvailablePractices(practiceNames)
        practicesLoadedRef.current = true // Mark as loaded
      }
    } catch (error) {
      console.error('Error fetching practices:', error)
    }
  }, []) // No dependencies - only fetch once

  // Memoize fetchDocumentation
  const fetchDocumentation = useCallback(async () => {
    const token = getCookie(TOKEN)
    if (!token) return

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/projects/${id}/documentation`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (response.ok) {
        const data = await response.json()
        setDocumentation(data.documentation)
      }
    } catch (error) {
      console.error('Error fetching documentation:', error)
    }
  }, [id]) // Include id in dependencies

  // Add custom practice to backend
  const addCustomPractice = async (practiceName) => {
    const token = getCookie(TOKEN)
    if (!token) return false

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/practices`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ name: practiceName })
      })
      
      if (response.ok) {
        setAvailablePractices(prev => [...prev, practiceName])
        return true
      } else {
        const errorData = await response.json()
        console.error('Error adding practice:', errorData)
        return false
      }
    } catch (error) {
      console.error('Error adding practice:', error)
      return false
    }
  }

  // Main data loading effect - only runs when id changes
  useEffect(() => {
    if (!id) return

    let isMounted = true // Track if component is still mounted

    const loadData = async () => {
      setLoading(true)
      setError(null) // Clear previous errors
      
      try {
        // Only fetch project-specific data in parallel
        // Static data (employees, customers, practices) will be fetched separately
        await Promise.all([
          fetchProject(),
          fetchTeamMembers()
        ])
        
        // Fetch static data only if not already loaded
        await Promise.all([
          fetchEmployees(),
          fetchCustomers(),
          fetchAvailablePractices()
        ])
      } catch (err) {
        if (isMounted) {
          setError('Failed to load project data')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadData()

    // Cleanup function
    return () => {
      isMounted = false
    }
  }, [id, fetchProject, fetchTeamMembers, fetchEmployees, fetchCustomers, fetchAvailablePractices])

  // Documentation loading effect - only when documents tab is active
  useEffect(() => {
    if (id && activeTab === 'documents') {
      fetchDocumentation()
    }
  }, [id, activeTab, fetchDocumentation])

  const getStatusColor = (status) => {
    switch (status) {
      case 'Active':
        return 'bg-green-100 text-green-800'
      case 'Planning':
        return 'bg-yellow-100 text-yellow-800'
      case 'Completed':
        return 'bg-green-100 text-green-800'
      case 'On Hold':
        return 'bg-red-100 text-red-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const formatCurrency = (amount) => {
    if (!amount) return '$0'
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount)
  }

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A'
    const date = new Date(dateString)
    return date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    })
  }

  const calculateDaysRemaining = (endDate) => {
    if (!endDate) return null
    const today = new Date()
    const end = new Date(endDate)
    const diffTime = end - today
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
    return diffDays
  }

  const handleEditProject = () => {
    setEditingProject({ ...project })
    setShowEditModal(true)
  }

  const handleUpdateProject = async (updatedData) => {
    const token = getCookie(TOKEN)
    if (!token) {
      setError('Authentication required')
      return
    }

    setUpdatingProject(true)
    try {
      // Handle custom practice - add to backend if it's a new custom practice
      let finalPractice = updatedData.practice
      if (updatedData.practice === 'Others' && updatedData.practice_other) {
        const customPractice = updatedData.practice_other.trim()
        // Check if this custom practice already exists in our available practices
        if (!availablePractices.includes(customPractice)) {
          // Add the custom practice to backend
          const success = await addCustomPractice(customPractice)
          if (!success) {
            alert('Failed to add custom practice. Please try again.')
            setUpdatingProject(false)
            return
          }
        }
        finalPractice = customPractice
      }

      // Handle practice field - use custom value if "Others" is selected
      const processedData = {
        ...updatedData,
        practice: finalPractice
      }
      
      // Handle file upload or deletion
      let response
      if (updatedData.project_file || updatedData.delete_project_file) {
        // Use FormData for file uploads/deletions
        const formData = new FormData()
        Object.entries(processedData).forEach(([key, value]) => {
          if (key === 'project_file' && value instanceof File) {
            formData.append(key, value)
          } else if (key === 'delete_project_file' && value === true) {
            formData.append(key, 'true')
          } else if (value !== undefined && value !== null && key !== 'project_file' && key !== 'delete_project_file') {
            // Convert to string for FormData
            formData.append(key, typeof value === 'object' ? JSON.stringify(value) : value)
          }
        })
        response = await fetch(`${getApiBaseUrl()}/api/projects/${id}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`
            // Don't set Content-Type - browser will set it with boundary
          },
          body: formData
        })
      } else {
        // Use JSON for regular updates without files
        response = await fetch(`${getApiBaseUrl()}/api/projects/${id}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(processedData)
        })
      }

      if (!response.ok) {
        throw new Error('Failed to update project')
      }

      const data = await response.json()
      
      // Update state optimistically - no refetch needed
      if (data.project) {
        setProject(data.project)
      }
      
      setShowEditModal(false)
      setEditingProject(null)
      
      // Note: Using optimistic updates - no fetchProject() call needed
    } catch (err) {
      console.error('Error updating project:', err)
      setError('Failed to update project')
    } finally {
      setUpdatingProject(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="w-[97%] mx-auto px-6 py-8">
          <LoadingSpinner message="Loading project details..." size="medium" />
        </div>
      </div>
    )
  }

  if (error || !project) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 m-6">
        <div className="text-red-800">Error: {error || 'Project not found'}</div>
        <button 
          onClick={() => navigate('/projects', { state: { activeTab: 'projects' } })}
          className="mt-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
        >
          Back to Projects
        </button>
      </div>
    )
  }

  const daysRemaining = calculateDaysRemaining(project.end_date)
  const budgetUtilization = project.budget && project.spent_budget 
    ? ((project.spent_budget / project.budget) * 100).toFixed(1)
    : 0

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      
      <div className="w-[97%] mx-auto px-6 py-2">
        {/* Back Button */}
        <div className="mb-2">
          <button
            onClick={() => navigate('/projects', { state: { activeTab: 'projects' } })}
            className="text-slate-600 hover:text-slate-800 flex items-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"/>
            </svg>
            Back to Projects
          </button>
        </div>

        {/* Project Header */}
        <div className="bg-white border border-slate-200 rounded-lg p-3 mb-2">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <h1 className="text-lg font-semibold text-slate-900">{project.name}</h1>
              <span className={`px-2 py-0.5 text-xs font-semibold rounded-full ${getStatusColor(project.status)}`}>
                {project.status}
              </span>
            </div>
            
            <div>
              <button 
                onClick={handleEditProject}
                disabled={!hasPermission('project-edit')}
                className={`${hasPermission('project-edit') ? 'bg-green-700 hover:bg-green-700' : 'bg-gray-400 cursor-not-allowed'} px-3 py-1.5 text-xs text-white rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed`}
                title={hasPermission('project-edit') ? "Edit Project" : "Edit Project (No Permission)"}
              >
                Edit Project
              </button>
            </div>
          </div>
        </div>

        {/* Detail Tabs */}
        <div className="bg-white border border-slate-200 rounded-lg mb-2">
          <div className="flex border-b border-slate-200">
            {['Summary', 'Team', 'Timeline', 'Budget', 'Risks', 'Documents'].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab.toLowerCase())}
                className={`px-6 py-2 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab.toLowerCase()
                    ? 'border-green-700 text-green-700 bg-green-50'
                    : 'border-transparent text-slate-600 hover:text-slate-800 hover:bg-slate-50'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Tab Content */}
        {activeTab === 'summary' && (
          <div className="space-y-6">
            {/* Project Overview */}
            <div className="bg-white border border-slate-200 rounded-lg">
              <div className="bg-slate-50 border-b border-slate-200 px-6 py-4">
                <h2 className="text-lg font-semibold text-slate-900">Project Overview</h2>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div className="flex">
                      <div className="w-32 text-sm font-medium text-slate-600">Client</div>
                      <div className="text-sm text-slate-900">{project.client || 'N/A'}</div>
                    </div>
                    <div className="flex">
                      <div className="w-32 text-sm font-medium text-slate-600">Timeline</div>
                      <div className="text-sm text-slate-900">
                        {formatDate(project.start_date)} - {formatDate(project.end_date)}
                        {daysRemaining !== null && (
                          <span className={`ml-2 text-xs px-2 py-1 rounded-full ${
                            daysRemaining < 0 ? 'bg-red-100 text-red-800' :
                            daysRemaining < 30 ? 'bg-yellow-100 text-yellow-800' :
                            'bg-green-100 text-green-800'
                          }`}>
                            {daysRemaining < 0 ? `${Math.abs(daysRemaining)} days overdue` :
                             daysRemaining === 0 ? 'Due today' :
                             `${daysRemaining} days remaining`}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex">
                      <div className="w-32 text-sm font-medium text-slate-600">Budget</div>
                      <div className="text-sm text-slate-900">
                        {formatCurrency(project.budget)} 
                        {project.spent_budget && (
                          <span className="text-slate-600 ml-2">
                            ({formatCurrency(project.spent_budget)} spent - {budgetUtilization}%)
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex">
                      <div className="w-32 text-sm font-medium text-slate-600">Priority</div>
                      <div className="text-sm text-slate-900">{project.priority || 'Medium'}</div>
                    </div>
                    <div className="flex">
                      <div className="w-32 text-sm font-medium text-slate-600">Type</div>
                      <div className="text-sm text-slate-900">{project.project_type || 'N/A'}</div>
                    </div>
                    {project.project_type === 'Customer Projects' && project.custom_project_type && (
                      <div className="flex">
                        <div className="w-32 text-sm font-medium text-slate-600">Customer Type</div>
                        <div className="text-sm text-slate-900">{project.custom_project_type}</div>
                      </div>
                    )}
                    <div className="flex">
                      <div className="w-32 text-sm font-medium text-slate-600">Practice</div>
                      <div className="text-sm text-slate-900">{project.practice || 'N/A'}</div>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div className="flex">
                      <div className="w-32 text-sm font-medium text-slate-600">Progress</div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-slate-200 rounded-full h-2">
                            <div 
                              className="bg-green-700 h-2 rounded-full transition-all duration-300" 
                              style={{ width: `${project.progress_percentage}%` }}
                            ></div>
                          </div>
                          <span className="text-sm text-slate-600">{project.progress_percentage}%</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex">
                      <div className="w-32 text-sm font-medium text-slate-600">Team Size</div>
                      <div className="text-sm text-slate-900">
                        {getAllTeamMembers().length} members
                      </div>
                    </div>
                    <div className="flex">
                      <div className="w-32 text-sm font-medium text-slate-600">Created</div>
                      <div className="text-sm text-slate-900">{formatDate(project.created_at)}</div>
                    </div>
                    <div className="flex">
                      <div className="w-32 text-sm font-medium text-slate-600">Last Updated</div>
                      <div className="text-sm text-slate-900">{formatDate(project.updated_at)}</div>
                    </div>
                  </div>
                </div>
                {project.description && (
                  <div className="mt-6 pt-6 border-t border-slate-200">
                    <div className="text-sm font-medium text-slate-600 mb-2">Description</div>
                    <div className="text-sm text-slate-900 leading-relaxed">{project.description}</div>
                  </div>
                )}
              </div>
            </div>

            {/* Team Allocation */}
            <div className="bg-white border border-slate-200 rounded-lg">
              <div className="bg-slate-50 border-b border-slate-200 px-6 py-4">
                <h2 className="text-lg font-semibold text-slate-900">Team Allocation (Current Week)</h2>
              </div>
              <div className="p-6">
                {(() => {
                  const currentWeekMembers = getCurrentWeekTeamMembers()
                  return currentWeekMembers.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {currentWeekMembers.map((member, index) => (
                        <div key={`${member.employee_id}-${index}`} className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                          <div className="text-sm font-medium text-slate-900">{member.employee_name}</div>
                          <div className="text-sm text-slate-600 mb-2">{member.role}</div>
                          <div className="flex items-center justify-between">
                            <span className={`text-sm font-medium ${
                              member.allocation_percentage > 100 ? 'text-red-600' : 'text-slate-900'
                            }`}>
                              {member.allocation_percentage}%
                            </span>
                            <span className={`px-2 py-1 text-xs rounded-full ${
                              member.status === 'Active' ? 'bg-green-100 text-green-800' :
                              member.status === 'Planning' ? 'bg-yellow-100 text-yellow-800' :
                              'bg-gray-100 text-gray-800'
                            }`}>
                              {member.status}
                            </span>
                          </div>
                          {member.start_date && (
                            <div className="text-xs text-slate-500 mt-2">
                              {formatDate(member.start_date)} - {member.end_date ? formatDate(member.end_date) : 'Ongoing'}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <svg className="mx-auto h-12 w-12 text-slate-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/>
                      </svg>
                      <h3 className="text-sm font-medium text-slate-900 mb-1">No team members assigned for current week</h3>
                      <p className="text-sm text-slate-500">This project doesn't have any team members allocated for the current week.</p>
                    </div>
                  )
                })()}
              </div>
            </div>

            {/* Timeline and Milestones */}
            {/* <div className="bg-white border border-slate-200 rounded-lg">
              <div className="bg-slate-50 border-b border-slate-200 px-6 py-4">
                <h2 className="text-lg font-semibold text-slate-900">Timeline & Milestones</h2>
              </div>
              <div className="p-6">
                <div className="bg-slate-50 border border-dashed border-slate-300 rounded-lg p-8 text-center">
                  <div className="text-lg font-semibold text-slate-700 mb-3">Project Timeline</div>
                  <div className="text-sm text-slate-600 leading-relaxed">
                    This section will display a visual timeline of project milestones:
                    <ul className="text-left mt-3 space-y-1">
                      <li>• Milestone name, deadline, and current status</li>
                      <li>• Owner and dependencies</li>
                      <li>• Completion percentage and indicators</li>
                      <li>• Critical path visualization</li>
                    </ul>
                    The timeline will provide a visual representation of project progress and upcoming deadlines.
                  </div>
                </div>
              </div>
            </div> */}
          </div>
        )}

        {activeTab === 'team' && (
          <div className="space-y-6">
            {/* Current Week Team Allocation */}
            <div className="bg-white border border-slate-200 rounded-lg">
              <div className="bg-slate-50 border-b border-slate-200 px-6 py-4">
                <h2 className="text-lg font-semibold text-slate-900">Current Week Team Allocation</h2>
              </div>
              <div className="p-6">
                {(() => {
                  const currentWeekMembers = getCurrentWeekTeamMembers()
                  return currentWeekMembers.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {currentWeekMembers.map((member, index) => (
                        <div key={`current-${member.employee_id}-${index}`} className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                          <div className="flex items-start justify-between mb-3">
                            <div>
                              <div className="text-sm font-medium text-slate-900">{member.employee_name}</div>
                              <div className="text-sm text-slate-600">{member.role}</div>
                            </div>
                            <span className={`px-2 py-1 text-xs rounded-full ${
                              member.status === 'Active' ? 'bg-green-100 text-green-800' :
                              member.status === 'Planning' ? 'bg-yellow-100 text-yellow-800' :
                              'bg-gray-100 text-gray-800'
                            }`}>
                              {member.status}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className={`text-sm font-medium ${
                              member.allocation_percentage > 100 ? 'text-red-600' : 'text-slate-900'
                            }`}>
                              {member.allocation_percentage}% allocation
                            </span>
                            {member.allocation_percentage > 100 && (
                              <span className="text-xs text-red-600 font-medium">Over-allocated</span>
                            )}
                          </div>
                          {member.start_date && (
                            <div className="text-xs text-slate-500 mt-2">
                              {formatDate(member.start_date)} - {member.end_date ? formatDate(member.end_date) : 'Ongoing'}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <svg className="mx-auto h-12 w-12 text-slate-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/>
                      </svg>
                      <h3 className="text-sm font-medium text-slate-900 mb-1">No team members assigned for current week</h3>
                      <p className="text-sm text-slate-500">This project doesn't have any team members allocated for the current week.</p>
                    </div>
                  )
                })()}
              </div>
            </div>

            {/* Overall Team Allocation */}
            <div className="bg-white border border-slate-200 rounded-lg">
              <div className="bg-slate-50 border-b border-slate-200 px-6 py-4">
                <h2 className="text-lg font-semibold text-slate-900">Overall Team Allocation</h2>
              </div>
              <div className="p-6">
                {(() => {
                  const allTeamMembers = getAllTeamMembers()
                  return allTeamMembers.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {allTeamMembers.map((member, index) => (
                        <div key={`overall-${member.employee_id}-${index}`} className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                          <div className="flex items-start justify-between mb-3">
                            <div>
                              <div className="text-sm font-medium text-slate-900">{member.employee_name}</div>
                              <div className="text-sm text-slate-600">{member.role}</div>
                            </div>
                            <span className={`px-2 y-1 text-xs rounded-full ${
                              member.status === 'Active' ? 'bg-green-100 text-green-800' :
                              member.status === 'Planning' ? 'bg-yellow-100 text-yellow-800' :
                              'bg-gray-100 text-gray-800'
                            }`}>
                              {member.status}
                            </span>
                          </div>
                          {/* <div className="flex items-center justify-between">
                            <span className={`text-sm font-medium ${
                              member.allocation_percentage > 100 ? 'text-red-600' : 'text-slate-900'
                            }`}>
                              {member.allocation_percentage}% allocation
                            </span>
                            {member.allocation_percentage > 100 && (
                              <span className="text-xs text-red-600 font-medium">Over-allocated</span>
                            )}
                          </div> */}
                          {/* {member.start_date && (
                            <div className="text-xs text-slate-500 mt-2">
                              {formatDate(member.start_date)} - {member.end_date ? formatDate(member.end_date) : 'Ongoing'}
                            </div>
                          )} */}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <svg className="mx-auto h-12 w-12 text-slate-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/>
                      </svg>
                      <h3 className="text-sm font-medium text-slate-900 mb-1">No team members assigned</h3>
                      <p className="text-sm text-slate-500">This project doesn't have any team members allocated.</p>
                    </div>
                  )
                })()}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'timeline' && (
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <ProjectGantt projectId={id} project={project} />
          </div>
        )}

        {activeTab === 'budget' && (
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="text-center py-8">
              <div className="text-lg font-semibold text-slate-700 mb-3">Budget Management</div>
              <div className="text-sm text-slate-600">
                This section will provide detailed budget breakdown, expense tracking, and financial reporting.
              </div>
            </div>
          </div>
        )}

        {activeTab === 'risks' && (
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="text-center py-8">
              <div className="text-lg font-semibold text-slate-700 mb-3">Risk Management</div>
              <div className="text-sm text-slate-600">
                This section will track project risks, mitigation strategies, and risk assessment reports.
              </div>
            </div>
          </div>
        )}

        {activeTab === 'documents' && (
          <ProjectDocumentationTab
            projectId={id}
            documentation={documentation}
            employees={employees}
            onSave={fetchDocumentation}
            savingDocumentation={savingDocumentation}
            setSavingDocumentation={setSavingDocumentation}
            expandedSections={expandedSections}
            setExpandedSections={setExpandedSections}
          />
        )}
      </div>

      {/* Edit Project Modal */}
      {showEditModal && editingProject && (
        <EditProjectModal
          project={editingProject}
          onUpdate={handleUpdateProject}
          onCancel={() => {
            setShowEditModal(false)
            setEditingProject(null)
          }}
          updatingProject={updatingProject}
          employees={employees}
          customers={customers}
          availablePractices={availablePractices}
        />
      )}
    </div>
  )
}

// Owner Multi-Select Component
const OwnerMultiSelect = ({ label, employees, selectedIds, onChange }) => {
  const [isOpen, setIsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const dropdownRef = useRef(null)

  const activeEmployees = useMemo(() => {
    return employees
      .filter(emp => (emp.employee_status || 'Active') === 'Active')
      .map(emp => ({
        id: emp.id,
        name: `${emp.first_name || ''} ${emp.last_name || ''}`.trim(),
        designation: emp.designation || '',
        department: emp.department || ''
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [employees])

  const selectedEmployees = useMemo(() => {
    return activeEmployees.filter(emp => selectedIds.includes(emp.id))
  }, [activeEmployees, selectedIds])

  const filteredEmployees = useMemo(() => {
    if (!searchTerm.trim()) return activeEmployees
    
    const searchLower = searchTerm.toLowerCase()
    return activeEmployees.filter(emp =>
      emp.name.toLowerCase().includes(searchLower) ||
      emp.designation.toLowerCase().includes(searchLower) ||
      emp.department.toLowerCase().includes(searchLower)
    )
  }, [activeEmployees, searchTerm])

  const handleToggle = (employeeId) => {
    const newSelection = selectedIds.includes(employeeId)
      ? selectedIds.filter(v => v !== employeeId)
      : [...selectedIds, employeeId]
    onChange(newSelection)
  }

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false)
        setSearchTerm('')
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div className="relative" ref={dropdownRef}>
      <label className="block text-sm font-medium text-slate-700 mb-2">
        {label}
      </label>

      {/* Selected Employees Display */}
      {selectedEmployees.length > 0 && (
        <div className="mb-3 p-3 bg-slate-50 border border-slate-200 rounded-lg max-h-32 overflow-y-auto">
          <div className="flex flex-wrap gap-2">
            {selectedEmployees.map(emp => (
              <div
                key={emp.id}
                className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-lg"
              >
                <span className="text-sm text-slate-900">{emp.name}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    handleToggle(emp.id)
                  }}
                  className="text-slate-400 hover:text-red-600 transition-colors"
                  title="Remove"
                >
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                  </svg>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Dropdown Trigger */}
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-4 py-3 border border-slate-300 rounded-lg cursor-pointer bg-white flex items-center justify-between hover:border-slate-400 transition-colors"
      >
        <span className={selectedEmployees.length > 0 ? 'text-slate-900' : 'text-slate-500'}>
          {selectedEmployees.length > 0 
            ? `${selectedEmployees.length} employee${selectedEmployees.length !== 1 ? 's' : ''} selected`
            : 'Click to select employees...'
          }
        </span>
        <svg className={`w-5 h-5 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="currentColor" viewBox="0 0 24 24">
          <path d="M7 10l5 5 5-5z"/>
        </svg>
      </div>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-96 overflow-hidden">
          {/* Search Input */}
          <div className="p-3 border-b border-slate-200">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search employees..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
              onClick={(e) => e.stopPropagation()}
            />
          </div>

          {/* Employee List */}
          <div className="max-h-64 overflow-y-auto">
            {filteredEmployees.length > 0 ? (
              filteredEmployees.map(emp => {
                const isSelected = selectedIds.includes(emp.id)
                return (
                  <div
                    key={emp.id}
                    onClick={() => handleToggle(emp.id)}
                    className={`px-4 py-3 cursor-pointer hover:bg-slate-50 flex items-center gap-3 ${
                      isSelected ? 'bg-green-50' : ''
                    }`}
                  >
                    <div className={`w-5 h-5 border-2 rounded flex items-center justify-center ${
                      isSelected ? 'bg-green-700 border-green-700' : 'border-slate-300'
                    }`}>
                      {isSelected && (
                        <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>
                        </svg>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-slate-900">{emp.name}</div>
                      <div className="text-xs text-slate-500">
                        {emp.designation} {emp.department ? `• ${emp.department}` : ''}
                      </div>
                    </div>
                  </div>
                )
              })
            ) : (
              <div className="px-4 py-8 text-center text-slate-500 text-sm">
                No employees found
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// Project Documentation Tab Component
const ProjectDocumentationTab = ({ 
  projectId, 
  documentation, 
  employees, 
  onSave, 
  savingDocumentation, 
  setSavingDocumentation,
  expandedSections,
  setExpandedSections
}) => {
  const [docData, setDocData] = useState({
    owners: {
      project_owner_id: [],
      product_owner_id: [],
      technical_owner_id: []
    },
    ideation_and_discovery: {
      vision_brd_problem_statement: '',
      market_user_research: '',
      gtm_strategy: ''
    },
    planning: {
      product_roadmap: '',
      project_planner_release_roadmap: '',
      scope_changes: '',
      rtm: '',
      technical_pm_risk_assessment: ''
    },
    design_architecture: {
      architecture_document: '',
      architecture_review: '',
      hld_lld_document: '',
      ui_ux_wireframes: '',
      cloud_cost_estimate: ''
    },
    data_foundation_setup: {
      golden_dataset_creation: '',
      edge_case_data_coverage: '',
      data_reset_mechanism: ''
    },
    mvp_build_phase: {
      mvp_prototype: '',
      feature_development: '',
      api_integration_documentation: ''
    },
    engineering_quality_process: {
      sprint_artifacts_dod_acceptance_criteria: '',
      code_review: '',
      cicd_pipeline_setup: '',
      environment_setup: ''
    },
    testing_validation: {
      test_case_preparation: '',
      unit_integration_testing: '',
      qa_validation: '',
      qa_failure_handling: '',
      uat_testing: ''
    },
    release_closure: {
      sprint_review_retrospective: '',
      release_notes: ''
    },
    launch_enablement: {
      feature_deck: '',
      product_documentation: '',
      marketing_material: ''
    }
  })

  useEffect(() => {
    if (documentation) {
      // Handle backward compatibility for owners (convert single IDs to arrays)
      const owners = documentation.owners || {}
      const normalizedOwners = {
        project_owner_id: Array.isArray(owners.project_owner_id) 
          ? owners.project_owner_id 
          : (owners.project_owner_id ? [owners.project_owner_id] : []),
        product_owner_id: Array.isArray(owners.product_owner_id) 
          ? owners.product_owner_id 
          : (owners.product_owner_id ? [owners.product_owner_id] : []),
        technical_owner_id: Array.isArray(owners.technical_owner_id) 
          ? owners.technical_owner_id 
          : (owners.technical_owner_id ? [owners.technical_owner_id] : [])
      }

      // Helper function to normalize field values (convert old URL strings/objects to arrays)
      const normalizeField = (fieldValue) => {
        if (!fieldValue) return ''
        if (typeof fieldValue === 'string') {
          if (fieldValue === 'N/A') return 'N/A'
          if (fieldValue.startsWith('http')) {
            // Convert old URL string to array with one link
            return [{ title: '', url: fieldValue }]
          }
          return fieldValue // Date string
        }
        if (Array.isArray(fieldValue)) {
          // Already an array, return as is
          return fieldValue
        }
        if (typeof fieldValue === 'object' && fieldValue !== null) {
          // Single link object, convert to array
          if (fieldValue.url !== undefined || fieldValue.title !== undefined) {
            return [fieldValue]
          }
        }
        return fieldValue // Other types
      }

      const normalizeSection = (sectionData) => {
        if (!sectionData) return {}
        const normalized = {}
        for (const [key, value] of Object.entries(sectionData)) {
          normalized[key] = normalizeField(value)
        }
        return normalized
      }

      setDocData({
        owners: normalizedOwners,
        ideation_and_discovery: normalizeSection(documentation.ideation_and_discovery) || {
          vision_brd_problem_statement: '',
          market_user_research: '',
          gtm_strategy: ''
        },
        planning: normalizeSection(documentation.planning) || {
          product_roadmap: '',
          project_planner_release_roadmap: '',
          scope_changes: '',
          rtm: '',
          technical_pm_risk_assessment: ''
        },
        design_architecture: normalizeSection(documentation.design_architecture) || {
          architecture_document: '',
          architecture_review: '',
          hld_lld_document: '',
          ui_ux_wireframes: '',
          cloud_cost_estimate: ''
        },
        data_foundation_setup: normalizeSection(documentation.data_foundation_setup) || {
          golden_dataset_creation: '',
          edge_case_data_coverage: '',
          data_reset_mechanism: ''
        },
        mvp_build_phase: normalizeSection(documentation.mvp_build_phase) || {
          mvp_prototype: '',
          feature_development: '',
          api_integration_documentation: ''
        },
        engineering_quality_process: normalizeSection(documentation.engineering_quality_process) || {
          sprint_artifacts_dod_acceptance_criteria: '',
          code_review: '',
          cicd_pipeline_setup: '',
          environment_setup: ''
        },
        testing_validation: normalizeSection(documentation.testing_validation) || {
          test_case_preparation: '',
          unit_integration_testing: '',
          qa_validation: '',
          qa_failure_handling: '',
          uat_testing: ''
        },
        release_closure: normalizeSection(documentation.release_closure) || {
          sprint_review_retrospective: '',
          release_notes: ''
        },
        launch_enablement: normalizeSection(documentation.launch_enablement) || {
          feature_deck: '',
          product_documentation: '',
          marketing_material: ''
        }
      })
    }
  }, [documentation])

  // State for new link inputs (keyed by section_field)
  const [newLinkInputs, setNewLinkInputs] = useState({})
  // State for tracking which link is being edited (keyed by section_field)
  const [editingLinkIndex, setEditingLinkIndex] = useState({})

  const toggleSection = (sectionKey) => {
    setExpandedSections(prev => ({
      ...prev,
      [sectionKey]: !prev[sectionKey]
    }))
  }

  const handleFieldChange = (section, field, value) => {
    setDocData(prev => ({
      ...prev,
      [section]: {
        ...prev[section],
        [field]: value
      }
    }))
  }

  const getNewLinkInput = (section, field) => {
    const key = `${section}_${field}`
    return newLinkInputs[key] || { title: '', url: '' }
  }

  const setNewLinkInput = (section, field, value) => {
    const key = `${section}_${field}`
    setNewLinkInputs(prev => ({
      ...prev,
      [key]: value
    }))
  }

  const getEditingLinkIndex = (section, field) => {
    const key = `${section}_${field}`
    return editingLinkIndex[key] !== undefined ? editingLinkIndex[key] : null
  }

  const setEditingLinkIndexForField = (section, field, index) => {
    const key = `${section}_${field}`
    setEditingLinkIndex(prev => ({
      ...prev,
      [key]: index
    }))
  }

  const handleOwnerChange = (field, employeeIds) => {
    setDocData(prev => ({
      ...prev,
      owners: {
        ...prev.owners,
        [field]: Array.isArray(employeeIds) ? employeeIds : []
      }
    }))
  }

  const handleSave = async () => {
    const token = getCookie(TOKEN)
    if (!token) {
      alert('Authentication required')
      return
    }

    setSavingDocumentation(true)
    try {
      const response = await fetch(`${getApiBaseUrl()}/api/projects/${projectId}/documentation`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(docData)
      })

      if (!response.ok) {
        throw new Error('Failed to save documentation')
      }

      alert('Documentation saved successfully')
      if (onSave) {
        onSave()
      }
    } catch (err) {
      console.error('Error saving documentation:', err)
      alert('Failed to save documentation')
    } finally {
      setSavingDocumentation(false)
    }
  }

  const renderInputField = (section, field, label) => {
    const value = docData[section]?.[field] || ''
    const isLinkArray = Array.isArray(value)
    const isLinkObject = typeof value === 'object' && value !== null && !Array.isArray(value) && (value.url !== undefined || value.title !== undefined)
    const isLink = isLinkArray || isLinkObject
    const isDate = typeof value === 'string' && value !== '' && value !== 'N/A' && !isLink
    const isNA = value === 'N/A'
    
    // Determine current type from value
    let currentType = 'type'
    if (isLink) {
      currentType = 'link'
    } else if (isNA) {
      currentType = 'na'
    } else if (isDate) {
      currentType = 'date'
    }

    // Get links array (handle both array and single object for backward compatibility)
    const linksArray = isLinkArray ? value : (isLinkObject ? [value] : [])
    const newLink = getNewLinkInput(section, field)
    const editingIndex = getEditingLinkIndex(section, field)
    const isEditing = editingIndex !== null

    const handleAddLink = () => {
      if (newLink.title && newLink.url) {
        if (isEditing) {
          // Update existing link
          const updatedLinks = [...linksArray]
          updatedLinks[editingIndex] = { title: newLink.title, url: newLink.url }
          handleFieldChange(section, field, updatedLinks)
          setNewLinkInput(section, field, { title: '', url: '' })
          setEditingLinkIndexForField(section, field, null)
        } else {
          // Add new link
          const updatedLinks = [...linksArray, { title: newLink.title, url: newLink.url }]
          handleFieldChange(section, field, updatedLinks)
          setNewLinkInput(section, field, { title: '', url: '' })
        }
      }
    }

    const handleEditLink = (index) => {
      setEditingLinkIndexForField(section, field, index)
      setNewLinkInput(section, field, { ...linksArray[index] })
    }

    const handleCancelEdit = () => {
      setNewLinkInput(section, field, { title: '', url: '' })
      setEditingLinkIndexForField(section, field, null)
    }

    const handleDeleteLink = (index) => {
      const updatedLinks = linksArray.filter((_, i) => i !== index)
      handleFieldChange(section, field, updatedLinks.length > 0 ? updatedLinks : '')
      // If deleting the link being edited, cancel edit
      if (editingIndex === index) {
        handleCancelEdit()
      }
    }
    
    return (
      <div className="mb-4">
        <label className="block text-sm font-medium text-slate-700 mb-1">{label}</label>
        <div className="flex gap-2 items-center">
          <select
            value={currentType}
            onChange={(e) => {
              if (e.target.value === 'type') {
                handleFieldChange(section, field, '')
              } else if (e.target.value === 'na') {
                handleFieldChange(section, field, 'N/A')
              } else if (e.target.value === 'date') {
                handleFieldChange(section, field, new Date().toISOString().split('T')[0])
              } else if (e.target.value === 'link') {
                handleFieldChange(section, field, [])
              }
            }}
            className="px-3 py-2 h-10 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
          >
            <option value="type">Select Type</option>
            <option value="date">Date</option>
            <option value="na">N/A</option>
            <option value="link">Link</option>
          </select>
          {(currentType === 'link' || currentType === 'date' || currentType === 'na') && (
            <>
              {currentType === 'link' ? (
                <div className="flex-1">
                  {/* Input fields for adding new link */}
                  <div className="flex gap-2 items-center">
                    <input
                      type="url"
                      value={newLink.title}
                      onChange={(e) => setNewLinkInput(section, field, { ...newLink, title: e.target.value })}
                      placeholder="Link Title"
                      className="flex-1 px-3 py-2 h-10 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
                    />
                    <input
                      type="text"
                      value={newLink.url}
                      onChange={(e) => setNewLinkInput(section, field, { ...newLink, url: e.target.value })}
                      placeholder="Link URL"
                      className="flex-1 px-3 py-2 h-10 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
                    />
                    <button
                      type="button"
                      onClick={handleAddLink}
                      disabled={!newLink.title || !newLink.url}
                      className="px-4 py-2 h-10 bg-green-700 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 whitespace-nowrap"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={isEditing ? "M5 13l4 4L19 7" : "M12 4v16m8-8H4"} />
                      </svg>
                      {isEditing ? 'Update' : 'Add'}
                    </button>
                    {isEditing && (
                      <button
                        type="button"
                        onClick={handleCancelEdit}
                        className="px-4 py-2 h-10 bg-slate-200 text-slate-700 rounded-lg hover:bg-slate-300 flex items-center gap-2 whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                  
                  {/* Display added links */}
                  {linksArray.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {linksArray.map((link, index) => (
                        <div key={index} className="flex items-center gap-2">
                          <a
                            href={link.url.startsWith('http') ? link.url : `https://${link.url}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-3 py-1.5 bg-green-50 text-green-700 rounded-lg hover:bg-green-100 transition-colors text-sm font-medium border border-green-200"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                            </svg>
                            {link.title}
                          </a>
                          <button
                            type="button"
                            onClick={() => handleEditLink(index)}
                            className="text-slate-600 hover:text-green-700 transition-colors"
                            title="Edit link"
                          >
                            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                              <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
                            </svg>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLink(index)}
                            className="text-red-600 hover:text-red-800 transition-colors"
                            title="Remove link"
                          >
                            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                              <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                            </svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : currentType === 'na' ? (
                <input
                  type="text"
                  value="N/A"
                  disabled
                  className="flex-1 px-3 py-2 h-10 border border-slate-300 rounded-lg bg-slate-100"
                />
              ) : (
                <input
                  type="date"
                  value={value}
                  onChange={(e) => handleFieldChange(section, field, e.target.value)}
                  onClick={(e) => {
                    e.target.showPicker?.()
                  }}
                  onFocus={(e) => {
                    e.target.showPicker?.()
                  }}
                  className="flex-1 px-3 py-2 h-10 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700 cursor-pointer"
                />
              )}
            </>
          )}
        </div>
      </div>
    )
  }

  const renderSection = (sectionKey, title, fields) => {
    const isExpanded = expandedSections[sectionKey]
    return (
      <div className="mb-4 border border-slate-200 rounded-lg">
        <button
          onClick={() => toggleSection(sectionKey)}
          className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 flex items-center justify-between rounded-t-lg"
        >
          <span className="font-semibold text-slate-900">{title}</span>
          <svg
            className={`w-5 h-5 text-slate-600 transform transition-transform ${isExpanded ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
        {isExpanded && (
          <div className="p-4">
            {fields.map(({ key, label }) => renderInputField(sectionKey, key, label))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-lg font-semibold text-slate-900">Project Documentation</h2>
        <button
          onClick={handleSave}
          disabled={savingDocumentation}
          className="px-4 py-2 bg-green-700 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
        >
          {savingDocumentation ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
              Saving...
            </>
          ) : (
            'Save Documentation'
          )}
        </button>
      </div>

      {/* Owners Details */}
      <div className="mb-6 border border-slate-200 rounded-lg">
        <button
          onClick={() => toggleSection('owners')}
          className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 flex items-center justify-between rounded-t-lg"
        >
          <span className="font-semibold text-slate-900">Owners Details</span>
          <svg
            className={`w-5 h-5 text-slate-600 transform transition-transform ${expandedSections.owners ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
        {expandedSections.owners && (
          <div className="p-4 space-y-4">
            <OwnerMultiSelect
              label="Project Owner"
              employees={employees}
              selectedIds={docData.owners?.project_owner_id || []}
              onChange={(ids) => handleOwnerChange('project_owner_id', ids)}
            />
            <OwnerMultiSelect
              label="Product Owner"
              employees={employees}
              selectedIds={docData.owners?.product_owner_id || []}
              onChange={(ids) => handleOwnerChange('product_owner_id', ids)}
            />
            <OwnerMultiSelect
              label="Technical Owner"
              employees={employees}
              selectedIds={docData.owners?.technical_owner_id || []}
              onChange={(ids) => handleOwnerChange('technical_owner_id', ids)}
            />
          </div>
        )}
      </div>

      {/* Document Sections */}
      {renderSection('ideation_and_discovery', '1️ Ideation & Discovery (Initial Stage)', [
        { key: 'vision_brd_problem_statement', label: 'Vision / BRD / Problem Statement' },
        { key: 'market_user_research', label: 'Market & User Research' },
        { key: 'gtm_strategy', label: 'GTM – Go-To-Market Strategy' }
      ])}

      {renderSection('planning', '2️ Planning & Strategy', [
        { key: 'product_roadmap', label: 'Product Roadmap' },
        { key: 'project_planner_release_roadmap', label: 'Project Planner / Release Roadmap' },
        { key: 'scope_changes', label: 'Scope Changes' },
        { key: 'rtm', label: 'RTM – Requirement Traceability Matrix' },
        { key: 'technical_pm_risk_assessment', label: 'Technical + PM Risk Assessment' }
      ])}

      {renderSection('design_architecture', '3️ Design & Architecture', [
        { key: 'architecture_document', label: 'Architecture Document' },
        { key: 'architecture_review', label: 'Architecture Review' },
        { key: 'hld_lld_document', label: 'High-Level / Low-Level Design Document' },
        { key: 'ui_ux_wireframes', label: 'UI/UX Wireframes' },
        { key: 'cloud_cost_estimate', label: 'Cloud Cost Estimate' }
      ])}

      {renderSection('data_foundation_setup', '4️ Data & Foundation Setup (if data-driven)', [
        { key: 'golden_dataset_creation', label: 'Golden Dataset Creation' },
        { key: 'edge_case_data_coverage', label: 'Edge Case Data Coverage' },
        { key: 'data_reset_mechanism', label: 'Data Reset Mechanism' }
      ])}

      {renderSection('mvp_build_phase', '5️ MVP & Build Phase', [
        { key: 'mvp_prototype', label: 'MVP / Prototype' },
        { key: 'feature_development', label: 'Feature Development' },
        { key: 'api_integration_documentation', label: 'API / Integration Documentation' }
      ])}

      {renderSection('engineering_quality_process', '6️ Engineering Quality & Process', [
        { key: 'sprint_artifacts_dod_acceptance_criteria', label: 'Sprint Artifacts – DoD, Acceptance Criteria' },
        { key: 'code_review', label: 'Code Review' },
        { key: 'cicd_pipeline_setup', label: 'CI/CD Pipeline Setup' },
        { key: 'environment_setup', label: 'Environment Setup (Dev / QA / UAT)' }
      ])}

      {renderSection('testing_validation', '7️ Testing & Validation', [
        { key: 'test_case_preparation', label: 'Test Case Preparation' },
        { key: 'unit_integration_testing', label: 'Unit & Integration Testing' },
        { key: 'qa_validation', label: 'QA Validation' },
        { key: 'qa_failure_handling', label: 'QA Failure Handling' },
        { key: 'uat_testing', label: 'UAT Testing' }
      ])}

      {renderSection('release_closure', '8️ Release & Closure', [
        { key: 'sprint_review_retrospective', label: 'Sprint Review & Retrospective' },
        { key: 'release_notes', label: 'Release Notes' }
      ])}

      {renderSection('launch_enablement', '9️ Launch & Enablement (Final Stage)', [
        { key: 'feature_deck', label: 'Feature Deck' },
        { key: 'product_documentation', label: 'Product Documentation' },
        { key: 'marketing_material', label: 'Marketing Material' }
      ])}
    </div>
  )
}

// Edit Project Modal Component
const EditProjectModal = ({ project, onUpdate, onCancel, updatingProject, employees, customers = [], availablePractices = [] }) => {
  // Check if the current practice is in the available practices list
  const isCustomPractice = project.practice && !availablePractices.includes(project.practice)
  
  const [editData, setEditData] = useState({ 
    ...project,
    spent_budget: project.spent_budget || 0,
    practice: isCustomPractice ? 'Others' : project.practice || '',
    practice_other: isCustomPractice ? project.practice : '',
    priority: project.priority || 'Medium' // Default to Medium if no priority is set
  })
  
  // Track files to delete temporarily (only delete when Save is clicked)
  const [filesToDelete, setFilesToDelete] = useState(false)
  // Track newly selected file
  const [selectedFile, setSelectedFile] = useState(null)
  // File input ref to clear it
  const fileInputRef = useRef(null)

  // State for customer search in edit modal
  const [customerSearchTerm, setCustomerSearchTerm] = useState('')
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false)

  const handleSave = () => {
    // Include file deletion and new file in editData when saving
    const dataToSave = {
      ...editData,
      delete_project_file: filesToDelete,
      project_file: selectedFile
    }
    onUpdate(dataToSave)
  }
  
  const handleFileSelect = (e) => {
    const file = e.target.files && e.target.files[0]
    if (file) {
      setSelectedFile(file)
      setFilesToDelete(false) // If new file selected, don't delete existing
    }
  }
  
  const handleDeleteExistingFile = () => {
    // Mark existing file for deletion, but DO NOT clear newly selected file
    // so that users can delete old + keep new in the same edit session
    setFilesToDelete(true)
  }
  
  const handleDeleteSelectedFile = () => {
    setSelectedFile(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  // Helper function to get customer name
  const getCustomerName = (customerId) => {
    const customer = customers.find(customer => customer.id === customerId)
    return customer ? customer.name : 'Unknown Customer'
  }

  // Filter customers based on search term
  const getFilteredCustomers = () => {
    if (!customerSearchTerm.trim()) {
      return customers
    }
    const searchLower = customerSearchTerm.toLowerCase()
    return customers.filter(customer => 
      (customer.name && customer.name.toLowerCase().includes(searchLower)) ||
      (customer.email && customer.email.toLowerCase().includes(searchLower))
    )
  }

  // Handle customer selection
  const handleCustomerSelect = (customerId) => {
    setEditData({...editData, customer_id: parseInt(customerId)})
    setCustomerSearchTerm('')
    setShowCustomerDropdown(false)
  }

  // Handle customer search input change
  const handleCustomerSearchChange = (value) => {
    setCustomerSearchTerm(value)
    setShowCustomerDropdown(true)
    
    // If user is actively typing (searching), clear the current selection
    if (value.trim() !== '') {
      setEditData({...editData, customer_id: null})
    }
  }

  // Handle customer input key down events
  const handleCustomerKeyDown = (e) => {
    if (e.key === 'Backspace' || e.key === 'Delete') {
      // If user presses backspace/delete and there's a selected value, clear it
      if (editData.customer_id && customerSearchTerm === '') {
        setEditData({...editData, customer_id: null})
        setCustomerSearchTerm('')
      }
    }
  }

  // Handle click outside for customer dropdown
  const handleCustomerClickOutside = (e) => {
    if (showCustomerDropdown && !e.target.closest('.customer-dropdown-container')) {
      setShowCustomerDropdown(false)
    }
  }

  // Add click outside listener for customer dropdown
  useEffect(() => {
    if (showCustomerDropdown) {
      document.addEventListener('click', handleCustomerClickOutside)
      return () => document.removeEventListener('click', handleCustomerClickOutside)
    }
  }, [showCustomerDropdown])

  const formatCurrency = (amount) => {
    if (!amount) return '$0'
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount)
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <h3 className="text-lg font-semibold mb-4">Edit Project</h3>
        <div className="space-y-4">
          {/* Project Files */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Project File</label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip,.pdf,.doc,.docx,.txt,.md,.json,.yml,.yaml,.csv,.xls,.xlsx,.ppt,.pptx"
              onChange={handleFileSelect}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700 mb-3"
            />
            <p className="text-xs text-slate-500 mb-3">
              Supported formats: PDF, DOC, DOCX, TXT, XLSX, XLS, PPT, PPTX
            </p>
            
            {/* File List - Shows existing file (if not deleted) and newly selected file */}
            <div className="space-y-2">
              {/* Existing file from DB (if exists and not marked for deletion) */}
              {project.project_files && !filesToDelete && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <svg className="w-5 h-5 text-slate-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                      </svg>
                      <span className="text-sm text-slate-700 truncate" title={project.project_files}>
                        {project.project_files.split('/').pop() || project.project_files}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        type="button"
                        onClick={handleDeleteExistingFile}
                        className="text-red-600 hover:text-red-800 transition-colors"
                        title="Delete file (will be saved when you click Save Changes)"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              )}
              
              {/* Newly selected file */}
              {selectedFile && (
                <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <svg className="w-5 h-5 text-green-700 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                      </svg>
                      <span className="text-sm text-green-700 truncate" title={selectedFile.name}>
                        {selectedFile.name}
                      </span>
                      <span className="text-xs text-green-700">(New)</span>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        type="button"
                        onClick={handleDeleteSelectedFile}
                        className="text-red-600 hover:text-red-800 transition-colors"
                        title="Remove selected file"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              )}
              
              {/* Show message if file will be deleted */}
              {filesToDelete && !selectedFile && (
                <div className="text-xs text-red-600 bg-red-50 p-2 rounded">
                  File will be deleted when you save changes
                </div>
              )}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Project Name</label>
            <input
              type="text"
              value={editData.name}
              onChange={(e) => setEditData({...editData, name: e.target.value})}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
            <textarea
              value={editData.description || ''}
              onChange={(e) => setEditData({...editData, description: e.target.value})}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
              rows="3"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select
                value={editData.status}
                onChange={(e) => setEditData({...editData, status: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
              >
                <option value="Planning">Planning</option>
                <option value="Active">Active</option>
                <option value="Completed">Completed</option>
                <option value="On Hold">On Hold</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
              <select
                value={editData.priority || 'Medium'}
                onChange={(e) => setEditData({...editData, priority: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                value={editData.start_date}
                onChange={(e) => setEditData({...editData, start_date: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">End Date</label>
              <input
                type="date"
                value={editData.end_date || ''}
                onChange={(e) => setEditData({...editData, end_date: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Progress (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              value={editData.progress_percentage}
              onChange={(e) => setEditData({...editData, progress_percentage: parseInt(e.target.value)})}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Total Budget ($)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={editData.budget || ''}
                onChange={(e) => setEditData({...editData, budget: parseFloat(e.target.value) || ''})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
                placeholder="Enter total budget"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Spent Budget ($)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={editData.spent_budget || ''}
                onChange={(e) => setEditData({...editData, spent_budget: parseFloat(e.target.value) || 0})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
                placeholder="Enter spent amount"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Project Type</label>
            <select
              value={editData.project_type || ''}
              onChange={(e) => setEditData({...editData, project_type: e.target.value, custom_project_type: '', customer_id: null})}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
            >
              <option value="">Select Project Type</option>
              <option value="Customer Projects">Customer Projects</option>
              <option value="POC">POC</option>
              <option value="Demo">Demo</option>
              <option value="Capability">Capability</option>
              <option value="Internal">Internal</option>
            </select>
          </div>
          {editData.project_type === 'Customer Projects' && (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Customer Name <span className="text-red-500">*</span>
                </label>
                <div className="relative customer-dropdown-container">
                  <input
                    type="text"
                    value={customerSearchTerm !== '' ? customerSearchTerm : (editData.customer_id ? getCustomerName(editData.customer_id) : '')}
                    onChange={(e) => handleCustomerSearchChange(e.target.value)}
                    onKeyDown={handleCustomerKeyDown}
                    onFocus={() => setShowCustomerDropdown(true)}
                    placeholder="Search customers..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
                    required
                  />
                  {showCustomerDropdown && (
                    <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-60 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100 hover:scrollbar-thumb-gray-400">
                      {getFilteredCustomers().length > 0 ? (
                        getFilteredCustomers().map(customer => (
                          <button
                            key={customer.id}
                            type="button"
                            onClick={() => handleCustomerSelect(customer.id)}
                            className="w-full text-left px-3 py-2 hover:bg-slate-50 transition-colors text-slate-900"
                          >
                            <div className="flex items-center justify-between">
                              <span>{customer.name}</span>
                              <span className="text-sm text-slate-500">{customer.email}</span>
                            </div>
                          </button>
                        ))
                      ) : (
                        <div className="px-3 py-2 text-slate-500 text-sm">
                          No customers found matching "{customerSearchTerm}"
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Custom Project Type</label>
                <select
                  value={editData.custom_project_type || ''}
                  onChange={(e) => setEditData({...editData, custom_project_type: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
                >
                  <option value="">Select Custom Project Type (Optional)</option>
                  <option value="Staff Augmented">Staff Augmented</option>
                  <option value="SOW">SOW</option>
                </select>
              </div>
            </>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Practice</label>
            <select
              value={editData.practice || ''}
              onChange={(e) => setEditData({...editData, practice: e.target.value})}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
            >
              <option value="">Select Practice</option>
              {availablePractices.map(practice => (
                <option key={practice} value={practice}>{practice}</option>
              ))}
              <option value="Others">Others</option>
            </select>
            {editData.practice === 'Others' && (
              <input
                type="text"
                value={editData.practice_other || ''}
                onChange={(e) => setEditData({...editData, practice_other: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700 mt-2"
                placeholder="Enter custom practice name"
              />
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Project Manager</label>
              <select
                value={editData.project_manager_id || ''}
                onChange={(e) => setEditData({...editData, project_manager_id: e.target.value ? parseInt(e.target.value) : null})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700"
              >
                <option value="">Select Project Manager</option>
                {employees
                  .filter(employee => {
                    // Filter to show only active employees
                    return (employee.employee_status || 'Active') === 'Active'
                  })
                  .map(employee => (
                    <option key={employee.id} value={employee.id}>
                      {employee.first_name} {employee.last_name} - {employee.designation}
                    </option>
                  ))}
              </select>
            </div>
            
          </div>
        </div>
        <div className="flex justify-end space-x-3 mt-6">
          <button
            onClick={onCancel}
            disabled={updatingProject}
            className="px-4 py-2 text-slate-600 hover:text-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={updatingProject}
            className="px-4 py-2 bg-green-700 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {updatingProject ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                Saving...
              </>
            ) : (
              'Save Changes'
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

export default ProjectDetails
