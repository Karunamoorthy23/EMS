import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { usePermissions } from '../../context/PermissionContext.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useKRAAssignments } from '../../hooks/useKRAAssignments.js'
import { getApiBaseUrl, TOKEN } from '../../utils/constants.js'
import { getCookie } from '../../utils/helpers.js'
import MultiSelect from '../../components/MultiSelect.jsx'
import * as XLSX from 'xlsx'

const KRAGoalsAndMilestones = ({ initialEmployeeId = null }) => {
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const isStandalone = location.pathname === '/goals-milestones'
  const { hasPermission, permissions, refreshPermissions } = usePermissions()
  const { user } = useAuth()
  const { getEmployeeAssignments } = useKRAAssignments()
  
  // State for employees from brief API
  const [employees, setEmployees] = useState([])
  const [employeesLoading, setEmployeesLoading] = useState(false)
  const [currentUserEmployeeId, setCurrentUserEmployeeId] = useState(null)
  
  // Fetch employees from /api/employees/brief
  useEffect(() => {
    const fetchEmployees = async () => {
      setEmployeesLoading(true)
      try {
        const token = getCookie(TOKEN)
        if (!token) return
        
        const response = await fetch(`${getApiBaseUrl()}/api/employees/brief`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        })
        
        if (response.ok) {
          const data = await response.json()
          setEmployees(data.employees || [])
        } else {
          console.error('Failed to fetch employees:', response.status)
        }
      } catch (error) {
        console.error('Error fetching employees:', error)
      } finally {
        setEmployeesLoading(false)
      }
    }
    
    fetchEmployees()
  }, [])
  
  // Fetch current user's employee ID separately (since brief API doesn't include email)
  useEffect(() => {
    const fetchCurrentUserEmployeeId = async () => {
      if (!user?.email) return
      
      try {
        const token = getCookie(TOKEN)
        if (!token) return
        
        // Fetch current user's employee data by email
        const response = await fetch(`${getApiBaseUrl()}/api/employees?email=${encodeURIComponent(user.email)}&limit=1`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        })
        
        if (response.ok) {
          const data = await response.json()
          const employee = data.employees?.[0]
          if (employee?.id) {
            setCurrentUserEmployeeId(employee.id)
          }
        }
      } catch (error) {
        console.error('Error fetching current user employee ID:', error)
      }
    }
    
    fetchCurrentUserEmployeeId()
  }, [user?.email])
  
  // Function to get username from user ID
  const getUsername = (userId) => {
    if (!userId) return 'Unknown User'
    
    // Check if it's a system comment
    if (userId === 'System') return 'System'
    
    // Check if it's the current user (from JWT payload)
    if (user && (user.sub === userId || user.id === userId || user.email === userId)) {
      return user.name || user.displayName || user.email?.split('@')[0] || 'Current User'
    }
    
    // Try to find user in employees list by ID
    const employee = employees.find(emp => emp.id === parseInt(userId))
    if (employee) {
      return `${employee.first_name} ${employee.last_name}`
    }
    
    // If not found, return the user ID as fallback
    return userId
  }

  // State management
  const [selectedEmployee, setSelectedEmployee] = useState(null)
  const [employeeSearchTerm, setEmployeeSearchTerm] = useState('')
  const [showEmployeeDropdown, setShowEmployeeDropdown] = useState(false)
  const [showAllEmployees, setShowAllEmployees] = useState(false)
  const [employeeAssignments, setEmployeeAssignments] = useState([])
  const [goals, setGoals] = useState([])
  const [milestones, setMilestones] = useState([])
  const [archivedItems, setArchivedItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [currentView, setCurrentView] = useState('live') // 'live' or 'archived'
  const [showFilters, setShowFilters] = useState(false)
  const [selectedYears, setSelectedYears] = useState([])
  const [selectedImpacts, setSelectedImpacts] = useState([])
  
  // Loading states for individual operations
  const [savingGoal, setSavingGoal] = useState(false)
  const [savingMilestone, setSavingMilestone] = useState(false)
  const [deletingGoal, setDeletingGoal] = useState(null) // goal ID being deleted
  const [deletingMilestone, setDeletingMilestone] = useState(null) // milestone ID being deleted
  const [deletingComment, setDeletingComment] = useState(null) // comment ID being deleted
  const [updatingGoalStatus, setUpdatingGoalStatus] = useState(null) // goal ID being updated
  const [archivingItem, setArchivingItem] = useState(null) // item ID being archived
  const [restoringItem, setRestoringItem] = useState(null) // item ID being restored
  const [savingCardDetails, setSavingCardDetails] = useState(false) // saving card details modal
  
  // Modal states
  const [showGoalModal, setShowGoalModal] = useState(false)
  const [showMilestoneModal, setShowMilestoneModal] = useState(false)
  const [showCardDetailModal, setShowCardDetailModal] = useState(false)
  const [selectedCard, setSelectedCard] = useState(null)
  const [showKRADetailModal, setShowKRADetailModal] = useState(false)
  const [selectedKRA, setSelectedKRA] = useState(null)
  const [goalModalContextKRA, setGoalModalContextKRA] = useState(null) // Track if goal modal opened from KRA context
  const [milestoneModalContextGoal, setMilestoneModalContextGoal] = useState(null) // Track if milestone modal opened from Goal context
  
  // Form states
  const [goalForm, setGoalForm] = useState({
    kra_id: '',
    description: '',
    priority: 'medium',
    weightage: 0,
    start_date: '',
    target_date: ''
  })
  const [milestoneForm, setMilestoneForm] = useState({
    goal_id: '',
    description: '',
    priority: 'medium',
    start_date: '',
    target_date: ''
  })
  const [cardDetail, setCardDetail] = useState({
    description: '',
    status: 'active',
    priority: 'medium',
    start_date: '',
    target_date: '',
    actual_end_date: '',
    rating: 0,
    self_rating: 0,
    weightage: 0,
    comments: [],
    self_comments: []
  })
  const [newComment, setNewComment] = useState('')
  const [isAddingComment, setIsAddingComment] = useState(false)
  const [editingComment, setEditingComment] = useState(null) // Store comment ID being edited
  const [editingCommentText, setEditingCommentText] = useState('') // Store edit text
  const [updatingComment, setUpdatingComment] = useState(null) // Store comment ID being updated
  const [newSelfComment, setNewSelfComment] = useState('')
  const [isAddingSelfComment, setIsAddingSelfComment] = useState(false)
  const [editingSelfComment, setEditingSelfComment] = useState(null) // Store comment ID being edited
  const [editingSelfCommentText, setEditingSelfCommentText] = useState('') // Store edit text
  const [updatingSelfComment, setUpdatingSelfComment] = useState(null) // Store comment ID being updated
  const [deletingSelfComment, setDeletingSelfComment] = useState(null)
  
  // New state for drag and drop functionality
  const [expandedGoals, setExpandedGoals] = useState(new Set())
  const [expandedKRAs, setExpandedKRAs] = useState(new Set()) // Track expanded KRAs by KRA ID
  const [milestoneStatuses, setMilestoneStatuses] = useState({})
  const [draggedMilestone, setDraggedMilestone] = useState(null)
  
  // State for expanded descriptions (read more feature)
  const [expandedGoalDescriptions, setExpandedGoalDescriptions] = useState(new Set())
  const [expandedMilestoneDescriptions, setExpandedMilestoneDescriptions] = useState(new Set())
  
  const employeeDropdownRef = useRef(null)
  const hasAutoSelectedRef = useRef(false) // Track if we've already auto-selected from URL
  const isDraggingRef = useRef(false) // Track if a drag operation is in progress
  const [hierarchyEmployeeIds, setHierarchyEmployeeIds] = useState(new Set()) // Employee IDs in current user's hierarchy
  const [projectTeamEmployeeIds, setProjectTeamEmployeeIds] = useState(new Set()) // Employee IDs from projects where user is PM
  const [hierarchyLoading, setHierarchyLoading] = useState(false)

  // Get current user's employee ID (fetched separately)
  const getCurrentUserEmployeeId = useMemo(() => {
    return currentUserEmployeeId
  }, [currentUserEmployeeId])

  // Extract all employee IDs from hierarchy tree recursively
  const extractEmployeeIdsFromTree = (node) => {
    if (!node) return []
    const ids = [node.id]
    if (node.children && node.children.length > 0) {
      node.children.forEach(child => {
        ids.push(...extractEmployeeIdsFromTree(child))
      })
    }
    return ids
  }

  // Fetch current user's hierarchy to get all employees under them
  const fetchUserHierarchy = useCallback(async (employeeId) => {
    if (!employeeId) return
    
    setHierarchyLoading(true)
    try {
      const token = getCookie(TOKEN)
      const baseUrl = getApiBaseUrl()
      
      // Fetch hierarchy employees
      const hierarchyResponse = await fetch(`${baseUrl}/api/employee-tree/employee/${employeeId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      let hierarchyIds = new Set()
      if (hierarchyResponse.ok) {
        const data = await hierarchyResponse.json()
        if (data.success && data.tree) {
          // Extract all employee IDs from the tree (including the root employee)
          const employeeIds = extractEmployeeIdsFromTree(data.tree)
          hierarchyIds = new Set(employeeIds)
          setHierarchyEmployeeIds(hierarchyIds)
        }
      } else {
        console.warn('Failed to fetch user hierarchy, will show all employees if permission allows')
      }
      
      // Fetch project team employees (employees from projects where user is PM)
      const projectTeamResponse = await fetch(`${baseUrl}/api/employee-tree/project-team-employees/${employeeId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      let projectTeamIds = new Set()
      if (projectTeamResponse.ok) {
        const projectData = await projectTeamResponse.json()
        if (projectData.success && projectData.employee_ids) {
          projectTeamIds = new Set(projectData.employee_ids)
          setProjectTeamEmployeeIds(projectTeamIds)
        }
      } else {
        console.warn('Failed to fetch project team employees')
      }
      
    } catch (err) {
      console.error('Error fetching user hierarchy or project team:', err)
      // If fetch fails, set empty sets (will rely on permission check)
      setHierarchyEmployeeIds(new Set())
      setProjectTeamEmployeeIds(new Set())
    } finally {
      setHierarchyLoading(false)
    }
  }, [])

  // Filter employees based on hierarchy permission
  const filteredEmployees = useMemo(() => {
    let filtered = employees
    
    // Filter by hierarchy permission first (before other filters)
    // If user has 'view-all-kra-list' permission, show all employees
    // Otherwise, show only employees in their hierarchy OR from projects where they are PM
    if (!hasPermission('view-all-kra-list')) {
      // Combine hierarchy and project team employee IDs
      const allowedEmployeeIds = new Set([
        ...hierarchyEmployeeIds,
        ...projectTeamEmployeeIds
      ])
      
      // Filter to show only employees in current user's hierarchy or project teams
      if (allowedEmployeeIds.size > 0) {
        filtered = filtered.filter(emp => {
          return allowedEmployeeIds.has(emp.id)
        })
      } else {
        // If neither hierarchy nor project teams are loaded yet and user doesn't have view-all permission,
        // show empty list (will show loading state)
        filtered = []
      }
    }
    
    // Filter to show only active employees
    filtered = filtered.filter(emp => {
      return (emp.employee_status || 'Active') === 'Active'
    })
    
    return filtered
  }, [employees, hasPermission, hierarchyEmployeeIds, projectTeamEmployeeIds])

  // Filter employees for search dropdown
  const searchableEmployees = useMemo(() => {
    const hasViewAllPermission = hasPermission('view-all-kra-list')
    
    if (!employeeSearchTerm.trim()) {
      // Show all employees if user has permission, otherwise show first 20 or all if showAllEmployees is true
      if (hasViewAllPermission) {
        return filteredEmployees
      }
      return showAllEmployees ? filteredEmployees : filteredEmployees.slice(0, 20)
    }
    
    // When searching, filter through all employees
    const filtered = filteredEmployees.filter(emp => {
      const fullName = `${emp.first_name} ${emp.last_name}`.toLowerCase()
      const employeeId = emp.employee_id?.toLowerCase() || ''
      const department = emp.department?.toLowerCase() || ''
      const designation = emp.designation?.toLowerCase() || ''
      const searchLower = employeeSearchTerm.toLowerCase()
      
      return fullName.includes(searchLower) || 
             employeeId.includes(searchLower) || 
             department.includes(searchLower) || 
             designation.includes(searchLower)
    })
    
    // Show all results if user has permission, otherwise limit to 20
    return hasViewAllPermission ? filtered : filtered.slice(0, 20)
  }, [filteredEmployees, employeeSearchTerm, showAllEmployees, hasPermission])

  // Auto-select employee if initialEmployeeId is provided (only once on mount)
  useEffect(() => {
    if (initialEmployeeId && employees.length > 0 && !hasAutoSelectedRef.current && !selectedEmployee) {
      const employee = employees.find(emp => emp.id === parseInt(initialEmployeeId))
      if (employee) {
        setSelectedEmployee(employee)
        setEmployeeSearchTerm(`${employee.first_name} ${employee.last_name}`)
        setShowEmployeeDropdown(false)
        hasAutoSelectedRef.current = true // Mark as auto-selected
      }
    }
  }, [initialEmployeeId, employees, selectedEmployee])

  // Sync employee selection with URL parameter changes (for browser back/forward navigation)
  // This runs after initial auto-selection to handle URL changes
  useEffect(() => {
    if (isStandalone && employees.length > 0 && hasAutoSelectedRef.current) {
      const urlEmployeeId = searchParams.get('employee_id')
      const currentEmployeeId = selectedEmployee?.id?.toString()
      
      // Only update if URL parameter differs from current selection (avoid loops)
      if (urlEmployeeId && urlEmployeeId !== currentEmployeeId) {
        const employee = employees.find(emp => emp.id === parseInt(urlEmployeeId))
        if (employee && employee.id !== selectedEmployee?.id) {
          setSelectedEmployee(employee)
          setEmployeeSearchTerm(`${employee.first_name} ${employee.last_name}`)
          setShowEmployeeDropdown(false)
        }
      } else if (!urlEmployeeId && selectedEmployee) {
        // URL parameter was removed, clear selection
        setSelectedEmployee(null)
        setEmployeeSearchTerm('')
        setEmployeeAssignments([])
        setGoals([])
        setMilestones([])
        setArchivedItems([])
      }
    }
  }, [searchParams, isStandalone, employees, selectedEmployee])

  // Load employee assignments when employee is selected
  useEffect(() => {
    if (selectedEmployee) {
      loadEmployeeData(selectedEmployee.id)
    }
  }, [selectedEmployee])

  // Fetch user hierarchy and project team when component mounts or when employee ID changes
  useEffect(() => {
    const employeeId = getCurrentUserEmployeeId
    const canViewAll = hasPermission('view-all-kra-list')
    
    // Fetch hierarchy and project team if employee ID is available and user doesn't have view-all permission
    if (employeeId && !canViewAll) {
      fetchUserHierarchy(employeeId)
    } else {
      // If user has view-all permission, clear filters (show all)
      setHierarchyEmployeeIds(new Set())
      setProjectTeamEmployeeIds(new Set())
    }
  }, [getCurrentUserEmployeeId, fetchUserHierarchy, hasPermission, user?.email])

  // Handle click outside to close employee dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (employeeDropdownRef.current && !employeeDropdownRef.current.contains(event.target)) {
        setShowEmployeeDropdown(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  const loadEmployeeData = async (employeeId) => {
    setLoading(true)
    
    // Check permissions first
    console.log('User permissions:', permissions)
    console.log('Has kra-goals-view permission:', hasPermission('kra-goals-view'))
    
    try {
      // Load employee assignments
      const assignmentsResult = await getEmployeeAssignments(employeeId)
      if (assignmentsResult.success) {
        setEmployeeAssignments(assignmentsResult.data.data?.assignments || [])
      }
      
      // Load goals for the employee
      const token = getCookie(TOKEN)
      const goalsUrl = `${getApiBaseUrl()}/api/goals?employee_id=${employeeId}`
      console.log('Fetching goals from:', goalsUrl)
      console.log('Token exists:', !!token)
      
      // Check if user has permission to view goals
      if (!hasPermission('kra-goals-view')) {
        console.warn('User does not have kra-goals-view permission')
        console.log('Available permissions:', permissions)
        
        // Try to refresh permissions in case they weren't loaded properly
        if (permissions.length === 0) {
          console.log('No permissions loaded, attempting to refresh...')
          try {
            await refreshPermissions()
            if (hasPermission('kra-goals-view')) {
              console.log('Permissions refreshed, retrying...')
              // Continue with the API call
            } else {
              setError('You do not have permission to view goals. Please contact your administrator.')
              setLoading(false)
              return
            }
          } catch (refreshError) {
            console.error('Failed to refresh permissions:', refreshError)
            setError('Failed to load permissions. Please refresh the page and try again.')
            setLoading(false)
            return
          }
        } else {
          setError('You do not have permission to view goals. Please contact your administrator.')
          setLoading(false)
          return
        }
      }
      
      const goalsResponse = await fetch(goalsUrl, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      console.log('Goals response status:', goalsResponse.status)
      
      if (goalsResponse.ok) {
        const goalsData = await goalsResponse.json()
        console.log('Goals loaded successfully:', goalsData)
        setGoals(goalsData)
        
        // OPTIMIZATION: Milestones are already included in goals response - extract them
        // No need for additional API calls per goal!
        const allMilestones = []
        for (const goal of goalsData) {
          if (goal.milestones && Array.isArray(goal.milestones)) {
            allMilestones.push(...goal.milestones)
          }
        }
        
        setMilestones(allMilestones)
        setArchivedItems([])
        
        // Initialize milestone statuses
        const initialStatuses = {}
        allMilestones.forEach(milestone => {
          initialStatuses[milestone.id] = milestone.status || 'milestones'
        })
        setMilestoneStatuses(initialStatuses)
      } else {
        const errorText = await goalsResponse.text()
        console.error('Failed to load goals:', {
          status: goalsResponse.status,
          statusText: goalsResponse.statusText,
          response: errorText
        })
        setError(`Failed to load goals: ${goalsResponse.status} ${goalsResponse.statusText}`)
      }
    } catch (err) {
      console.error('Error loading employee data:', err)
      setError('Failed to load employee data')
    } finally {
      setLoading(false)
    }
  }

  const handleEmployeeSelect = (employee) => {
    setSelectedEmployee(employee)
    setEmployeeSearchTerm(`${employee.first_name} ${employee.last_name}`)
    setShowEmployeeDropdown(false)
    
    // Update URL parameter in standalone mode
    if (isStandalone) {
      const newSearchParams = new URLSearchParams(searchParams)
      newSearchParams.set('employee_id', employee.id.toString())
      setSearchParams(newSearchParams, { replace: true })
    }
  }

  const handleEmployeeSearchChange = (value) => {
    setEmployeeSearchTerm(value)
    setShowEmployeeDropdown(true)
    setShowAllEmployees(false)
    if (!value) {
      setSelectedEmployee(null)
      setEmployeeAssignments([])
      setGoals([])
      setMilestones([])
      setArchivedItems([])
      
      // Remove employee_id from URL in standalone mode
      if (isStandalone) {
        const newSearchParams = new URLSearchParams(searchParams)
        newSearchParams.delete('employee_id')
        setSearchParams(newSearchParams, { replace: true })
      }
    }
  }

  const clearEmployeeSelection = () => {
    setSelectedEmployee(null)
    setEmployeeSearchTerm('')
    setShowEmployeeDropdown(false)
    setShowAllEmployees(false)
    setEmployeeAssignments([])
    setGoals([])
    setMilestones([])
    setArchivedItems([])
    
    // Remove employee_id from URL in standalone mode
    if (isStandalone) {
      const newSearchParams = new URLSearchParams(searchParams)
      newSearchParams.delete('employee_id')
      setSearchParams(newSearchParams, { replace: true })
    }
  }

  const handleAddGoal = () => {
    if (!selectedEmployee) {
      alert('Please select an employee first.')
      return
    }
    // Clear context when opened from top button (not from KRA context)
    setGoalModalContextKRA(null)
    setShowGoalModal(true)
  }

  const handleAddMilestone = () => {
    if (!selectedEmployee) {
      alert('Please select an employee first.')
      return
    }
    if (goals.length === 0) {
      alert('Please add a goal first before adding milestones.')
      return
    }
    // Clear context when opened from top button (not from Goal context)
    setMilestoneModalContextGoal(null)
    // Reset form dates when opening from top button
    setMilestoneForm(prev => ({
      ...prev,
      start_date: '',
      target_date: ''
    }))
    setShowMilestoneModal(true)
  }

  const handleSaveGoal = async () => {
    if (savingGoal) return // Prevent multiple clicks
    
    // Validate required fields
    if (!goalForm.kra_id) {
      setError('Please select a KRA')
      return
    }
    if (!goalForm.description.trim()) {
      setError('Please enter a goal description')
      return
    }
    if (!goalForm.start_date) {
      setError('Please select a start date')
      return
    }
    if (!goalForm.target_date) {
      setError('Please select a target date')
      return
    }
    if (!goalForm.weightage || goalForm.weightage === 0) {
      setError('Please select a weightage')
      return
    }
    
    // Validate total weightage per KRA (must be <= 100%)
    const existingGoalsForKRA = goals.filter(g => 
      g.kra_id === parseInt(goalForm.kra_id) && 
      g.live_or_archived === 'live'
    )
    const totalExistingWeightage = existingGoalsForKRA.reduce((sum, goal) => {
      const weight = getGoalWeight(goal) || 0
      return sum + weight
    }, 0)
    
    const newTotalWeightage = totalExistingWeightage + goalForm.weightage
    
    if (newTotalWeightage > 100) {
      const remainingWeightage = 100 - totalExistingWeightage
      setError(
        `Total weightage cannot exceed 100%. ` +
        `Current total for this KRA: ${totalExistingWeightage}%. ` +
        `You can add up to ${remainingWeightage}% more.`
      )
      return
    }
    
    setSavingGoal(true)
    try {
      const token = getCookie(TOKEN)
      const response = await fetch(`${getApiBaseUrl()}/api/goals`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          employee_id: selectedEmployee.id,
          kra_id: goalForm.kra_id,
          description: goalForm.description,
          priority: goalForm.priority,
          weightage: goalForm.weightage,
          start_date: goalForm.start_date,
          target_date: goalForm.target_date,
          status: 'backlog'
        })
      })
      
      if (response.ok) {
        const newGoal = await response.json()
        setGoals(prev => [...prev, newGoal])
        setShowGoalModal(false)
        setError(null)
        setGoalModalContextKRA(null) // Clear context after save
        setGoalForm({
          kra_id: '',
          description: '',
          priority: 'medium',
          weightage: 0,
          start_date: '',
          target_date: ''
        })
        
        // Initialize milestone statuses for the new goal
        setMilestoneStatuses(prev => ({
          ...prev,
          [newGoal.id]: 'milestones'
        }))
      } else {
        const errorData = await response.json()
        setError(errorData.error || 'Failed to save goal')
      }
    } catch (error) {
      console.error('Error saving goal:', error)
      setError('Failed to save goal')
    } finally {
      setSavingGoal(false)
    }
  }

  const handleSaveMilestone = async () => {
    if (savingMilestone) return // Prevent multiple clicks
    
    // Validate required fields
    if (!milestoneForm.goal_id) {
      setError('Please select a goal')
      return
    }
    if (!milestoneForm.description.trim()) {
      setError('Please enter a milestone description')
      return
    }
    if (!milestoneForm.start_date) {
      setError('Please select a start date')
      return
    }
    if (!milestoneForm.target_date) {
      setError('Please select a target date')
      return
    }
    
    // Validate that milestone dates fall within the goal's date range
    const selectedGoal = goals.find(g => g.id === parseInt(milestoneForm.goal_id))
    if (selectedGoal) {
      const goalStartDate = new Date(selectedGoal.start_date)
      const goalTargetDate = new Date(selectedGoal.target_date)
      const milestoneStartDate = new Date(milestoneForm.start_date)
      const milestoneTargetDate = new Date(milestoneForm.target_date)
      
      // Check if milestone start date is before goal start date
      if (milestoneStartDate < goalStartDate) {
        setError(`Milestone start date must be on or after the goal start date (${selectedGoal.start_date})`)
        return
      }
      
      // Check if milestone start date is after goal target date
      if (milestoneStartDate > goalTargetDate) {
        setError(`Milestone start date must be on or before the goal target date (${selectedGoal.target_date})`)
        return
      }
      
      // Check if milestone target date is before goal start date
      if (milestoneTargetDate < goalStartDate) {
        setError(`Milestone target date must be on or after the goal start date (${selectedGoal.start_date})`)
        return
      }
      
      // Check if milestone target date is after goal target date
      if (milestoneTargetDate > goalTargetDate) {
        setError(`Milestone target date must be on or before the goal target date (${selectedGoal.target_date})`)
        return
      }
      
      // Check if milestone start date is after milestone target date
      if (milestoneStartDate > milestoneTargetDate) {
        setError('Milestone start date must be on or before the milestone target date')
        return
      }
    }
    
    setSavingMilestone(true)
    try {
      const token = getCookie(TOKEN)
      const response = await fetch(`${getApiBaseUrl()}/api/milestones`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          goal_id: parseInt(milestoneForm.goal_id),
          description: milestoneForm.description,
          priority: milestoneForm.priority,
          start_date: milestoneForm.start_date,
          target_date: milestoneForm.target_date,
          status: 'this_weeks_plan'
        })
      })
      
      if (response.ok) {
        const newMilestone = await response.json()
        setMilestones(prev => [...prev, newMilestone])
        
        setShowMilestoneModal(false)
        setError(null)
        setMilestoneModalContextGoal(null) // Clear context after save
        setMilestoneForm({
          goal_id: '',
          description: '',
          priority: 'medium',
          start_date: '',
          target_date: ''
        })
        
        // Initialize milestone status
        setMilestoneStatuses(prev => ({
          ...prev,
          [newMilestone.id]: 'milestones'
        }))
      } else {
        const errorData = await response.json()
        setError(errorData.error || 'Failed to save milestone')
      }
    } catch (error) {
      console.error('Error saving milestone:', error)
      setError('Failed to save milestone')
    } finally {
      setSavingMilestone(false)
    }
  }

  const handleCardClick = (card) => {
    console.log('Card clicked:', card)
    setSelectedCard(card)
    setCardDetail({
      description: card.description || '',
      status: card.status || 'active',
      priority: card.priority || 'medium',
      start_date: card.start_date || '',
      target_date: card.target_date || '',
      actual_end_date: card.actual_end_date || '',
      rating: card.rating || 0,
      self_rating: card.self_rating || 0,
      comments: card.comments || [],
      self_comments: card.self_comments || [],
      weightage: getGoalWeight(card) || 0,
      error: null
    })
    setNewComment('')
    setNewSelfComment('')
    setEditingComment(null)
    setEditingCommentText('')
    setEditingSelfComment(null)
    setEditingSelfCommentText('')
    setShowCardDetailModal(true)
    console.log('Modal should open now')
  }

  const handleAddComment = async () => {
    if (!newComment.trim()) return
    
    setIsAddingComment(true)
    try {
      const token = getCookie(TOKEN)
      const response = await fetch(`${getApiBaseUrl()}/api/comments`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          goal_id: selectedCard.type === 'goal' ? selectedCard.id : null,
          milestone_id: selectedCard.type === 'milestone' ? selectedCard.id : null,
          comment_text: newComment.trim()
        })
      })
      
      if (response.ok) {
        const comment = await response.json()
        
        // Add comment to the appropriate data structure
        if (selectedCard.type === 'goal') {
          setGoals(prev => prev.map(goal => 
            goal.id === selectedCard.id 
              ? { ...goal, comments: [...(goal.comments || []), comment] }
              : goal
          ))
        } else if (selectedCard.type === 'milestone') {
          setMilestones(prev => prev.map(milestone => 
            milestone.id === selectedCard.id 
              ? { ...milestone, comments: [...(milestone.comments || []), comment] }
              : milestone
          ))
        }
        
        // Update card detail and clear any errors
        setCardDetail(prev => ({
          ...prev,
          comments: [...prev.comments, comment],
          error: null
        }))
        
        // Update selected card
        setSelectedCard(prev => ({
          ...prev,
          comments: [...(prev.comments || []), comment]
        }))
        
        setNewComment('')
      } else {
        const errorData = await response.json()
        setCardDetail(prev => ({
          ...prev,
          error: errorData.error || 'Failed to add comment'
        }))
      }
    } catch (error) {
      console.error('Error adding comment:', error)
      setCardDetail(prev => ({
        ...prev,
        error: 'Failed to add comment'
      }))
    } finally {
      setIsAddingComment(false)
    }
  }

  const handleUpdateComment = async (commentId, newText) => {
    if (!newText.trim()) {
      setEditingComment(null)
      setEditingCommentText('')
      return
    }
    
    if (updatingComment === commentId) return // Prevent multiple clicks
    
    setUpdatingComment(commentId)
    try {
      const token = getCookie(TOKEN)
      const response = await fetch(`${getApiBaseUrl()}/api/comments/${commentId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          comment_text: newText.trim()
        })
      })
      
      if (response.ok) {
        const updatedComment = await response.json()
        
        // Update the selected card's comments
        if (selectedCard) {
          const currentComments = selectedCard.comments || []
          const updatedComments = currentComments.map(c => 
            c.id === commentId ? updatedComment : c
          )
          setSelectedCard(prev => ({ ...prev, comments: updatedComments }))
          
          // Update card detail
          setCardDetail(prev => ({
            ...prev,
            comments: updatedComments,
            error: null
          }))
          
          // Update the main data arrays
          if (selectedCard.type === 'goal') {
            setGoals(prev => prev.map(goal => 
              goal.id === selectedCard.id 
                ? { ...goal, comments: updatedComments }
                : goal
            ))
          } else if (selectedCard.type === 'milestone') {
            setMilestones(prev => prev.map(milestone => 
              milestone.id === selectedCard.id 
                ? { ...milestone, comments: updatedComments }
                : milestone
            ))
          }
        }
        
        // Clear editing state
        setEditingComment(null)
        setEditingCommentText('')
      } else {
        let errorMessage = 'Failed to update comment'
        try {
          const errorData = await response.json()
          errorMessage = errorData.error || errorMessage
        } catch (e) {
          errorMessage = `Server error: ${response.status} ${response.statusText}`
        }
        setCardDetail(prev => ({
          ...prev,
          error: errorMessage
        }))
        setError(errorMessage)
      }
    } catch (error) {
      console.error('Error updating comment:', error)
      const errorMessage = error.message || 'Failed to update comment'
      setCardDetail(prev => ({
        ...prev,
        error: errorMessage
      }))
      setError(errorMessage)
    } finally {
      setUpdatingComment(null)
    }
  }

  const formatTimestamp = (timestamp) => {
    const date = new Date(timestamp)
    return date.toLocaleString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    })
  }

  const handleDeleteGoal = async (goalId) => {
    if (!hasPermission('kra-goals-delete')) {
      alert('You do not have permission to delete goals.')
      return
    }
    
    if (deletingGoal === goalId) return // Prevent multiple clicks
    
    if (window.confirm('Are you sure you want to delete this goal? This will also delete all associated milestones.')) {
      setDeletingGoal(goalId)
      try {
        const token = getCookie(TOKEN)
        const response = await fetch(`${getApiBaseUrl()}/api/goals/${goalId}`, {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        })
        
        if (response.ok) {
          setGoals(prev => prev.filter(g => g.id !== goalId))
          setMilestones(prev => prev.filter(m => m.goal_id !== goalId))
          console.log('Goal deleted:', goalId)
        } else {
          const errorData = await response.json()
          setError(errorData.error || 'Failed to delete goal')
        }
      } catch (error) {
        console.error('Error deleting goal:', error)
        setError('Failed to delete goal')
      } finally {
        setDeletingGoal(null)
      }
    }
  }

  const handleGoalStatusChange = async (goalId, newStatus) => {
    if (!hasPermission('kra-goals-edit')) {
      alert('You do not have permission to edit goals.')
      return
    }

    setUpdatingGoalStatus(goalId)
    try {
      const token = getCookie(TOKEN)
      const response = await fetch(`${getApiBaseUrl()}/api/goals/${goalId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          status: newStatus
        })
      })
      
      if (response.ok) {
        setGoals(prev => prev.map(goal => 
          goal.id === goalId ? { ...goal, status: newStatus } : goal
        ))
        console.log('Goal status updated:', goalId, newStatus)
        
        // Auto-open the goal popup when status is changed to completed
        if (newStatus === 'completed') {
          const updatedGoal = goals.find(g => g.id === goalId)
          if (updatedGoal) {
            setSelectedCard({...updatedGoal, type: 'goal', status: newStatus})
            setCardDetail({
              ...updatedGoal,
              status: newStatus,
              rating: updatedGoal.rating || 0,
              weightage: getGoalWeight(updatedGoal) || 0
            })
            setShowCardDetailModal(true)
          }
        }
      } else {
        const errorData = await response.json()
        setError(errorData.error || 'Failed to update goal status')
      }
    } catch (error) {
      console.error('Error updating goal status:', error)
      setError('Failed to update goal status')
    } finally {
      setUpdatingGoalStatus(null)
    }
  }

  const handleGoalRatingChange = async (goalId, rating) => {
    if (!hasPermission('kra-goals-edit')) {
      alert('You do not have permission to edit goals.')
      return
    }

    try {
      const token = getCookie(TOKEN)
      const response = await fetch(`${getApiBaseUrl()}/api/goals/${goalId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          rating: rating
        })
      })
      
      if (response.ok) {
        const updatedGoal = await response.json()
        setGoals(prev => prev.map(goal => 
          goal.id === goalId ? { ...goal, rating: updatedGoal.rating, rating_given_by: updatedGoal.rating_given_by } : goal
        ))
        console.log('Goal rating updated:', goalId, rating, 'by', updatedGoal.rating_given_by)
      } else {
        const errorData = await response.json()
        setError(errorData.error || 'Failed to update goal rating')
      }
    } catch (error) {
      console.error('Error updating goal rating:', error)
      setError('Failed to update goal rating')
    }
  }

  // Check if current user is the goal owner
  const isGoalOwner = useMemo(() => {
    if (!selectedCard || selectedCard.type !== 'goal') return false
    const currentUserEmpId = getCurrentUserEmployeeId
    // Check if goal's employee_id matches current user's employee ID
    // Also check if selectedEmployee matches (fallback)
    const goalEmployeeId = selectedCard.employee_id || (selectedEmployee && selectedEmployee.id)
    return currentUserEmpId && goalEmployeeId && currentUserEmpId === goalEmployeeId
  }, [selectedCard, getCurrentUserEmployeeId, selectedEmployee])

  const handleSelfRatingChange = async (goalId, rating) => {
    if (!isGoalOwner) {
      alert('Only the goal owner can update self rating.')
      return
    }

    try {
      const token = getCookie(TOKEN)
      const response = await fetch(`${getApiBaseUrl()}/api/goals/${goalId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          self_rating: rating
        })
      })
      
      if (response.ok) {
        const updatedGoal = await response.json()
        setGoals(prev => prev.map(goal => 
          goal.id === goalId ? { ...goal, self_rating: updatedGoal.self_rating } : goal
        ))
        setCardDetail(prev => ({ ...prev, self_rating: updatedGoal.self_rating }))
        setSelectedCard(prev => ({ ...prev, self_rating: updatedGoal.self_rating }))
        console.log('Goal self rating updated:', goalId, rating)
      } else {
        const errorData = await response.json()
        setError(errorData.error || 'Failed to update self rating')
      }
    } catch (error) {
      console.error('Error updating self rating:', error)
      setError('Failed to update self rating')
    }
  }

  const handleAddSelfComment = async () => {
    if (!newSelfComment.trim()) return
    if (!isGoalOwner) {
      alert('Only the goal owner can add self comments.')
      return
    }
    
    setIsAddingSelfComment(true)
    try {
      const token = getCookie(TOKEN)
      const response = await fetch(`${getApiBaseUrl()}/api/goals/${selectedCard.id}/self-comments`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          comment_text: newSelfComment.trim()
        })
      })
      
      if (response.ok) {
        const comment = await response.json()
        
        // Update goals array - add new comment to existing array
        setGoals(prev => prev.map(goal => 
          goal.id === selectedCard.id 
            ? { ...goal, self_comments: [...(goal.self_comments || []), comment] }
            : goal
        ))
        
        // Update card detail - add new comment to existing array
        setCardDetail(prev => ({
          ...prev,
          self_comments: [...(prev.self_comments || []), comment],
          error: null
        }))
        
        // Update selected card - add new comment to existing array
        setSelectedCard(prev => ({
          ...prev,
          self_comments: [...(prev.self_comments || []), comment]
        }))
        
        setNewSelfComment('')
        // Clear editing state if active
        setEditingSelfComment(null)
        setEditingSelfCommentText('')
      } else {
        let errorMessage = 'Failed to add self comment'
        try {
          const errorData = await response.json()
          errorMessage = errorData.error || errorMessage
        } catch (e) {
          errorMessage = `Server error: ${response.status} ${response.statusText}`
        }
        setCardDetail(prev => ({
          ...prev,
          error: errorMessage
        }))
        setError(errorMessage)
      }
    } catch (error) {
      console.error('Error adding self comment:', error)
      const errorMessage = error.message || 'Failed to add self comment'
      setCardDetail(prev => ({
        ...prev,
        error: errorMessage
      }))
      setError(errorMessage)
    } finally {
      setIsAddingSelfComment(false)
    }
  }

  const handleUpdateSelfComment = async (commentId, newText) => {
    if (!isGoalOwner) {
      alert('Only the goal owner can update self comments.')
      return
    }
    
    if (updatingSelfComment === commentId) return // Prevent multiple clicks
    
    if (!newText.trim()) {
      setEditingSelfComment(null)
      setEditingSelfCommentText('')
      return
    }
    
    setUpdatingSelfComment(commentId)
    try {
      const token = getCookie(TOKEN)
      const response = await fetch(`${getApiBaseUrl()}/api/goals/${selectedCard.id}/self-comments/${commentId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          comment_text: newText.trim()
        })
      })
      
      if (response.ok) {
        const updatedComment = await response.json()
        
        // Update goals array - update the specific comment in the array
        setGoals(prev => prev.map(goal => 
          goal.id === selectedCard.id 
            ? { 
                ...goal, 
                self_comments: (goal.self_comments || []).map(c => 
                  c.id === commentId ? updatedComment : c
                )
              }
            : goal
        ))
        
        // Update card detail - update the specific comment in the array
        setCardDetail(prev => ({
          ...prev,
          self_comments: (prev.self_comments || []).map(c => 
            c.id === commentId ? updatedComment : c
          ),
          error: null
        }))
        
        // Update selected card - update the specific comment in the array
        setSelectedCard(prev => ({
          ...prev,
          self_comments: (prev.self_comments || []).map(c => 
            c.id === commentId ? updatedComment : c
          )
        }))
        
        // Clear editing state
        setEditingSelfComment(null)
        setEditingSelfCommentText('')
      } else {
        let errorMessage = 'Failed to update self comment'
        try {
          const errorData = await response.json()
          errorMessage = errorData.error || errorMessage
        } catch (e) {
          errorMessage = `Server error: ${response.status} ${response.statusText}`
        }
        setCardDetail(prev => ({
          ...prev,
          error: errorMessage
        }))
        setError(errorMessage)
      }
    } catch (error) {
      console.error('Error updating self comment:', error)
      const errorMessage = error.message || 'Failed to update self comment'
      setCardDetail(prev => ({
        ...prev,
        error: errorMessage
      }))
      setError(errorMessage)
    } finally {
      setUpdatingSelfComment(null)
    }
  }

  const handleDeleteSelfComment = async (commentId) => {
    if (!isGoalOwner) {
      alert('Only the goal owner can delete self comments.')
      return
    }
    
    if (deletingSelfComment === commentId) return
    
    if (window.confirm('Are you sure you want to delete your self comment?')) {
      setDeletingSelfComment(commentId)
      try {
        const token = getCookie(TOKEN)
        const response = await fetch(`${getApiBaseUrl()}/api/goals/${selectedCard.id}/self-comments/${commentId}`, {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        })
        
        if (response.ok) {
          // Update goals array - remove the deleted comment from the array
          setGoals(prev => prev.map(goal => 
            goal.id === selectedCard.id 
              ? { ...goal, self_comments: (goal.self_comments || []).filter(c => c.id !== commentId) }
              : goal
          ))
          
          // Update card detail - remove the deleted comment from the array
          setCardDetail(prev => ({
            ...prev,
            self_comments: (prev.self_comments || []).filter(c => c.id !== commentId),
            error: null
          }))
          
          // Update selected card - remove the deleted comment from the array
          setSelectedCard(prev => ({
            ...prev,
            self_comments: (prev.self_comments || []).filter(c => c.id !== commentId)
          }))
        } else {
          const errorData = await response.json()
          setCardDetail(prev => ({
            ...prev,
            error: errorData.error || 'Failed to delete self comment'
          }))
        }
      } catch (error) {
        console.error('Error deleting self comment:', error)
        setCardDetail(prev => ({
          ...prev,
          error: 'Failed to delete self comment'
        }))
      } finally {
        setDeletingSelfComment(null)
      }
    }
  }

  const handleDeleteMilestone = async (milestoneId) => {
    if (!hasPermission('kra-milestones-delete')) {
      alert('You do not have permission to delete milestones.')
      return
    }
    
    if (deletingMilestone === milestoneId) return // Prevent multiple clicks
    
    if (window.confirm('Are you sure you want to delete this milestone?')) {
      setDeletingMilestone(milestoneId)
      try {
        const token = getCookie(TOKEN)
        const response = await fetch(`${getApiBaseUrl()}/api/milestones/${milestoneId}`, {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        })
        
        if (response.ok) {
          setMilestones(prev => prev.filter(m => m.id !== milestoneId))
          console.log('Milestone deleted:', milestoneId)
        } else {
          const errorData = await response.json()
          setError(errorData.error || 'Failed to delete milestone')
        }
      } catch (error) {
        console.error('Error deleting milestone:', error)
        setError('Failed to delete milestone')
      } finally {
        setDeletingMilestone(null)
      }
    }
  }

  const handleDeleteComment = async (commentId) => {
    if (!hasPermission('kra-comments-delete')) {
      alert('You do not have permission to delete comments.')
      return
    }
    
    if (deletingComment === commentId) return // Prevent multiple clicks
    
    if (window.confirm('Are you sure you want to delete this comment?')) {
      setDeletingComment(commentId)
      try {
        const token = getCookie(TOKEN)
        const response = await fetch(`${getApiBaseUrl()}/api/comments/${commentId}`, {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        })
        
        if (response.ok) {
          // Update the selected card's comments
          if (selectedCard) {
            const currentComments = selectedCard.comments || []
            const updatedComments = currentComments.filter(c => c.id !== commentId)
            setSelectedCard(prev => ({ ...prev, comments: updatedComments }))
            
            // Update card detail
            setCardDetail(prev => ({
              ...prev,
              comments: updatedComments
            }))
            
            // Update the main data arrays
            if (selectedCard.type === 'goal') {
              setGoals(prev => prev.map(goal => 
                goal.id === selectedCard.id 
                  ? { ...goal, comments: updatedComments }
                  : goal
              ))
            } else if (selectedCard.type === 'milestone') {
              setMilestones(prev => prev.map(milestone => 
                milestone.id === selectedCard.id 
                  ? { ...milestone, comments: updatedComments }
                  : milestone
              ))
            }
          }
          console.log('Comment deleted:', commentId)
        } else {
          const errorData = await response.json()
          setCardDetail(prev => ({
            ...prev,
            error: errorData.error || 'Failed to delete comment'
          }))
        }
      } catch (error) {
        console.error('Error deleting comment:', error)
        setCardDetail(prev => ({
          ...prev,
          error: 'Failed to delete comment'
        }))
      } finally {
        setDeletingComment(null)
      }
    }
  }

  const handleArchiveCard = async (card) => {
    setArchivingItem(card.id)
    try {
      const token = getCookie(TOKEN)
      let response
      
      if (card.type === 'goal') {
        response = await fetch(`${getApiBaseUrl()}/api/goals/${card.id}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            live_or_archived: 'archived'
          })
        })
      } else if (card.type === 'milestone') {
        response = await fetch(`${getApiBaseUrl()}/api/milestones/${card.id}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            live_or_archived: 'archived'
          })
        })
      }

      if (response && response.ok) {
        console.log('Item archived successfully:', card.id)
        
        // Reload data to ensure consistency
        if (selectedEmployee) {
          await loadEmployeeData(selectedEmployee.id)
        }
        
        setShowCardDetailModal(false)
      } else {
        const errorData = await response.json()
        setError(errorData.error || 'Failed to archive item')
      }
    } catch (error) {
      console.error('Error archiving card:', error)
      setError('Failed to archive item')
    } finally {
      setArchivingItem(null)
    }
  }

  // Extract numeric weight from a goal, supporting multiple possible field names
  const getGoalWeight = (goal) => {
    const possibleKeys = [
      'weight',
      'weightage',
      'weightage_percentage',
      'weightage_percent',
      'goal_weight'
    ]
    for (const key of possibleKeys) {
      if (goal && goal[key] !== undefined && goal[key] !== null) {
        const raw = goal[key]
        if (typeof raw === 'number') {
          if (!Number.isNaN(raw)) return raw
        } else if (typeof raw === 'string') {
          // Extract first float from strings like "20%", "20.5 percent"
          const match = raw.match(/\d+(?:\.\d+)?/)
          if (match) {
            const num = parseFloat(match[0])
            if (!Number.isNaN(num)) return num
          }
        }
      }
    }
    return null
  }

  // Calculate weighted average rating for a KRA (completed goals only)
  // Using Boosted Weighted Rating Formula: Σ(Rᵢ × Wᵢ) / 100
  // Where Rᵢ = Rating of each goal (out of 5), Wᵢ = Weight of each goal (in %)
  const calculateKraWeightedRating = (kraId, candidateGoals = null) => {
    const base = candidateGoals || (getGoalsByKRA[kraId]?.goals || [])
    const goalsForKra = base.filter(g =>
      (g?.status || '').toLowerCase() === 'completed' &&
      g?.rating !== undefined && g?.rating !== null &&
      !Number.isNaN(Number(g.rating))
    )

    if (goalsForKra.length === 0) return null

    let weightedSum = 0
    goalsForKra.forEach(goal => {
      let weight = getGoalWeight(goal)
      const rating = Number(goal.rating)
      
      // Skip if weight or rating is invalid
      if (weight === null || Number.isNaN(weight) || Number.isNaN(rating)) {
        return
      }
      
      // Multiply each goal's rating by its weight (weight is already in percentage)
      weightedSum += weight * rating
    })

    // Divide by 100 because weights are percentage-based
    // Formula: Σ(Rᵢ × Wᵢ) / 100
    const overallRating = weightedSum / 100
    
    // Ensure within 0-5 range
    return Math.max(0, Math.min(5, overallRating))
  }

  // Calculate weighted average self rating for a KRA (completed goals only)
  // Using the same formula as manager's rating but with self_rating
  const calculateKraWeightedSelfRating = (kraId, candidateGoals = null) => {
    const base = candidateGoals || (getGoalsByKRA[kraId]?.goals || [])
    const goalsForKra = base.filter(g =>
      (g?.status || '').toLowerCase() === 'completed' &&
      g?.self_rating !== undefined && g?.self_rating !== null &&
      !Number.isNaN(Number(g.self_rating))
    )

    if (goalsForKra.length === 0) return null

    let weightedSum = 0
    goalsForKra.forEach(goal => {
      let weight = getGoalWeight(goal)
      const selfRating = Number(goal.self_rating)
      
      // Skip if weight or self rating is invalid
      if (weight === null || Number.isNaN(weight) || Number.isNaN(selfRating)) {
        return
      }
      
      // Multiply each goal's self rating by its weight (weight is already in percentage)
      weightedSum += weight * selfRating
    })

    // Divide by 100 because weights are percentage-based
    // Formula: Σ(Rᵢ × Wᵢ) / 100
    const overallRating = weightedSum / 100
    
    // Ensure within 0-5 range
    return Math.max(0, Math.min(5, overallRating))
  }

  // Render fractional star rating (supports halves) e.g., 3.5
  const renderFractionalStarRating = (rating) => {
    const stars = []
    const starPath = "M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"
    
    for (let i = 0; i < 5; i++) {
      const remainder = rating - i
      const fillPercent = Math.max(0, Math.min(1, remainder)) * 100
      stars.push(
        <span key={i} className="relative inline-block w-4 h-4" style={{ lineHeight: 0 }}>
          {/* Background star (unfilled) */}
          <svg
            className="absolute inset-0 w-4 h-4 text-gray-300"
            fill="currentColor"
            viewBox="0 0 20 20"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path d={starPath} />
          </svg>
          {/* Foreground star (filled portion) */}
          <svg
            className="absolute inset-0 w-4 h-4 text-yellow-400"
            fill="currentColor"
            viewBox="0 0 20 20"
            xmlns="http://www.w3.org/2000/svg"
            style={{ clipPath: `inset(0 ${100 - fillPercent}% 0 0)` }}
          >
            <path d={starPath} />
          </svg>
        </span>
      )
    }
    return <div className="flex items-center gap-0.5">{stars}</div>
  }

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'critical': return 'bg-red-100 text-red-800 border-red-200'
      case 'high': return 'bg-orange-100 text-orange-800 border-orange-200'
      case 'medium': return 'bg-yellow-100 text-yellow-800 border-yellow-200'
      case 'low': return 'bg-green-100 text-green-800 border-green-200'
      default: return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'completed': return 'bg-green-100 text-green-800 border-green-200'
      case 'in_progress': return 'bg-green-100 text-green-800 border-green-200'
      case 'pending': return 'bg-yellow-100 text-yellow-800 border-yellow-200'
      case 'cancelled': return 'bg-red-100 text-red-800 border-red-200'
      case 'backlog': return 'bg-gray-100 text-gray-800 border-gray-200'
      case 'on_hold': return 'bg-orange-100 text-orange-800 border-orange-200'
      default: return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  const goalStatusOptions = [
    { value: 'backlog', label: 'Backlog' },
    { value: 'in_progress', label: 'In Progress' },
    { value: 'completed', label: 'Completed' },
    { value: 'on_hold', label: 'On Hold' },
    { value: 'cancelled', label: 'Cancelled' }
  ]

  // Star Rating Component
  const StarRating = ({ rating, onRatingChange, disabled = false }) => {
    return (
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => !disabled && onRatingChange(star)}
            disabled={disabled}
            className={`text-3xl transition-colors ${
              star <= rating
                ? 'text-yellow-400 hover:text-yellow-500'
                : 'text-gray-300 hover:text-yellow-400'
            } ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
          >
            ★
          </button>
        ))}
        {rating > 0 && (
          <span className="ml-2 text-sm text-slate-600">
            {rating} star{rating !== 1 ? 's' : ''}
          </span>
        )}
      </div>
    )
  }

  // Drag and drop functionality
  const toggleGoalExpansion = (goalId) => {
    setExpandedGoals(prev => {
      const newSet = new Set(prev)
      if (newSet.has(goalId)) {
        newSet.delete(goalId)
      } else {
        newSet.add(goalId)
      }
      return newSet
    })
  }

  // Toggle KRA expansion
  const toggleKRAExpansion = (kraId) => {
    setExpandedKRAs(prev => {
      const newSet = new Set(prev)
      if (newSet.has(kraId)) {
        newSet.delete(kraId)
      } else {
        newSet.add(kraId)
      }
      return newSet
    })
  }

  // Expand all KRAs
  const expandAllKRAs = () => {
    const allKRAIds = Object.keys(getGoalsByKRA)
    setExpandedKRAs(new Set(allKRAIds))
  }

  // Collapse all KRAs
  const collapseAllKRAs = () => {
    setExpandedKRAs(new Set())
  }

  // Toggle expand/collapse all KRAs
  const toggleExpandAllKRAs = () => {
    const allKRAIds = Object.keys(getGoalsByKRA)
    const allExpanded = allKRAIds.length > 0 && allKRAIds.every(id => expandedKRAs.has(id))
    
    if (allExpanded) {
      collapseAllKRAs()
    } else {
      expandAllKRAs()
    }
  }

  // Toggle goal description expansion
  const toggleGoalDescription = (goalId) => {
    setExpandedGoalDescriptions(prev => {
      const newSet = new Set(prev)
      if (newSet.has(goalId)) {
        newSet.delete(goalId)
      } else {
        newSet.add(goalId)
      }
      return newSet
    })
  }

  // Toggle milestone description expansion
  const toggleMilestoneDescription = (milestoneId) => {
    setExpandedMilestoneDescriptions(prev => {
      const newSet = new Set(prev)
      if (newSet.has(milestoneId)) {
        newSet.delete(milestoneId)
      } else {
        newSet.add(milestoneId)
      }
      return newSet
    })
  }

  // Check if description is long enough to need truncation
  const isLongDescription = (text) => {
    return text && text.length > 80
  }

  // Impact options
  const impactOptions = [
    { value: 'Low', label: 'Low' },
    { value: 'Medium', label: 'Medium' },
    { value: 'High', label: 'High' }
  ]

  // Get impact badge styling
  const getImpactBadgeStyling = (impact) => {
    switch (impact) {
      case 'High':
        return 'bg-red-100 text-red-700 border-red-200'
      case 'Medium':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200'
      default:
        return 'bg-green-100 text-green-700 border-green-200'
    }
  }

  // Generate year options from KRAs (only show years from created KRAs)
  const getYearOptions = useMemo(() => {
    const allYears = new Set()
    
    // Extract years only from KRAs that have been created (year field from KRA model)
    employeeAssignments.forEach(assignment => {
      if (assignment.kra && assignment.kra.year) {
        const kraYear = assignment.kra.year
        const yearNum = typeof kraYear === 'string' 
          ? parseInt(kraYear) 
          : kraYear
        if (!isNaN(yearNum)) {
          allYears.add(yearNum)
        }
      }
    })
    
    // Only return years from actual KRAs (no default fallback)
    return Array.from(allYears).sort((a, b) => b - a).map(year => ({
      value: year.toString(),
      label: year.toString()
    }))
  }, [employeeAssignments])

  // Note: selectedYears starts as empty array, which means "All Years" by default

  // Group goals by KRA
  const getGoalsByKRA = useMemo(() => {
    // Helper to check if goal matches year filter
    const goalMatchesYearFilter = (goal) => {
      if (selectedYears.length === 0 || selectedYears.length === getYearOptions.length) {
        return true // All years selected or no filter
      }
      
      // Check if goal's start_date or target_date year matches
      let goalYear = null
      if (goal.start_date) {
        goalYear = new Date(goal.start_date).getFullYear()
      } else if (goal.target_date) {
        goalYear = new Date(goal.target_date).getFullYear()
      }
      
    // Also check KRA year if goal has kra_id
    if (!goalYear && goal.kra_id) {
      const assignment = employeeAssignments.find(a => a.kra_id === goal.kra_id)
      if (assignment?.kra?.year) {
        const kraYear = assignment.kra.year
        const yearNum = typeof kraYear === 'string' 
          ? parseInt(kraYear) 
          : kraYear
        if (!isNaN(yearNum)) {
          goalYear = yearNum
        }
      }
    }
      
      if (goalYear === null) return true // If no year found, include it
      
      return selectedYears.includes(goalYear.toString())
    }

    // Filter goals based on current view (live/archived)
    let filtered = currentView === 'archived'
      ? goals.filter(goal => goal.live_or_archived === 'archived')
      : goals.filter(goal => goal.live_or_archived === 'live')
    
    // Filter by year
    if (selectedYears.length > 0 && selectedYears.length < getYearOptions.length) {
      filtered = filtered.filter(goal => goalMatchesYearFilter(goal))
    }
    
    const grouped = {}
    
    // Helper to check if KRA matches year filter
    const kraMatchesYearFilter = (kra) => {
      if (!kra || !kra.year) return true // If KRA has no year, include it (for backward compatibility)
      if (selectedYears.length === 0 || selectedYears.length === getYearOptions.length) {
        return true // All years selected or no filter
      }
      const kraYear = typeof kra.year === 'string' ? parseInt(kra.year) : kra.year
      if (isNaN(kraYear)) return true // Invalid year, include it
      return selectedYears.includes(kraYear.toString())
    }

    // Helper to check if KRA matches impact filter
    const kraMatchesImpactFilter = (kra) => {
      if (!kra || !kra.impact) return true // If KRA has no impact, include it (for backward compatibility)
      if (selectedImpacts.length === 0) {
        return true // No impact filter
      }
      return selectedImpacts.includes(kra.impact)
    }
    
    // First, initialize KRAs from employee assignments (only if they match year and impact filters)
    employeeAssignments.forEach(assignment => {
      if (assignment.kra_id && assignment.kra) {
        // Only include KRA if it matches both year and impact filters (or if no filters are active)
        const matchesYear = selectedYears.length === 0 || selectedYears.length === getYearOptions.length || kraMatchesYearFilter(assignment.kra)
        const matchesImpact = selectedImpacts.length === 0 || kraMatchesImpactFilter(assignment.kra)
        
        if (matchesYear && matchesImpact) {
          grouped[assignment.kra_id] = {
            kra: assignment.kra,
            goals: []
          }
        }
      }
    })
    
    // Then, add goals to their respective KRAs (only if KRA exists in grouped)
    filtered.forEach(goal => {
      const kraId = goal.kra_id
      if (!kraId) {
        // Goals without KRA go into a special "unassigned" group
        if (!grouped['unassigned']) {
          grouped['unassigned'] = { kra: null, goals: [] }
        }
        grouped['unassigned'].goals.push(goal)
      } else {
        // Only add goal if KRA exists in grouped (i.e., it matches year filter)
        if (grouped[kraId]) {
          grouped[kraId].goals.push(goal)
        }
      }
    })
    
    return grouped
  }, [goals, currentView, employeeAssignments, selectedYears, selectedImpacts, getYearOptions])

  // Check if all KRAs are expanded
  const areAllKRAsExpanded = useMemo(() => {
    const allKRAIds = Object.keys(getGoalsByKRA)
    return allKRAIds.length > 0 && allKRAIds.every(id => expandedKRAs.has(id))
  }, [getGoalsByKRA, expandedKRAs])

  // Calculate average KRA rating for all KRAs
  const calculateAverageKraRating = useMemo(() => {
    if (!selectedEmployee || Object.keys(getGoalsByKRA).length === 0) return null
    
    const ratings = []
    
    Object.entries(getGoalsByKRA).forEach(([kraId, { goals: kraGoals }]) => {
      if (kraId === 'unassigned') return // Skip unassigned goals
      
      // Calculate weighted rating for this KRA
      const kraRating = calculateKraWeightedRating(kraId, kraGoals)
      if (kraRating !== null) {
        ratings.push(kraRating)
      }
    })
    
    if (ratings.length === 0) return null
    
    // Calculate average
    const sum = ratings.reduce((acc, rating) => acc + rating, 0)
    return sum / ratings.length
  }, [getGoalsByKRA, selectedEmployee])

  // Calculate average KRA self rating for all KRAs
  const calculateAverageKraSelfRating = useMemo(() => {
    if (!selectedEmployee || Object.keys(getGoalsByKRA).length === 0) return null
    
    const selfRatings = []
    
    Object.entries(getGoalsByKRA).forEach(([kraId, { goals: kraGoals }]) => {
      if (kraId === 'unassigned') return // Skip unassigned goals
      
      // Calculate weighted self rating for this KRA
      const kraSelfRating = calculateKraWeightedSelfRating(kraId, kraGoals)
      if (kraSelfRating !== null) {
        selfRatings.push(kraSelfRating)
      }
    })
    
    if (selfRatings.length === 0) return null
    
    // Calculate average
    const sum = selfRatings.reduce((acc, rating) => acc + rating, 0)
    return sum / selfRatings.length
  }, [getGoalsByKRA, selectedEmployee])

  const handleDragStart = (e, milestone) => {
    // Check if the drag is starting from an interactive element (button, input, etc.)
    const target = e.target
    
    // If the event was already stopped (by a button's onDragStart), don't proceed
    if (e.defaultPrevented) {
      return
    }
    
    // Check if clicking directly on or inside an interactive element
    const isInteractiveElement = target.tagName === 'BUTTON' || 
                                 target.tagName === 'INPUT' || 
                                 target.tagName === 'SELECT' || 
                                 target.tagName === 'A' ||
                                 target.closest('button') || 
                                 target.closest('input') || 
                                 target.closest('select') || 
                                 target.closest('a') ||
                                 target.closest('[role="button"]')
    
    // If clicking on an interactive element, don't start drag
    if (isInteractiveElement) {
      e.preventDefault()
      return
    }
    
    isDraggingRef.current = true
    setDraggedMilestone(milestone)
    e.dataTransfer.effectAllowed = 'move'
    
    // Set opacity on the card element
    const card = e.currentTarget
    if (card) {
      card.style.opacity = '0.5'
    }
  }
  
  const handleDragEnd = (e) => {
    // Restore opacity on the card element
    const card = e.currentTarget
    if (card) {
      card.style.opacity = '1'
    }
    // Reset drag flag after a short delay to allow click handler to check it
    setTimeout(() => {
      isDraggingRef.current = false
    }, 100)
    setDraggedMilestone(null)
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }

  const handleDrop = async (e, newStatus) => {
    e.preventDefault()
    if (draggedMilestone) {
      // Update frontend state immediately for better UX
      setMilestoneStatuses(prev => ({
        ...prev,
        [draggedMilestone.id]: newStatus
      }))
      
      // Update milestone status in the milestones array
      setMilestones(prev => prev.map(milestone => 
        milestone.id === draggedMilestone.id 
          ? { ...milestone, status: newStatus }
          : milestone
      ))

      // Save to database
      try {
        const token = getCookie(TOKEN)
        const response = await fetch(`${getApiBaseUrl()}/api/milestones/${draggedMilestone.id}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            status: newStatus
          })
        })

        if (!response.ok) {
          const errorData = await response.json()
          console.error('Failed to update milestone status:', errorData.error)
          setError(`Failed to update milestone status: ${errorData.error}`)
          
          // Revert frontend state on error
          setMilestoneStatuses(prev => ({
            ...prev,
            [draggedMilestone.id]: draggedMilestone.status || 'milestones'
          }))
          
          setMilestones(prev => prev.map(milestone => 
            milestone.id === draggedMilestone.id 
              ? { ...milestone, status: draggedMilestone.status || 'milestones' }
              : milestone
          ))
        } else {
          console.log('Milestone status updated successfully:', draggedMilestone.id, newStatus)
        }
      } catch (error) {
        console.error('Error updating milestone status:', error)
        setError('Failed to update milestone status')
        
        // Revert frontend state on error
        setMilestoneStatuses(prev => ({
          ...prev,
          [draggedMilestone.id]: draggedMilestone.status || 'milestones'
        }))
        
        setMilestones(prev => prev.map(milestone => 
          milestone.id === draggedMilestone.id 
            ? { ...milestone, status: draggedMilestone.status || 'milestones' }
            : milestone
        ))
      }
    }
    setDraggedMilestone(null)
  }

  const handleMilestoneStatusChange = async (milestoneId, newStatus) => {
    if (!hasPermission('kra-milestones-edit')) {
      alert('You do not have permission to edit milestones.')
      return
    }

    const milestone = milestones.find(m => m.id === milestoneId)
    if (!milestone) return

    // Update frontend state immediately for better UX
    setMilestoneStatuses(prev => ({
      ...prev,
      [milestoneId]: newStatus
    }))
    
    // Update milestone status in the milestones array
    setMilestones(prev => prev.map(m => 
      m.id === milestoneId ? { ...m, status: newStatus } : m
    ))

    // Update selectedCard and cardDetail if they match
    if (selectedCard && selectedCard.id === milestoneId) {
      setSelectedCard(prev => ({ ...prev, status: newStatus }))
      setCardDetail(prev => ({ ...prev, status: newStatus }))
    }

    // Save to database
    try {
      const token = getCookie(TOKEN)
      const response = await fetch(`${getApiBaseUrl()}/api/milestones/${milestoneId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          status: newStatus
        })
      })

      if (!response.ok) {
        const errorData = await response.json()
        console.error('Failed to update milestone status:', errorData.error)
        setError(`Failed to update milestone status: ${errorData.error}`)
        
        // Revert frontend state on error
        setMilestoneStatuses(prev => ({
          ...prev,
          [milestoneId]: milestone.status || 'milestones'
        }))
        
        setMilestones(prev => prev.map(m => 
          m.id === milestoneId 
            ? { ...m, status: milestone.status || 'milestones' }
            : m
        ))
      } else {
        console.log('Milestone status updated successfully:', milestoneId, newStatus)
      }
    } catch (error) {
      console.error('Error updating milestone status:', error)
      setError('Failed to update milestone status')
      
      // Revert frontend state on error
      setMilestoneStatuses(prev => ({
        ...prev,
        [milestoneId]: milestone.status || 'milestones'
      }))
      
      setMilestones(prev => prev.map(m => 
        m.id === milestoneId 
          ? { ...m, status: milestone.status || 'milestones' }
          : m
      ))
    }
  }

  const getMilestonesForGoal = (goalId) => {
    return getFilteredMilestones().filter(milestone => milestone.goal_id == goalId) // Use == instead of === to handle type coercion
  }

  // Filter goals and milestones based on current view (live/archived)
  const getFilteredGoals = () => {
    if (currentView === 'archived') {
      return goals.filter(goal => goal.live_or_archived === 'archived')
    }
    return goals.filter(goal => goal.live_or_archived === 'live')
  }

  const getFilteredMilestones = () => {
    if (currentView === 'archived') {
      return milestones.filter(milestone => milestone.live_or_archived === 'archived')
    }
    return milestones.filter(milestone => milestone.live_or_archived === 'live')
  }


  // Restore archived item back to live status
  const handleRestoreItem = async (item) => {
    // Prevent multiple clicks
    if (restoringItem === item.id) {
      console.log('Already restoring item:', item.id)
      return
    }
    
    console.log('Starting restore for item:', item.id, item.type)
    setRestoringItem(item.id)
    try {
      const token = getCookie(TOKEN)
      let response
      
      if (item.type === 'goal') {
        response = await fetch(`${getApiBaseUrl()}/api/goals/${item.id}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            live_or_archived: 'live' // Restore to live status
          })
        })
      } else if (item.type === 'milestone') {
        response = await fetch(`${getApiBaseUrl()}/api/milestones/${item.id}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            live_or_archived: 'live' // Restore to live status
          })
        })
      }

      if (response && response.ok) {
        console.log('Item restored to live status:', item.id)
        
        // Reload data to ensure consistency
        if (selectedEmployee) {
          await loadEmployeeData(selectedEmployee.id)
        }
      } else {
        const errorData = await response.json()
        setError(errorData.error || 'Failed to restore item')
      }
    } catch (error) {
      console.error('Error restoring item:', error)
      setError('Failed to restore item')
    } finally {
      console.log('Restore operation completed for item:', item.id)
      setRestoringItem(null)
    }
  }

  const handleSaveCardDetails = async () => {
    if (!selectedCard || savingCardDetails) return
    
    // Validate weightage for goals if it's being edited
    if (selectedCard.type === 'goal' && hasPermission('kra-goal-weightage-edit')) {
      if (!cardDetail.weightage || cardDetail.weightage === 0) {
        setCardDetail(prev => ({
          ...prev,
          error: 'Please select a weightage'
        }))
        return
      }
      
      // Validate total weightage per KRA (must be <= 100%)
      const currentGoal = goals.find(g => g.id === selectedCard.id)
      if (currentGoal) {
        const existingGoalsForKRA = goals.filter(g => 
          g.kra_id === currentGoal.kra_id && 
          g.live_or_archived === 'live' &&
          g.id !== selectedCard.id // Exclude current goal
        )
        const totalExistingWeightage = existingGoalsForKRA.reduce((sum, goal) => {
          const weight = getGoalWeight(goal) || 0
          return sum + weight
        }, 0)
        
        const newTotalWeightage = totalExistingWeightage + cardDetail.weightage
        
        if (newTotalWeightage > 100) {
          const remainingWeightage = 100 - totalExistingWeightage
          setCardDetail(prev => ({
            ...prev,
            error: `Total weightage cannot exceed 100%. ` +
              `Current total for this KRA (excluding this goal): ${totalExistingWeightage}%. ` +
              `You can set up to ${remainingWeightage}% for this goal.`
          }))
          return
        }
      }
    }
    
    setSavingCardDetails(true)
    try {
      const token = getCookie(TOKEN)
      let response
      
      if (selectedCard.type === 'goal') {
        const updatePayload = {
          description: cardDetail.description,
          priority: cardDetail.priority,
          start_date: cardDetail.start_date,
          target_date: cardDetail.target_date,
          actual_end_date: cardDetail.actual_end_date || null
        }
        
        // Include weightage if user has permission to edit it
        if (hasPermission('kra-goal-weightage-edit')) {
          updatePayload.weightage = cardDetail.weightage
        }
        
        response = await fetch(`${getApiBaseUrl()}/api/goals/${selectedCard.id}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(updatePayload)
        })
      } else if (selectedCard.type === 'milestone') {
        response = await fetch(`${getApiBaseUrl()}/api/milestones/${selectedCard.id}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            description: cardDetail.description,
            priority: cardDetail.priority,
            start_date: cardDetail.start_date,
            target_date: cardDetail.target_date,
            actual_end_date: cardDetail.actual_end_date || null
          })
        })
      }

      if (response && response.ok) {
        const updatedItem = await response.json()
        
        // Update the main data arrays
        if (selectedCard.type === 'goal') {
          setGoals(prev => prev.map(goal => 
            goal.id === selectedCard.id 
              ? { ...goal, ...updatedItem }
              : goal
          ))
        } else if (selectedCard.type === 'milestone') {
          setMilestones(prev => prev.map(milestone => 
            milestone.id === selectedCard.id 
              ? { ...milestone, ...updatedItem }
              : milestone
          ))
        }
        
        // Update selected card
        setSelectedCard(prev => ({ ...prev, ...updatedItem }))
        
        // Update card detail
        setCardDetail(prev => ({ ...prev, ...updatedItem, error: null }))
        
        console.log('Card details saved successfully:', selectedCard.id)
        
        // Close the modal
        setShowCardDetailModal(false)
      } else {
        const errorData = await response.json()
        setCardDetail(prev => ({
          ...prev,
          error: errorData.error || 'Failed to save changes'
        }))
      }
    } catch (error) {
      console.error('Error saving card details:', error)
      setCardDetail(prev => ({
        ...prev,
        error: 'Failed to save changes'
      }))
    } finally {
      setSavingCardDetails(false)
    }
  }

  const getMilestonesByStatus = (goalId, status) => {
    const goalMilestones = getMilestonesForGoal(goalId)
    const filteredMilestones = goalMilestones.filter(milestone => {
      // Check if milestone has a custom status in milestoneStatuses, otherwise use 'milestones' as default
      const currentStatus = milestoneStatuses[milestone.id] || 'milestones'
      return currentStatus === status
    })
    
    
    return filteredMilestones
  }

  const getStatusColumns = () => [
    { key: 'milestones', label: 'MILESTONES', color: 'bg-slate-100' },
    { key: 'this_weeks_plan', label: "THIS WEEK'S PLAN", color: 'bg-green-100' },
    { key: 'wip', label: 'WIP', color: 'bg-yellow-100' },
    { key: 'blocked', label: 'BLOCKED', color: 'bg-red-100' },
    { key: 'done', label: 'DONE', color: 'bg-green-100' }
  ]

  // Export Goals & Milestones to CSV
  const handleExport = () => {
    if (!hasPermission('kra-goals-view')) {
      alert('You do not have permission to export Goals & Milestones data.')
      return
    }

    if (!selectedEmployee) {
      alert('Please select an employee first.')
      return
    }

    // Use getGoalsByKRA which already applies all filters (year, impact, live/archived)
    const goalsByKRA = getGoalsByKRA
    // Use getFilteredMilestones which already applies live/archived filter
    const filteredMilestones = getFilteredMilestones()
    const exportData = []

    // Process each KRA and its goals
    Object.entries(goalsByKRA).forEach(([kraId, { kra, goals: kraGoals }]) => {
      kraGoals.forEach(goal => {
        // Get KRA details
        const kraTitle = kra?.kra_title || (kraId === 'unassigned' ? 'Unassigned' : 'Unknown KRA')
        const kraYear = kra?.year || ''
        const kraImpact = kra?.impact || ''

        // Create goal row
        const goalRow = {
          'Type': 'Goal',
          'Employee ID': selectedEmployee ? (selectedEmployee.employee_id || selectedEmployee.id || '') : '',
          'Employee Name': selectedEmployee ? `${selectedEmployee.first_name} ${selectedEmployee.last_name}` : '',
          'KRA Title': kraTitle,
          'KRA Year': kraYear,
          'KRA Impact': kraImpact,
          'Goal Description': goal.description || '',
          'Goal Priority': goal.priority || '',
          'Goal Weightage (%)': getGoalWeight(goal) || 0,
          'Goal Start Date': goal.start_date || '',
          'Goal Target Date': goal.target_date || '',
          'Goal Status': goal.status || '',
          'Goal Self Rating': goal.self_rating || '',
          'Goal Rating': goal.rating || '',
          'Goal Rating Given By': goal.rating_given_by || ''
        }
        exportData.push(goalRow)

        // Get milestones for this goal
        const goalMilestones = filteredMilestones.filter(m => m.goal_id === goal.id)
        goalMilestones.forEach(milestone => {
          // Create milestone row with parent goal info
          const milestoneRow = {
            'Type': 'Milestone',
            'Employee ID': selectedEmployee ? (selectedEmployee.employee_id || selectedEmployee.id || '') : '',
            'Employee Name': selectedEmployee ? `${selectedEmployee.first_name} ${selectedEmployee.last_name}` : '',
            'KRA Title': kraTitle,
            'KRA Year': kraYear,
            'KRA Impact': kraImpact,
            'Goal Description': goal.description || '',
            'Goal Priority': goal.priority || '',
            'Goal Weightage (%)': getGoalWeight(goal) || 0,
            'Goal Start Date': goal.start_date || '',
            'Goal Target Date': goal.target_date || '',
            'Goal Status': goal.status || '',
            'Goal Self Rating': goal.self_rating || '',
            'Goal Rating': goal.rating || '',
            'Goal Rating Given By': goal.rating_given_by || ''
          }
          exportData.push(milestoneRow)
        })
      })
    })

    if (exportData.length === 0) {
      alert('No data to export.')
      return
    }

    // Create worksheet from JSON data
    const worksheet = XLSX.utils.json_to_sheet(exportData)

    // Set column widths for better readability
    // Date columns get wider widths (15) to prevent truncation
    // Text columns get appropriate widths based on content
    const columnWidths = [
      { wch: 12 }, // Type
      { wch: 12 }, // Employee ID
      { wch: 20 }, // Employee Name
      { wch: 30 }, // KRA Title
      { wch: 12 }, // KRA Year
      { wch: 12 }, // KRA Impact
      { wch: 40 }, // Goal Description (wider for longer descriptions)
      { wch: 12 }, // Goal Priority
      { wch: 15 }, // Goal Weightage (%)
      { wch: 15 }, // Goal Start Date (wider for date display)
      { wch: 15 }, // Goal Target Date (wider for date display)
      { wch: 15 }, // Goal Status
      { wch: 15 }, // Goal Self Rating
      { wch: 12 }, // Goal Rating
      { wch: 20 }  // Goal Rating Given By
    ]
    worksheet['!cols'] = columnWidths

    // Create workbook
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Goals & Tasks')

    // Generate filename with current date
    const dateStr = new Date().toISOString().split('T')[0]
    const fileName = `KRA_Goals_Tasks_Export_${selectedEmployee.first_name}_${selectedEmployee.last_name}_${dateStr}.xlsx`

    // Write file and trigger download
    XLSX.writeFile(workbook, fileName)
  }

  if (!hasPermission('kra-goals-view')) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
        <h2 className="text-xl font-bold text-slate-900 mb-2">Access Denied</h2>
        <p className="text-slate-600">You don't have permission to view KRA Goals and Milestones.</p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {/* Error Display */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <svg className="w-5 h-5 text-red-400 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              <p className="text-red-800">Error: {error}</p>
            </div>
            <div className="flex items-center gap-2">
              {error.includes('permission') && (
                <button
                  onClick={async () => {
                    try {
                      await refreshPermissions()
                      setError(null)
                      if (selectedEmployee) {
                        loadEmployeeData(selectedEmployee.id)
                      }
                    } catch (err) {
                      console.error('Failed to refresh permissions:', err)
                    }
                  }}
                  className="px-3 py-1 text-sm bg-green-800 text-white rounded hover:bg-green-900"
                >
                  Refresh Permissions
                </button>
              )}
              <button
                onClick={() => setError(null)}
                className="text-red-600 hover:text-red-800 transition-colors"
                title="Dismiss error"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Action Bar */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {/* Employee Selection */}
            <div className="w-64 relative" ref={employeeDropdownRef}>
              <div className="relative">
                <input
                  type="text"
                  value={employeeSearchTerm}
                  onChange={(e) => handleEmployeeSearchChange(e.target.value)}
                  onFocus={() => setShowEmployeeDropdown(true)}
                  placeholder="Search employees..."
                  className="block w-full px-3 py-2 pr-8 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-800 focus:border-green-800"
                />
                {employeeSearchTerm && (
                  <button
                    onClick={clearEmployeeSelection}
                    className="absolute inset-y-0 right-6 flex items-center text-slate-400 hover:text-slate-600"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowEmployeeDropdown(!showEmployeeDropdown)}
                  className="absolute inset-y-0 right-0 flex items-center text-slate-400 hover:text-slate-600 focus:outline-none"
                  style={{ paddingRight: '4px' }}
                >
                  <svg className={`w-4 h-4 transition-transform duration-200 ${showEmployeeDropdown ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                  </svg>
                </button>
              </div>
              
              {/* Dropdown */}
              {showEmployeeDropdown && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-md shadow-lg max-h-60 overflow-auto">
                  {hierarchyLoading ? (
                    <div className="px-3 py-4 text-sm text-slate-500 flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-green-200 border-t-green-700 rounded-full animate-spin"></div>
                      Loading employees...
                    </div>
                  ) : searchableEmployees.length === 0 ? (
                    <div className="px-3 py-2 text-sm text-slate-500">
                      {!hasPermission('view-all-kra-list') && hierarchyEmployeeIds.size === 0 && projectTeamEmployeeIds.size === 0 && getCurrentUserEmployeeId
                        ? 'No employees found in your hierarchy or project teams. You can only view goals & milestones for employees who report to you or are in your project teams.'
                        : 'No employees found'}
                    </div>
                  ) : (
                    <>
                      {searchableEmployees.map(emp => (
                        <button
                          key={emp.id}
                          onClick={() => handleEmployeeSelect(emp)}
                          className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
                        >
                          <div className="font-medium text-slate-900">
                            {emp.first_name} {emp.last_name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {emp.department} • {emp.designation}
                          </div>
                        </button>
                      ))}
                      
                      {/* Show more button when not searching and there are more employees (only if user doesn't have view-all permission) */}
                      {!employeeSearchTerm.trim() && !showAllEmployees && filteredEmployees.length > 20 && !hasPermission('view-all-kra-list') && (
                        <button
                          onClick={() => setShowAllEmployees(true)}
                          className="w-full text-left px-3 py-2 text-sm text-green-700 hover:bg-green-50 focus:bg-green-50 focus:outline-none border-t border-slate-200"
                        >
                          Show all {filteredEmployees.length} employees...
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Open in New Tab Button - Only show when NOT in standalone mode */}
            {!isStandalone && (
              <button
                onClick={() => {
                  const url = `${window.location.origin}/goals-milestones${selectedEmployee ? `?employee_id=${selectedEmployee.id}` : ''}`
                  window.open(url, '_blank', 'noopener,noreferrer')
                }}
                className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-all duration-200"
                title="Open Goals & Milestones in new tab"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/>
                </svg>
              </button>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            {/* Expand/Collapse All KRA Button */}
            {selectedEmployee && Object.keys(getGoalsByKRA).length > 0 && (
              <button
                onClick={toggleExpandAllKRAs}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                title={areAllKRAsExpanded ? "Collapse All KRAs" : "Expand All KRAs to show all goals"}
              >
                {areAllKRAsExpanded ? (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 15l7-7 7 7"/>
                    </svg>
                    Collapse All KRA
                  </>
                ) : (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"/>
                    </svg>
                    Expand All KRA
                  </>
                )}
              </button>
            )}

            {/* Export Button */}
            {hasPermission('kra-goals-view') && (
              <button
                onClick={handleExport}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                title="Export Goals & Tasks to Excel"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Export
              </button>
            )}

            {/* Filters Button */}
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg transition-all duration-200 border ${
                showFilters || (selectedYears.length > 0 && selectedYears.length < getYearOptions.length) || selectedImpacts.length > 0
                  ? 'bg-green-700 text-white border-green-700'
                  : 'bg-green-700 text-white border-green-700 hover:bg-green-800'
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"/>
              </svg>
              Filters
              <svg className={`w-3.5 h-3.5 transition-transform duration-200 ${showFilters ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
              </svg>
            </button>

            {/* List Toggle Buttons */}
            <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
              <button
                onClick={() => setCurrentView('live')}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all duration-200 ${
                  currentView === 'live'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Live List
              </button>
              <button
                onClick={() => setCurrentView('archived')}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all duration-200 ${
                  currentView === 'archived'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Archived List
              </button>
            </div>
          </div>
        </div>

        {/* Expandable Filters Panel */}
        {showFilters && (
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Filter Options</h3>
              <button
                onClick={() => setShowFilters(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
            <div className="px-4 py-3">
              <div className="flex flex-col md:flex-row gap-3">
                {/* Year Multi-Select */}
                <div className="flex-1">
                  <MultiSelect
                    label="Year"
                    options={getYearOptions}
                    selectedValues={selectedYears}
                    onSelectionChange={setSelectedYears}
                    placeholder={selectedYears.length === 0 || selectedYears.length === getYearOptions.length ? "All Years" : `${selectedYears.length} selected`}
                    searchPlaceholder="Filter years..."
                  />
                </div>

                {/* Impact Multi-Select */}
                <div className="flex-1">
                  <MultiSelect
                    label="Impact"
                    options={impactOptions}
                    selectedValues={selectedImpacts}
                    onSelectionChange={setSelectedImpacts}
                    placeholder="All Impact Levels"
                    searchPlaceholder="Filter impact levels..."
                  />
                </div>
              </div>
              
              {/* Clear Filters Button */}
              <div className="mt-3 flex justify-end">
                <button
                  onClick={() => {
                    // Reset to empty array (All Years)
                    setSelectedYears([])
                    setSelectedImpacts([])
                  }}
                  className="text-sm text-slate-600 hover:text-slate-800 transition-colors"
                  disabled={selectedYears.length === 0 && selectedImpacts.length === 0}
                >
                  Clear all filters
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Active Filters Display */}
        {(selectedYears.length > 0 && selectedYears.length < getYearOptions.length) || selectedImpacts.length > 0 ? (
          <div className="px-4 py-3 border-b border-slate-200">
            <div className="flex items-center gap-2 text-sm text-slate-600 flex-wrap">
              <span className="font-medium">Active Filters:</span>
              {selectedYears.length > 0 && selectedYears.length < getYearOptions.length && (
                <span className="px-2 py-1 bg-green-100 text-green-800 rounded-md">
                  {selectedYears.length === 1 ? selectedYears[0] : `${selectedYears.length} years`}
                </span>
              )}
              {selectedImpacts.length > 0 && (
                <span className="px-2 py-1 bg-green-100 text-green-800 rounded-md">
                  {selectedImpacts.length === 1 ? selectedImpacts[0] : `${selectedImpacts.length} impacts`}
                </span>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* KRA Grid - Only show when Live List is selected */}
      {currentView === 'live' && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200">
        <div className="px-6 py-2 border-b border-slate-200">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              Goals & Milestones for {selectedEmployee ? `${selectedEmployee.first_name} ${selectedEmployee.last_name}` : '--'}
            </h3>
            <div className="flex items-center gap-2">
              {(() => {
                const averageSelfRating = calculateAverageKraSelfRating
                if (averageSelfRating !== null) {
                  const accurateSelfRating = averageSelfRating.toFixed(2)
                  return (
                    <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg">
                      <span className="text-xs font-medium text-slate-600">Avg Self Rating:</span>
                      <div className="flex items-center gap-1">
                        {renderFractionalStarRating(averageSelfRating)}
                      </div>
                      <span className="text-xs font-semibold text-slate-700">({accurateSelfRating}/5)</span>
                    </div>
                  )
                }
                return null
              })()}
              {(() => {
                const averageRating = calculateAverageKraRating
                if (averageRating === null) return null
                const accurateRating = averageRating.toFixed(2)
                return (
                  <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg">
                    <span className="text-xs font-medium text-slate-600">Avg Rating:</span>
                    <div className="flex items-center gap-1">
                      {renderFractionalStarRating(averageRating)}
                    </div>
                    <span className="text-xs font-semibold text-slate-700">({accurateRating}/5)</span>
                  </div>
                )
              })()}
            </div>
          </div>
        </div>
        <div className="p-6">
          {loading ? (
            <div className="flex justify-center items-center py-12">
              <div className="w-8 h-8 border-4 border-green-200 border-t-green-800 rounded-full animate-spin"></div>
              <span className="ml-3 text-slate-600">Loading goals and milestones...</span>
            </div>
          ) : (!selectedEmployee) ? (
            <div className="text-center py-8 text-slate-500 text-sm">
              Select an employee to view goals and milestones
            </div>
          ) : (employeeAssignments.length === 0) ? (
            <div className="text-center py-8 text-slate-500 text-sm">
              No KRAs assigned to this employee
            </div>
          ) : (
            <div className="space-y-4">
              {/* KRAs with nested Goals and Milestones */}
              {Object.entries(getGoalsByKRA).map(([kraId, { kra, goals: kraGoals }]) => {
                const isKRAExpanded = expandedKRAs.has(kraId)
                const kraTitle = kra?.kra_title || (kraId === 'unassigned' ? 'Unassigned Goals' : 'Unknown KRA')
                
                return (
                  <div key={kraId} className="border border-slate-200 rounded-lg overflow-hidden">
                    {/* KRA Header */}
                    <div className="flex items-center justify-between p-3 hover:bg-slate-50 transition-colors">
                      <button
                        onClick={() => toggleKRAExpansion(kraId)}
                        className="flex items-center gap-2 flex-1 text-left"
                      >
                        <svg
                          className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isKRAExpanded ? 'rotate-90' : ''}`}
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"/>
                        </svg>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <svg className="w-4 h-4 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                          </svg>
                          <h4 
                            className="font-semibold text-slate-900 hover:text-green-700 cursor-pointer transition-colors"
                            onClick={(e) => {
                              e.stopPropagation()
                              if (kra) {
                                setSelectedKRA(kra)
                                setShowKRADetailModal(true)
                              }
                            }}
                            title="Click to view KRA details"
                          >
                            KRA: {kraTitle}
                          </h4>
                          {kra?.year && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800">
                              {kra.year}
                            </span>
                          )}
                          {kra?.impact && (
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${getImpactBadgeStyling(kra.impact)}`}>
                              {kra.impact}
                            </span>
                          )}
                          <span className="px-2 py-0.5 bg-green-100 text-green-800 text-xs font-semibold rounded-full">
                            {kraGoals.length} Goal{kraGoals.length !== 1 ? 's' : ''}
                          </span>
                          {(() => {
                            const kraSelfRating = calculateKraWeightedSelfRating(kraId, kraGoals)
                            const kraWeighted = calculateKraWeightedRating(kraId, kraGoals)
                            
                            return (
                              <div className="flex items-center gap-2">
                                {/* Self Rating */}
                                {kraSelfRating !== null && (
                                  <div className="flex items-center gap-1">
                                    <span className="text-[10px] text-slate-500">Self:</span>
                                    {renderFractionalStarRating(kraSelfRating)}
                                    <span className="text-[10px] text-slate-600">({kraSelfRating.toFixed(2)}/5)</span>
                                  </div>
                                )}
                                {/* Manager's Rating */}
                                {kraWeighted !== null && (
                                  <div className="flex items-center gap-1">
                                    <span className="text-[10px] text-slate-500">Manager:</span>
                                    {renderFractionalStarRating(kraWeighted)}
                                    <span className="text-[10px] text-slate-600">({kraWeighted.toFixed(2)}/5)</span>
                                  </div>
                                )}
                              </div>
                            )
                          })()}
                        </div>
                      </button>
                      {hasPermission('kra-goals-add') && kraId !== 'unassigned' && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            // Pre-select the KRA in the form and set context
                            setGoalModalContextKRA({ id: kraId, title: kra?.kra_title || kraTitle })
                            setGoalForm(prev => ({
                              ...prev,
                              kra_id: kraId
                            }))
                            setShowGoalModal(true)
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-transparent bg-green-800 text-white hover:bg-green-900 transition-all duration-200 ml-2"
                          title="Add Goal to this KRA"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"/>
                          </svg>
                          Goal
                        </button>
                      )}
                    </div>

                    {/* Goals under KRA */}
                    {isKRAExpanded && (
                      <div className="border-t border-slate-200 bg-slate-50">
                        <div className="p-3 space-y-3">
                          {kraGoals.length === 0 ? (
                            <div className="text-center py-4">
                              <p className="text-sm text-slate-500 mb-3">No goals assigned to this KRA</p>
                              {hasPermission('kra-goals-add') && kraId !== 'unassigned' && (
                                <button
                                  onClick={() => {
                                    // Pre-select the KRA in the form and set context
                                    setGoalModalContextKRA({ id: kraId, title: kra?.kra_title || kraTitle })
                                    setGoalForm(prev => ({
                                      ...prev,
                                      kra_id: kraId
                                    }))
                                    setShowGoalModal(true)
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-transparent bg-green-800 text-white hover:bg-green-900 transition-all duration-200"
                                  title="Add Goal to this KRA"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"/>
                                  </svg>
                                  Goal
                                </button>
                              )}
                            </div>
                          ) : (
                            kraGoals.map(goal => {
                              const isExpanded = expandedGoals.has(goal.id)
                              const goalMilestones = getMilestonesForGoal(goal.id)
                              
                              return (
                                <div key={goal.id} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                                  {/* Goal Header */}
                                  <div className="p-2 hover:bg-slate-50 transition-colors cursor-pointer" onClick={() => toggleGoalExpansion(goal.id)}>
                                    {expandedGoalDescriptions.has(goal.id) ? (
                                      /* Expanded Layout: Goal label on top, description on left, sidebar on right */
                                      <div className="flex flex-col gap-3">
                                        {/* Goal Label at Top */}
                                        <div className="flex items-center gap-2">
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            toggleGoalExpansion(goal.id)
                                          }}
                                            className="text-slate-400 hover:text-slate-600 transition-colors p-1 flex-shrink-0"
                                          title={isExpanded ? "Collapse milestones" : "Expand milestones"}
                                        >
                                          <svg 
                                            className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`} 
                                            fill="none" 
                                            stroke="currentColor" 
                                            viewBox="0 0 24 24"
                                          >
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"/>
                                          </svg>
                                        </button>
                                        <div className="flex items-center gap-2">
                                          <svg className="w-4 h-4 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9"/>
                                          </svg>
                                          <h4 
                                            className="font-medium text-slate-900 hover:text-green-700 cursor-pointer transition-colors flex items-center gap-1.5"
                                            onClick={(e) => {
                                              e.stopPropagation()
                                              handleCardClick({...goal, type: 'goal'})
                                            }}
                                            title="Click to view/edit goal details"
                                          >
                                            Goal
                                            <svg className="w-3.5 h-3.5 text-slate-500 hover:text-green-700 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                                            </svg>
                                          </h4>
                                        </div>
                                        </div>
                                        
                                        {/* Two Column Layout: Description (Left) and Sidebar (Right) */}
                                        <div className="flex gap-4 items-start">
                                          {/* Left: Description Box */}
                                          <div className="flex-1 min-w-0">
                                            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                                              <span 
                                                className="text-xs text-slate-700 leading-relaxed block"
                                                style={{
                                                  whiteSpace: 'normal',
                                                  wordWrap: 'break-word',
                                                  overflowWrap: 'break-word'
                                                }}
                                              >
                                                {goal.description}
                                                {isLongDescription(goal.description) && (
                                                  <button
                                                    onClick={(e) => {
                                                      e.stopPropagation()
                                                      toggleGoalDescription(goal.id)
                                                    }}
                                                    className="text-xs text-green-700 hover:text-green-800 font-medium ml-1"
                                                  >
                                                    read less
                                                  </button>
                                                )}
                                              </span>
                                            </div>
                                          </div>
                                          
                                          {/* Right: Sidebar with Ratings and Actions */}
                                          <div className="flex flex-col gap-2 items-start flex-shrink-0" style={{ minWidth: '200px' }}>
                                            {/* Display self rating if available */}
                                            {goal.self_rating ? (
                                              <div className="flex items-center gap-1">
                                                <span className="text-xs text-slate-500">Self:</span>
                                                <div className="flex items-center gap-0.5">
                                                  {[1, 2, 3, 4, 5].map((star) => (
                                                    <span 
                                                      key={star}
                                                      className={`text-xs ${star <= goal.self_rating ? 'text-yellow-400' : 'text-gray-300'}`}
                                                    >
                                                      ★
                                                    </span>
                                                  ))}
                                                </div>
                                              </div>
                                            ) : null}
                                            
                                            {/* Display manager's rating if the goal has been rated */}
                                            {goal.rating ? (
                                              <div className="flex flex-col gap-2">
                                                <div className="flex items-center gap-1">
                                                  <span className="text-xs text-slate-500">Manager:</span>
                                                  <div className="flex items-center gap-0.5">
                                                    {[1, 2, 3, 4, 5].map((star) => (
                                                      <span 
                                                        key={star}
                                                        className={`text-xs ${star <= goal.rating ? 'text-yellow-400' : 'text-gray-300'}`}
                                                      >
                                                        ★
                                                      </span>
                                                    ))}
                                                  </div>
                                                </div>
                                              </div>
                                            ) : null}
                                            
                                            {/* Priority and Status in same row */}
                                            <div className="flex items-center gap-2">
                                              <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getPriorityColor(goal.priority)}`}>
                                                {goal.priority}
                                              </span>
                                              
                                              {hasPermission('kra-goals-edit') ? (
                                                <div className="relative">
                                                  <select
                                                    value={goal.status}
                                                    onChange={(e) => handleGoalStatusChange(goal.id, e.target.value)}
                                                    onClick={(e) => e.stopPropagation()}
                                                    disabled={updatingGoalStatus === goal.id}
                                                    className={`px-2 py-1 rounded-full text-xs font-medium border ${getStatusColor(goal.status)} focus:outline-none focus:ring-2 focus:ring-green-800 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}
                                                  >
                                                    {goalStatusOptions.map(option => (
                                                      <option key={option.value} value={option.value}>
                                                        {option.label}
                                                      </option>
                                                    ))}
                                                  </select>
                                                  {updatingGoalStatus === goal.id && (
                                                    <div className="absolute inset-0 flex items-center justify-center">
                                                      <svg className="animate-spin h-3 w-3 text-green-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                                      </svg>
                                                    </div>
                                                  )}
                                                </div>
                                              ) : (
                                                <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getStatusColor(goal.status)}`}>
                                                  {goal.status}
                                                </span>
                                              )}
                                            </div>
                                            
                                            {/* Add Milestone and Delete in same row */}
                                            <div className="flex items-center gap-2">
                                              {hasPermission('kra-milestones-add') && currentView !== 'archived' && (
                                                <button
                                                  onClick={(e) => {
                                                    e.stopPropagation()
                                                    setMilestoneModalContextGoal({ id: goal.id, description: goal.description })
                                                    setMilestoneForm(prev => ({
                                                      ...prev,
                                                      goal_id: goal.id.toString(),
                                                      start_date: '',
                                                      target_date: ''
                                                    }))
                                                    setShowMilestoneModal(true)
                                                  }}
                                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-300 bg-green-800 text-white hover:bg-green-700 transition-all duration-200 flex-1 justify-center"
                                                  title="Add Milestone to this Goal"
                                                >
                                                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"/>
                                                  </svg>
                                                  Milestone
                                                </button>
                                              )}
                                              
                                              {currentView === 'archived' ? (
                                                <button
                                                  onClick={(e) => {
                                                    e.stopPropagation()
                                                    handleRestoreItem({...goal, type: 'goal'})
                                                  }}
                                                  className="p-1 rounded transition-colors flex items-center text-green-700 hover:text-green-700 hover:bg-green-50"
                                                  title="Restore to live status"
                                                >
                                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
                                                  </svg>
                                                </button>
                                              ) : hasPermission('kra-goals-delete') && (
                                                <button
                                                  onClick={(e) => {
                                                    e.stopPropagation()
                                                    handleDeleteGoal(goal.id)
                                                  }}
                                                  disabled={deletingGoal === goal.id}
                                                  className={`p-1 rounded transition-colors flex items-center ${
                                                    deletingGoal === goal.id
                                                      ? 'text-red-300 cursor-not-allowed'
                                                      : 'text-red-500 hover:text-red-700 hover:bg-red-50'
                                                  }`}
                                                  title={deletingGoal === goal.id ? 'Deleting...' : 'Delete goal'}
                                                >
                                                  {deletingGoal === goal.id ? (
                                                    <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                                    </svg>
                                                  ) : (
                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                                                    </svg>
                                                  )}
                                                </button>
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                      </div>
                                    ) : (
                                      /* Collapsed Layout: Horizontal with inline description */
                                      <div className="flex items-center justify-between gap-4">
                                        <div className="flex items-center gap-2 flex-1 min-w-0">
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation()
                                              toggleGoalExpansion(goal.id)
                                            }}
                                            className="text-slate-400 hover:text-slate-600 transition-colors p-1 flex-shrink-0"
                                            title={isExpanded ? "Collapse milestones" : "Expand milestones"}
                                          >
                                            <svg 
                                              className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`} 
                                              fill="none" 
                                              stroke="currentColor" 
                                              viewBox="0 0 24 24"
                                            >
                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"/>
                                            </svg>
                                          </button>
                                          <div className="flex items-center gap-2 flex-shrink-0">
                                            <svg className="w-4 h-4 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9"/>
                                            </svg>
                                            <h4 
                                              className="font-medium text-slate-900 hover:text-green-700 cursor-pointer transition-colors flex items-center gap-1.5"
                                              onClick={(e) => {
                                                e.stopPropagation()
                                                handleCardClick({...goal, type: 'goal'})
                                              }}
                                              title="Click to view/edit goal details"
                                            >
                                              Goal
                                              <svg className="w-3.5 h-3.5 text-slate-500 hover:text-green-700 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                                              </svg>
                                            </h4>
                                          </div>
                                          <div className="flex items-baseline gap-1 flex-1 min-w-0" style={{ overflow: 'hidden' }}>
                                            <span 
                                              className="text-sm text-slate-700"
                                              style={{
                                                display: 'inline-block',
                                                maxWidth: 'calc(100% - 90px)',
                                                whiteSpace: 'nowrap',
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                                minWidth: 0,
                                                flex: '1 1 0%'
                                              }}
                                            >
                                              {goal.description}
                                            </span>
                                            {isLongDescription(goal.description) && (
                                              <button
                                                onClick={(e) => {
                                                  e.stopPropagation()
                                                  toggleGoalDescription(goal.id)
                                                }}
                                                className="text-xs text-green-700 hover:text-green-800 font-medium flex-shrink-0"
                                                style={{ marginLeft: '4px' }}
                                              >
                                                read more
                                              </button>
                                            )}
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-3">
                                        {/* Display self rating if available */}
                                        {goal.self_rating ? (
                                          <div className="flex items-center gap-1">
                                            <span className="text-xs text-slate-500">Self:</span>
                                            <div className="flex items-center gap-0.5">
                                              {[1, 2, 3, 4, 5].map((star) => (
                                                <span 
                                                  key={star}
                                                  className={`text-xs ${star <= goal.self_rating ? 'text-yellow-400' : 'text-gray-300'}`}
                                                >
                                                  ★
                                                </span>
                                              ))}
                                            </div>
                                          </div>
                                        ) : null}
                                        
                                        {/* Display manager's rating if the goal has been rated */}
                                        {goal.rating ? (
                                          <div className="flex items-center gap-1">
                                            <span className="text-xs text-slate-500">Manager:</span>
                                            <div className="flex items-center gap-0.5">
                                              {[1, 2, 3, 4, 5].map((star) => (
                                                <span 
                                                  key={star}
                                                  className={`text-xs ${star <= goal.rating ? 'text-yellow-400' : 'text-gray-300'}`}
                                                >
                                                  ★
                                                </span>
                                              ))}
                                            </div>
                                          </div>
                                        ) : null}
                                        <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getPriorityColor(goal.priority)}`}>
                                          {goal.priority}
                                        </span>
                                        {hasPermission('kra-goals-edit') ? (
                                          <div className="relative">
                                            <select
                                              value={goal.status}
                                              onChange={(e) => handleGoalStatusChange(goal.id, e.target.value)}
                                              onClick={(e) => e.stopPropagation()}
                                              disabled={updatingGoalStatus === goal.id}
                                              className={`px-2 py-1 rounded-full text-xs font-medium border ${getStatusColor(goal.status)} focus:outline-none focus:ring-2 focus:ring-green-800 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}
                                            >
                                              {goalStatusOptions.map(option => (
                                                <option key={option.value} value={option.value}>
                                                  {option.label}
                                                </option>
                                              ))}
                                            </select>
                                            {updatingGoalStatus === goal.id && (
                                              <div className="absolute inset-0 flex items-center justify-center">
                                                <svg className="animate-spin h-3 w-3 text-green-700" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                                </svg>
                                              </div>
                                            )}
                                          </div>
                                        ) : (
                                          <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getStatusColor(goal.status)}`}>
                                            {goal.status}
                                          </span>
                                        )}
                                        {hasPermission('kra-milestones-add') && currentView !== 'archived' && (
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            setMilestoneModalContextGoal({ id: goal.id, description: goal.description })
                                            setMilestoneForm(prev => ({
                                              ...prev,
                                              goal_id: goal.id.toString(),
                                              start_date: '',
                                              target_date: ''
                                            }))
                                            setShowMilestoneModal(true)
                                          }}
                                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-300 bg-green-800 text-white hover:bg-green-700 transition-all duration-200"
                                          title="Add Milestone to this Goal"
                                        >
                                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"/>
                                          </svg>
                                          Milestone
                                        </button>
                                      )}
                                        {currentView === 'archived' ? (
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation()
                                              handleRestoreItem({...goal, type: 'goal'})
                                            }}
                                            className="p-1 rounded transition-colors flex items-center text-green-700 hover:text-green-700 hover:bg-green-50"
                                            title="Restore to live status"
                                          >
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
                                            </svg>
                                          </button>
                                          
                                        ) : hasPermission('kra-goals-delete') && (
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation()
                                              handleDeleteGoal(goal.id)
                                            }}
                                            disabled={deletingGoal === goal.id}
                                            className={`p-1 rounded transition-colors flex items-center ${
                                              deletingGoal === goal.id
                                                ? 'text-red-300 cursor-not-allowed'
                                                : 'text-red-500 hover:text-red-700 hover:bg-red-50'
                                            }`}
                                            title={deletingGoal === goal.id ? 'Deleting...' : 'Delete goal'}
                                          >
                                            {deletingGoal === goal.id ? (
                                              <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                              </svg>
                                            ) : (
                                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                                              </svg>
                                            )}
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                    )}
                                    <div className={`flex items-center justify-between text-xs text-slate-600 ${expandedGoalDescriptions.has(goal.id) ? 'ml-8 mt-2' : 'ml-8 mt-1'}`}>
                                      <div className="flex items-center gap-4">
                                        <span class='text-green-900' >Weightage: {goal.weightage}%</span>
                                        <span>•</span>
                                        <span class='text-green-900' >Start: {goal.start_date}</span>
                                        <span>•</span>
                                        <span class='text-green-900' >Target: {goal.target_date}</span>
                                        <span>•</span>
                                        <span class='text-green-900' >{goalMilestones.length} milestone{goalMilestones.length !== 1 ? 's' : ''}</span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Expandable Drag-and-Drop Table for Milestones */}
                                  {isExpanded && (
                                    <div className="border-t border-slate-200 bg-slate-50">
                                      <div className="p-4">
                                        <h5 className="text-sm font-semibold text-slate-900 mb-3">Milestone Management</h5>
                                        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                                          <table className="w-full" style={{ tableLayout: 'fixed' }}>
                                            <thead className="bg-slate-100">
                                              <tr>
                                                {getStatusColumns().map(column => (
                                                  <th key={column.key} className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider" style={{ width: '25%' }}>
                                                    {column.label}
                                                  </th>
                                                ))}
                                              </tr>
                                            </thead>
                                            <tbody className="bg-white divide-y divide-slate-200">
                                              <tr>
                                                {getStatusColumns().map(column => (
                                                  <td 
                                                    key={column.key}
                                                    className="px-2 py-2 min-h-[100px] align-top"
                                                    onDragOver={handleDragOver}
                                                    onDrop={(e) => handleDrop(e, column.key)}
                                                  >
                                                    <div className={`min-h-[80px] p-1 rounded-lg ${column.color} border-2 border-dashed border-slate-300`}>
                                                      {getMilestonesByStatus(goal.id, column.key).map(milestone => (
                                                        <div
                                                          key={milestone.id}
                                                          draggable
                                                          onMouseDown={() => {
                                                            // Reset drag flag on mouse down
                                                            isDraggingRef.current = false
                                                          }}
                                                          onDragStart={(e) => handleDragStart(e, milestone)}
                                                          onDragEnd={handleDragEnd}
                                                          className="bg-white border border-slate-200 rounded-lg p-2 mb-2 hover:shadow-sm transition-all cursor-move"
                                                        >
                                                          <div className="flex items-center justify-between">
                                                            <div 
                                                              className="flex-1 cursor-pointer min-w-0 overflow-hidden"
                                                              onClick={(e) => {
                                                                // Only open modal if it wasn't a drag operation
                                                                if (!isDraggingRef.current) {
                                                                  e.stopPropagation()
                                                                  handleCardClick({...milestone, type: 'milestone'})
                                                                }
                                                              }}
                                                            >
                                                              <div 
                                                                className="flex flex-col gap-1 flex-1 min-w-0"
                                                                style={{
                                                                  alignItems: 'flex-start'
                                                                }}
                                                              >
                                                                {expandedMilestoneDescriptions.has(milestone.id) ? (
                                                                  <>
                                                                    <span 
                                                                      className="text-xs font-medium text-slate-900"
                                                                      style={{
                                                                        display: 'inline',
                                                                        whiteSpace: 'normal',
                                                                        wordWrap: 'break-word',
                                                                        overflowWrap: 'break-word'
                                                                      }}
                                                                    >
                                                                      {milestone.description}
                                                                      {isLongDescription(milestone.description) && (
                                                                        <button
                                                                          onClick={(e) => {
                                                                            e.stopPropagation()
                                                                            toggleMilestoneDescription(milestone.id)
                                                                          }}
                                                                          className="text-xs text-green-700 hover:text-green-800 font-medium ml-1"
                                                                        >
                                                                          read less
                                                                        </button>
                                                                      )}
                                                                    </span>
                                                                  </>
                                                                ) : (
                                                                  <>
                                                                    <span 
                                                                      className="text-xs font-medium text-slate-900"
                                                                      style={{
                                                                        display: '-webkit-box',
                                                                        WebkitLineClamp: 2,
                                                                        WebkitBoxOrient: 'vertical',
                                                                        overflow: 'hidden',
                                                                        textOverflow: 'ellipsis',
                                                                        lineHeight: '1.4',
                                                                        maxHeight: '2.8em',
                                                                        wordWrap: 'break-word',
                                                                        overflowWrap: 'break-word'
                                                                      }}
                                                                    >
                                                                      {milestone.description}
                                                                    </span>
                                                                    {isLongDescription(milestone.description) && (
                                                                      <button
                                                                        onClick={(e) => {
                                                                          e.stopPropagation()
                                                                          toggleMilestoneDescription(milestone.id)
                                                                        }}
                                                                        className="text-xs text-green-700 hover:text-green-800 font-medium self-start"
                                                                      >
                                                                        read more
                                                                      </button>
                                                                    )}
                                                                  </>
                                                                )}
                                                              </div>
                                                              <div className="flex items-center gap-2 mt-1">
                                                                <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getPriorityColor(milestone.priority)}`}>
                                                                  {milestone.priority}
                                                                </span>
                                                                <span className="text-xs text-slate-500">
                                                                  {milestone.start_date} - {milestone.target_date}
                                                                </span>
                                                              </div>
                                                            </div>
                                                            <div className="flex items-center gap-1">
                                                              {currentView === 'archived' ? (
                                                                <button
                                                                  onClick={(e) => {
                                                                    e.stopPropagation()
                                                                    handleRestoreItem({...milestone, type: 'milestone'})
                                                                  }}
                                                                  onMouseDown={(e) => e.stopPropagation()}
                                                                  onDragStart={(e) => e.stopPropagation()}
                                                                  className="p-1 rounded transition-colors flex items-center text-green-700 hover:text-green-700 hover:bg-green-50"
                                                                  title="Restore to live status"
                                                                >
                                                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
                                                                  </svg>
                                                                </button>
                                                              ) : hasPermission('kra-milestones-delete') && (
                                                                <button
                                                                  onClick={(e) => {
                                                                    e.stopPropagation()
                                                                    handleDeleteMilestone(milestone.id)
                                                                  }}
                                                                  onMouseDown={(e) => e.stopPropagation()}
                                                                  onDragStart={(e) => e.stopPropagation()}
                                                                  disabled={deletingMilestone === milestone.id}
                                                                  className={`p-1 rounded transition-colors flex items-center ${
                                                                    deletingMilestone === milestone.id
                                                                      ? 'text-red-300 cursor-not-allowed'
                                                                      : 'text-red-500 hover:text-red-700 hover:bg-red-50'
                                                                  }`}
                                                                  title={deletingMilestone === milestone.id ? 'Deleting...' : 'Delete milestone'}
                                                                >
                                                                  {deletingMilestone === milestone.id ? (
                                                                    <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                                                    </svg>
                                                                  ) : (
                                                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                                                                    </svg>
                                                                  )}
                                                                </button>
                                                              )}
                                                            </div>
                                                          </div>
                                                        </div>
                                                      ))}
                                                      {getMilestonesByStatus(goal.id, column.key).length === 0 && (
                                                        <div className="text-center text-slate-400 text-sm py-4">
                                                          {column.key === 'milestones' ? 'Drop milestones here' : 'Drop milestones here'}
                                                        </div>
                                                      )}
                                                    </div>
                                                  </td>
                                                ))}
                                              </tr>
                                            </tbody>
                                          </table>
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
      )}

      {/* Archived Items Section - Only show when Archived List is selected */}
      {currentView === 'archived' && (getFilteredGoals().length > 0 || getFilteredMilestones().length > 0) && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200">
          <div className="px-6 py-2 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <svg className="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 8l4 4-4 4m5-4h6"/>
              </svg>
              Archived Items
            </h3>
          </div>
          <div className="p-6">
            <div className="space-y-3">
              {/* Archived Goals */}
              {getFilteredGoals().map(goal => {
                const kra = employeeAssignments.find(a => a.kra_id === goal.kra_id)?.kra
                return (
                  <div key={goal.id} className="border border-slate-200 rounded-lg p-3 bg-slate-50">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-medium text-slate-600 uppercase">GOAL</span>
                          <span className="text-xs text-slate-500">Archived</span>
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-800">
                            KRA: {kra?.kra_title || 'N/A'}
                          </span>
                        </div>
                        <div 
                          className="flex items-baseline gap-1 flex-1 min-w-0"
                          style={{
                            flexDirection: expandedGoalDescriptions.has(goal.id) ? 'column' : 'row',
                            alignItems: expandedGoalDescriptions.has(goal.id) ? 'flex-start' : 'baseline',
                            overflow: 'hidden'
                          }}
                        >
                          {expandedGoalDescriptions.has(goal.id) ? (
                            <>
                              <span 
                                className="text-sm text-slate-700"
                                style={{
                                  display: 'inline',
                                  whiteSpace: 'normal',
                                  wordWrap: 'break-word',
                                  overflowWrap: 'break-word'
                                }}
                              >
                                {goal.description}
                                {isLongDescription(goal.description) && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      toggleGoalDescription(goal.id)
                                    }}
                                    className="text-xs text-green-700 hover:text-green-800 font-medium ml-1"
                                  >
                                    read less
                                  </button>
                                )}
                              </span>
                            </>
                          ) : (
                            <>
                              <span 
                                className="text-sm text-slate-700"
                                style={{
                                  display: 'inline-block',
                                  maxWidth: 'calc(100% - 90px)',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  minWidth: 0,
                                  flex: '1 1 0%'
                                }}
                              >
                                {goal.description}
                              </span>
                              {isLongDescription(goal.description) && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    toggleGoalDescription(goal.id)
                                  }}
                                  className="text-xs text-green-700 hover:text-green-800 font-medium flex-shrink-0"
                                  style={{ marginLeft: '4px' }}
                                >
                                  read more
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getPriorityColor(goal.priority)}`}>
                        {goal.priority}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          handleRestoreItem({...goal, type: 'goal'})
                        }}
                        disabled={restoringItem === goal.id}
                        className="p-1 rounded transition-colors flex items-center text-green-700 hover:text-green-700 hover:bg-green-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        title={restoringItem === goal.id ? "Restoring..." : "Restore to live status"}
                      >
                        {restoringItem === goal.id ? (
                          <div className="flex items-center gap-1">
                            <div className="animate-spin rounded-full h-4 w-4 border-2 border-green-700 border-t-transparent"></div>
                            <span className="text-xs text-green-700">Restoring...</span>
                          </div>
                        ) : (
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
                )
              })}
              
              {/* Archived Milestones */}
              {getFilteredMilestones().map(milestone => {
                const goal = goals.find(g => g.id === milestone.goal_id)
                const kra = goal ? employeeAssignments.find(a => a.kra_id === goal.kra_id)?.kra : null
                return (
                  <div key={milestone.id} className="border border-slate-200 rounded-lg p-3 bg-slate-50">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-medium text-slate-600 uppercase">MILESTONE</span>
                          <span className="text-xs text-slate-500">Archived</span>
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-800">
                            KRA: {kra?.kra_title || 'N/A'}
                          </span>
                        </div>
                        <div 
                          className="flex flex-col gap-1 flex-1 min-w-0"
                          style={{
                            alignItems: 'flex-start'
                          }}
                        >
                          {expandedMilestoneDescriptions.has(milestone.id) ? (
                            <>
                              <span 
                                className="text-sm text-slate-700"
                                style={{
                                  display: 'inline',
                                  whiteSpace: 'normal',
                                  wordWrap: 'break-word',
                                  overflowWrap: 'break-word'
                                }}
                              >
                                {milestone.description}
                                {isLongDescription(milestone.description) && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      toggleMilestoneDescription(milestone.id)
                                    }}
                                    className="text-xs text-green-700 hover:text-green-800 font-medium ml-1"
                                  >
                                    read less
                                  </button>
                                )}
                              </span>
                            </>
                          ) : (
                            <>
                              <span 
                                className="text-sm text-slate-700"
                                style={{
                                  display: '-webkit-box',
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: 'vertical',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  lineHeight: '1.4',
                                  maxHeight: '2.8em',
                                  wordWrap: 'break-word',
                                  overflowWrap: 'break-word'
                                }}
                              >
                                {milestone.description}
                              </span>
                              {isLongDescription(milestone.description) && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    toggleMilestoneDescription(milestone.id)
                                  }}
                                  className="text-xs text-green-700 hover:text-green-800 font-medium self-start"
                                >
                                  read more
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getPriorityColor(milestone.priority)}`}>
                        {milestone.priority}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          handleRestoreItem({...milestone, type: 'milestone'})
                        }}
                        disabled={restoringItem === milestone.id}
                        className="p-1 rounded transition-colors flex items-center text-green-700 hover:text-green-700 hover:bg-green-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        title={restoringItem === milestone.id ? "Restoring..." : "Restore to live status"}
                      >
                        {restoringItem === milestone.id ? (
                          <div className="flex items-center gap-1">
                            <div className="animate-spin rounded-full h-4 w-4 border-2 border-green-700 border-t-transparent"></div>
                            <span className="text-xs text-green-700">Restoring...</span>
                          </div>
                        ) : (
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Add Goal Modal */}
      {showGoalModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" style={{marginTop: '0px'}}>
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full mx-4 max-h-[90vh] flex flex-col">
            <div className="px-6 py-2 border-b border-slate-200 flex-shrink-0">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">Add New Goal</h3>
                <button
                  onClick={() => {
                    setShowGoalModal(false)
                    setError(null)
                    setGoalModalContextKRA(null)
                  }}
                  className="text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </div>
            </div>
            {error && (
              <div className="px-6 py-3 bg-red-50 border-l-4 border-red-400 flex-shrink-0">
                <div className="flex items-center">
                  <svg className="w-5 h-5 text-red-400 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                  <p className="text-red-800 text-sm">{error}</p>
                </div>
              </div>
            )}
            <div className="px-6 py-4 space-y-4 overflow-y-auto flex-1 min-h-0">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Selected KRA <span className="text-red-500">*</span></label>
                {goalModalContextKRA ? (
                  <div className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-slate-100 text-slate-700">
                    {goalModalContextKRA.title}
                  </div>
                ) : (
                  <select
                    value={goalForm.kra_id}
                    onChange={(e) => setGoalForm({...goalForm, kra_id: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                    required
                  >
                    <option value="">Select KRA</option>
                    {employeeAssignments.map(assignment => (
                      <option key={assignment.kra_id} value={assignment.kra_id}>
                        {assignment.kra?.kra_title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Goal Description <span className="text-red-500">*</span></label>
                <textarea
                  value={goalForm.description}
                  onChange={(e) => setGoalForm({...goalForm, description: e.target.value})}
                  rows="6"
                  placeholder="Enter goal description..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                  required
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
                  <select
                    value={goalForm.priority}
                    onChange={(e) => setGoalForm({...goalForm, priority: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                    required
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Weightage (%) <span className="text-red-500">*</span></label>
                  <select
                    value={goalForm.weightage}
                    onChange={(e) => setGoalForm({...goalForm, weightage: parseInt(e.target.value) || 0})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                    required
                  >
                    <option value="0">Select Weightage</option>
                    {[10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map(value => (
                      <option key={value} value={value}>{value}%</option>
                    ))}
                  </select>
                  {goalForm.kra_id && (() => {
                    const existingGoalsForKRA = goals.filter(g => 
                      g.kra_id === parseInt(goalForm.kra_id) && 
                      g.live_or_archived === 'live'
                    )
                    const totalExistingWeightage = existingGoalsForKRA.reduce((sum, goal) => {
                      const weight = getGoalWeight(goal) || 0
                      return sum + weight
                    }, 0)
                    const newTotalWeightage = totalExistingWeightage + (goalForm.weightage || 0)
                    const remainingWeightage = 100 - totalExistingWeightage
                    
                    return (
                      <div className="mt-2">
                        <div className={`text-xs px-2 py-1 rounded ${
                          newTotalWeightage > 100 
                            ? 'bg-red-50 text-red-700 border border-red-200' 
                            : newTotalWeightage === 100
                            ? 'bg-green-50 text-green-700 border border-green-200'
                            : 'bg-slate-50 text-slate-700 border border-slate-200'
                        }`}>
                          <div className="flex items-center justify-between">
                            <span>Current Total:</span>
                            <span className="font-semibold">{totalExistingWeightage}%</span>
                          </div>
                          {goalForm.weightage > 0 && (
                            <div className="flex items-center justify-between mt-1">
                              <span>New Total:</span>
                              <span className={`font-semibold ${
                                newTotalWeightage > 100 ? 'text-red-600' : 
                                newTotalWeightage === 100 ? 'text-green-700' : 
                                'text-slate-600'
                              }`}>
                                {newTotalWeightage}%
                              </span>
                            </div>
                          )}
                          {remainingWeightage > 0 && goalForm.weightage === 0 && (
                            <div className="mt-1 text-slate-600">
                              Remaining: {remainingWeightage}%
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })()}
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Start Date <span className="text-red-500">*</span></label>
                  <input
                    type="date"
                    value={goalForm.start_date}
                    onChange={(e) => setGoalForm({...goalForm, start_date: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Target End Date <span className="text-red-500">*</span></label>
                  <input
                    type="date"
                    value={goalForm.target_date}
                    onChange={(e) => setGoalForm({...goalForm, target_date: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                    required
                  />
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-2 flex-shrink-0">
              <button
                onClick={() => {
                  setShowGoalModal(false)
                  setError(null)
                  setGoalModalContextKRA(null)
                }}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveGoal}
                disabled={savingGoal}
                className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors flex items-center gap-2 ${
                  savingGoal 
                    ? 'bg-green-700 cursor-not-allowed' 
                    : 'bg-green-700 hover:bg-green-800'
                }`}
              >
                {savingGoal && (
                  <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                )}
                {savingGoal ? 'Saving...' : 'Save Goal'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Milestone Modal */}
      {showMilestoneModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" style={{marginTop: '0px'}}>
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full mx-4 max-h-[90vh] flex flex-col">
            <div className="px-6 py-2 border-b border-slate-200 flex-shrink-0">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">Add New Milestone/Task</h3>
                <button
                  onClick={() => {
                    setShowMilestoneModal(false)
                    setError(null)
                    setMilestoneModalContextGoal(null)
                  }}
                  className="text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </div>
            </div>
            {error && (
              <div className="px-6 py-3 bg-red-50 border-l-4 border-red-400 flex-shrink-0">
                <div className="flex items-center">
                  <svg className="w-5 h-5 text-red-400 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                  <p className="text-red-800 text-sm">{error}</p>
                </div>
              </div>
            )}
            <div className="px-6 py-4 space-y-4 overflow-y-auto flex-1 min-h-0">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Selected Goal <span className="text-red-500">*</span></label>
                {milestoneModalContextGoal ? (
                  <div 
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm bg-slate-100 text-slate-700"
                    style={{
                      maxHeight: '120px',
                      overflowY: 'auto',
                      wordWrap: 'break-word',
                      overflowWrap: 'break-word'
                    }}
                  >
                    {milestoneModalContextGoal.description}
                  </div>
                ) : (
                  <select
                    value={milestoneForm.goal_id}
                    onChange={(e) => {
                      const newGoalId = e.target.value
                      // Reset dates when goal changes to ensure they're within the new goal's range
                      setMilestoneForm({
                        ...milestoneForm,
                        goal_id: newGoalId,
                        start_date: '',
                        target_date: ''
                      })
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                    required
                  >
                    <option value="">Select Goal</option>
                    {goals.filter(goal => {
                      // Only show goals that are live and have status 'backlog' or 'in_progress'
                      const isLive = goal.live_or_archived === 'live'
                      const validStatus = goal.status === 'backlog' || goal.status === 'in_progress'
                      return isLive && validStatus
                    }).map(goal => (
                      <option key={goal.id} value={goal.id}>
                        {goal.description}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Milestone Description <span className="text-red-500">*</span></label>
                <textarea
                  value={milestoneForm.description}
                  onChange={(e) => setMilestoneForm({...milestoneForm, description: e.target.value})}
                  rows="6"
                  placeholder="Enter milestone description..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                  required
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Priority <span className="text-red-500">*</span></label>
                <select
                  value={milestoneForm.priority}
                  onChange={(e) => setMilestoneForm({...milestoneForm, priority: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                  required
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Start Date <span className="text-red-500">*</span></label>
                  <input
                    type="date"
                    value={milestoneForm.start_date}
                    onChange={(e) => setMilestoneForm({...milestoneForm, start_date: e.target.value})}
                    min={(() => {
                      const selectedGoal = milestoneModalContextGoal 
                        ? goals.find(g => g.id === milestoneModalContextGoal.id)
                        : goals.find(g => g.id === parseInt(milestoneForm.goal_id))
                      return selectedGoal?.start_date || ''
                    })()}
                    max={(() => {
                      const selectedGoal = milestoneModalContextGoal 
                        ? goals.find(g => g.id === milestoneModalContextGoal.id)
                        : goals.find(g => g.id === parseInt(milestoneForm.goal_id))
                      return selectedGoal?.target_date || ''
                    })()}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Target End Date <span className="text-red-500">*</span></label>
                  <input
                    type="date"
                    value={milestoneForm.target_date}
                    onChange={(e) => setMilestoneForm({...milestoneForm, target_date: e.target.value})}
                    min={(() => {
                      const selectedGoal = milestoneModalContextGoal 
                        ? goals.find(g => g.id === milestoneModalContextGoal.id)
                        : goals.find(g => g.id === parseInt(milestoneForm.goal_id))
                      // Ensure target date is at least the milestone start date (if set)
                      const goalStart = selectedGoal?.start_date || ''
                      const milestoneStart = milestoneForm.start_date || goalStart
                      return milestoneStart || goalStart
                    })()}
                    max={(() => {
                      const selectedGoal = milestoneModalContextGoal 
                        ? goals.find(g => g.id === milestoneModalContextGoal.id)
                        : goals.find(g => g.id === parseInt(milestoneForm.goal_id))
                      return selectedGoal?.target_date || ''
                    })()}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                    required
                  />
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-2 flex-shrink-0">
              <button
                onClick={() => {
                  setShowMilestoneModal(false)
                  setError(null)
                  setMilestoneModalContextGoal(null)
                }}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveMilestone}
                disabled={savingMilestone}
                className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors flex items-center gap-2 ${
                  savingMilestone 
                    ? 'bg-green-700 cursor-not-allowed' 
                    : 'bg-green-700 hover:bg-green-800'
                }`}
              >
                {savingMilestone && (
                  <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                )}
                {savingMilestone ? 'Saving...' : 'Save Milestone'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Card Detail Modal */}
      {showCardDetailModal && selectedCard && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" style={{marginTop: '0px'}}>
          {console.log('Rendering modal for card:', selectedCard)}
          <div className="bg-white rounded-xl shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="px-6 py-3 border-b border-slate-200 bg-green-800">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-white">
                  {selectedCard?.type === 'goal' ? 'GOAL DETAILS' : 'MILESTONE DETAILS'}
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleArchiveCard(selectedCard)}
                    disabled={archivingItem === selectedCard?.id}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-orange-800 bg-yellow-400 border border-yellow-500 rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {archivingItem === selectedCard?.id ? (
                      <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-orange-800"></div>
                    ) : (
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 8l4 4-4 4m5-4h6"/>
                      </svg>
                    )}
                    {archivingItem === selectedCard?.id ? 'ARCHIVING...' : 'ARCHIVE'}
                  </button>
                  <button
                    onClick={handleSaveCardDetails}
                    disabled={savingCardDetails}
                    className={`px-3 py-1.5 text-xs font-medium text-white rounded-lg transition-colors flex items-center gap-2 ${
                      savingCardDetails 
                        ? 'bg-green-700 cursor-not-allowed' 
                        : 'bg-green-700 hover:bg-green-700'
                    }`}
                  >
                    {savingCardDetails && (
                      <svg className="animate-spin h-3 w-3 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                    )}
                    {savingCardDetails ? 'SAVING...' : 'SAVE'}
                  </button>
                  <button
                    onClick={() => {
                      setShowCardDetailModal(false)
                      setEditingComment(null)
                      setEditingCommentText('')
                      setEditingSelfComment(null)
                      setEditingSelfCommentText('')
                    }}
                    className="text-white hover:text-gray-200 transition-colors"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  </button>
                </div>
              </div>
            </div>
            
            <div className="px-6 py-4 space-y-6">
              {/* Error Display */}
              {cardDetail.error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                  <div className="flex items-center gap-2">
                    <svg className="w-4 h-4 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
                    </svg>
                    <span className="text-sm text-red-700">{cardDetail.error}</span>
                    <button
                      onClick={() => setCardDetail(prev => ({ ...prev, error: null }))}
                      className="ml-auto text-red-500 hover:text-red-700"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                      </svg>
                    </button>
                  </div>
                </div>
              )}

              {/* Description */}
              <div className="flex items-start gap-4">
                <label className="text-sm font-medium text-slate-700 w-24 mt-2">DESCRIPTION:</label>
                <textarea
                  value={cardDetail.description}
                  onChange={(e) => setCardDetail({...cardDetail, description: e.target.value})}
                  rows="6"
                      className="flex-1 px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                />
              </div>
              
              {/* Status & Priority - Hide when status is completed */}
              {cardDetail.status !== 'completed' && (
                <div className="flex items-center gap-8">
                  <div className="flex items-center gap-2">
                    <label className="text-sm font-medium text-slate-700">STATUS:</label>
                    <select
                      value={cardDetail.status}
                      onChange={(e) => {
                        const newStatus = e.target.value
                        setCardDetail({...cardDetail, status: newStatus})
                        // Update the status immediately
                        if (selectedCard?.type === 'goal') {
                          handleGoalStatusChange(selectedCard.id, newStatus)
                        } else if (selectedCard?.type === 'milestone') {
                          handleMilestoneStatusChange(selectedCard.id, newStatus)
                        }
                      }}
                      className="px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                    >
                      {selectedCard?.type === 'goal' ? (
                        goalStatusOptions.map(option => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="milestones">Milestones</option>
                          <option value="this_weeks_plan">This Week's Plan</option>
                          <option value="wip">WIP</option>
                          <option value="blocked">Blocked</option>
                          <option value="done">Done</option>
                        </>
                      )}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-sm font-medium text-slate-700">PRIORITY:</label>
                    <select
                      value={cardDetail.priority}
                      onChange={(e) => setCardDetail({...cardDetail, priority: e.target.value})}
                      className="px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                    >
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </div>
                </div>
              )}
              
              {/* Weightage - Only for goals and only if user has permission */}
              {selectedCard?.type === 'goal' && hasPermission('kra-goal-weightage-edit') && (
                <div className="flex items-start gap-4">
                  <label className="text-sm font-medium text-slate-700 w-24 mt-2">WEIGHTAGE (%): <span className="text-red-500">*</span></label>
                  <div className="flex-1">
                    <select
                      value={cardDetail.weightage || 0}
                      onChange={(e) => setCardDetail({...cardDetail, weightage: parseInt(e.target.value) || 0})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                      required
                    >
                      <option value="0">Select Weightage</option>
                      {[10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map(value => (
                        <option key={value} value={value}>{value}%</option>
                      ))}
                    </select>
                    {selectedCard?.kra_id && (() => {
                      const currentGoal = goals.find(g => g.id === selectedCard.id)
                      if (!currentGoal) return null
                      
                      const existingGoalsForKRA = goals.filter(g => 
                        g.kra_id === currentGoal.kra_id && 
                        g.live_or_archived === 'live' &&
                        g.id !== selectedCard.id // Exclude current goal
                      )
                      const totalExistingWeightage = existingGoalsForKRA.reduce((sum, goal) => {
                        const weight = getGoalWeight(goal) || 0
                        return sum + weight
                      }, 0)
                      const newTotalWeightage = totalExistingWeightage + (cardDetail.weightage || 0)
                      const remainingWeightage = 100 - totalExistingWeightage
                      
                      return (
                        <div className="mt-2">
                          <div className={`text-xs px-2 py-1 rounded ${
                            newTotalWeightage > 100 
                              ? 'bg-red-50 text-red-700 border border-red-200' 
                              : newTotalWeightage === 100
                              ? 'bg-green-50 text-green-700 border border-green-200'
                              : 'bg-slate-50 text-slate-700 border border-slate-200'
                          }`}>
                            <div className="flex items-center justify-between">
                              <span>Current Total (other goals):</span>
                              <span className="font-semibold">{totalExistingWeightage}%</span>
                            </div>
                            {cardDetail.weightage > 0 && (
                              <div className="flex items-center justify-between mt-1">
                                <span>New Total:</span>
                                <span className={`font-semibold ${
                                  newTotalWeightage > 100 ? 'text-red-600' : 
                                  newTotalWeightage === 100 ? 'text-green-700' : 
                                  'text-slate-600'
                                }`}>
                                  {newTotalWeightage}%
                                </span>
                              </div>
                            )}
                            {remainingWeightage > 0 && cardDetail.weightage === 0 && (
                              <div className="mt-1 text-slate-600">
                                Remaining: {remainingWeightage}%
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })()}
                  </div>
                </div>
              )}
              
              {/* Dates - Hide when status is completed */}
              {cardDetail.status !== 'completed' && (
                <div className="flex items-start gap-4">
                  <label className="text-sm font-medium text-slate-700 w-24 mt-2">DATES:</label>
                  <div className="flex gap-4">
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">START</label>
                      <input
                        type="date"
                        value={cardDetail.start_date}
                        onChange={(e) => setCardDetail({...cardDetail, start_date: e.target.value})}
                        className="px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">TARGET</label>
                      <input
                        type="date"
                        value={cardDetail.target_date}
                        onChange={(e) => setCardDetail({...cardDetail, target_date: e.target.value})}
                        className="px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">ACTUAL</label>
                      <input
                        type="date"
                        value={cardDetail.actual_end_date}
                        onChange={(e) => setCardDetail({...cardDetail, actual_end_date: e.target.value})}
                        className="px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-green-700 focus:border-green-700"
                      />
                    </div>
                  </div>
                </div>
              )}
              
              {/* Rating Section - Only show for completed goals */}
              {selectedCard?.type === 'goal' && cardDetail.status === 'completed' && (
                <>
                  
                  
                  {/* Self Rating Section - Visible to everyone, but only editable by goal owner */}
                  <div className="flex items-start gap-4">
                    <label className="text-sm font-medium text-slate-700 w-24 mt-2">SELF RATING:</label>
                    <div className="flex-1">
                      <StarRating 
                        rating={cardDetail.self_rating || 0} 
                        onRatingChange={(rating) => {
                          setCardDetail({...cardDetail, self_rating: rating})
                          handleSelfRatingChange(selectedCard.id, rating)
                        }}
                        disabled={!isGoalOwner}
                      />
                      <p className="text-xs text-slate-500 mt-1">
                        {isGoalOwner 
                          ? 'Your self-assessment of this goal (1-5 stars)' 
                          : 'Goal owner\'s self-assessment of this goal (1-5 stars)'}
                      </p>
                    </div>
                  </div>

                   {/* Self Comment Section - Only show for completed goals */}
              {selectedCard?.type === 'goal' && cardDetail.status === 'completed' && (
                <div className="flex items-start gap-4">
                  <label className="text-sm font-medium text-slate-700 w-24 mt-2">SELF COMMENTS:</label>
                  <div className="flex-1">
                    {/* Self Comment Display */}
                    <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg p-3 bg-slate-50 mb-3">
                      {cardDetail.self_comments && cardDetail.self_comments.length > 0 ? (
                        <div className="space-y-3">
                          {cardDetail.self_comments.map((comment, index) => {
                            // Check if current user is the comment owner
                            const isCommentOwner = getCurrentUserEmployeeId && String(comment.author) === String(getCurrentUserEmployeeId)
                            // Check if user has delete permission
                            const canDelete = isCommentOwner || hasPermission('kra-comments-delete')
                            
                            return (
                            <div key={comment.id || index} className="flex items-start gap-3">
                              <div className="w-1 h-8 rounded-full bg-orange-500"></div>
                              <div className="flex-1">
                                <div className="flex items-center justify-between mb-1">
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm font-medium text-slate-900">
                                      {isCommentOwner ? 'You' : getUsername(comment.author)}
                                    </span>
                                    <span className="text-xs text-slate-500">
                                      {formatTimestamp(comment.created_at)}
                                      {comment.updated_at && comment.updated_at !== comment.created_at && (
                                        <span className="ml-1">(edited)</span>
                                      )}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    {/* Edit icon - only show to comment owner */}
                                    {isCommentOwner && (
                                      editingSelfComment === comment.id ? (
                                        <>
                                          <button
                                            onClick={() => {
                                              if (editingSelfCommentText.trim() && editingSelfCommentText.trim() !== comment.comment_text) {
                                                handleUpdateSelfComment(comment.id, editingSelfCommentText)
                                              } else {
                                                setEditingSelfComment(null)
                                                setEditingSelfCommentText('')
                                              }
                                            }}
                                            disabled={updatingSelfComment === comment.id}
                                            className={`p-1 rounded transition-colors flex items-center ${
                                              updatingSelfComment === comment.id
                                                ? 'text-green-300 cursor-not-allowed'
                                                : 'text-green-700 hover:text-green-700 hover:bg-green-50'
                                            }`}
                                            title={updatingSelfComment === comment.id ? 'Saving...' : 'Save changes'}
                                          >
                                            {updatingSelfComment === comment.id ? (
                                              <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                              </svg>
                                            ) : (
                                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"/>
                                              </svg>
                                            )}
                                          </button>
                                        <button
                                          onMouseDown={(e) => {
                                            e.preventDefault() // Prevent input blur
                                          }}
                                          onClick={() => {
                                            setEditingSelfComment(null)
                                            setEditingSelfCommentText('') // Revert to original
                                          }}
                                          disabled={updatingSelfComment === comment.id}
                                          className={`p-1 rounded transition-colors ${
                                            updatingSelfComment === comment.id
                                              ? 'text-slate-300 cursor-not-allowed'
                                              : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100'
                                          }`}
                                          title="Cancel editing"
                                        >
                                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                                          </svg>
                                        </button>
                                        </>
                                      ) : (
                                        <button
                                          onClick={() => {
                                            setEditingSelfComment(comment.id)
                                            setEditingSelfCommentText(comment.comment_text)
                                          }}
                                          className="p-1 rounded transition-colors text-slate-500 hover:text-slate-700 hover:bg-slate-100"
                                          title="Edit self comment"
                                        >
                                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                                          </svg>
                                        </button>
                                      )
                                    )}
                                    {/* Delete icon - show to comment owner OR users with kra-comments-delete permission */}
                                    {canDelete && (
                                      <button
                                        onClick={() => handleDeleteSelfComment(comment.id)}
                                        disabled={deletingSelfComment === comment.id}
                                        className={`p-1 rounded transition-colors flex items-center ${
                                          deletingSelfComment === comment.id
                                            ? 'text-red-300 cursor-not-allowed'
                                            : 'text-red-500 hover:text-red-700 hover:bg-red-50'
                                        }`}
                                        title={deletingSelfComment === comment.id ? 'Deleting...' : 'Delete self comment'}
                                      >
                                        {deletingSelfComment === comment.id ? (
                                          <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                          </svg>
                                        ) : (
                                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                                          </svg>
                                        )}
                                      </button>
                                    )}
                                  </div>
                                </div>
                                {editingSelfComment === comment.id ? (
                                  <input
                                    type="text"
                                    value={editingSelfCommentText}
                                    onChange={(e) => setEditingSelfCommentText(e.target.value)}
                                    onKeyPress={(e) => {
                                      if (e.key === 'Enter' && updatingSelfComment !== comment.id) {
                                        handleUpdateSelfComment(comment.id, editingSelfCommentText)
                                      }
                                    }}
                                    onBlur={() => {
                                      // Don't auto-save on blur - only save on explicit actions (tick button or Enter key)
                                      // This prevents accidental saves when clicking cancel
                                      if (updatingSelfComment === comment.id) {
                                        return
                                      }
                                      // If text is unchanged or empty, just clear editing state
                                      if (!editingSelfCommentText.trim() || editingSelfCommentText.trim() === comment.comment_text) {
                                        setEditingSelfComment(null)
                                        setEditingSelfCommentText('')
                                      }
                                    }}
                                    disabled={updatingSelfComment === comment.id}
                                    className={`w-full px-2 py-1 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800 ${
                                      updatingSelfComment === comment.id ? 'opacity-50 cursor-not-allowed' : ''
                                    }`}
                                    autoFocus
                                  />
                                ) : (
                                  <p className="text-sm text-slate-700">{comment.comment_text}</p>
                                )}
                              </div>
                            </div>
                            )
                          })}
                        </div>
                      ) : (
                        <p className="text-sm text-slate-500 text-center py-4">No self comment yet</p>
                      )}
                    </div>
                    
                    {/* Add Self Comment Input - Only show to goal owner */}
                    {isGoalOwner && (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newSelfComment}
                          onChange={(e) => setNewSelfComment(e.target.value)}
                          placeholder="Add your self comment..."
                          className="flex-1 px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800"
                          onKeyPress={(e) => e.key === 'Enter' && handleAddSelfComment()}
                        />
                        <button
                          onClick={handleAddSelfComment}
                          disabled={!newSelfComment.trim() || isAddingSelfComment}
                          className="px-4 py-2 text-sm font-medium text-white bg-green-700 rounded-md hover:bg-green-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {isAddingSelfComment ? 'Adding...' : 'ADD'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
                </>
              )}

              {/* Manager's Rating Section - Only show for completed goals */}
              {selectedCard?.type === 'goal' && cardDetail.status === 'completed' && (
                <div className="flex items-start gap-4">
                  <label className="text-sm font-medium text-slate-700 w-24 mt-2">MANAGER'S RATING:</label>
                  <div className="flex-1">
                    <StarRating 
                      rating={cardDetail.rating || 0} 
                      onRatingChange={(rating) => {
                        setCardDetail({...cardDetail, rating})
                        handleGoalRatingChange(selectedCard.id, rating)
                      }}
                      disabled={!hasPermission('kra-goals-edit')}
                    />
                    <div className="flex items-center gap-2 mt-1">
                      <p className="text-xs text-slate-500">Rate the completion quality of this goal (1-5 stars)</p>
                      {selectedCard?.rating_given_by && (
                        <span className="text-xs text-slate-500">
                          • Rated by {selectedCard.rating_given_by}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
              
              {/* Comments Section - Show for completed goals OR all milestones */}
              {(selectedCard?.type === 'milestone' || (selectedCard?.type === 'goal' && cardDetail.status === 'completed')) && (
                <div className="flex items-start gap-4">
                  <label className="text-sm font-medium text-slate-700 w-24 mt-2">COMMENTS:</label>
                  <div className="flex-1">
                    {/* Comments Display */}
                    <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg p-3 bg-slate-50 mb-3">
                      {cardDetail.comments.length === 0 ? (
                        <p className="text-sm text-slate-500 text-center py-4">No comments yet</p>
                      ) : (
                        <div className="space-y-3">
                          {cardDetail.comments.map((comment, index) => {
                            // Check if current user is the comment owner
                            const isCommentOwner = user && comment.author === (user.name || user.displayName)
                            // Check if user has delete permission
                            const canDelete = hasPermission('kra-comments-delete')
                            
                            return (
                            <div key={comment.id || index} className="flex items-start gap-3">
                              <div className={`w-1 h-8 rounded-full ${
                                comment.comment_type === 'system' ? 'bg-green-700' : 'bg-orange-500'
                              }`}></div>
                              <div className="flex-1">
                                <div className="flex items-center justify-between mb-1">
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm font-medium text-slate-900">
                                      {comment.comment_type === 'system' ? 'System' : getUsername(comment.author)}
                                    </span>
                                    <span className="text-xs text-slate-500">
                                      {formatTimestamp(comment.created_at)}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    {/* Edit icon - only show to comment owner */}
                                    {isCommentOwner && comment.comment_type !== 'system' && (
                                      editingComment === comment.id ? (
                                        <>
                                          <button
                                            onClick={() => {
                                              if (editingCommentText.trim() && editingCommentText.trim() !== comment.comment_text) {
                                                handleUpdateComment(comment.id, editingCommentText)
                                              } else {
                                                setEditingComment(null)
                                                setEditingCommentText('')
                                              }
                                            }}
                                            disabled={updatingComment === comment.id}
                                            className={`p-1 rounded transition-colors flex items-center ${
                                              updatingComment === comment.id
                                                ? 'text-green-300 cursor-not-allowed'
                                                : 'text-green-700 hover:text-green-700 hover:bg-green-50'
                                            }`}
                                            title={updatingComment === comment.id ? 'Saving...' : 'Save changes'}
                                          >
                                            {updatingComment === comment.id ? (
                                              <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                              </svg>
                                            ) : (
                                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"/>
                                              </svg>
                                            )}
                                          </button>
                                          <button
                                            onMouseDown={(e) => {
                                              e.preventDefault() // Prevent input blur
                                            }}
                                            onClick={() => {
                                              setEditingComment(null)
                                              setEditingCommentText('') // Revert to original
                                            }}
                                            disabled={updatingComment === comment.id}
                                            className={`p-1 rounded transition-colors ${
                                              updatingComment === comment.id
                                                ? 'text-slate-300 cursor-not-allowed'
                                                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100'
                                            }`}
                                            title="Cancel editing"
                                          >
                                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                                            </svg>
                                          </button>
                                        </>
                                      ) : (
                                        <button
                                          onClick={() => {
                                            setEditingComment(comment.id)
                                            setEditingCommentText(comment.comment_text)
                                          }}
                                          className="p-1 rounded transition-colors text-slate-500 hover:text-slate-700 hover:bg-slate-100"
                                          title="Edit comment"
                                        >
                                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                                          </svg>
                                        </button>
                                      )
                                    )}
                                    {/* Delete icon - show to users with kra-comments-delete permission */}
                                    {canDelete && comment.comment_type !== 'system' && (
                                      <button
                                        onClick={() => handleDeleteComment(comment.id)}
                                        disabled={deletingComment === comment.id}
                                        className={`p-1 rounded transition-colors flex items-center ${
                                          deletingComment === comment.id
                                            ? 'text-red-300 cursor-not-allowed'
                                            : 'text-red-500 hover:text-red-700 hover:bg-red-50'
                                        }`}
                                        title={deletingComment === comment.id ? 'Deleting...' : 'Delete comment'}
                                      >
                                        {deletingComment === comment.id ? (
                                          <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                          </svg>
                                        ) : (
                                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                                          </svg>
                                        )}
                                      </button>
                                    )}
                                  </div>
                                </div>
                                {editingComment === comment.id ? (
                                  <input
                                    type="text"
                                    value={editingCommentText}
                                    onChange={(e) => setEditingCommentText(e.target.value)}
                                    onKeyPress={(e) => {
                                      if (e.key === 'Enter' && updatingComment !== comment.id) {
                                        handleUpdateComment(comment.id, editingCommentText)
                                      }
                                    }}
                                    onBlur={() => {
                                      // Don't auto-save on blur - only save on explicit actions (tick button or Enter key)
                                      // This prevents accidental saves when clicking cancel
                                      if (updatingComment === comment.id) {
                                        return
                                      }
                                      // If text is unchanged or empty, just clear editing state
                                      if (!editingCommentText.trim() || editingCommentText.trim() === comment.comment_text) {
                                        setEditingComment(null)
                                        setEditingCommentText('')
                                      }
                                    }}
                                    disabled={updatingComment === comment.id}
                                    className={`w-full px-2 py-1 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800 ${
                                      updatingComment === comment.id ? 'opacity-50 cursor-not-allowed' : ''
                                    }`}
                                    autoFocus
                                  />
                                ) : (
                                  <p className="text-sm text-slate-700">{comment.comment_text}</p>
                                )}
                              </div>
                            </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                    
                    {/* Add Comment Input */}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newComment}
                        onChange={(e) => setNewComment(e.target.value)}
                        placeholder="Add a comment..."
                        className="flex-1 px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800"
                        onKeyPress={(e) => e.key === 'Enter' && handleAddComment()}
                      />
                      <button
                        onClick={handleAddComment}
                        disabled={!newComment.trim() || isAddingComment}
                        className="px-4 py-2 text-sm font-medium text-white bg-green-700 rounded-md hover:bg-green-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isAddingComment ? 'Adding...' : 'ADD'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
              
             
            </div>
          </div>
        </div>
      )}

      {/* KRA Detail Modal */}
      {showKRADetailModal && selectedKRA && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" style={{marginTop: '0px'}}>
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="px-6 py-3 border-b border-slate-200 bg-green-800 flex-shrink-0">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-white">KRA Details</h3>
                <button
                  onClick={() => {
                    setShowKRADetailModal(false)
                    setSelectedKRA(null)
                  }}
                  className="text-white hover:text-gray-200 transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </div>
            </div>

            {/* Content - Scrollable */}
            <div className="px-6 py-4 overflow-y-auto flex-1 min-h-0">
              <div className="space-y-6">
                {/* KRA Title */}
                <div>
                  <h4 className="text-base font-semibold text-slate-900 mb-2">KRA Title</h4>
                  <p className="text-slate-700 text-sm">{selectedKRA.kra_title || 'N/A'}</p>
                </div>

                {/* Year and Impact */}
                <div className="grid grid-cols-2 gap-4">
                  {selectedKRA.year && (
                    <div>
                      <span className="text-sm font-semibold text-slate-700 mr-2">Year</span>
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold bg-blue-100 text-blue-800">
                        {selectedKRA.year}
                      </span>
                    </div>
                  )}
                  {selectedKRA.impact && (
                    <div>
                      <span className="text-sm font-semibold text-slate-700 mr-2">Impact</span>
                      <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold border ${getImpactBadgeStyling(selectedKRA.impact)}`}>
                        {selectedKRA.impact}
                      </span>
                    </div>
                  )}
                </div>

                {/* KRA Description */}
                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-2 h-2 bg-green-700 rounded-full"></div>
                    <h4 className="font-semibold text-slate-900 text-sm">
                      KRA Description
                    </h4>
                  </div>
                  <p className="text-slate-700 text-sm leading-relaxed">
                    {selectedKRA.description || 'No description provided'}
                  </p>
                </div>

                {/* Expectations / Outcomes */}
                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-2 h-2 bg-green-700 rounded-full"></div>
                    <h4 className="font-semibold text-slate-900 text-sm">
                      Expectations / Outcomes
                    </h4>
                  </div>
                  {selectedKRA.expectations && selectedKRA.expectations.length > 0 ? (
                    <ul className="list-disc pl-4 space-y-1 text-slate-700 text-sm">
                      {selectedKRA.expectations.map((exp, index) => (
                        <li key={index}>{exp}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-slate-500 text-sm">No expectations defined</p>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end flex-shrink-0">
              <button
                onClick={() => {
                  setShowKRADetailModal(false)
                  setSelectedKRA(null)
                }}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default KRAGoalsAndMilestones
