import React, { useState, useEffect, useMemo, useRef } from 'react'
import { usePermissions } from '../../context/PermissionContext.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useEmployees } from '../../context/EmployeeContext.jsx'
import { useKRAAssignments } from '../../hooks/useKRAAssignments.js'

const KRAGoalsAndMilestones = () => {
  const { hasPermission } = usePermissions()
  const { user } = useAuth()
  const { getAllEmployees, loading: employeesLoading } = useEmployees()
  const { getEmployeeAssignments } = useKRAAssignments()
  
  const employees = getAllEmployees()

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
  
  // Modal states
  const [showGoalModal, setShowGoalModal] = useState(false)
  const [showMilestoneModal, setShowMilestoneModal] = useState(false)
  const [showCardDetailModal, setShowCardDetailModal] = useState(false)
  const [selectedCard, setSelectedCard] = useState(null)
  
  // Form states
  const [goalForm, setGoalForm] = useState({
    kra_id: '',
    description: '',
    priority: 'medium',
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
    comments: []
  })
  const [newComment, setNewComment] = useState('')
  const [isAddingComment, setIsAddingComment] = useState(false)
  
  // New state for drag and drop functionality
  const [expandedGoals, setExpandedGoals] = useState(new Set())
  const [milestoneStatuses, setMilestoneStatuses] = useState({})
  const [draggedMilestone, setDraggedMilestone] = useState(null)
  
  const employeeDropdownRef = useRef(null)

  // Filter employees for search dropdown
  const searchableEmployees = useMemo(() => {
    if (!employeeSearchTerm.trim()) {
      return showAllEmployees ? employees : employees.slice(0, 20)
    }
    
    return employees.filter(emp => {
      const fullName = `${emp.first_name} ${emp.last_name}`.toLowerCase()
      const email = emp.email?.toLowerCase() || ''
      const department = emp.department?.toLowerCase() || ''
      const designation = emp.designation?.toLowerCase() || ''
      const searchLower = employeeSearchTerm.toLowerCase()
      
      return fullName.includes(searchLower) || 
             email.includes(searchLower) || 
             department.includes(searchLower) || 
             designation.includes(searchLower)
    }).slice(0, 20)
  }, [employees, employeeSearchTerm, showAllEmployees])

  // Load employee assignments when employee is selected
  useEffect(() => {
    if (selectedEmployee) {
      loadEmployeeData(selectedEmployee.id)
    }
  }, [selectedEmployee])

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
    try {
      // Load employee assignments
      const assignmentsResult = await getEmployeeAssignments(employeeId)
      if (assignmentsResult.success) {
        setEmployeeAssignments(assignmentsResult.data.data?.assignments || [])
      }
      
      // TODO: Load goals and milestones for the employee
      // This would typically be API calls to fetch goals and milestones
      // For demo purposes, adding some sample data
      const sampleGoals = [
        {
          id: 1,
          employee_id: employeeId,
          kra_id: employeeAssignments[0]?.kra_id || 1,
          description: 'Complete project documentation',
          priority: 'high',
          start_date: '2024-01-01',
          target_date: '2024-01-31',
          status: 'active',
          created_at: new Date().toISOString()
        },
        {
          id: 2,
          employee_id: employeeId,
          kra_id: employeeAssignments[0]?.kra_id || 1,
          description: 'Implement new features',
          priority: 'medium',
          start_date: '2024-01-15',
          target_date: '2024-02-15',
          status: 'active',
          created_at: new Date().toISOString()
        }
      ]
      
      const sampleMilestones = [
        {
          id: 1,
          goal_id: 1,
          description: 'Write technical specifications',
          priority: 'high',
          start_date: '2024-01-01',
          target_date: '2024-01-10',
          status: 'active',
          created_at: new Date().toISOString(),
          comments: [{
            id: 1,
            text: 'System Milestone created',
            author: 'System',
            timestamp: new Date().toISOString(),
            type: 'system'
          }]
        },
        {
          id: 2,
          goal_id: 1,
          description: 'Create user documentation',
          priority: 'medium',
          start_date: '2024-01-11',
          target_date: '2024-01-20',
          status: 'active',
          created_at: new Date().toISOString(),
          comments: [{
            id: 2,
            text: 'System Milestone created',
            author: 'System',
            timestamp: new Date().toISOString(),
            type: 'system'
          }]
        },
        {
          id: 3,
          goal_id: 2,
          description: 'Design new UI components',
          priority: 'high',
          start_date: '2024-01-15',
          target_date: '2024-01-25',
          status: 'active',
          created_at: new Date().toISOString(),
          comments: [{
            id: 3,
            text: 'System Milestone created',
            author: 'System',
            timestamp: new Date().toISOString(),
            type: 'system'
          }]
        },
        {
          id: 4,
          goal_id: 2,
          description: 'Implement backend APIs',
          priority: 'medium',
          start_date: '2024-01-26',
          target_date: '2024-02-05',
          status: 'active',
          created_at: new Date().toISOString(),
          comments: [{
            id: 4,
            text: 'System Milestone created',
            author: 'System',
            timestamp: new Date().toISOString(),
            type: 'system'
          }]
        }
      ]
      
      setGoals(sampleGoals)
      setMilestones(sampleMilestones)
      setArchivedItems([])
      
      // Initialize milestone statuses
      const initialStatuses = {}
      sampleMilestones.forEach(milestone => {
        initialStatuses[milestone.id] = 'milestones'
      })
      setMilestoneStatuses(initialStatuses)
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
  }

  const handleAddGoal = () => {
    if (!selectedEmployee) {
      alert('Please select an employee first.')
      return
    }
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
    setShowMilestoneModal(true)
  }

  const handleSaveGoal = async () => {
    try {
      // TODO: API call to save goal
      const newGoal = {
        id: Date.now(),
        employee_id: selectedEmployee.id,
        kra_id: goalForm.kra_id,
        description: goalForm.description,
        priority: goalForm.priority,
        start_date: goalForm.start_date,
        target_date: goalForm.target_date,
        status: 'active',
        created_at: new Date().toISOString()
      }
      
      setGoals(prev => [...prev, newGoal])
      setShowGoalModal(false)
      setGoalForm({
        kra_id: '',
        description: '',
        priority: 'medium',
        start_date: '',
        target_date: ''
      })
      
      // Initialize milestone statuses for the new goal
      setMilestoneStatuses(prev => ({
        ...prev,
        [newGoal.id]: 'milestones'
      }))
    } catch (error) {
      console.error('Error saving goal:', error)
      setError('Failed to save goal')
    }
  }

  const handleSaveMilestone = async () => {
    try {
      // TODO: API call to save milestone
      const newMilestone = {
        id: Date.now(),
        goal_id: parseInt(milestoneForm.goal_id), // Convert to number to match goal IDs
        description: milestoneForm.description,
        priority: milestoneForm.priority,
        start_date: milestoneForm.start_date,
        target_date: milestoneForm.target_date,
        status: 'active',
        created_at: new Date().toISOString(),
        comments: [{
          id: Date.now() + 1,
          text: 'System Milestone created',
          author: 'System',
          timestamp: new Date().toISOString(),
          type: 'system'
        }]
      }
      
      setMilestones(prev => [...prev, newMilestone])
      
      setShowMilestoneModal(false)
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
    } catch (error) {
      console.error('Error saving milestone:', error)
      setError('Failed to save milestone')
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
      comments: card.comments || [],
      error: null
    })
    setNewComment('')
    setShowCardDetailModal(true)
    console.log('Modal should open now')
  }

  const handleAddComment = async () => {
    if (!newComment.trim()) return
    
    setIsAddingComment(true)
    try {
      const comment = {
        id: Date.now(),
        text: newComment.trim(),
        author: user?.name || user?.email || 'Unknown User',
        timestamp: new Date().toISOString(),
        type: 'user'
      }
      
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
    
    if (window.confirm('Are you sure you want to delete this goal? This will also delete all associated milestones.')) {
      try {
        // TODO: API call to delete goal
        setGoals(prev => prev.filter(g => g.id !== goalId))
        setMilestones(prev => prev.filter(m => m.goal_id !== goalId))
        console.log('Goal deleted:', goalId)
      } catch (error) {
        console.error('Error deleting goal:', error)
        setError('Failed to delete goal')
      }
    }
  }

  const handleDeleteMilestone = async (milestoneId) => {
    if (!hasPermission('kra-milestones-delete')) {
      alert('You do not have permission to delete milestones.')
      return
    }
    
    if (window.confirm('Are you sure you want to delete this milestone?')) {
      try {
        // TODO: API call to delete milestone
        setMilestones(prev => prev.filter(m => m.id !== milestoneId))
        console.log('Milestone deleted:', milestoneId)
      } catch (error) {
        console.error('Error deleting milestone:', error)
        setError('Failed to delete milestone')
      }
    }
  }

  const handleDeleteComment = async (commentId) => {
    if (!hasPermission('kra-comments-delete')) {
      alert('You do not have permission to delete comments.')
      return
    }
    
    if (window.confirm('Are you sure you want to delete this comment?')) {
      try {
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
      } catch (error) {
        console.error('Error deleting comment:', error)
        // Set error in modal state instead of global error
        setCardDetail(prev => ({
          ...prev,
          error: 'Failed to delete comment'
        }))
      }
    }
  }

  const handleArchiveCard = async (card) => {
    try {
      // TODO: API call to archive card
      const archivedCard = { ...card, archived_at: new Date().toISOString() }
      setArchivedItems(prev => [...prev, archivedCard])
      
      if (card.type === 'goal') {
        setGoals(prev => prev.filter(g => g.id !== card.id))
      } else {
        setMilestones(prev => prev.filter(m => m.id !== card.id))
      }
      
      setShowCardDetailModal(false)
    } catch (error) {
      console.error('Error archiving card:', error)
      setError('Failed to archive item')
    }
  }

  const handleExportData = () => {
    if (!hasPermission('kra-export')) {
      alert('You do not have permission to export data.')
      return
    }

    const exportData = []
    
    // Add goals data
    goals.forEach(goal => {
      const kra = employeeAssignments.find(a => a.kra_id === goal.kra_id)?.kra
      exportData.push({
        'Type': 'Goal',
        'Employee': selectedEmployee ? `${selectedEmployee.first_name} ${selectedEmployee.last_name}` : '',
        'KRA': kra?.kra_title || '',
        'Description': goal.description,
        'Priority': goal.priority,
        'Start Date': goal.start_date,
        'Target Date': goal.target_date,
        'Status': goal.status,
        'Created At': goal.created_at
      })
    })

    // Add milestones data
    milestones.forEach(milestone => {
      const goal = goals.find(g => g.id === milestone.goal_id)
      const kra = goal ? employeeAssignments.find(a => a.kra_id === goal.kra_id)?.kra : null
      exportData.push({
        'Type': 'Milestone',
        'Employee': selectedEmployee ? `${selectedEmployee.first_name} ${selectedEmployee.last_name}` : '',
        'Goal': goal?.description || '',
        'KRA': kra?.kra_title || '',
        'Description': milestone.description,
        'Priority': milestone.priority,
        'Start Date': milestone.start_date,
        'Target Date': milestone.target_date,
        'Status': milestone.status,
        'Created At': milestone.created_at
      })
    })

    if (exportData.length === 0) {
      alert('No data to export.')
      return
    }

    // Convert to CSV
    const headers = Object.keys(exportData[0])
    const csvContent = [
      headers.join(','),
      ...exportData.map(row => 
        headers.map(header => {
          const value = row[header] || ''
          return `"${value.toString().replace(/"/g, '""')}"`
        }).join(',')
      )
    ].join('\n')

    // Download CSV file
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.setAttribute('href', url)
    link.setAttribute('download', `kra-goals-milestones-${new Date().toISOString().split('T')[0]}.csv`)
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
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
      case 'in_progress': return 'bg-blue-100 text-blue-800 border-blue-200'
      case 'pending': return 'bg-yellow-100 text-yellow-800 border-yellow-200'
      case 'cancelled': return 'bg-red-100 text-red-800 border-red-200'
      default: return 'bg-gray-100 text-gray-800 border-gray-200'
    }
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

  const handleDragStart = (e, milestone) => {
    setDraggedMilestone(milestone)
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }

  const handleDrop = (e, newStatus) => {
    e.preventDefault()
    if (draggedMilestone) {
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
    }
    setDraggedMilestone(null)
  }

  const getMilestonesForGoal = (goalId) => {
    return milestones.filter(milestone => milestone.goal_id == goalId) // Use == instead of === to handle type coercion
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
    { key: 'this_week', label: "THIS WEEK'S PLAN", color: 'bg-blue-100' },
    { key: 'wip', label: 'WIP', color: 'bg-yellow-100' },
    { key: 'blocked', label: 'BLOCKED', color: 'bg-red-100' },
    { key: 'done', label: 'DONE', color: 'bg-green-100' }
  ]

  if (!hasPermission('kra-goals-view')) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
        <h2 className="text-xl font-bold text-slate-900 mb-2">Access Denied</h2>
        <p className="text-slate-600">You don't have permission to view KRA Goals and Milestones.</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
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
      )}

      {/* Top Action Bar */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        <div className="flex items-center justify-between">
          {/* Employee Selection */}
          <div className="w-64 relative" ref={employeeDropdownRef}>
            <div className="relative">
              <input
                type="text"
                value={employeeSearchTerm}
                onChange={(e) => handleEmployeeSearchChange(e.target.value)}
                onFocus={() => setShowEmployeeDropdown(true)}
                placeholder="Search employees..."
                className="block w-full px-3 py-2 pr-8 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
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
                className="absolute inset-y-0 right-0 flex items-center px-2 text-slate-400 hover:text-slate-600 focus:outline-none"
              >
                <svg className={`w-4 h-4 transition-transform duration-200 ${showEmployeeDropdown ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                </svg>
              </button>
            </div>
            
            {/* Dropdown */}
            {showEmployeeDropdown && (
              <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-md shadow-lg max-h-60 overflow-auto">
                {searchableEmployees.length === 0 ? (
                  <div className="px-3 py-2 text-sm text-slate-500">
                    No employees found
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
                          {emp.department} • {emp.designation || emp.zoho_role}
                        </div>
                      </button>
                    ))}
                    
                    {!employeeSearchTerm.trim() && !showAllEmployees && employees.length > 20 && (
                      <button
                        onClick={() => setShowAllEmployees(true)}
                        className="w-full text-left px-3 py-2 text-sm text-blue-600 hover:bg-blue-50 focus:bg-blue-50 focus:outline-none border-t border-slate-200"
                      >
                        Show all {employees.length} employees...
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            {hasPermission('kra-goals-add') && (
              <button
                onClick={handleAddGoal}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-transparent bg-blue-600 text-white hover:bg-blue-700 transition-all duration-200"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9"/>
                </svg>
                Add Goal
              </button>
            )}
            
            {hasPermission('kra-milestones-add') && (
              <button
                onClick={handleAddMilestone}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-all duration-200"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/>
                </svg>
                Add Milestone
              </button>
            )}
            
            {hasPermission('kra-export') && (
              <button
                onClick={handleExportData}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-all duration-200"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                </svg>
                Export Data
              </button>
            )}
          </div>
        </div>
      </div>

      {/* KRA Grid */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">
            Goals & Milestones for {selectedEmployee ? `${selectedEmployee.first_name} ${selectedEmployee.last_name}` : '--'}
          </h3>
        </div>
        <div className="p-6">
          {loading ? (
            <div className="flex justify-center items-center py-12">
              <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></div>
              <span className="ml-3 text-slate-600">Loading goals and milestones...</span>
            </div>
          ) : (goals.length === 0 && milestones.length === 0) ? (
            <div className="text-center py-8 text-slate-500 text-sm">
              {selectedEmployee ? 'No goals or milestones found for this employee' : 'Select an employee to view goals and milestones'}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Goals with expandable drag-and-drop table */}
              {goals.map(goal => {
                const kra = employeeAssignments.find(a => a.kra_id === goal.kra_id)?.kra
                const isExpanded = expandedGoals.has(goal.id)
                const goalMilestones = getMilestonesForGoal(goal.id)
                
                return (
                  <div key={goal.id} className="border border-slate-200 rounded-lg overflow-hidden">
                    {/* Goal Header */}
                    <div className="p-4 hover:bg-slate-50 transition-colors cursor-pointer" onClick={() => handleCardClick({...goal, type: 'goal'})}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 flex-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleGoalExpansion(goal.id)
                            }}
                            className="text-slate-400 hover:text-slate-600 transition-colors p-1"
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
                            <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9"/>
                            </svg>
                            <h4 className="font-medium text-slate-900">Goal</h4>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getPriorityColor(goal.priority)}`}>
                            {goal.priority}
                          </span>
                          <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getStatusColor(goal.status)}`}>
                            {goal.status}
                          </span>
                          {hasPermission('kra-goals-delete') && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                handleDeleteGoal(goal.id)
                              }}
                              className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1 rounded transition-colors"
                              title="Delete goal"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                              </svg>
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-sm text-slate-700 mb-2 ml-6">{goal.description}</p>
                      <div className="flex items-center gap-4 text-xs text-slate-600 ml-6">
                        <span>KRA: {kra?.kra_title || 'N/A'}</span>
                        <span>•</span>
                        <span>Start: {goal.start_date}</span>
                        <span>•</span>
                        <span>Target: {goal.target_date}</span>
                        <span>•</span>
                        <span>{goalMilestones.length} milestone{goalMilestones.length !== 1 ? 's' : ''}</span>
                      </div>
                    </div>

                    {/* Expandable Drag-and-Drop Table */}
                    {isExpanded && (
                      <div className="border-t border-slate-200 bg-slate-50">
                        <div className="p-4">
                          <h5 className="text-sm font-semibold text-slate-900 mb-3">Milestone Management</h5>
                          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                            <table className="w-full">
                              <thead className="bg-slate-100">
                                <tr>
                                  {getStatusColumns().map(column => (
                                    <th key={column.key} className="px-4 py-3 text-left text-xs font-medium text-slate-700 uppercase tracking-wider">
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
                                      className="px-4 py-3 min-h-[100px] align-top"
                                      onDragOver={handleDragOver}
                                      onDrop={(e) => handleDrop(e, column.key)}
                                    >
                                      <div className={`min-h-[80px] p-2 rounded-lg ${column.color} border-2 border-dashed border-slate-300`}>
                                        {getMilestonesByStatus(goal.id, column.key).map(milestone => (
                                          <div
                                            key={milestone.id}
                                            className="bg-white border border-slate-200 rounded-lg p-2 mb-2 hover:shadow-sm transition-shadow"
                                          >
                                            <div className="flex items-center justify-between">
                                              <div 
                                                className="flex-1 cursor-pointer"
                                                onClick={(e) => {
                                                  e.stopPropagation()
                                                  handleCardClick({...milestone, type: 'milestone'})
                                                }}
                                              >
                                                <p className="text-sm font-medium text-slate-900">{milestone.description}</p>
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
                                                {hasPermission('kra-milestones-delete') && (
                                                  <button
                                                    onClick={(e) => {
                                                      e.stopPropagation()
                                                      handleDeleteMilestone(milestone.id)
                                                    }}
                                                    className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1 rounded transition-colors"
                                                    title="Delete milestone"
                                                  >
                                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                                                    </svg>
                                                  </button>
                                                )}
                                                <div
                                                  draggable
                                                  onDragStart={(e) => handleDragStart(e, milestone)}
                                                  className="cursor-move p-1 hover:bg-slate-100 rounded"
                                                  title="Drag to move milestone"
                                                >
                                                  <svg className="w-4 h-4 text-slate-400" fill="currentColor" viewBox="0 0 24 24">
                                                    <circle cx="9" cy="5" r="1"/>
                                                    <circle cx="15" cy="5" r="1"/>
                                                    <circle cx="9" cy="9" r="1"/>
                                                    <circle cx="15" cy="9" r="1"/>
                                                    <circle cx="9" cy="13" r="1"/>
                                                    <circle cx="15" cy="13" r="1"/>
                                                    <circle cx="9" cy="17" r="1"/>
                                                    <circle cx="15" cy="17" r="1"/>
                                                  </svg>
                                                </div>
                                              </div>
                                            </div>
                                          </div>
                                        ))}
                                        {getMilestonesByStatus(goal.id, column.key).length === 0 && (
                                          <div className="text-center text-slate-400 text-sm py-4">
                                            {column.key === 'milestones' ? 'goals that don\'t fit into specific KRAs' : 'Drop milestones here'}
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
              })}

            </div>
          )}
        </div>
      </div>

      {/* Archived Items Section */}
      {archivedItems.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <svg className="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 8l4 4-4 4m5-4h6"/>
              </svg>
              Archived Items
            </h3>
          </div>
          <div className="p-6">
            <div className="space-y-3">
              {archivedItems.map(item => (
                <div key={item.id} className="border border-slate-200 rounded-lg p-3 bg-slate-50">
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-medium text-slate-600 uppercase">{item.type}</span>
                        <span className="text-xs text-slate-500">Archived</span>
                      </div>
                      <p className="text-sm text-slate-700">{item.description}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getPriorityColor(item.priority)}`}>
                        {item.priority}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add Goal Modal */}
      {showGoalModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full mx-4">
            <div className="px-6 py-4 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">Add New Goal</h3>
                <button
                  onClick={() => setShowGoalModal(false)}
                  className="text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </div>
            </div>
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Select KRA</label>
                <select
                  value={goalForm.kra_id}
                  onChange={(e) => setGoalForm({...goalForm, kra_id: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                  required
                >
                  <option value="">-- Select KRA --</option>
                  {employeeAssignments.map(assignment => (
                    <option key={assignment.kra_id} value={assignment.kra_id}>
                      {assignment.kra?.kra_title}
                    </option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Goal Description</label>
                <textarea
                  value={goalForm.description}
                  onChange={(e) => setGoalForm({...goalForm, description: e.target.value})}
                  rows="3"
                  placeholder="Enter goal description..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                  required
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
                <select
                  value={goalForm.priority}
                  onChange={(e) => setGoalForm({...goalForm, priority: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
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
                  <label className="block text-sm font-medium text-slate-700 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={goalForm.start_date}
                    onChange={(e) => setGoalForm({...goalForm, start_date: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Target End Date</label>
                  <input
                    type="date"
                    value={goalForm.target_date}
                    onChange={(e) => setGoalForm({...goalForm, target_date: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    required
                  />
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setShowGoalModal(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveGoal}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
              >
                Save Goal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Milestone Modal */}
      {showMilestoneModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full mx-4">
            <div className="px-6 py-4 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900">Add New Milestone/Task</h3>
                <button
                  onClick={() => setShowMilestoneModal(false)}
                  className="text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </div>
            </div>
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Select Goal</label>
                <select
                  value={milestoneForm.goal_id}
                  onChange={(e) => setMilestoneForm({...milestoneForm, goal_id: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                  required
                >
                  <option value="">-- Select Goal --</option>
                  {goals.map(goal => (
                    <option key={goal.id} value={goal.id}>
                      {goal.description}
                    </option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Milestone Description</label>
                <textarea
                  value={milestoneForm.description}
                  onChange={(e) => setMilestoneForm({...milestoneForm, description: e.target.value})}
                  rows="3"
                  placeholder="Enter milestone description..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                  required
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
                <select
                  value={milestoneForm.priority}
                  onChange={(e) => setMilestoneForm({...milestoneForm, priority: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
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
                  <label className="block text-sm font-medium text-slate-700 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={milestoneForm.start_date}
                    onChange={(e) => setMilestoneForm({...milestoneForm, start_date: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Target End Date</label>
                  <input
                    type="date"
                    value={milestoneForm.target_date}
                    onChange={(e) => setMilestoneForm({...milestoneForm, target_date: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    required
                  />
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setShowMilestoneModal(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveMilestone}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
              >
                Save Milestone
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Card Detail Modal */}
      {showCardDetailModal && selectedCard && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          {console.log('Rendering modal for card:', selectedCard)}
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 bg-green-600">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-white">
                  {selectedCard?.type === 'goal' ? 'GOAL DETAILS' : 'MILESTONE DETAILS'}
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleArchiveCard(selectedCard)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-orange-800 bg-yellow-400 border border-yellow-500 rounded-lg hover:bg-yellow-500 transition-colors"
                  >
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 8l4 4-4 4m5-4h6"/>
                    </svg>
                    ARCHIVE
                  </button>
                  <button
                    onClick={() => setShowCardDetailModal(false)}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-green-700 rounded-lg hover:bg-green-800 transition-colors"
                  >
                    SAVE
                  </button>
                  <button
                    onClick={() => setShowCardDetailModal(false)}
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

              {/* Linked Goal */}
              <div className="flex items-center gap-4">
                <label className="text-sm font-medium text-slate-700 w-24">LINKED GOAL:</label>
                <input
                  type="text"
                  value={goals.find(g => g.id === selectedCard.goal_id)?.description || 'N/A'}
                  readOnly
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-md text-sm bg-slate-50"
                />
              </div>
              
              {/* Description */}
              <div className="flex items-start gap-4">
                <label className="text-sm font-medium text-slate-700 w-24 mt-2">DESCRIPTION:</label>
                <textarea
                  value={cardDetail.description}
                  onChange={(e) => setCardDetail({...cardDetail, description: e.target.value})}
                  rows="3"
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 resize-none"
                />
              </div>
              
              {/* Status & Priority */}
              <div className="flex items-center gap-8">
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-slate-700">STATUS:</label>
                  <select
                    value={cardDetail.status}
                    onChange={(e) => setCardDetail({...cardDetail, status: e.target.value})}
                    className="px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="milestone">MILESTONE</option>
                    <option value="this_week">THIS WEEK'S PLAN</option>
                    <option value="wip">WIP</option>
                    <option value="blocked">BLOCKED</option>
                    <option value="done">DONE</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-slate-700">PRIORITY:</label>
                  <select
                    value={cardDetail.priority}
                    onChange={(e) => setCardDetail({...cardDetail, priority: e.target.value})}
                    className="px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>
              
              {/* Dates */}
              <div className="flex items-start gap-4">
                <label className="text-sm font-medium text-slate-700 w-24 mt-2">DATES:</label>
                <div className="flex gap-4">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">START</label>
                    <input
                      type="date"
                      value={cardDetail.start_date}
                      onChange={(e) => setCardDetail({...cardDetail, start_date: e.target.value})}
                      className="px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">TARGET</label>
                    <input
                      type="date"
                      value={cardDetail.target_date}
                      onChange={(e) => setCardDetail({...cardDetail, target_date: e.target.value})}
                      className="px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">ACTUAL</label>
                    <input
                      type="date"
                      value={cardDetail.actual_end_date}
                      onChange={(e) => setCardDetail({...cardDetail, actual_end_date: e.target.value})}
                      className="px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>
              
              {/* Comments Section */}
              <div className="flex items-start gap-4">
                <label className="text-sm font-medium text-slate-700 w-24 mt-2">COMMENTS:</label>
                <div className="flex-1">
                  {/* Comments Display */}
                  <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg p-3 bg-slate-50 mb-3">
                    {cardDetail.comments.length === 0 ? (
                      <p className="text-sm text-slate-500 text-center py-4">No comments yet</p>
                    ) : (
                      <div className="space-y-3">
                        {cardDetail.comments.map((comment, index) => (
                          <div key={comment.id || index} className="flex items-start gap-3">
                            <div className={`w-1 h-8 rounded-full ${
                              comment.type === 'system' ? 'bg-green-500' : 'bg-orange-500'
                            }`}></div>
                            <div className="flex-1">
                              <div className="flex items-center justify-between mb-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-medium text-slate-900">
                                    {comment.type === 'system' ? 'System' : comment.author}
                                  </span>
                                  <span className="text-xs text-slate-500">
                                    {formatTimestamp(comment.timestamp)}
                                  </span>
                                </div>
                                {hasPermission('kra-comments-delete') && comment.type !== 'system' && (
                                  <button
                                    onClick={() => handleDeleteComment(comment.id)}
                                    className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1 rounded transition-colors"
                                    title="Delete comment"
                                  >
                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                                    </svg>
                                  </button>
                                )}
                              </div>
                              <p className="text-sm text-slate-700">{comment.text}</p>
                            </div>
                          </div>
                        ))}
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
                      className="flex-1 px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                      onKeyPress={(e) => e.key === 'Enter' && handleAddComment()}
                    />
                    <button
                      onClick={handleAddComment}
                      disabled={!newComment.trim() || isAddingComment}
                      className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isAddingComment ? 'Adding...' : 'ADD'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default KRAGoalsAndMilestones
