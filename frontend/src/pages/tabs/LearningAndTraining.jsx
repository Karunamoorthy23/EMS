import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { usePermissions } from '../../context/PermissionContext.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useEmployees } from '../../context/EmployeeContext.jsx'
import LoadingSpinner from '../../components/LoadingSpinner.jsx'
import { getApiBaseUrl, TOKEN } from '../../utils/constants.js'
import { getCookie } from '../../utils/helpers.js'
import { animationStyles, SearchableSelect } from './LearningManagementComponents.jsx'
import DateInput from '../../components/DateInput.jsx'
import DateHistoryTracker from '../../components/DateHistoryTracker.jsx'
import { parseDateToStorage, formatDateForDisplay, formatDateToMonthFormat } from '../../utils/dateUtils.js'

// ============================================================================
// Constants
// ============================================================================
const CACHE_TTL = 5 * 60 * 1000 // 5 minutes

// ============================================================================
// Cache Utility
// ============================================================================
const programsCache = new Map()
const participantsCache = new Map() // Cache by program ID
const employeesCache = new Map()

const getCachedPrograms = () => {
  const cached = programsCache.get('programs')
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data
  }
  return null
}

const setCachedPrograms = (data) => {
  programsCache.set('programs', { data, timestamp: Date.now() })
}

const getCachedParticipants = (programId) => {
  const cached = participantsCache.get(programId)
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data
  }
  return null
}

const setCachedParticipants = (programId, data) => {
  participantsCache.set(programId, { data, timestamp: Date.now() })
}

const getCachedEmployees = () => {
  const cached = employeesCache.get('employees')
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data
  }
  return null
}

const setCachedEmployees = (data) => {
  employeesCache.set('employees', { data, timestamp: Date.now() })
}

const invalidateParticipantsCache = (programId = null) => {
  if (programId) {
    participantsCache.delete(programId)
  } else {
    participantsCache.clear()
  }
}

const LearningAndTraining = () => {
  const { hasPermission } = usePermissions()
  const { user } = useAuth()
  const { getAllEmployees } = useEmployees()
  const [loading, setLoading] = useState(false)
  const [programs, setPrograms] = useState([])
  const [selectedProgram, setSelectedProgram] = useState(null)
  const [participants, setParticipants] = useState([])
  const [employees, setEmployees] = useState([]) // For mapping employee IDs to names
  const [statusFilter, setStatusFilter] = useState('all') // 'all', 'completed', 'in-progress', 'not-started'
  // Only submodules can be edited - removed editingParticipant and editingModule
  const [editingSubmodule, setEditingSubmodule] = useState(null) // Format: "participantId-moduleIndex-submoduleIndex"
  const [expandedParticipants, setExpandedParticipants] = useState(new Set())
  const [expandedModules, setExpandedModules] = useState(new Set()) // Track expanded modules (format: "participantId-moduleIndex")
  const [moduleChanges, setModuleChanges] = useState({}) // Track module calculated values (format: "participantId-moduleIndex")
  const [submoduleChanges, setSubmoduleChanges] = useState({}) // Track changes count per submodule (format: "participantId-moduleIndex-submoduleIndex")
  const [dateChangeHistory, setDateChangeHistory] = useState({}) // Track date change history (format: "participantId": [{moduleName, submoduleName, field, oldValue, newValue, timestamp}, ...])
  const [savingSubmodule, setSavingSubmodule] = useState(null) // Track which submodule is currently being saved (format: "participantId-moduleIndex-submoduleIndex")
  const [showHistoryModal, setShowHistoryModal] = useState(false)
  const [selectedParticipantForHistory, setSelectedParticipantForHistory] = useState(null)
  const [fetchedHistory, setFetchedHistory] = useState([]) // History fetched from API
  const [loadingHistory, setLoadingHistory] = useState(false) // Loading state for history
  const [showCommentModal, setShowCommentModal] = useState(false)
  const [selectedParticipantForComment, setSelectedParticipantForComment] = useState(null)
  const [newComment, setNewComment] = useState('')
  const [editingCommentId, setEditingCommentId] = useState(null)
  const [editingCommentText, setEditingCommentText] = useState('')
  const [isAddingComment, setIsAddingComment] = useState(false)
  const [deletingComment, setDeletingComment] = useState(null)
  // State for base date editing
  const [editingBaseDate, setEditingBaseDate] = useState(null) // Format: "participantId" or null
  const [baseDateChanges, setBaseDateChanges] = useState({}) // Format: "participantId": { "moduleIndex": { startDate, endDate }, ... }
  const [savingBaseDates, setSavingBaseDates] = useState(null) // Track which participant's base dates are being saved

  // AbortController refs for request cancellation
  const programsAbortControllerRef = useRef(null)
  const employeesAbortControllerRef = useRef(null)
  const participantsAbortControllerRef = useRef(null)

  // Fetch programs from API with caching
  const fetchPrograms = useCallback(async (forceRefresh = false) => {
    // Check cache first (unless force refresh)
    if (!forceRefresh) {
      const cachedData = getCachedPrograms()
      if (cachedData) {
        console.log('Using cached programs data')
        setPrograms(cachedData)
        
        // Set first program as selected by default if not already selected
        if (cachedData.length > 0 && !selectedProgram) {
          setSelectedProgram(cachedData[0])
        }
        return
      }
    }

    // Cancel any pending request
    if (programsAbortControllerRef.current) {
      programsAbortControllerRef.current.abort()
    }

    // Create new AbortController for this request
    const abortController = new AbortController()
    programsAbortControllerRef.current = abortController

    try {
      setLoading(true)
      const token = getCookie(TOKEN)
      const response = await fetch(`${getApiBaseUrl()}/api/programs`, {
        headers: {
          'Authorization': `Bearer ${token}`
        },
        signal: abortController.signal
      })
      
      // Check if request was aborted
      if (abortController.signal.aborted) {
        return
      }
      
      if (response.ok) {
        const data = await response.json()
        const programsList = data.programs || []
        
        // Cache the programs data
        setCachedPrograms(programsList)
        setPrograms(programsList)
        
        // Set first program as selected by default
        if (programsList.length > 0 && !selectedProgram) {
          setSelectedProgram(programsList[0])
        }
      } else {
        console.error('Failed to fetch programs:', response.statusText)
        setPrograms([])
      }
    } catch (error) {
      // Ignore abort errors
      if (error.name === 'AbortError') {
        console.log('Programs request aborted')
        return
      }
      console.error('Error fetching programs:', error)
      setPrograms([])
    } finally {
      // Only update loading state if this request wasn't aborted
      if (!abortController.signal.aborted) {
        setLoading(false)
      }
    }
  }, [selectedProgram])

  // Fetch employees for mapping IDs to names - use minimal endpoint or cache
  const fetchEmployees = useCallback(async (forceRefresh = false) => {
    // Try to use employees from context first (already loaded)
    const employeesList = getAllEmployees()
    if (employeesList && employeesList.length > 0) {
      console.log('Using employees from context')
      setEmployees(employeesList)
      return
    }

    // Check cache
    if (!forceRefresh) {
      const cachedData = getCachedEmployees()
      if (cachedData) {
        console.log('Using cached employees data')
        setEmployees(cachedData)
        return
      }
    }

    // Cancel any pending request
    if (employeesAbortControllerRef.current) {
      employeesAbortControllerRef.current.abort()
    }

    // Create new AbortController for this request
    const abortController = new AbortController()
    employeesAbortControllerRef.current = abortController

    try {
      const token = getCookie(TOKEN)
      // Use minimal endpoint for faster loading
      const response = await fetch(`${getApiBaseUrl()}/api/employees/minimal`, {
        headers: {
          'Authorization': `Bearer ${token}`
        },
        signal: abortController.signal
      })
      
      // Check if request was aborted
      if (abortController.signal.aborted) {
        return
      }
      
      if (response.ok) {
        const data = await response.json()
        const employeesList = data.employees || []
        
        // Cache the employees data
        setCachedEmployees(employeesList)
        setEmployees(employeesList)
      }
    } catch (error) {
      // Ignore abort errors
      if (error.name === 'AbortError') {
        console.log('Employees request aborted')
        return
      }
      console.error('Error fetching employees:', error)
      setEmployees([])
    }
  }, [getAllEmployees])

  // Fetch programs and employees on mount
  useEffect(() => {
    fetchPrograms(false) // Use cache if available
    fetchEmployees(false) // Use cache if available
    
    // Cleanup: abort pending requests on unmount
    return () => {
      if (programsAbortControllerRef.current) {
        programsAbortControllerRef.current.abort()
      }
      if (employeesAbortControllerRef.current) {
        employeesAbortControllerRef.current.abort()
      }
    }
  }, [fetchPrograms, fetchEmployees])

  // Get current user's employee ID
  const getCurrentUserEmployeeId = () => {
    if (!user?.email) return null
    const employeesList = getAllEmployees()
    const currentUserEmployee = employeesList.find(emp => emp.email === user.email)
    return currentUserEmployee?.id || null
  }

  // Check if user can edit a specific participant's submodules
  const canEditParticipant = (participantEmployeeId) => {
    // If user has learning-and-training-edit permission, they can edit anyone
    if (hasPermission('learning-and-training-edit')) {
      return true
    }
    
    // If user has myprofile-edit permission, they can only edit their own profile
    if (hasPermission('myprofile-edit')) {
      const currentUserEmployeeId = getCurrentUserEmployeeId()
      return currentUserEmployeeId !== null && currentUserEmployeeId === participantEmployeeId
    }
    
    // Otherwise, cannot edit
    return false
  }

  // Helper function to get program date range from modules
  const getProgramDateRange = (program) => {
    if (!program || !program.modules || !Array.isArray(program.modules)) {
      return { startDate: null, endDate: null }
    }
    
    let earliestStart = null
    let latestEnd = null
    
    program.modules.forEach(module => {
      if (module.submodules && Array.isArray(module.submodules)) {
        module.submodules.forEach(submodule => {
          if (submodule.startDate) {
            // Parse date using dateUtils - it returns YYYY-MM-DD format
            const parsedStartDate = parseDateToStorage(submodule.startDate)
            if (parsedStartDate) {
              const startDate = new Date(parsedStartDate)
              if (!earliestStart || (startDate && startDate < earliestStart)) {
                earliestStart = startDate
              }
            }
          }
          if (submodule.endDate) {
            // Parse date using dateUtils - it returns YYYY-MM-DD format
            const parsedEndDate = parseDateToStorage(submodule.endDate)
            if (parsedEndDate) {
              const endDate = new Date(parsedEndDate)
              if (!latestEnd || (endDate && endDate > latestEnd)) {
                latestEnd = endDate
              }
            }
          }
        })
      }
    })
    
    // Return dates in YYYY-MM-DD format (storage format)
    return {
      startDate: earliestStart ? (earliestStart instanceof Date ? 
        `${earliestStart.getFullYear()}-${String(earliestStart.getMonth() + 1).padStart(2, '0')}-${String(earliestStart.getDate()).padStart(2, '0')}` 
        : earliestStart) : null,
      endDate: latestEnd ? (latestEnd instanceof Date ? 
        `${latestEnd.getFullYear()}-${String(latestEnd.getMonth() + 1).padStart(2, '0')}-${String(latestEnd.getDate()).padStart(2, '0')}` 
        : latestEnd) : null
    }
  }

  // Transform participants data - memoized to avoid recalculation
  const transformParticipants = useCallback((participantsList, programId, employeesList) => {
    if (participantsList.length === 0) {
      return []
    }

    // Filter participants to only include active employees
    const activeParticipantsList = participantsList.filter(participant => {
      const employee = employeesList.find(emp => 
        (emp.id || emp.employee_id) === participant.employee_id
      )
      // Only include if employee is active (default to Active if status is missing)
      return (employee?.employee_status || 'Active') === 'Active'
    })
    
    // Transform API response to match frontend structure
    return activeParticipantsList.map(participant => {
      const participantKey = participant.id || `${programId}-${participant.employee_id}`
      
      // ONLY use module_data from employee_program_participation table - NO fallback to program data
      let modules = []
      if (participant.module_data && participant.module_data.length > 0) {
        // Use module_data from database (this contains employee-specific dates)
        modules = participant.module_data.map(module => ({
          ...module,
          name: module.module_name,
          startDate: module.start_date, // Map from database format
          endDate: module.end_date, // Map from database format
          change_count: module.change_count || 0, // Preserve change_count from database
          base_dates: module.base_dates || null, // Include base dates from database
          submodules: (module.submodules || []).map(sub => ({
            ...sub,
            name: sub.submodule_name,
            startDate: sub.start_date, // Map from database format
            endDate: sub.end_date, // Map from database format
            progress: sub.progress || 0,
            change_count: sub.change_count || 0, // Preserve change_count from database
            base_dates: sub.base_dates || null, // Include base dates from database
            url: sub.url || sub.URL || null // Include URL from database
          }))
        }))
      }
      
      // Use dates from module_data if available, otherwise from participant record
      let employeeStartDate = participant.start_date || ''
      let employeeEndDate = participant.end_date || ''
      
      // If module_data exists, calculate dates from modules
      if (modules && modules.length > 0) {
        const moduleStartDates = modules.map(m => m.startDate).filter(d => d)
        const moduleEndDates = modules.map(m => m.endDate).filter(d => d)
        if (moduleStartDates.length > 0) {
          employeeStartDate = moduleStartDates.reduce((min, d) => d < min ? d : min, moduleStartDates[0])
        }
        if (moduleEndDates.length > 0) {
          employeeEndDate = moduleEndDates.reduce((max, d) => d > max ? d : max, moduleEndDates[0])
        }
      }
      
      return {
        id: participantKey,
        employee_id: participant.employee_id,
        employee_name: participant.employee_name,
        employee_title: participant.employee_title,
        start_date: employeeStartDate,
        end_date: employeeEndDate,
        progress: participant.progress || 0,
        status: participant.status || 'Not Started',
        change_count: participant.total_change_count || 0,
        has_modules: modules && modules.length > 0,
        modules: modules,
        base_date: participant.base_date || {},
        comments: participant.comments || []
      }
    })
  }, [])

  // Fetch participants when program is selected - with caching
  const fetchParticipants = useCallback(async (program, forceRefresh = false) => {
    if (!program) {
      setParticipants([])
      return
    }

    const programId = program.program_id || program.id
    
    // Check cache first (unless force refresh)
    if (!forceRefresh) {
      const cachedData = getCachedParticipants(programId)
      if (cachedData) {
        console.log(`Using cached participants data for program ${programId}`)
        // Transform cached data with current employees
        const transformedParticipants = transformParticipants(cachedData, programId, employees)
        setParticipants(transformedParticipants)
        setLoading(false)
        return
      }
    }

    // Cancel any pending request
    if (participantsAbortControllerRef.current) {
      participantsAbortControllerRef.current.abort()
    }

    // Create new AbortController for this request
    const abortController = new AbortController()
    participantsAbortControllerRef.current = abortController

    try {
      setLoading(true)
      const token = getCookie(TOKEN)
      const response = await fetch(`${getApiBaseUrl()}/api/programs/${programId}/participants`, {
        headers: {
          'Authorization': `Bearer ${token}`
        },
        signal: abortController.signal
      })
      
      // Check if request was aborted
      if (abortController.signal.aborted) {
        return
      }
      
      if (response.ok) {
        const data = await response.json()
        const participantsList = data.participants || []
        
        // Cache the raw participants data
        setCachedParticipants(programId, participantsList)
        
        // Transform participants data
        const transformedParticipants = transformParticipants(participantsList, programId, employees)
        setParticipants(transformedParticipants)
      } else {
        console.error('Failed to fetch participants from employee_program_participation table')
        setParticipants([])
      }
    } catch (error) {
      // Ignore abort errors
      if (error.name === 'AbortError') {
        console.log('Participants request aborted')
        return
      }
      console.error('Error fetching participants:', error)
      setParticipants([])
    } finally {
      // Only update loading state if this request wasn't aborted
      if (!abortController.signal.aborted) {
        setLoading(false)
      }
    }
  }, [employees, transformParticipants])

  // Fetch participants when program is selected
  useEffect(() => {
    if (selectedProgram) {
      fetchParticipants(selectedProgram, false) // Use cache if available
    } else {
      setParticipants([])
    }
    
    // Cleanup: abort pending request when program changes
    return () => {
      if (participantsAbortControllerRef.current) {
        participantsAbortControllerRef.current.abort()
      }
    }
  }, [selectedProgram, fetchParticipants])

  const toggleModules = (participantId) => {
    setExpandedParticipants(prev => {
      const newSet = new Set(prev)
      if (newSet.has(participantId)) {
        newSet.delete(participantId)
      } else {
        newSet.add(participantId)
      }
      return newSet
    })
  }

  const toggleModuleSubmodules = (participantId, moduleIndex) => {
    const moduleKey = `${participantId}-${moduleIndex}`
    setExpandedModules(prev => {
      const newSet = new Set(prev)
      if (newSet.has(moduleKey)) {
        newSet.delete(moduleKey)
      } else {
        newSet.add(moduleKey)
      }
      return newSet
    })
  }

  const handleEditSubmodule = (participantId, moduleIndex, submoduleIndex) => {
    setEditingSubmodule(`${participantId}-${moduleIndex}-${submoduleIndex}`)
  }

  const handleSaveSubmodule = async (participantId, moduleIndex, submoduleIndex) => {
    if (!selectedProgram) return
    
    const submoduleKey = `${participantId}-${moduleIndex}-${submoduleIndex}`
    const participant = participants.find(p => p.id === participantId)
    if (!participant || !participant.modules || !participant.modules[moduleIndex] || !participant.modules[moduleIndex].submodules) {
      setEditingSubmodule(null)
      return
    }
    
    const submodule = participant.modules[moduleIndex].submodules[submoduleIndex]
    const submoduleChangesData = submoduleChanges[submoduleKey]
    const module = participant.modules[moduleIndex]
    
    // Only increment change count if dates were actually changed from original values
    if (submoduleChangesData) {
      const originalStartDate = submoduleChangesData.original_startDate || submodule.startDate || ''
      const originalEndDate = submoduleChangesData.original_endDate || submodule.endDate || ''
      const finalStartDate = submoduleChangesData.startDate !== undefined 
        ? submoduleChangesData.startDate 
        : (submodule.startDate || '')
      const finalEndDate = submoduleChangesData.endDate !== undefined
        ? submoduleChangesData.endDate
        : (submodule.endDate || '')
      
      // Normalize dates for comparison
      const normalizedOriginalStart = originalStartDate && originalStartDate.match(/^\d{4}-\d{2}-\d{2}$/) 
        ? originalStartDate 
        : (originalStartDate ? parseDateToStorage(originalStartDate) : '')
      const normalizedFinalStart = finalStartDate && finalStartDate.match(/^\d{4}-\d{2}-\d{2}$/) 
        ? finalStartDate 
        : (finalStartDate ? parseDateToStorage(finalStartDate) : '')
      const normalizedOriginalEnd = originalEndDate && originalEndDate.match(/^\d{4}-\d{2}-\d{2}$/) 
        ? originalEndDate 
        : (originalEndDate ? parseDateToStorage(originalEndDate) : '')
      const normalizedFinalEnd = finalEndDate && finalEndDate.match(/^\d{4}-\d{2}-\d{2}$/) 
        ? finalEndDate 
        : (finalEndDate ? parseDateToStorage(finalEndDate) : '')
      
      // Get current change count (from database or existing changes)
      const currentChangeCount = submoduleChangesData.change_count !== undefined
        ? submoduleChangesData.change_count
        : (submodule.change_count || 0)
      
      let newChangeCount = currentChangeCount
      
      // Track which dates actually changed to update originals
      let startDateChanged = false
      let endDateChanged = false
      
      // Check if start date changed from original
      if (normalizedFinalStart && normalizedFinalStart.trim() !== '' && normalizedFinalStart !== normalizedOriginalStart) {
        startDateChanged = true
        newChangeCount = newChangeCount + 1
        
        // Record date change history only on save
        const historyEntry = {
          moduleName: module.name || `Module ${moduleIndex + 1}`,
          submoduleName: submodule.name || `Submodule ${submoduleIndex + 1}`,
          field: 'Start Date',
          oldValue: normalizedOriginalStart || originalStartDate || '',
          newValue: normalizedFinalStart,
          timestamp: new Date().toISOString()
        }
        
        setDateChangeHistory(prev => {
          const historyKey = participant.id || participantId
          const participantHistory = prev[historyKey] || []
          return {
            ...prev,
            [historyKey]: [...participantHistory, historyEntry]
          }
        })
      }
      
      // Check if end date changed from original
      if (normalizedFinalEnd && normalizedFinalEnd.trim() !== '' && normalizedFinalEnd !== normalizedOriginalEnd) {
        endDateChanged = true
        newChangeCount = newChangeCount + 1
        
        // Record date change history only on save
        const historyEntry = {
          moduleName: module.name || `Module ${moduleIndex + 1}`,
          submoduleName: submodule.name || `Submodule ${submoduleIndex + 1}`,
          field: 'End Date',
          oldValue: normalizedOriginalEnd || originalEndDate || '',
          newValue: normalizedFinalEnd,
          timestamp: new Date().toISOString()
        }
        
        setDateChangeHistory(prev => {
          const historyKey = participant.id || participantId
          const participantHistory = prev[historyKey] || []
          return {
            ...prev,
            [historyKey]: [...participantHistory, historyEntry]
          }
        })
      }
      
      // Update change count and original dates in submoduleChanges
      // This prevents duplicate increments if save is called multiple times
      if (newChangeCount !== currentChangeCount || startDateChanged || endDateChanged) {
        setSubmoduleChanges(prevChanges => {
          const updatedChanges = { ...prevChanges }
          if (updatedChanges[submoduleKey]) {
            updatedChanges[submoduleKey] = {
              ...updatedChanges[submoduleKey],
              change_count: newChangeCount,
              // Update original dates to current values to prevent duplicate increments
              original_startDate: startDateChanged ? normalizedFinalStart : updatedChanges[submoduleKey].original_startDate,
              original_endDate: endDateChanged ? normalizedFinalEnd : updatedChanges[submoduleKey].original_endDate
            }
          }
          return updatedChanges
        })
      }
    }
    
    // Now save to backend immediately
    try {
      setSavingSubmodule(submoduleKey) // Set loading state for this specific submodule
      const programId = selectedProgram.program_id || selectedProgram.id
      const token = getCookie(TOKEN)
      
      // Collect changed submodules for this participant (only the one being saved)
      const changedSubmodules = []
      const recalculatedModules = []
      
      if (participant.modules) {
        participant.modules.forEach((mod, modIdx) => {
          const modKey = `${participant.id}-${modIdx}`
          const modChangesData = moduleChanges[modKey] || {}
          const modDates = getModuleDates(mod, participant.id, modIdx, submoduleChanges)
          const modProgress = getModuleProgress(mod, participant.id, modIdx, submoduleChanges)
          const modChangeCount = getModuleChangeCount(mod, participant.id, modIdx, submoduleChanges)
          
          // Add module to recalculated modules
          recalculatedModules.push({
            id: modKey,
            startDate: modChangesData.startDate !== undefined ? modChangesData.startDate : modDates.startDate,
            endDate: modChangesData.endDate !== undefined ? modChangesData.endDate : modDates.endDate,
            progress: modProgress,
            changesCount: modChangeCount
          })
          
          // Collect changed submodules for this module (only include the one being saved)
          if (mod.submodules) {
            const safeSubmoduleChanges = submoduleChanges || {}
            mod.submodules.forEach((sub, subIdx) => {
              const subKey = `${participant.id}-${modIdx}-${subIdx}`
              const subChangesData = safeSubmoduleChanges[subKey] || {}
              
              // Only include if this is the submodule being saved or if there are actual changes
              if (subKey === submoduleKey || 
                  subChangesData.change_count > 0 || 
                  subChangesData.startDate !== undefined || 
                  subChangesData.endDate !== undefined ||
                  subChangesData.progress !== undefined) {
                // Derive status from progress (source of truth)
                const progressValue = subChangesData.progress !== undefined 
                  ? subChangesData.progress 
                  : (sub.progress || 0)
                const derivedStatus = getStatusFromProgress(progressValue)
                
                // Send the updated values (use changed values if available, otherwise use current values)
                changedSubmodules.push({
                  id: subKey,
                  startDate: subChangesData.startDate !== undefined 
                    ? subChangesData.startDate 
                    : (sub.startDate || null),
                  endDate: subChangesData.endDate !== undefined
                    ? subChangesData.endDate
                    : (sub.endDate || null),
                  progress: subChangesData.progress !== undefined
                    ? subChangesData.progress
                    : (sub.progress || 0),
                  status: derivedStatus
                })
              }
            })
          }
        })
      }
      
      // Calculate employee-level values
      const employeeDates = getEmployeeDates(participant, moduleChanges, submoduleChanges)
      const employeeProgress = getEmployeeProgress(participant, moduleChanges, submoduleChanges)
      
      const recalculatedEmployee = {
        id: participant.id,
        startDate: employeeDates.startDate,
        endDate: employeeDates.endDate,
        progress: employeeProgress
      }
      
      // Save to backend
      const payload = {
        changedSubmodules,
        recalculatedModules,
        recalculatedEmployee,
        updatedAt: new Date().toISOString()
      }
      
      const response = await fetch(`${getApiBaseUrl()}/api/programs/${programId}/participants/${participant.employee_id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to save changes')
      }
      
      // Update local state directly instead of refreshing all participants
      const responseData = await response.json()
      const savedParticipation = responseData.participation
      
      // Invalidate cache for this program's participants
      invalidateParticipantsCache(programId)
      
      // Update the specific participant's data in local state
      setParticipants(prevParticipants => {
        return prevParticipants.map(p => {
          if (p.id === participantId || p.employee_id === participant.employee_id) {
            // Update this participant's data from the saved response
            let modules = []
            if (savedParticipation.module_data && savedParticipation.module_data.length > 0) {
              modules = savedParticipation.module_data.map(m => ({
                ...m,
                name: m.module_name,
                startDate: m.start_date,
                endDate: m.end_date,
                change_count: m.change_count || 0,
                submodules: (m.submodules || []).map(s => ({
                  ...s,
                  name: s.submodule_name,
                  startDate: s.start_date,
                  endDate: s.end_date,
                  progress: s.progress || 0,
                  change_count: s.change_count || 0,
                  url: s.url || s.URL || null // Include URL from database
                }))
              }))
            }
            
            // Calculate employee dates from modules
            let employeeStartDate = savedParticipation.start_date || ''
            let employeeEndDate = savedParticipation.end_date || ''
            if (modules && modules.length > 0) {
              const moduleStartDates = modules.map(m => m.startDate).filter(d => d)
              const moduleEndDates = modules.map(m => m.endDate).filter(d => d)
              if (moduleStartDates.length > 0) {
                employeeStartDate = moduleStartDates.reduce((min, d) => d < min ? d : min, moduleStartDates[0])
              }
              if (moduleEndDates.length > 0) {
                employeeEndDate = moduleEndDates.reduce((max, d) => d > max ? d : max, moduleEndDates[0])
              }
            }
            
            return {
              ...p,
              start_date: employeeStartDate,
              end_date: employeeEndDate,
              progress: savedParticipation.progress || 0,
              status: savedParticipation.status || 'Not Started',
              change_count: savedParticipation.total_change_count || 0,
              modules: modules,
              has_modules: modules && modules.length > 0
            }
          }
          return p
        })
      })
      
      // Clear the saved submodule from local changes (keep others)
      setSubmoduleChanges(prevChanges => {
        const updatedChanges = { ...prevChanges }
        delete updatedChanges[submoduleKey]
        return updatedChanges
      })
      
      // Clear module changes for this module if all submodules are saved
      const moduleKey = `${participantId}-${moduleIndex}`
      const moduleSubmodules = participant.modules[moduleIndex].submodules || []
      const allSubmodulesSaved = moduleSubmodules.every((sub, subIdx) => {
        const subKey = `${participantId}-${moduleIndex}-${subIdx}`
        return !submoduleChanges[subKey] || subKey === submoduleKey
      })
      
      if (allSubmodulesSaved) {
        setModuleChanges(prevChanges => {
          const updatedChanges = { ...prevChanges }
          delete updatedChanges[moduleKey]
          return updatedChanges
        })
      }
      
      setEditingSubmodule(null)
    } catch (error) {
      console.error('Error saving submodule:', error)
      alert(`Failed to save changes: ${error.message}`)
    } finally {
      setSavingSubmodule(null) // Clear loading state for this specific submodule
    }
  }

  const handleCancelSubmoduleEdit = (participantId, moduleIndex, submoduleIndex) => {
    const submoduleKey = `${participantId}-${moduleIndex}-${submoduleIndex}`
    
    // Remove all unsaved changes for this submodule from submoduleChanges
    setSubmoduleChanges(prevChanges => {
      const newChanges = { ...prevChanges }
      delete newChanges[submoduleKey]
      return newChanges
    })
    
    // Also remove any date change history entries that were added during this edit session
    // We'll remove the last entries that match this submodule (since they were just added)
    setDateChangeHistory(prev => {
      const historyKey = participantId
      const participantHistory = prev[historyKey] || []
      
      // Find the participant to get module/submodule names for matching
      const participant = participants.find(p => p.id === participantId)
      if (!participant || !participant.modules || !participant.modules[moduleIndex] || !participant.modules[moduleIndex].submodules) {
        return prev
      }
      
      const module = participant.modules[moduleIndex]
      const submodule = module.submodules[submoduleIndex]
      const moduleName = module.name || `Module ${moduleIndex + 1}`
      const submoduleName = submodule.name || `Submodule ${submoduleIndex + 1}`
      
      // Remove history entries that match this submodule and were added recently (during this edit session)
      // We'll remove entries from the end that match this submodule
      const filteredHistory = [...participantHistory]
      let removed = false
      // Remove from the end (most recent first) entries that match this submodule
      for (let i = filteredHistory.length - 1; i >= 0; i--) {
        const entry = filteredHistory[i]
        if (entry.moduleName === moduleName && entry.submoduleName === submoduleName) {
          filteredHistory.splice(i, 1)
          removed = true
        }
      }
      
      if (removed) {
        return {
          ...prev,
          [historyKey]: filteredHistory
        }
      }
      
      return prev
    })
    
    // Exit edit mode
    setEditingSubmodule(null)
  }

  // Helper to calculate module dates from submodules (earliest start, latest end)
  // Prioritizes saved module dates from database, then calculates from submodules if there are unsaved changes
  const getModuleDates = (module, participantId, moduleIdx, submoduleChanges) => {
    // Check if we have unsaved changes in submodules for this module
    const safeSubmoduleChanges = submoduleChanges || {}
    let hasUnsavedSubmoduleChanges = false
    
    if (module && module.submodules) {
      for (let subIdx = 0; subIdx < module.submodules.length; subIdx++) {
        const submoduleKey = `${participantId}-${moduleIdx}-${subIdx}`
        if (safeSubmoduleChanges[submoduleKey]) {
          hasUnsavedSubmoduleChanges = true
          break
        }
      }
    }
    
    // If no unsaved changes and module has saved dates from database, use those
    if (!hasUnsavedSubmoduleChanges && module && module.startDate && module.endDate) {
      // Normalize saved dates
      const savedStartDate = module.startDate.match(/^\d{4}-\d{2}-\d{2}$/) 
        ? module.startDate 
        : (parseDateToStorage(module.startDate) || module.startDate)
      const savedEndDate = module.endDate.match(/^\d{4}-\d{2}-\d{2}$/) 
        ? module.endDate 
        : (parseDateToStorage(module.endDate) || module.endDate)
      
      return {
        startDate: savedStartDate,
        endDate: savedEndDate
      }
    }
    
    // Calculate from submodules (either no saved dates, or has unsaved changes)
    if (!module || !module.submodules || module.submodules.length === 0) {
      return { startDate: module?.startDate || '', endDate: module?.endDate || '' }
    }
    
    const submodules = module.submodules
    let earliestStart = null
    let latestEnd = null
    
    submodules.forEach((submodule, subIdx) => {
      const submoduleKey = `${participantId}-${moduleIdx}-${subIdx}`
      const submoduleChangesData = safeSubmoduleChanges[submoduleKey] || {}
      
      // Get dates and normalize them to YYYY-MM-DD format for proper comparison
      let startDate = submoduleChangesData.startDate !== undefined 
        ? submoduleChangesData.startDate 
        : (submodule.startDate || '')
      let endDate = submoduleChangesData.endDate !== undefined
        ? submoduleChangesData.endDate
        : (submodule.endDate || '')
      
      // Normalize dates to YYYY-MM-DD format
      if (startDate && startDate.trim() !== '') {
        startDate = startDate.match(/^\d{4}-\d{2}-\d{2}$/) ? startDate : parseDateToStorage(startDate) || startDate
      }
      if (endDate && endDate.trim() !== '') {
        endDate = endDate.match(/^\d{4}-\d{2}-\d{2}$/) ? endDate : parseDateToStorage(endDate) || endDate
      }
      
      // Compare normalized dates
      if (startDate && startDate.trim() !== '') {
        if (!earliestStart || startDate < earliestStart) {
          earliestStart = startDate
        }
      }
      
      if (endDate && endDate.trim() !== '') {
        if (!latestEnd || endDate > latestEnd) {
          latestEnd = endDate
        }
      }
    })
    
    return {
      startDate: earliestStart || module?.startDate || '',
      endDate: latestEnd || module?.endDate || ''
    }
  }

  // Helper to calculate module progress from submodules (average)
  const getModuleProgress = (module, participantId, moduleIdx, submoduleChanges) => {
    if (!module || !module.submodules || module.submodules.length === 0) {
      return 0
    }
    
    // Ensure submoduleChanges is an object
    const safeSubmoduleChanges = submoduleChanges || {}
    
    const submodules = module.submodules
    let totalProgress = 0
    let count = 0
    
    submodules.forEach((submodule, subIdx) => {
      const submoduleKey = `${participantId}-${moduleIdx}-${subIdx}`
      const submoduleChangesData = safeSubmoduleChanges[submoduleKey] || {}
      
      const progress = submoduleChangesData.progress !== undefined
        ? submoduleChangesData.progress
        : (submodule.progress || 0)
      
      totalProgress += progress
      count++
    })
    
    return count > 0 ? Math.round(totalProgress / count) : 0
  }

  // Helper to calculate employee dates from modules (earliest start, latest end)
  // Prioritizes saved employee dates from database, then calculates from modules
  const getEmployeeDates = (participant, moduleChanges, submoduleChanges) => {
    // Check if participant has saved dates from database (prioritize these if no unsaved changes)
    const hasUnsavedChanges = Object.keys(moduleChanges || {}).length > 0 || Object.keys(submoduleChanges || {}).length > 0
    
    if (!hasUnsavedChanges && participant.start_date && participant.end_date) {
      // No unsaved changes and has saved dates from database, use those
      const savedStartDate = participant.start_date.match(/^\d{4}-\d{2}-\d{2}$/) 
        ? participant.start_date 
        : (parseDateToStorage(participant.start_date) || participant.start_date)
      const savedEndDate = participant.end_date.match(/^\d{4}-\d{2}-\d{2}$/) 
        ? participant.end_date 
        : (parseDateToStorage(participant.end_date) || participant.end_date)
      
      return {
        startDate: savedStartDate,
        endDate: savedEndDate
      }
    }
    
    // Calculate from modules (either no saved dates, or has unsaved changes)
    if (!participant || !participant.modules || participant.modules.length === 0) {
      return { startDate: participant.start_date || '', endDate: participant.end_date || '' }
    }
    
    // Ensure moduleChanges and submoduleChanges are objects
    const safeModuleChanges = moduleChanges || {}
    const safeSubmoduleChanges = submoduleChanges || {}
    
    let earliestStart = null
    let latestEnd = null
    
    participant.modules.forEach((module, moduleIdx) => {
      const moduleKey = `${participant.id}-${moduleIdx}`
      const moduleChangesData = safeModuleChanges[moduleKey] || {}
      const moduleDates = getModuleDates(module, participant.id, moduleIdx, safeSubmoduleChanges)
      
      const startDate = moduleChangesData.startDate !== undefined
        ? moduleChangesData.startDate
        : moduleDates.startDate
      const endDate = moduleChangesData.endDate !== undefined
        ? moduleChangesData.endDate
        : moduleDates.endDate
      
      if (startDate) {
        if (!earliestStart || startDate < earliestStart) {
          earliestStart = startDate
        }
      }
      
      if (endDate) {
        if (!latestEnd || endDate > latestEnd) {
          latestEnd = endDate
        }
      }
    })
    
    return {
      startDate: earliestStart || participant.start_date || '',
      endDate: latestEnd || participant.end_date || ''
    }
  }

  // Helper to calculate employee progress from modules (average)
  const getEmployeeProgress = (participant, moduleChanges, submoduleChanges) => {
    if (!participant || !participant.modules || participant.modules.length === 0) {
      return participant.progress || 0
    }
    
    // Ensure submoduleChanges is an object
    const safeSubmoduleChanges = submoduleChanges || {}
    
    let totalProgress = 0
    let count = 0
    
    participant.modules.forEach((module, moduleIdx) => {
      const moduleProgress = getModuleProgress(module, participant.id, moduleIdx, safeSubmoduleChanges)
      totalProgress += moduleProgress
      count++
    })
    
    return count > 0 ? Math.round(totalProgress / count) : (participant.progress || 0)
  }

  // Helper to get module change count (sum of all submodule change counts)
  const getModuleChangeCount = (module, participantId, moduleIdx, submoduleChanges) => {
    if (!module || !module.submodules || module.submodules.length === 0) {
      // If module has change_count from database, use it
      return module.change_count || 0
    }
    
    // Ensure submoduleChanges is an object
    const safeSubmoduleChanges = submoduleChanges || {}
    
    let totalChangeCount = 0
    
    // Sum up all submodule change counts
    module.submodules.forEach((submodule, subIdx) => {
      const submoduleKey = `${participantId}-${moduleIdx}-${subIdx}`
      const submoduleChangesData = safeSubmoduleChanges[submoduleKey] || {}
      
      // Get the change_count from submodule changes, or from database if available
      const submoduleChangeCount = submoduleChangesData.change_count !== undefined
        ? submoduleChangesData.change_count
        : (submodule.change_count || 0)
      totalChangeCount += submoduleChangeCount
    })
    
    return totalChangeCount
  }

  // Removed handleUpdateModuleDate - modules cannot be edited directly

  // Helper to get status from progress (source of truth)
  const getStatusFromProgress = (progress) => {
    const progressValue = typeof progress === 'number' ? progress : (parseInt(progress) || 0)
    if (progressValue === 100) {
      return 'Completed'
    } else if (progressValue > 0 && progressValue < 100) {
      return 'In Progress'
    } else {
      return 'Not Started'
    }
  }

  // Helper to get module status from submodules
  const getModuleStatus = (module, participantId, moduleIdx, submoduleChanges) => {
    if (!module || !module.submodules || module.submodules.length === 0) {
      return 'Not Started'
    }
    
    const safeSubmoduleChanges = submoduleChanges || {}
    const submodules = module.submodules
    const statuses = []
    
    submodules.forEach((submodule, subIdx) => {
      const submoduleKey = `${participantId}-${moduleIdx}-${subIdx}`
      const submoduleChangesData = safeSubmoduleChanges[submoduleKey] || {}
      // Get progress and derive status from it
      const progress = submoduleChangesData.progress !== undefined
        ? submoduleChangesData.progress
        : (submodule.progress || 0)
      const status = getStatusFromProgress(progress)
      statuses.push(status)
    })
    
    // If all submodules are Not Started → module = Not Started
    if (statuses.every(s => s === 'Not Started')) {
      return 'Not Started'
    }
    
    // If all submodules are Completed → module = Completed
    if (statuses.every(s => s === 'Completed')) {
      return 'Completed'
    }
    
    // Otherwise → module = In Progress (covers mixed states or any In Progress)
    return 'In Progress'
  }

  // Helper to get employee status from modules
  const getEmployeeStatus = (participant, moduleChanges, submoduleChanges) => {
    if (!participant || !participant.modules || participant.modules.length === 0) {
      return participant.status || 'Not Started'
    }
    
    const safeSubmoduleChanges = submoduleChanges || {}
    const modules = participant.modules
    const moduleStatuses = []
    
    modules.forEach((module, moduleIdx) => {
      const moduleStatus = getModuleStatus(module, participant.id, moduleIdx, safeSubmoduleChanges)
      moduleStatuses.push(moduleStatus)
    })
    
    // If all modules are Completed → employee = Completed
    if (moduleStatuses.every(s => s === 'Completed')) {
      return 'Completed'
    }
    
    // If all modules are Not Started → employee = Not Started
    if (moduleStatuses.every(s => s === 'Not Started')) {
      return 'Not Started'
    }
    
    // Otherwise → employee = In Progress (covers mixed states or any In Progress)
    return 'In Progress'
  }

  // Helper to get submodule date considering changes (always returns YYYY-MM-DD format)
  const getSubmoduleDate = (submodule, submoduleKey, field, submoduleChanges) => {
    if (!submodule) return ''
    const safeSubmoduleChanges = submoduleChanges || {}
    const submoduleChangesData = safeSubmoduleChanges[submoduleKey] || {}
    const dateValue = submoduleChangesData[field] !== undefined 
      ? submoduleChangesData[field] 
      : (submodule[field] || '')
    
    // Ensure date is in YYYY-MM-DD format
    if (dateValue && dateValue.trim() !== '') {
      // If already in YYYY-MM-DD format, return as-is
      if (dateValue.match(/^\d{4}-\d{2}-\d{2}$/)) {
        return dateValue
      }
      // Otherwise, parse it to YYYY-MM-DD format
      return parseDateToStorage(dateValue) || dateValue
    }
    
    return ''
  }

  // Helper to get base date for a submodule
  const getSubmoduleBaseDate = (submodule, participantId, moduleIdx, subIdx, baseDateChanges, participantBaseDate, module) => {
    // Check if we have edited base dates for this submodule (in-memory changes take priority)
    // baseDateChanges uses indices for easier editing
    const participantBaseDates = baseDateChanges[participantId] || {}
    const moduleBaseDates = participantBaseDates[moduleIdx] || {}
    const submoduleBaseDates = moduleBaseDates[subIdx]
    
    if (submoduleBaseDates) {
      return {
        startDate: submoduleBaseDates.startDate || '',
        endDate: submoduleBaseDates.endDate || ''
      }
    }

    // Check if participant has base_date from database column (uses IDs)
    if (participantBaseDate && module && module.module_id && submodule.submodule_id) {
      const moduleId = module.module_id
      const submoduleId = submodule.submodule_id
      if (participantBaseDate[moduleId] && participantBaseDate[moduleId][submoduleId]) {
        const dbBaseDate = participantBaseDate[moduleId][submoduleId]
        return {
          startDate: dbBaseDate.startDate || '',
          endDate: dbBaseDate.endDate || ''
        }
      }
    }

    // Fallback: use submodule's startDate and endDate as base dates
    return {
      startDate: submodule.startDate || '',
      endDate: submodule.endDate || ''
    }
  }

  // Helper to get base dates for a module (from first submodule base start to last submodule base end)
  const getModuleBaseDates = (module, participantId, moduleIdx, submoduleChanges, baseDateChanges, participantBaseDate) => {
    if (!module || !module.submodules || module.submodules.length === 0) {
      return { startDate: '', endDate: '' }
    }

    // Calculate from first and last submodules' base dates
    const firstSubmodule = module.submodules[0]
    const lastSubmodule = module.submodules[module.submodules.length - 1]
    
    const firstSubmoduleBaseDates = getSubmoduleBaseDate(firstSubmodule, participantId, moduleIdx, 0, baseDateChanges, participantBaseDate, module)
    const lastSubmoduleBaseDates = getSubmoduleBaseDate(lastSubmodule, participantId, moduleIdx, module.submodules.length - 1, baseDateChanges, participantBaseDate, module)
    
    return {
      startDate: firstSubmoduleBaseDates.startDate || '',
      endDate: lastSubmoduleBaseDates.endDate || ''
    }
  }

  // Helper to get overall base dates for a participant (first module start to last module end)
  const getParticipantOverallBaseDates = (participant, submoduleChanges, baseDateChanges) => {
    if (!participant || !participant.modules || participant.modules.length === 0) {
      return { startDate: '', endDate: '' }
    }

    const participantBaseDate = participant.base_date || {}
    const firstModule = participant.modules[0]
    const lastModule = participant.modules[participant.modules.length - 1]
    
    const firstModuleBaseDates = getModuleBaseDates(firstModule, participant.id, 0, submoduleChanges, baseDateChanges, participantBaseDate)
    const lastModuleBaseDates = getModuleBaseDates(lastModule, participant.id, participant.modules.length - 1, submoduleChanges, baseDateChanges, participantBaseDate)
    
    return {
      startDate: firstModuleBaseDates.startDate || '',
      endDate: lastModuleBaseDates.endDate || ''
    }
  }

  // Helper to validate sequential submodule dates (shows alerts but doesn't prevent updates)
  const validateSubmoduleDateOrder = (participant, moduleIndex, submoduleIndex, field, value, submoduleChanges) => {
    const module = participant.modules[moduleIndex]
    if (!module || !module.submodules) return
    
    // Ensure submoduleChanges is an object
    const safeSubmoduleChanges = submoduleChanges || {}
    
    const submodules = module.submodules
    const submodule = submodules[submoduleIndex]
    
    // Validate startDate <= endDate for the same submodule
    if (field === 'startDate' || field === 'endDate') {
      const submoduleKey = `${participant.id}-${moduleIndex}-${submoduleIndex}`
      // Use the new value if it's the field being changed, otherwise get from changes
      const currentStartDate = field === 'startDate' ? value : getSubmoduleDate(submodule, submoduleKey, 'startDate', safeSubmoduleChanges)
      const currentEndDate = field === 'endDate' ? value : getSubmoduleDate(submodule, submoduleKey, 'endDate', safeSubmoduleChanges)
      
      // Only validate if both dates exist
      if (currentStartDate && currentEndDate) {
        // Compare as date strings (YYYY-MM-DD format)
        if (currentStartDate > currentEndDate) {
          alert('Start date must be before or equal to end date')
          return // Show alert but don't prevent update
        }
      }
    }
    
    // Validate endDate <= next submodule's startDate
    if (field === 'endDate' && submoduleIndex < submodules.length - 1) {
      const nextSubmodule = submodules[submoduleIndex + 1]
      if (nextSubmodule) {
        const nextSubmoduleKey = `${participant.id}-${moduleIndex}-${submoduleIndex + 1}`
        const nextSubmoduleStartDate = getSubmoduleDate(nextSubmodule, nextSubmoduleKey, 'startDate', safeSubmoduleChanges)
        
        // Allow equal dates: endDate <= nextSubmoduleStartDate
        // Only validate if both dates exist and are valid date strings
        if (value && nextSubmoduleStartDate && value.trim() !== '' && nextSubmoduleStartDate.trim() !== '') {
          // Normalize both dates to YYYY-MM-DD format for comparison
          // value comes from DateInput in YYYY-MM-DD format, but ensure it's valid
          // nextSubmoduleStartDate might be in YYYY-MM-DD or DD-MM-YYYY format
          const normalizedValue = value.match(/^\d{4}-\d{2}-\d{2}$/) ? value : parseDateToStorage(value)
          const normalizedNextDate = nextSubmoduleStartDate.match(/^\d{4}-\d{2}-\d{2}$/) 
            ? nextSubmoduleStartDate 
            : parseDateToStorage(nextSubmoduleStartDate)
          
          // Only validate if both dates were successfully normalized
          if (normalizedValue && normalizedNextDate && normalizedValue.length === 10 && normalizedNextDate.length === 10) {
            // Compare as date strings (YYYY-MM-DD format) - string comparison works for ISO dates
            // "2025-07-10" > "2025-07-14" = false (correct, 10 < 14)
            // Debug: Log the comparison to help diagnose issues
            const comparison = normalizedValue > normalizedNextDate
            if (comparison) {
              console.log('Date validation failed:', {
                field,
                value: normalizedValue,
                nextDate: normalizedNextDate,
                comparison: `${normalizedValue} > ${normalizedNextDate} = ${comparison}`
              })
              alert(`End date (${formatDateForDisplay(normalizedValue)}) must be less than or equal to the next submodule's start date (${formatDateForDisplay(normalizedNextDate)})`)
              return // Show alert but don't prevent update
            }
          }
        }
      }
    }
    
    // Validate startDate >= previous submodule's endDate (allow equal dates)
    if (field === 'startDate' && submoduleIndex > 0) {
      const prevSubmodule = submodules[submoduleIndex - 1]
      if (prevSubmodule) {
        const prevSubmoduleKey = `${participant.id}-${moduleIndex}-${submoduleIndex - 1}`
        const prevSubmoduleEndDate = getSubmoduleDate(prevSubmodule, prevSubmoduleKey, 'endDate', safeSubmoduleChanges)
        
        // Allow equal dates: startDate >= prevSubmoduleEndDate
        // Only validate if both dates exist and are valid date strings
        if (value && prevSubmoduleEndDate && value.trim() !== '' && prevSubmoduleEndDate.trim() !== '') {
          // Normalize both dates to YYYY-MM-DD format for comparison
          // value comes from DateInput in YYYY-MM-DD format, but ensure it's valid
          // prevSubmoduleEndDate might be in YYYY-MM-DD or DD-MM-YYYY format
          const normalizedValue = value.match(/^\d{4}-\d{2}-\d{2}$/) ? value : parseDateToStorage(value)
          const normalizedPrevDate = prevSubmoduleEndDate.match(/^\d{4}-\d{2}-\d{2}$/) 
            ? prevSubmoduleEndDate 
            : parseDateToStorage(prevSubmoduleEndDate)
          
          // Only validate if both dates were successfully normalized
          if (normalizedValue && normalizedPrevDate && normalizedValue.length === 10 && normalizedPrevDate.length === 10) {
            // Compare as date strings (YYYY-MM-DD format) - string comparison works for ISO dates
            // "2025-07-14" < "2025-07-10" = false (correct, 14 > 10)
            if (normalizedValue < normalizedPrevDate) {
              alert(`Start date (${formatDateForDisplay(normalizedValue)}) must be greater than or equal to the previous submodule's end date (${formatDateForDisplay(normalizedPrevDate)})`)
              return // Show alert but don't prevent update
            }
          }
        }
      }
    }
  }

  // Helper to validate sequential module dates (shows alerts but doesn't prevent updates)
  const validateModuleDateOrder = (participant, moduleIndex, newModuleDates, moduleChanges, submoduleChangesForValidation) => {
    if (!participant || !participant.modules) return
    
    // Ensure moduleChanges and submoduleChanges are objects
    const safeModuleChanges = moduleChanges || {}
    const safeSubmoduleChanges = submoduleChangesForValidation || submoduleChanges || {}
    
    const modules = participant.modules
    
    // Validate module endDate <= next module's startDate
    if (moduleIndex < modules.length - 1) {
      const nextModule = modules[moduleIndex + 1]
      const nextModuleKey = `${participant.id}-${moduleIndex + 1}`
      const nextModuleDates = getModuleDates(nextModule, participant.id, moduleIndex + 1, safeSubmoduleChanges)
      const nextModuleChangesData = safeModuleChanges[nextModuleKey] || {}
      const nextModuleStartDate = nextModuleChangesData.startDate !== undefined 
        ? nextModuleChangesData.startDate 
        : nextModuleDates.startDate
      
      // Allow equal dates: module endDate <= nextModuleStartDate
      // Only validate if both dates exist and are valid
      if (newModuleDates.endDate && nextModuleStartDate) {
        // Normalize both dates to YYYY-MM-DD format for comparison
        const normalizedEndDate = newModuleDates.endDate.match(/^\d{4}-\d{2}-\d{2}$/) 
          ? newModuleDates.endDate 
          : parseDateToStorage(newModuleDates.endDate)
        const normalizedNextStartDate = nextModuleStartDate.match(/^\d{4}-\d{2}-\d{2}$/) 
          ? nextModuleStartDate 
          : parseDateToStorage(nextModuleStartDate)
        
        // Only validate if both dates were successfully normalized
        if (normalizedEndDate && normalizedNextStartDate && normalizedEndDate.length === 10 && normalizedNextStartDate.length === 10) {
          // Compare as date strings (YYYY-MM-DD format) - string comparison works for ISO dates
          // Debug: Log the comparison to help diagnose issues
          const comparison = normalizedEndDate > normalizedNextStartDate
          if (comparison) {
            console.log('Module date validation failed:', {
              moduleIndex,
              endDate: normalizedEndDate,
              nextStartDate: normalizedNextStartDate,
              comparison: `${normalizedEndDate} > ${normalizedNextStartDate} = ${comparison}`
            })
            alert(`Module end date must be less than or equal to the next module's start date (${formatDateForDisplay(normalizedNextStartDate)})`)
            return // Show alert but don't prevent update
          }
        }
      }
    }
    
    // Validate module startDate >= previous module's endDate (allow equal dates)
    if (moduleIndex > 0) {
      const prevModule = modules[moduleIndex - 1]
      if (prevModule) {
        const prevModuleKey = `${participant.id}-${moduleIndex - 1}`
        const prevModuleDates = getModuleDates(prevModule, participant.id, moduleIndex - 1, safeSubmoduleChanges)
        const prevModuleChangesData = safeModuleChanges[prevModuleKey] || {}
        const prevModuleEndDate = prevModuleChangesData.endDate !== undefined 
          ? prevModuleChangesData.endDate 
          : prevModuleDates.endDate
        
        // Allow equal dates: module startDate >= prevModuleEndDate
        // Only validate if both dates exist and are valid
        if (newModuleDates.startDate && prevModuleEndDate) {
          // Normalize both dates to YYYY-MM-DD format for comparison
          const normalizedStartDate = newModuleDates.startDate.match(/^\d{4}-\d{2}-\d{2}$/) 
            ? newModuleDates.startDate 
            : parseDateToStorage(newModuleDates.startDate)
          const normalizedPrevEndDate = prevModuleEndDate.match(/^\d{4}-\d{2}-\d{2}$/) 
            ? prevModuleEndDate 
            : parseDateToStorage(prevModuleEndDate)
          
          // Only validate if both dates were successfully normalized
          if (normalizedStartDate && normalizedPrevEndDate && normalizedStartDate.length === 10 && normalizedPrevEndDate.length === 10) {
            // Compare as date strings (YYYY-MM-DD format) - string comparison works for ISO dates
            if (normalizedStartDate < normalizedPrevEndDate) {
              alert(`Module start date must be greater than or equal to the previous module's end date (${formatDateForDisplay(normalizedPrevEndDate)})`)
              return // Show alert but don't prevent update
            }
          }
        }
      }
    }
  }

  const handleUpdateSubmoduleField = (participantId, moduleIndex, submoduleIndex, field, value) => {
    const submoduleKey = `${participantId}-${moduleIndex}-${submoduleIndex}`
    const participant = participants.find(p => p.id === participantId)
    if (!participant || !participant.modules || !participant.modules[moduleIndex] || !participant.modules[moduleIndex].submodules) return
    
    const submodule = participant.modules[moduleIndex].submodules[submoduleIndex]
    const oldValue = submodule[field]
    
    if (oldValue === value) return
    
    // Update submoduleChanges state
    setSubmoduleChanges(prevChanges => {
      const newChanges = { ...prevChanges }
      
      if (!newChanges[submoduleKey]) {
        // Initialize with original values from program/database
        // Get existing change_count from database (submodule.change_count)
        const dbChangeCount = submodule.change_count || 0
        newChanges[submoduleKey] = {
          change_count: dbChangeCount, // Start with database count, not 0
          original_startDate: submodule.startDate || '',
          original_endDate: submodule.endDate || '',
          original_progress: submodule.progress || 0,
          startDate: submodule.startDate || '',
          endDate: submodule.endDate || '',
          progress: submodule.progress || 0
          // Status is derived from progress, not stored separately
        }
      }
      
      // Get previous value BEFORE updating (for change count calculation and revert)
      // If submodule already has changes, use the current value from changes, otherwise use original
      const previousValue = newChanges[submoduleKey]?.[field] !== undefined 
        ? newChanges[submoduleKey][field] 
        : oldValue
      // Get previous change count: from newChanges if exists, otherwise from database
      const previousChangeCount = newChanges[submoduleKey]?.change_count !== undefined
        ? newChanges[submoduleKey].change_count
        : (submodule.change_count || 0)
      
      // Store the new value temporarily for validation and updates
      const tempNewChanges = { ...newChanges }
      if (!tempNewChanges[submoduleKey]) {
        tempNewChanges[submoduleKey] = { ...newChanges[submoduleKey] }
      }
      tempNewChanges[submoduleKey][field] = value
      
      // Validate date order for submodules (shows alerts but always applies the date)
      if (field === 'startDate' || field === 'endDate') {
        // Run validation to show alerts if invalid, but don't prevent the update
        validateSubmoduleDateOrder(participant, moduleIndex, submoduleIndex, field, value, tempNewChanges)
        // Always continue with the update regardless of validation result
      }
      
      // Don't increment change_count during editing - only on save
      // Keep the change_count from database (or existing changes) but don't update it here
      // Change count will be updated only when Save button is clicked
      const currentChangeCount = newChanges[submoduleKey]?.change_count !== undefined
        ? newChanges[submoduleKey].change_count
        : (submodule.change_count || 0)
      
      tempNewChanges[submoduleKey].change_count = currentChangeCount
      
      // Recalculate module dates, progress, and change count immediately using tempNewChanges
      const updatedModule = participant.modules[moduleIndex]
      const updatedModuleDates = getModuleDates(updatedModule, participantId, moduleIndex, tempNewChanges)
      const updatedModuleProgress = getModuleProgress(updatedModule, participantId, moduleIndex, tempNewChanges)
      const updatedModuleChangeCount = getModuleChangeCount(updatedModule, participantId, moduleIndex, tempNewChanges)
      
      // Validate module date order before updating (using tempNewChanges for submodules)
      if (field === 'startDate' || field === 'endDate') {
        // Create a test set of module changes with the updated dates
        const testModuleChanges = { ...moduleChanges }
        const moduleKey = `${participantId}-${moduleIndex}`
        
        // Temporarily add the updated module dates to test validation
        const tempModuleChanges = {
          ...testModuleChanges,
          [moduleKey]: {
            ...testModuleChanges[moduleKey],
            startDate: updatedModuleDates.startDate,
            endDate: updatedModuleDates.endDate
          }
        }
        
        // Validate module date order (shows alerts but always applies the date)
        validateModuleDateOrder(participant, moduleIndex, updatedModuleDates, tempModuleChanges, tempNewChanges)
        // Always continue with the update regardless of validation result
      }
      
      // All validations passed, use tempNewChanges as the final newChanges
      const finalChanges = tempNewChanges
      
      // Update module changes
      setModuleChanges(prevModuleChanges => {
        const updatedModuleChanges = { ...prevModuleChanges }
        const moduleKey = `${participantId}-${moduleIndex}`
        
        if (!updatedModuleChanges[moduleKey]) {
          const originalModuleDates = getModuleDates(updatedModule, participantId, moduleIndex, {})
          // updatedModuleChangeCount already includes database counts + new changes from getModuleChangeCount
          updatedModuleChanges[moduleKey] = {
            change_count: updatedModuleChangeCount, // This already includes DB count + new changes
            original_startDate: originalModuleDates.startDate,
            original_endDate: originalModuleDates.endDate,
            startDate: updatedModuleDates.startDate,
            endDate: updatedModuleDates.endDate,
            progress: updatedModuleProgress
          }
        } else {
          updatedModuleChanges[moduleKey].startDate = updatedModuleDates.startDate
          updatedModuleChanges[moduleKey].endDate = updatedModuleDates.endDate
          updatedModuleChanges[moduleKey].change_count = updatedModuleChangeCount // This already includes DB count + new changes
          updatedModuleChanges[moduleKey].progress = updatedModuleProgress
        }
        
        return updatedModuleChanges
      })
      
      return finalChanges
    })
  }

  // Update participant dates and progress when module/submodule changes occur
  useEffect(() => {
    setParticipants(prev => {
      if (prev.length === 0) return prev
      
      return prev.map(participant => {
        const employeeDates = getEmployeeDates(participant, moduleChanges, submoduleChanges)
        const employeeProgress = getEmployeeProgress(participant, moduleChanges, submoduleChanges)
        
        // Only update if values actually changed to avoid unnecessary re-renders
        if (participant.start_date === employeeDates.startDate && 
            participant.end_date === employeeDates.endDate && 
            participant.progress === employeeProgress) {
          return participant
        }
        
        return {
          ...participant,
          start_date: employeeDates.startDate || participant.start_date,
          end_date: employeeDates.endDate || participant.end_date,
          progress: employeeProgress
        }
      })
    })
  }, [moduleChanges, submoduleChanges])

  // Removed participant and module edit handlers - only submodules can be edited

  // Prepare data for backend save
  const handleSaveAllChanges = async () => {
    if (!selectedProgram) return
    
    try {
      setLoading(true)
      const programId = selectedProgram.program_id || selectedProgram.id
      const token = getCookie(TOKEN)
      
      // Save changes for each participant individually
      const savePromises = participants.map(async (participant) => {
        const changedSubmodules = []
        const recalculatedModules = []
        
        // Collect changed submodules and recalculated modules for this participant
        if (participant.modules) {
          participant.modules.forEach((module, moduleIdx) => {
            const moduleKey = `${participant.id}-${moduleIdx}`
            const moduleChangesData = moduleChanges[moduleKey] || {}
            const moduleDates = getModuleDates(module, participant.id, moduleIdx, submoduleChanges)
            const moduleProgress = getModuleProgress(module, participant.id, moduleIdx, submoduleChanges)
            const moduleChangeCount = getModuleChangeCount(module, participant.id, moduleIdx, submoduleChanges)
            
            // Add module to recalculated modules
            recalculatedModules.push({
              id: moduleKey,
              startDate: moduleChangesData.startDate !== undefined ? moduleChangesData.startDate : moduleDates.startDate,
              endDate: moduleChangesData.endDate !== undefined ? moduleChangesData.endDate : moduleDates.endDate,
              progress: moduleProgress,
              changesCount: moduleChangeCount
            })
            
            // Collect changed submodules for this module
            if (module.submodules) {
              const safeSubmoduleChanges = submoduleChanges || {}
              module.submodules.forEach((submodule, subIdx) => {
                const submoduleKey = `${participant.id}-${moduleIdx}-${subIdx}`
                const submoduleChangesData = safeSubmoduleChanges[submoduleKey] || {}
                
                // Only include if there are actual changes
                if (submoduleChangesData.change_count > 0 || 
                    submoduleChangesData.startDate !== undefined || 
                    submoduleChangesData.endDate !== undefined ||
                    submoduleChangesData.progress !== undefined) {
                  // Derive status from progress (source of truth)
                  const progressValue = submoduleChangesData.progress !== undefined 
                    ? submoduleChangesData.progress 
                    : (submodule.progress || 0)
                  const derivedStatus = getStatusFromProgress(progressValue)
                  
                  // Send the updated values (use changed values if available, otherwise use current values)
                  changedSubmodules.push({
                    id: submoduleKey,
                    startDate: submoduleChangesData.startDate !== undefined 
                      ? submoduleChangesData.startDate 
                      : (submodule.startDate || null),
                    endDate: submoduleChangesData.endDate !== undefined
                      ? submoduleChangesData.endDate
                      : (submodule.endDate || null),
                    progress: submoduleChangesData.progress !== undefined
                      ? submoduleChangesData.progress
                      : (submodule.progress || 0),
                    status: derivedStatus
                  })
                }
              })
            }
          })
        }
        
        // Calculate employee-level values
        const employeeDates = getEmployeeDates(participant, moduleChanges, submoduleChanges)
        const employeeProgress = getEmployeeProgress(participant, moduleChanges, submoduleChanges)
        
        const recalculatedEmployee = {
          id: participant.id,
          startDate: employeeDates.startDate,
          endDate: employeeDates.endDate,
          progress: employeeProgress
        }
        
        // Only save if there are changes
        if (changedSubmodules.length > 0 || recalculatedModules.length > 0) {
          const payload = {
            changedSubmodules,
            recalculatedModules,
            recalculatedEmployee,
            updatedAt: new Date().toISOString()
          }
          
          const response = await fetch(`${getApiBaseUrl()}/api/programs/${programId}/participants/${participant.employee_id}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(payload)
          })
          
          if (!response.ok) {
            const errorData = await response.json()
            throw new Error(errorData.error || 'Failed to save changes')
          }
          
          return await response.json()
        }
        
        return null
      })
      
      await Promise.all(savePromises)
      
      // Invalidate cache for this program's participants
      invalidateParticipantsCache(programId)
      
      // Clear local changes after successful save
      setSubmoduleChanges({})
      setModuleChanges({})
      setDateChangeHistory({})
      
      // Refresh participants data
      const response = await fetch(`${getApiBaseUrl()}/api/programs/${programId}/participants`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })
      
      if (response.ok) {
        const data = await response.json()
        const participantsList = data.participants || []
        
        console.log('Refreshed participants data:', participantsList)
        
        // Filter participants to only include active employees
        const activeParticipantsList = participantsList.filter(participant => {
          const employee = employees.find(emp => 
            (emp.id || emp.employee_id) === participant.employee_id
          )
          // Only include if employee is active (default to Active if status is missing)
          return (employee?.employee_status || 'Active') === 'Active'
        })
        
        // Transform API response to match frontend structure
        const mappedParticipants = activeParticipantsList.map(participant => {
          const participantKey = participant.id || `${programId}-${participant.employee_id}`
          
          // ALWAYS use module_data from database if available (prioritize this)
          let modules = []
          if (participant.module_data && participant.module_data.length > 0) {
            // Use module_data from database (this contains employee-specific dates)
            modules = participant.module_data.map(module => ({
              ...module,
              name: module.module_name,
              startDate: module.start_date, // Map from database format
              endDate: module.end_date, // Map from database format
              change_count: module.change_count || 0, // Preserve change_count from database
              submodules: (module.submodules || []).map(sub => ({
                ...sub,
                name: sub.submodule_name,
                startDate: sub.start_date, // Map from database format
                endDate: sub.end_date, // Map from database format
                progress: sub.progress || 0,
                change_count: sub.change_count || 0, // Preserve change_count from database
                url: sub.url || sub.URL || null // Include URL from database
              }))
            }))
            console.log(`Participant ${participantKey} - Using module_data from database, modules:`, modules)
          } else if (selectedProgram.modules && selectedProgram.modules.length > 0) {
            // Fall back to program modules only if module_data is empty
            modules = selectedProgram.modules.map(module => ({
              ...module,
              name: module.name,
              startDate: module.startDate,
              endDate: module.endDate,
              change_count: 0,
                submodules: (module.submodules || []).map(sub => ({
                  ...sub,
                  name: sub.name,
                  startDate: sub.startDate,
                  endDate: sub.endDate,
                  progress: sub.progress || 0,
                  change_count: 0,
                  url: sub.url || sub.URL || null // Include URL from program data
                }))
            }))
            console.log(`Participant ${participantKey} - Falling back to program modules`)
          }
          
          // Use dates from module_data if available, otherwise from participant record
          let employeeStartDate = participant.start_date || ''
          let employeeEndDate = participant.end_date || ''
          
          // If module_data exists, calculate dates from modules
          if (modules && modules.length > 0) {
            const moduleStartDates = modules.map(m => m.startDate).filter(d => d)
            const moduleEndDates = modules.map(m => m.endDate).filter(d => d)
            if (moduleStartDates.length > 0) {
              employeeStartDate = moduleStartDates.reduce((min, d) => d < min ? d : min, moduleStartDates[0])
            }
            if (moduleEndDates.length > 0) {
              employeeEndDate = moduleEndDates.reduce((max, d) => d > max ? d : max, moduleEndDates[0])
            }
          }
          
          return {
            id: participantKey,
            employee_id: participant.employee_id,
            employee_name: participant.employee_name,
            employee_title: participant.employee_title,
            start_date: employeeStartDate,
            end_date: employeeEndDate,
            progress: participant.progress || 0,
            status: participant.status || 'Not Started',
            change_count: participant.total_change_count || 0,
            has_modules: modules && modules.length > 0,
            modules: modules
          }
        })
        
        console.log('Mapped participants after refresh:', mappedParticipants)
        setParticipants(mappedParticipants)
      }
      
      alert('Changes saved successfully!')
    } catch (error) {
      console.error('Error saving changes:', error)
      alert(`Failed to save changes: ${error.message}`)
    } finally {
      setLoading(false)
    }
  }

  const handleRemoveParticipant = (participantId) => {
    if (window.confirm('Are you sure you want to remove this participant from the program?')) {
      // TODO: API call to remove participant
      console.log('Removing participant:', participantId)
      setParticipants(prev => prev.filter(p => p.id !== participantId))
    }
  }

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Completed':
        return 'bg-green-700 text-white'
      case 'In Progress':
        return 'bg-green-100 text-green-800'
      case 'Not Started':
        return 'bg-slate-100 text-slate-600'
      default:
        return 'bg-slate-100 text-slate-600'
    }
  }

  const getChangeBadgeClass = (count) => {
    if (count >= 7) return 'bg-red-500 text-white border-red-500'
    if (count >= 4) return 'bg-orange-500 text-white border-orange-500'
    return 'bg-slate-200 text-slate-700 border-slate-300'
  }

  // Check if current user is a program owner
  const isProgramOwner = () => {
    if (!selectedProgram || !selectedProgram.owners) return false
    const currentUserEmployeeId = getCurrentUserEmployeeId()
    if (!currentUserEmployeeId) return false
    
    // Check if owners array contains the current user's employee ID
    const ownerIds = selectedProgram.owners.map(owner => {
      // Handle both object format {id, name} and direct ID format
      return typeof owner === 'object' ? (owner.id || owner.employee_id) : owner
    })
    
    return ownerIds.includes(currentUserEmployeeId)
  }

  // Calculate permission checks once (outside filter for efficiency)
  const currentUserEmployeeId = getCurrentUserEmployeeId()
  const hasViewAllPermission = hasPermission('view-all-participants')
  const isOwner = isProgramOwner()

  // Filter participants based on permissions
  const filteredParticipants = participants.filter(p => {
    // If user has 'view-all-participants' permission, show all participants
    if (hasViewAllPermission) {
      // Apply status filter
      if (statusFilter === 'all') return true
      if (statusFilter === 'completed') return p.status === 'Completed'
      if (statusFilter === 'in-progress') return p.status === 'In Progress'
      if (statusFilter === 'not-started') return p.status === 'Not Started'
      return true
    }
    
    // If user is a program owner, show all participants in this program
    if (isOwner) {
      // Apply status filter
      if (statusFilter === 'all') return true
      if (statusFilter === 'completed') return p.status === 'Completed'
      if (statusFilter === 'in-progress') return p.status === 'In Progress'
      if (statusFilter === 'not-started') return p.status === 'Not Started'
      return true
    }
    
    // Otherwise, show only the current user's own participation
    if (currentUserEmployeeId && p.employee_id === currentUserEmployeeId) {
      // Apply status filter
      if (statusFilter === 'all') return true
      if (statusFilter === 'completed') return p.status === 'Completed'
      if (statusFilter === 'in-progress') return p.status === 'In Progress'
      if (statusFilter === 'not-started') return p.status === 'Not Started'
      return true
    }
    
    // Hide other participants
    return false
  })

  // Calculate stats based on filtered participants (for display purposes)
  // But use all participants for owners/users with view-all-participants permission
  const statsParticipants = hasViewAllPermission || isOwner 
    ? participants 
    : filteredParticipants

  const stats = {
    total: statsParticipants.length,
    completed: statsParticipants.filter(p => p.status === 'Completed').length,
    inProgress: statsParticipants.filter(p => p.status === 'In Progress').length,
    notStarted: statsParticipants.filter(p => p.status === 'Not Started').length,
    averageProgress: statsParticipants.length > 0 
      ? Math.round(statsParticipants.reduce((sum, p) => sum + p.progress, 0) / statsParticipants.length)
      : 0
  }

  // Helper function to get username from employee ID
  const getUsername = (employeeId) => {
    if (!employeeId) return 'Unknown User'
    const employee = employees.find(emp => emp.id === employeeId)
    if (employee) {
      return `${employee.first_name || ''} ${employee.last_name || ''}`.trim() || employee.email || 'Unknown User'
    }
    return 'Unknown User'
  }

  // Format timestamp for display
  const formatTimestamp = (timestamp) => {
    if (!timestamp) return ''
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

  // Handle adding a comment
  const handleAddComment = async () => {
    if (!newComment.trim() || !selectedParticipantForComment || !selectedProgram) return
    
    setIsAddingComment(true)
    try {
      const token = getCookie(TOKEN)
      const programId = selectedProgram.program_id || selectedProgram.id
      const response = await fetch(`${getApiBaseUrl()}/api/programs/${programId}/participants/${selectedParticipantForComment.employee_id}/comments`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          comment_text: newComment.trim()
        })
      })
      
      if (response.ok) {
        const comment = await response.json()
        
        // Update participants state
        setParticipants(prev => prev.map(p => 
          p.employee_id === selectedParticipantForComment.employee_id
            ? { ...p, comments: [...(p.comments || []), comment] }
            : p
        ))
        
        // Update selected participant
        setSelectedParticipantForComment(prev => ({
          ...prev,
          comments: [...(prev.comments || []), comment]
        }))
        
        setNewComment('')
      } else {
        const errorData = await response.json()
        alert(errorData.error || 'Failed to add comment')
      }
    } catch (error) {
      console.error('Error adding comment:', error)
      alert('Failed to add comment')
    } finally {
      setIsAddingComment(false)
    }
  }

  // Handle editing a comment
  const handleEditComment = async (commentId, newText) => {
    if (!newText.trim() || !selectedParticipantForComment || !selectedProgram) return
    
    try {
      const token = getCookie(TOKEN)
      const programId = selectedProgram.program_id || selectedProgram.id
      const response = await fetch(`${getApiBaseUrl()}/api/programs/${programId}/participants/${selectedParticipantForComment.employee_id}/comments/${commentId}`, {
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
        
        // Update participants state
        setParticipants(prev => prev.map(p => 
          p.employee_id === selectedParticipantForComment.employee_id
            ? { 
                ...p, 
                comments: (p.comments || []).map(c => c.id === commentId ? updatedComment : c)
              }
            : p
        ))
        
        // Update selected participant
        setSelectedParticipantForComment(prev => ({
          ...prev,
          comments: (prev.comments || []).map(c => c.id === commentId ? updatedComment : c)
        }))
        
        setEditingCommentId(null)
        setEditingCommentText('')
      } else {
        const errorData = await response.json()
        alert(errorData.error || 'Failed to update comment')
      }
    } catch (error) {
      console.error('Error updating comment:', error)
      alert('Failed to update comment')
    }
  }

  // Handle deleting a comment
  const handleDeleteComment = async (commentId) => {
    if (!selectedParticipantForComment || !selectedProgram) return
    
    // Check if user is the comment owner or has learning-comment-delete permission
    const comment = (selectedParticipantForComment.comments || []).find(c => c.id === commentId)
    const currentUserEmployeeId = getCurrentUserEmployeeId()
    const isOwner = comment && comment.author_id === currentUserEmployeeId
    const hasDeletePermission = hasPermission('learning-comment-delete')
    
    if (!isOwner && !hasDeletePermission) {
      alert('You can only delete your own comments or need learning-comment-delete permission')
      return
    }
    
    if (deletingComment === commentId) return
    
    if (window.confirm('Are you sure you want to delete this comment?')) {
      setDeletingComment(commentId)
      try {
        const token = getCookie(TOKEN)
        const programId = selectedProgram.program_id || selectedProgram.id
        const response = await fetch(`${getApiBaseUrl()}/api/programs/${programId}/participants/${selectedParticipantForComment.employee_id}/comments/${commentId}`, {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        })
        
        if (response.ok) {
          // Update participants state
          setParticipants(prev => prev.map(p => 
            p.employee_id === selectedParticipantForComment.employee_id
              ? { 
                  ...p, 
                  comments: (p.comments || []).filter(c => c.id !== commentId)
                }
              : p
          ))
          
          // Update selected participant
          setSelectedParticipantForComment(prev => ({
            ...prev,
            comments: (prev.comments || []).filter(c => c.id !== commentId)
          }))
        } else {
          const errorData = await response.json()
          alert(errorData.error || 'Failed to delete comment')
        }
      } catch (error) {
        console.error('Error deleting comment:', error)
        alert('Failed to delete comment')
      } finally {
        setDeletingComment(null)
      }
    }
  }

  // Handle starting base date edit mode
  const handleStartBaseDateEdit = (participantId) => {
    const participant = participants.find(p => p.id === participantId)
    if (!participant || !participant.modules) return

    // Initialize base date changes with current submodule base dates
    const initialChanges = {}
    const participantBaseDate = participant.base_date || {}
    participant.modules.forEach((module, moduleIdx) => {
      if (module.submodules) {
        initialChanges[moduleIdx] = {}
        module.submodules.forEach((submodule, subIdx) => {
          const baseDates = getSubmoduleBaseDate(submodule, participantId, moduleIdx, subIdx, {}, participantBaseDate, module)
          initialChanges[moduleIdx][subIdx] = {
            startDate: baseDates.startDate || '',
            endDate: baseDates.endDate || ''
          }
        })
      }
    })

    setBaseDateChanges(prev => ({
      ...prev,
      [participantId]: initialChanges
    }))
    setEditingBaseDate(participantId)
  }

  // Handle canceling base date edit
  const handleCancelBaseDateEdit = (participantId) => {
    setEditingBaseDate(null)
    setBaseDateChanges(prev => {
      const newChanges = { ...prev }
      delete newChanges[participantId]
      return newChanges
    })
  }

  // Handle updating a submodule's base date
  const handleUpdateSubmoduleBaseDate = (participantId, moduleIdx, subIdx, field, value) => {
    setBaseDateChanges(prev => {
      const participantChanges = prev[participantId] || {}
      const moduleChanges = participantChanges[moduleIdx] || {}
      const submoduleChanges = moduleChanges[subIdx] || {}
      
      return {
        ...prev,
        [participantId]: {
          ...participantChanges,
          [moduleIdx]: {
            ...moduleChanges,
            [subIdx]: {
              ...submoduleChanges,
              [field]: value
            }
          }
        }
      }
    })
  }

  // Handle saving base dates
  const handleSaveBaseDates = async (participantId) => {
    if (!selectedProgram) return

    const participant = participants.find(p => p.id === participantId)
    if (!participant || !participant.modules) return

    const participantBaseDates = baseDateChanges[participantId]
    if (!participantBaseDates) return

    try {
      setSavingBaseDates(participantId)
      const programId = selectedProgram.program_id || selectedProgram.id
      const token = getCookie(TOKEN)

      // Prepare base dates data for all submodules
      // Convert indices to IDs for backend (backend expects: {moduleId: {submoduleId: {...}}})
      const baseDatesData = {}
      Object.keys(participantBaseDates).forEach(moduleIdxStr => {
        const moduleIdx = parseInt(moduleIdxStr)
        const module = participant.modules[moduleIdx]
        if (!module || !module.module_id) return
        
        const moduleBaseDates = participantBaseDates[moduleIdx]
        if (moduleBaseDates && typeof moduleBaseDates === 'object') {
          const moduleId = module.module_id
          baseDatesData[moduleIdxStr] = {} // Still use index as key for backend compatibility during transition
          
          Object.keys(moduleBaseDates).forEach(subIdxStr => {
            const subIdx = parseInt(subIdxStr)
            const submodule = module.submodules && module.submodules[subIdx]
            if (!submodule || !submodule.submodule_id) return
            
            const submoduleBaseDates = moduleBaseDates[subIdx]
            if (submoduleBaseDates) {
              // Backend will convert indices to IDs, but we send with indices for now
              // The backend code handles the conversion
              baseDatesData[moduleIdxStr][subIdxStr] = {
                startDate: submoduleBaseDates.startDate || null,
                endDate: submoduleBaseDates.endDate || null
              }
            }
          })
        }
      })

      const payload = {
        baseDates: baseDatesData,
        updatedAt: new Date().toISOString()
      }

      const response = await fetch(`${getApiBaseUrl()}/api/programs/${programId}/participants/${participant.employee_id}/base-dates`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to save base dates')
      }

      // Invalidate cache for this program's participants
      invalidateParticipantsCache(programId)

      // Refresh participant data
      const refreshResponse = await fetch(`${getApiBaseUrl()}/api/programs/${programId}/participants`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })

      if (refreshResponse.ok) {
        const data = await refreshResponse.json()
        const participantsList = data.participants || []
        
        // Filter participants to only include active employees
        const activeParticipantsList = participantsList.filter(p => {
          const employee = employees.find(emp => 
            (emp.id || emp.employee_id) === p.employee_id
          )
          // Only include if employee is active (default to Active if status is missing)
          return (employee?.employee_status || 'Active') === 'Active'
        })
        
        const mappedParticipants = activeParticipantsList.map(p => {
          const participantKey = p.id || `${programId}-${p.employee_id}`
          
          let modules = []
          if (p.module_data && p.module_data.length > 0) {
            modules = p.module_data.map(m => ({
              ...m,
              name: m.module_name,
              startDate: m.start_date,
              endDate: m.end_date,
              change_count: m.change_count || 0,
              base_dates: m.base_dates || null, // Include base dates from database
              submodules: (m.submodules || []).map(s => ({
                ...s,
                name: s.submodule_name,
                startDate: s.start_date,
                endDate: s.end_date,
                progress: s.progress || 0,
                change_count: s.change_count || 0,
                base_dates: s.base_dates || null, // Include base dates from database
                url: s.url || s.URL || null // Include URL from database
              }))
            }))
          }
          
          let employeeStartDate = p.start_date || ''
          let employeeEndDate = p.end_date || ''
          if (modules && modules.length > 0) {
            const moduleStartDates = modules.map(m => m.startDate).filter(d => d)
            const moduleEndDates = modules.map(m => m.endDate).filter(d => d)
            if (moduleStartDates.length > 0) {
              employeeStartDate = moduleStartDates.reduce((min, d) => d < min ? d : min, moduleStartDates[0])
            }
            if (moduleEndDates.length > 0) {
              employeeEndDate = moduleEndDates.reduce((max, d) => d > max ? d : max, moduleEndDates[0])
            }
          }
          
          return {
            id: participantKey,
            employee_id: p.employee_id,
            employee_name: p.employee_name,
            employee_title: p.employee_title,
            start_date: employeeStartDate,
            end_date: employeeEndDate,
            progress: p.progress || 0,
            status: p.status || 'Not Started',
            change_count: p.total_change_count || 0,
            has_modules: modules && modules.length > 0,
            modules: modules,
            base_date: p.base_date || {}
          }
        })
        
        setParticipants(mappedParticipants)
      }

      // Clear editing state
      setEditingBaseDate(null)
      setBaseDateChanges(prev => {
        const newChanges = { ...prev }
        delete newChanges[participantId]
        return newChanges
      })

      alert('Base dates saved successfully!')
    } catch (error) {
      console.error('Error saving base dates:', error)
      alert(`Failed to save base dates: ${error.message}`)
    } finally {
      setSavingBaseDates(null)
    }
  }

  return (
    <>
      <style>{animationStyles}</style>
      <div className="animate-fade-in">
        {/* Program Selector and Controls */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-2 mb-2">
          <div className="grid grid-cols-[2fr_auto_auto_auto] gap-3 items-center">
            <div className="flex items-center gap-2">
              <div className="flex-1 relative">
                <SearchableSelect
                  label=""
                  options={programs.map(program => ({
                    value: program.program_id || program.id,
                    label: program.program_name
                  }))}
                  value={selectedProgram?.program_id || selectedProgram?.id}
                  onChange={(programId) => {
                    const program = programs.find(p => (p.program_id || p.id) === programId)
                    setSelectedProgram(program)
                    setEditingSubmodule(null) // Clear editing when switching programs
                  }}
                  placeholder="Search and select a program..."
                  searchPlaceholder="Search programs..."
                />
              </div>
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-slate-90 font-medium hover:bg-slate-50 transition-colors focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-transparent"
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="in-progress">In Progress</option>
              <option value="not-started">Not Started</option>
            </select>
            {/* Add Any btns... */}
          </div>
        </div>

        {/* Program Summary Stats */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 mb-2">
          <div className="grid grid-cols-5 gap-3">
            <div className="text-center border border-slate-200 rounded-xl px-3 py-2 bg-slate-50">
              <div className="text-xs font-bold text-slate-900">{stats.total}</div>
              <div className="text-xs text-slate-600 uppercase mt-1">Total Participants</div>
            </div>
            <div className="text-center border border-slate-200 rounded-xl px-3 py-2 bg-slate-50">
              <div className="text-xs font-bold text-green-700">{stats.completed}</div>
              <div className="text-xs text-slate-600 uppercase mt-1">Completed</div>
            </div>
            <div className="text-center border border-slate-200 rounded-xl px-3 py-2 bg-slate-50">
              <div className="text-xs font-bold text-green-700">{stats.inProgress}</div>
              <div className="text-xs text-slate-600 uppercase mt-1">In Progress</div>
            </div>
            <div className="text-center border border-slate-200 rounded-xl px-3 py-2 bg-slate-50">
              <div className="text-xs font-bold text-slate-600">{stats.notStarted}</div>
              <div className="text-xs text-slate-600 uppercase mt-1">Not Started</div>
            </div>
            <div className="text-center border border-slate-200 rounded-xl px-3 py-2 bg-slate-50">
              <div className="text-xs font-bold text-slate-900">{stats.averageProgress}%</div>
              <div className="text-xs text-slate-600 uppercase mt-1">Avg Progress</div>
            </div>
          </div>
        </div>

        {/* Participants Table */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-0 mb-6">
          {loading ? (
            <div className="flex justify-center items-center h-64">
              <LoadingSpinner message="Loading participants..." size="medium" />
            </div>
          ) : (
            <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse" style={{ minWidth: '1000px' }}>
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider" style={{ width: '20%' }}>Participant</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider" style={{ width: '18%' }}>Base Date</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider" style={{ width: '12%' }}>Start Date</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider" style={{ width: '12%' }}>End Date</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider" style={{ width: '12%' }}>Progress</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider" style={{ width: '8%' }}>Status</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider" style={{ width: '6%' }}>Changes</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider" style={{ width: '10%' }}>Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {filteredParticipants.length > 0 ? (
                  filteredParticipants.map(participant => (
                    <React.Fragment key={participant.id}>
                      {/* Main Participant Row */}
                      {(() => {
                        // Calculate employee dates, progress, and status from modules
                        const employeeDates = getEmployeeDates(participant, moduleChanges, submoduleChanges)
                        const employeeProgress = getEmployeeProgress(participant, moduleChanges, submoduleChanges)
                        const employeeStatus = getEmployeeStatus(participant, moduleChanges, submoduleChanges)
                        // Count total submodules with date changes across all modules
                        let totalChangeCount = 0
                        if (participant.modules) {
                          participant.modules.forEach((module, moduleIdx) => {
                            totalChangeCount += getModuleChangeCount(module, participant.id, moduleIdx, submoduleChanges)
                          })
                        }
                        
                        return (
                          <tr 
                            className={`transition-colors ${participant.has_modules ? 'cursor-pointer' : ''} ${
                              totalChangeCount > 3 
                                ? 'bg-red-50 hover:bg-red-100' 
                                : 'hover:bg-slate-50'
                            }`}
                            onClick={() => participant.has_modules && toggleModules(participant.id)}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                {participant.has_modules && (
                                  <svg 
                                    className={`w-5 h-5 text-slate-400 transition-transform flex-shrink-0 ${expandedParticipants.has(participant.id) ? 'rotate-90' : ''}`}
                                    fill="currentColor" 
                                    viewBox="0 0 24 24"
                                  >
                                    <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/>
                                  </svg>
                                )}
                                <svg className="w-5 h-5 text-slate-400" fill="currentColor" viewBox="0 0 24 24">
                                  <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
                                </svg>
                                <div>
                                  <div className="text-sm font-medium text-slate-900">{participant.employee_name}</div>
                                  <div className="text-xs text-slate-500">{participant.employee_title}</div>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-900">
                              {(() => {
                                // Always show calculated overall base date (never editable)
                                const overallBaseDates = getParticipantOverallBaseDates(participant, submoduleChanges, baseDateChanges)
                                const displayStart = overallBaseDates.startDate ? formatDateForDisplay(overallBaseDates.startDate) : '-'
                                const displayEnd = overallBaseDates.endDate ? formatDateForDisplay(overallBaseDates.endDate) : '-'
                                
                                if (displayStart !== '-' && displayEnd !== '-') {
                                  return `${displayStart} to ${displayEnd}`
                                } else if (displayStart !== '-') {
                                  return displayStart
                                } else if (displayEnd !== '-') {
                                  return displayEnd
                                } else {
                                  return '-'
                                }
                              })()}
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-900">
                              {employeeDates.startDate ? formatDateForDisplay(employeeDates.startDate) : '-'}
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-900">
                              {employeeDates.endDate ? formatDateForDisplay(employeeDates.endDate) : '-'}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-col items-center gap-1">
                                <div className="text-xs text-slate-700 font-medium">
                                  {employeeProgress}%
                                </div>
                                <div className="w-36 h-2 border border-slate-300 rounded relative bg-slate-100 transition-all duration-300">
                                  <div 
                                    className="h-full bg-green-800 rounded transition-all duration-300"
                                    style={{ width: `${employeeProgress}%` }}
                                  >
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <span className={`whitespace-nowrap px-2 py-1 text-xs font-semibold rounded-full ${getStatusBadgeClass(employeeStatus)}`}>
                                {employeeStatus}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <span className={`px-2 py-0.5 text-xs font-semibold rounded border ${getChangeBadgeClass(totalChangeCount)}`}>
                                  {totalChangeCount || 0}
                                </span>
                                {totalChangeCount > 0 && (
                                  <svg 
                                    className="w-6 h-6 text-slate-400 hover:text-slate-600 cursor-pointer" 
                                    fill="currentColor" 
                                    viewBox="0 0 24 24" 
                                    title="View History"
                                    onClick={async (e) => {
                                      e.stopPropagation()
                                      setSelectedParticipantForHistory(participant)
                                      setShowHistoryModal(true)
                                      
                                      // Fetch history from API
                                      setLoadingHistory(true)
                                      setFetchedHistory([]) // Clear previous history
                                      try {
                                        const programId = selectedProgram?.program_id || selectedProgram?.id
                                        const token = getCookie(TOKEN)
                                        const response = await fetch(`${getApiBaseUrl()}/api/programs/${programId}/participants/${participant.employee_id}/history`, {
                                          headers: {
                                            'Authorization': `Bearer ${token}`
                                          }
                                        })
                                        
                                        if (response.ok) {
                                          const data = await response.json()
                                          setFetchedHistory(data.history || [])
                                        } else {
                                          console.error('Failed to fetch history')
                                          setFetchedHistory([])
                                        }
                                      } catch (error) {
                                        console.error('Error fetching history:', error)
                                        setFetchedHistory([])
                                      } finally {
                                        setLoadingHistory(false)
                                      }
                                    }}
                                  >
                                    <path d="M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"/>
                                  </svg>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center gap-2">
                                {editingBaseDate === participant.id ? (
                                  <>
                                    <button
                                      onClick={() => handleSaveBaseDates(participant.id)}
                                      disabled={savingBaseDates === participant.id}
                                      className="px-2 py-1 text-xs border border-green-300 text-green-700 rounded hover:bg-green-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                                      title="Update base dates"
                                    >
                                      {savingBaseDates === participant.id ? (
                                        <>
                                          <svg className="animate-spin h-3 w-3" fill="none" viewBox="0 0 24 24">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                          </svg>
                                          <span>Updating...</span>
                                        </>
                                      ) : (
                                        'Update'
                                      )}
                                    </button>
                                    <button
                                      onClick={() => handleCancelBaseDateEdit(participant.id)}
                                      className="px-2 py-1 text-xs border border-red-300 text-red-600 rounded hover:bg-red-50 transition-colors"
                                      title="Cancel editing"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    {participant.has_modules && isOwner && (
                                      <button
                                        onClick={() => handleStartBaseDateEdit(participant.id)}
                                        className="px-2 py-1 text-xs border border-green-300 text-green-700 rounded hover:bg-green-50 transition-colors"
                                        title="Edit base dates"
                                      >
                                        Edit
                                      </button>
                                    )}
                                    <svg 
                                      className="w-6 h-6 text-slate-400 hover:text-green-700 cursor-pointer" 
                                      fill="none" 
                                      stroke="currentColor" 
                                      viewBox="0 0 24 24"
                                      title="Comments"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        setSelectedParticipantForComment(participant)
                                        setShowCommentModal(true)
                                      }}
                                    >
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/>
                                    </svg>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })()}

                      {/* Module Rows */}
                      {participant.has_modules && expandedParticipants.has(participant.id) && participant.modules?.map((module, moduleIdx) => {
                        const moduleKey = `${participant.id}-${moduleIdx}`
                        const isModuleExpanded = expandedModules.has(moduleKey)
                        const moduleSubmodules = module.submodules || []
                        const moduleDates = getModuleDates(module, participant.id, moduleIdx, submoduleChanges)
                        const moduleProgress = getModuleProgress(module, participant.id, moduleIdx, submoduleChanges)
                        const moduleChangeCount = getModuleChangeCount(module, participant.id, moduleIdx, submoduleChanges)
                        const moduleStatus = getModuleStatus(module, participant.id, moduleIdx, submoduleChanges)
                        
                        return (
                          <React.Fragment key={`${participant.id}-module-${moduleIdx}`}>
                            {/* Module Row */}
                            <tr 
                              className={`bg-slate-50 hover:bg-slate-100 transition-colors ${moduleSubmodules.length > 0 ? 'cursor-pointer' : ''}`}
                              onClick={() => moduleSubmodules.length > 0 && toggleModuleSubmodules(participant.id, moduleIdx)}
                            >
                              <td className="px-4 py-2 pl-12">
                                <div className="flex items-center gap-2 text-xs text-slate-700">
                                  {moduleSubmodules.length > 0 && (
                                    <svg 
                                      className={`w-5 h-5 text-slate-400 transition-transform flex-shrink-0 ${isModuleExpanded ? 'rotate-90' : ''}`}
                                      fill="currentColor" 
                                      viewBox="0 0 24 24"
                                    >
                                      <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/>
                                    </svg>
                                  )}
                                  <span className="font-medium">{module.name}</span>
                                </div>
                              </td>
                              <td className="px-4 py-2 text-xs text-slate-700">
                                {(() => {
                                  // Always show calculated module base date (never editable)
                                  const participantBaseDate = participant.base_date || {}
                                  const baseDates = getModuleBaseDates(module, participant.id, moduleIdx, submoduleChanges, baseDateChanges, participantBaseDate)
                                  const displayStart = baseDates.startDate ? formatDateForDisplay(baseDates.startDate) : '-'
                                  const displayEnd = baseDates.endDate ? formatDateForDisplay(baseDates.endDate) : '-'
                                  
                                  if (displayStart !== '-' && displayEnd !== '-') {
                                    return `${displayStart} to ${displayEnd}`
                                  } else if (displayStart !== '-') {
                                    return displayStart
                                  } else if (displayEnd !== '-') {
                                    return displayEnd
                                  } else {
                                    return '-'
                                  }
                                })()}
                              </td>
                              <td className="px-4 py-2">
                                <span className="text-xs text-slate-600">
                                  {moduleDates.startDate ? formatDateForDisplay(moduleDates.startDate) : '-'}
                                </span>
                              </td>
                              <td className="px-4 py-2">
                                <span className="text-xs text-slate-600">
                                  {moduleDates.endDate ? formatDateForDisplay(moduleDates.endDate) : '-'}
                                </span>
                              </td>
                              <td className="px-4 py-2">
                                <div className="flex flex-col items-center gap-1">
                                  <div className="text-xs text-slate-700 font-medium">
                                    {moduleProgress}%
                                  </div>
                                  <div className="w-36 h-2 border border-slate-300 rounded relative bg-slate-100 transition-all duration-300">
                                    <div 
                                      className="h-full bg-green-700 rounded transition-all duration-300"
                                      style={{ width: `${moduleProgress}%` }}
                                    >
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-2">
                                <span className={`whitespace-nowrap px-2 py-0.5 text-xs font-semibold rounded-full ${getStatusBadgeClass(moduleStatus)}`}>
                                  {moduleStatus}
                                </span>
                              </td>
                              <td className="px-4 py-2">
                                <div className="flex items-center gap-2">
                                  <span className={`px-2 py-0.5 text-xs font-semibold rounded border ${getChangeBadgeClass(moduleChangeCount)}`}>
                                    {moduleChangeCount || 0}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-2">
                                <div className="flex items-center gap-3">
                                  <svg 
                                    className="w-6 h-6 text-slate-400 hover:text-slate-600 cursor-pointer" 
                                    fill="currentColor" 
                                    viewBox="0 0 24 24" 
                                    title="View Details"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      // TODO: Implement view details functionality
                                    }}
                                  >
                                    <path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/>
                                  </svg>
                                </div>
                              </td>
                            </tr>
                            
                            {/* Submodule Rows */}
                            {isModuleExpanded && moduleSubmodules.map((submodule, subIdx) => {
                              const submoduleKey = `${participant.id}-${moduleIdx}-${subIdx}`
                              const isSubmoduleEditing = editingSubmodule === submoduleKey
                              const safeSubmoduleChanges = submoduleChanges || {}
                              const submoduleChangesData = safeSubmoduleChanges[submoduleKey] || {}
                              // Use changed dates if they exist, otherwise use original dates from database
                              const displayStartDate = submoduleChangesData.startDate !== undefined 
                                ? submoduleChangesData.startDate 
                                : (submodule.startDate || '')
                              const displayEndDate = submoduleChangesData.endDate !== undefined
                                ? submoduleChangesData.endDate
                                : (submodule.endDate || '')
                              const displayProgress = submoduleChangesData.progress !== undefined ? submoduleChangesData.progress : (submodule.progress || 0)
                              // Status is derived from progress (source of truth)
                              const displayStatus = getStatusFromProgress(displayProgress)
                              // Get change_count from changes state, or from database if available
                              const changeCount = submoduleChangesData.change_count !== undefined
                                ? submoduleChangesData.change_count
                                : (submodule.change_count || 0)
                              
                              // Get URL from submodule (check multiple possible field names and nested structures)
                              // Also try to get from program modules if not in participation data
                              let submoduleUrl = submodule.url || submodule.URL || submodule.submodule_url || null
                              
                              // Fallback to program module data if URL not found in participation data
                              if (!submoduleUrl && selectedProgram && selectedProgram.modules) {
                                const programModule = selectedProgram.modules[moduleIdx]
                                if (programModule && programModule.submodules && programModule.submodules[subIdx]) {
                                  const programSubmodule = programModule.submodules[subIdx]
                                  submoduleUrl = programSubmodule.url || programSubmodule.URL || null
                                }
                              }
                              
                              return (
                                <tr 
                                  key={`${participant.id}-module-${moduleIdx}-sub-${subIdx}`} 
                                  className={`bg-slate-50/50 ${isSubmoduleEditing ? 'bg-yellow-50' : ''}`}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <td className="px-4 py-2 pl-20">
                                    <div className="flex items-center gap-2 text-xs">
                                      {submoduleUrl && typeof submoduleUrl === 'string' && submoduleUrl.trim() ? (
                                        <a
                                          href={submoduleUrl.startsWith('http://') || submoduleUrl.startsWith('https://') ? submoduleUrl : `https://${submoduleUrl}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="font-medium text-green-700 hover:text-green-800 underline decoration-green-700 hover:decoration-green-800 cursor-pointer"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          {submodule.name}
                                        </a>
                                      ) : (
                                        <span className="text-slate-600">{submodule.name}</span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-4 py-2 text-xs text-slate-700" onClick={(e) => e.stopPropagation()}>
                                    {(() => {
                                      const isEditingBaseDate = editingBaseDate === participant.id
                                      
                                      if (isEditingBaseDate) {
                                        // Show editable inputs for submodule base dates
                                        const participantBaseDates = baseDateChanges[participant.id] || {}
                                        const moduleBaseDates = participantBaseDates[moduleIdx] || {}
                                        const submoduleBaseDates = moduleBaseDates[subIdx] || {}
                                        const participantBaseDate = participant.base_date || {}
                                        const currentBaseDates = getSubmoduleBaseDate(submodule, participant.id, moduleIdx, subIdx, {}, participantBaseDate, module)
                                        
                                        return (
                                          <div className="flex items-center gap-1">
                                            <DateInput
                                              value={submoduleBaseDates.startDate !== undefined ? submoduleBaseDates.startDate : (currentBaseDates.startDate || '')}
                                              onChange={(dateValue) => handleUpdateSubmoduleBaseDate(participant.id, moduleIdx, subIdx, 'startDate', dateValue)}
                                              className="input-field text-xs py-1 w-32"
                                              placeholder="dd-mm-yyyy"
                                            />
                                            <span className="text-slate-400">to</span>
                                            <DateInput
                                              value={submoduleBaseDates.endDate !== undefined ? submoduleBaseDates.endDate : (currentBaseDates.endDate || '')}
                                              onChange={(dateValue) => handleUpdateSubmoduleBaseDate(participant.id, moduleIdx, subIdx, 'endDate', dateValue)}
                                              className="input-field text-xs py-1 w-32"
                                              placeholder="dd-mm-yyyy"
                                            />
                                          </div>
                                        )
                                      } else {
                                        // Show individual submodule base date (read-only)
                                        const participantBaseDate = participant.base_date || {}
                                        const submoduleBaseDates = getSubmoduleBaseDate(submodule, participant.id, moduleIdx, subIdx, baseDateChanges, participantBaseDate, module)
                                        const displayStart = submoduleBaseDates.startDate ? formatDateForDisplay(submoduleBaseDates.startDate) : '-'
                                        const displayEnd = submoduleBaseDates.endDate ? formatDateForDisplay(submoduleBaseDates.endDate) : '-'
                                        
                                        if (displayStart !== '-' && displayEnd !== '-') {
                                          return `${displayStart} to ${displayEnd}`
                                        } else if (displayStart !== '-') {
                                          return displayStart
                                        } else if (displayEnd !== '-') {
                                          return displayEnd
                                        } else {
                                          return '-'
                                        }
                                      }
                                    })()}
                                  </td>
                                  <td className="px-4 py-2">
                                    {isSubmoduleEditing ? (
                                      <DateInput
                                        value={displayStartDate || ''}
                                        onChange={(dateValue) => {
                                          handleUpdateSubmoduleField(participant.id, moduleIdx, subIdx, 'startDate', dateValue)
                                        }}
                                        className="input-field text-xs py-1 w-full"
                                        placeholder="dd-mm-yyyy"
                                      />
                                    ) : (
                                      <span className="text-xs text-slate-600">
                                        {displayStartDate ? formatDateForDisplay(displayStartDate) : '-'}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-4 py-2">
                                    {isSubmoduleEditing ? (
                                      <DateInput
                                        value={displayEndDate || ''}
                                        onChange={(dateValue) => {
                                          handleUpdateSubmoduleField(participant.id, moduleIdx, subIdx, 'endDate', dateValue)
                                        }}
                                        className="input-field text-xs py-1 w-full"
                                        placeholder="dd-mm-yyyy"
                                      />
                                    ) : (
                                      <span className="text-xs text-slate-600">
                                        {displayEndDate ? formatDateForDisplay(displayEndDate) : '-'}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-4 py-2">
                                    {isSubmoduleEditing ? (
                                      <select
                                        value={displayProgress}
                                        onChange={(e) => {
                                          e.stopPropagation()
                                          handleUpdateSubmoduleField(participant.id, moduleIdx, subIdx, 'progress', parseInt(e.target.value))
                                        }}
                                        className="input-field text-xs py-1 w-full"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map(val => (
                                          <option key={val} value={val}>{val}%</option>
                                        ))}
                                      </select>
                                    ) : (
                                      <div className="flex flex-col items-center gap-1">
                                        <div className="text-xs text-slate-700 font-medium">
                                          {displayProgress}%
                                        </div>
                                        <div className="w-36 h-2 border border-slate-300 rounded relative bg-slate-100">
                                          <div 
                                            className="h-full bg-green-700 rounded"
                                            style={{ width: `${displayProgress}%` }}
                                          >
                                          </div>
                                        </div>
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-4 py-2">
                                    {/* Status is derived from progress - not editable */}
                                    <span className={`px-2 py-0.5 text-xs font-semibold rounded-full ${getStatusBadgeClass(displayStatus)}`}>
                                      {displayStatus}
                                    </span>
                                  </td>
                                  <td className="px-4 py-2">
                                    <div className="flex items-center gap-2">
                                      <span className={`px-2 py-0.5 text-xs font-semibold rounded border ${getChangeBadgeClass(changeCount)}`}>
                                        {changeCount || 0}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-4 py-2">
                                    {isSubmoduleEditing ? (
                                      <div className="flex items-center gap-2">
                                        <button
                                          onClick={async (e) => {
                                            e.stopPropagation()
                                            await handleSaveSubmodule(participant.id, moduleIdx, subIdx)
                                          }}
                                          disabled={savingSubmodule === submoduleKey}
                                          className="px-2 py-1 text-xs border border-green-300 text-green-700 rounded hover:bg-green-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                                        >
                                          {savingSubmodule === submoduleKey ? (
                                            <>
                                              <svg className="animate-spin h-3 w-3" fill="none" viewBox="0 0 24 24">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                              </svg>
                                              <span>Saving...</span>
                                            </>
                                          ) : (
                                            'Save'
                                          )}
                                        </button>
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            handleCancelSubmoduleEdit(participant.id, moduleIdx, subIdx)
                                          }}
                                          className="px-2 py-1 text-xs border border-red-300 text-red-600 rounded hover:bg-red-50 transition-colors"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    ) : (
                                      canEditParticipant(participant.employee_id) ? (
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            handleEditSubmodule(participant.id, moduleIdx, subIdx)
                                          }}
                                          className="text-slate-400 hover:text-slate-600 cursor-pointer"
                                          title="Edit Submodule"
                                        >
                                          <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                                            <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
                                          </svg>
                                        </button>
                                      ) : (
                                        <svg 
                                          className="w-6 h-6 text-slate-400 hover:text-slate-600 cursor-pointer" 
                                          fill="currentColor" 
                                          viewBox="0 0 24 24" 
                                          title="View Details"
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            // TODO: Implement view details functionality
                                          }}
                                        >
                                          <path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/>
                                        </svg>
                                      )
                                    )}
                                  </td>
                                </tr>
                              )
                            })}
                          </React.Fragment>
                        )
                      })}
                    </React.Fragment>
                  ))
                ) : (
                  <tr>
                    <td colSpan="8" className="px-4 py-8 text-center text-sm text-slate-500 italic">
                      No participants found. Click "Add Participant" to enroll someone in this program.
                    </td>
                  </tr>
                )}
              </tbody>
              </table>
            </div>

            {/* Footer */}
            <div className="border-t border-slate-200 px-4 py-3 bg-slate-50 flex justify-between items-center">
            </div>
            </>
          )}
        </div>
      </div>

      {/* Date History Modal */}
      <DateHistoryTracker
        isOpen={showHistoryModal}
        onClose={() => {
          setShowHistoryModal(false)
          setSelectedParticipantForHistory(null)
          setFetchedHistory([])
          setLoadingHistory(false)
        }}
        participant={selectedParticipantForHistory}
        history={fetchedHistory}
        loading={loadingHistory}
      />

      {/* Comment Modal */}
      {showCommentModal && selectedParticipantForComment && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={() => {
          setShowCommentModal(false)
          setSelectedParticipantForComment(null)
          setNewComment('')
          setEditingCommentId(null)
          setEditingCommentText('')
        }}>
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
              <h2 className="text-lg font-semibold text-slate-900">
                Comments - {selectedParticipantForComment.employee_name}
              </h2>
              <button
                onClick={() => {
                  setShowCommentModal(false)
                  setSelectedParticipantForComment(null)
                  setNewComment('')
                  setEditingCommentId(null)
                  setEditingCommentText('')
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>

            {/* Comments List */}
            <div className="flex-1 overflow-y-auto px-6 py-4">
              {(!selectedParticipantForComment.comments || selectedParticipantForComment.comments.length === 0) ? (
                <p className="text-sm text-slate-500 text-center py-8">No comments yet</p>
              ) : (
                <div className="space-y-4">
                  {selectedParticipantForComment.comments.map((comment) => {
                    const currentUserEmployeeId = getCurrentUserEmployeeId()
                    const isOwner = comment.author_id === currentUserEmployeeId
                    const hasDeletePermission = hasPermission('learning-comment-delete')
                    const canEdit = isOwner
                    const canDelete = isOwner || hasDeletePermission
                    const isEditing = editingCommentId === comment.id

                    return (
                      <div key={comment.id} className="flex items-start gap-3 pb-4 border-b border-slate-100 last:border-0">
                        <div className="w-1 h-4 mt-1 bg-green-700 rounded-full"></div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-slate-900">
                                {comment.author_name || getUsername(comment.author_id)}
                              </span>
                              <span className="text-xs text-slate-500">
                                {formatTimestamp(comment.created_at)}
                              </span>
                            </div>
                            {(canEdit || canDelete) && (
                              <div className="flex items-center gap-2">
                                {canEdit && (
                                  <button
                                    onClick={() => {
                                      if (isEditing) {
                                        handleEditComment(comment.id, editingCommentText)
                                      } else {
                                        setEditingCommentId(comment.id)
                                        setEditingCommentText(comment.text)
                                      }
                                    }}
                                    className="p-1 text-green-700 hover:text-green-700 hover:bg-green-50 rounded transition-colors"
                                    title={isEditing ? 'Save' : 'Edit comment'}
                                  >
                                    {isEditing ? (
                                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"/>
                                      </svg>
                                    ) : (
                                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                                      </svg>
                                    )}
                                  </button>
                                )}
                                {canDelete && (
                                  <button
                                    onClick={() => handleDeleteComment(comment.id)}
                                    disabled={deletingComment === comment.id}
                                    className={`p-1 rounded transition-colors ${
                                      deletingComment === comment.id
                                        ? 'text-red-300 cursor-not-allowed'
                                        : 'text-red-500 hover:text-red-700 hover:bg-red-50'
                                    }`}
                                    title={deletingComment === comment.id ? 'Deleting...' : 'Delete comment'}
                                  >
                                    {deletingComment === comment.id ? (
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
                            )}
                          </div>
                          {isEditing ? (
                            <div className="flex gap-2 mt-2">
                              <input
                                type="text"
                                value={editingCommentText}
                                onChange={(e) => setEditingCommentText(e.target.value)}
                                className="flex-1 px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-green-700"
                                onKeyPress={(e) => {
                                  if (e.key === 'Enter') {
                                    handleEditComment(comment.id, editingCommentText)
                                  } else if (e.key === 'Escape') {
                                    setEditingCommentId(null)
                                    setEditingCommentText('')
                                  }
                                }}
                                autoFocus
                              />
                              <button
                                onClick={() => {
                                  setEditingCommentId(null)
                                  setEditingCommentText('')
                                }}
                                className="px-3 py-2 text-sm text-slate-600 hover:text-slate-800"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <p className="text-sm text-slate-700">{comment.text}</p>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Add Comment Input */}
            <div className="px-6 py-4 border-t border-slate-200">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Add a comment..."
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-green-700 focus:border-green-700"
                  onKeyPress={(e) => {
                    if (e.key === 'Enter' && !isAddingComment) {
                      handleAddComment()
                    }
                  }}
                />
                <button
                  onClick={handleAddComment}
                  disabled={!newComment.trim() || isAddingComment}
                  className="px-4 py-2 text-sm font-medium text-white bg-green-700 rounded-md hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isAddingComment ? 'Adding...' : 'Add'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default LearningAndTraining


