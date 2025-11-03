import React, { useState, useEffect, useMemo, useRef } from 'react'
import { usePermissions } from '../../context/PermissionContext.jsx'
import { getApiBaseUrl, TOKEN } from '../../utils/constants.js'
import { getCookie } from '../../utils/helpers.js'

// Multi-Select Component
const MultiSelect = ({
  label,
  options,
  selectedValues,
  onSelectionChange,
  placeholder = "Select options...",
  searchPlaceholder = "Filter options..."
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const dropdownRef = useRef(null)

  // Close dropdown when clicking outside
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

  // Filter options based on search term
  const filteredOptions = options.filter(option =>
    option.label.toLowerCase().includes(searchTerm.toLowerCase())
  )

  // Handle option selection
  const handleOptionToggle = (value) => {
    const currentValues = selectedValues || []
    const newSelection = currentValues.includes(value)
      ? currentValues.filter(v => v !== value)
      : [...currentValues, value]
    
    // Ensure no duplicates
    const uniqueSelection = [...new Set(newSelection)]
    onSelectionChange(uniqueSelection)
  }

  // Handle select all
  const handleSelectAll = () => {
    const currentValues = selectedValues || []
    const filteredValues = filteredOptions.map(opt => opt.value)
    const allFilteredSelected = filteredValues.every(value => currentValues.includes(value))
    
    if (allFilteredSelected) {
      // Deselect all filtered options
      onSelectionChange(currentValues.filter(v => !filteredValues.includes(v)))
    } else {
      // Select all filtered options
      const newSelection = [...new Set([...currentValues, ...filteredValues])]
      onSelectionChange(newSelection)
    }
  }

  // Get display text for selected values
  const getDisplayText = () => {
    const currentValues = selectedValues || []
    if (currentValues.length === 0) return placeholder
    if (currentValues.length === 1) {
      const option = options.find(opt => opt.value === currentValues[0])
      if (!option) return placeholder
      return option.label
    }
    return `${currentValues.length} selected`
  }

  // Check if all filtered options are selected
  const currentValues = selectedValues || []
  const allFilteredSelected = filteredOptions.length > 0 && 
    filteredOptions.every(opt => currentValues.includes(opt.value))

  return (
    <div className="relative" ref={dropdownRef}>
      <label className="block text-sm font-medium text-slate-700 mb-2">{label}</label>
      
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white text-left flex items-center justify-between"
      >
        <span className="text-black">
          {getDisplayText()}
        </span>
        <svg 
          className={`w-4 h-4 text-black transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} 
          fill="none" 
          stroke="currentColor" 
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
        </svg>
      </button>

      {/* Selected Tags */}
      {currentValues.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-2">
          {currentValues.map((value, index) => {
            const option = options.find(opt => opt.value === value)
            if (!option) return null
            
            return (
              <span
                key={value}
                className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded-md"
              >
                {option.label}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleOptionToggle(value)
                  }}
                  className="text-blue-600 hover:text-blue-800"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </span>
            )
          })}
        </div>
      )}

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-66 overflow-hidden">
          {/* Search Input */}
          <div className="p-3 border-b border-slate-200">
            <div className="relative">
              <input
                type="text"
                placeholder={searchPlaceholder}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full px-3 py-2 pl-8 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
                onClick={(e) => e.stopPropagation()}
              />
              <svg className="absolute left-2 top-2.5 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
              </svg>
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-2.5 w-4 h-4 text-gray-400 hover:text-gray-600"
                >
                  <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              )}
            </div>
          </div>

          {/* Select All Option */}
          {filteredOptions.length > 0 && (
            <div className="p-2 border-b border-slate-200">
              <label className="flex items-center gap-2 px-2 py-1 hover:bg-gray-50 rounded cursor-pointer">
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={handleSelectAll}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm font-medium text-black">
                  {allFilteredSelected ? 'Deselect All' : 'Select All'}
                </span>
              </label>
            </div>
          )}

          {/* Options List */}
          <div className="max-h-48 overflow-y-auto scrollbar-thin">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2 text-sm text-gray-500">No options found</div>
            ) : (
              filteredOptions.map((option, index) => (
                <label
                  key={option.value}
                  className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={currentValues.includes(option.value)}
                    onChange={() => handleOptionToggle(option.value)}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm text-black">{option.label}</span>
                </label>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const OverallKRAAllocationsTab = () => {
  const { hasPermission } = usePermissions()
  const [allocations, setAllocations] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [selectedYears, setSelectedYears] = useState([])
  const [selectedQuarters, setSelectedQuarters] = useState([])
  const [showFilters, setShowFilters] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [expandedEmployees, setExpandedEmployees] = useState(new Set())
  const [expandedKRAs, setExpandedKRAs] = useState(new Set()) // Track expanded KRAs: "employeeId-kraId"
  const [generating, setGenerating] = useState(false)

  // Generate year options
  const currentYear = new Date().getFullYear()
  const yearOptions = []
  for (let i = currentYear - 5; i <= currentYear + 2; i++) {
    yearOptions.push({
      value: i.toString(),
      label: i.toString()
    })
  }

  // Quarter options
  const quarterOptions = [
    { value: 'Q1', label: 'Q1 (January - March)' },
    { value: 'Q2', label: 'Q2 (April - June)' },
    { value: 'Q3', label: 'Q3 (July - September)' },
    { value: 'Q4', label: 'Q4 (October - December)' }
  ]

  // Fetch all allocations once on component mount
  const fetchAllocations = async () => {
    setLoading(true)
    setError(null)
    
    try {
      const token = getCookie(TOKEN)
      const baseUrl = getApiBaseUrl()
      
      // Fetch ALL allocations without any filters
      const url = `${baseUrl}/api/overall-kra-allocations`
      
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (response.ok) {
        const data = await response.json()
        setAllocations(data)
      } else {
        const errorData = await response.json()
        setError(errorData.error || 'Failed to fetch allocations')
      }
    } catch (err) {
      console.error('Error fetching allocations:', err)
      setError('Failed to fetch allocations')
    } finally {
      setLoading(false)
    }
  }

  // Generate allocations
  const handleGenerateAllocations = async () => {
    if (!hasPermission('kra-edit')) {
      alert('You do not have permission to generate allocations.')
      return
    }

    // For generation, we need at least one year
    if (selectedYears.length === 0) {
      alert('Please select at least one year to generate allocations.')
      return
    }

    setGenerating(true)
    try {
      const token = getCookie(TOKEN)
      const baseUrl = getApiBaseUrl()
      
      // Generate for each selected year
      let totalCreated = 0
      let totalUpdated = 0
      
      for (const year of selectedYears) {
        const response = await fetch(`${baseUrl}/api/overall-kra-allocations/generate`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            year: parseInt(year)
          })
        })
        
        if (response.ok) {
          const data = await response.json()
          totalCreated += data.created || 0
          totalUpdated += data.updated || 0
        } else {
          const errorData = await response.json()
          console.error(`Error generating allocations for year ${year}:`, errorData.error)
        }
      }
      
      alert(`Successfully generated allocations! Created: ${totalCreated}, Updated: ${totalUpdated}`)
      await fetchAllocations() // Refresh the list
    } catch (err) {
      console.error('Error generating allocations:', err)
      setError('Failed to generate allocations')
    } finally {
      setGenerating(false)
    }
  }

  // Fetch all allocations once on component mount
  useEffect(() => {
    fetchAllocations()
  }, []) // Only run once on mount

  // Helper to get quarter from date
  const getQuarterFromDate = (dateString) => {
    if (!dateString) return null
    const date = new Date(dateString)
    const month = date.getMonth() + 1 // 1-12
    if (month <= 3) return 'Q1'
    if (month <= 6) return 'Q2'
    if (month <= 9) return 'Q3'
    return 'Q4'
  }

  // Filter allocations by year, quarter, and search term (frontend filtering)
  const filteredAllocations = useMemo(() => {
    let filtered = allocations

    // Filter by years
    if (selectedYears.length > 0) {
      filtered = filtered.filter(alloc => {
        const allocYear = alloc.year?.toString()
        return selectedYears.includes(allocYear)
      })
    }

    // Filter by quarters (need to check goals within each allocation)
    if (selectedQuarters.length > 0) {
      filtered = filtered.map(alloc => {
        const kraAllocations = alloc.allocation_data?.kra_allocations || []
        
        // Filter goals within each KRA by quarter
        const filteredKraAllocations = kraAllocations.map(kra => {
          const goals = kra.goals || []
          const filteredGoals = goals.filter(goal => {
            if (!goal.start_date) return false
            const goalQuarter = getQuarterFromDate(goal.start_date)
            return selectedQuarters.includes(goalQuarter)
          })
          
          // Recalculate KRA rating with filtered goals
          if (filteredGoals.length > 0) {
            // Calculate weighted rating: Σ(Rᵢ × Wᵢ) / 100
            let weightedSum = 0
            filteredGoals.forEach(goal => {
              const rating = Number(goal.goal_rating || 0)
              const weight = Number(goal.weightage || 0)
              if (!isNaN(rating) && !isNaN(weight)) {
                weightedSum += weight * rating
              }
            })
            const kraRating = weightedSum / 100
            const calculatedRating = Math.max(0, Math.min(5, kraRating))
            
            return {
              ...kra,
              goals: filteredGoals,
              kra_rating: Number(calculatedRating.toFixed(2))
            }
          }
          return null
        }).filter(kra => kra !== null) // Remove KRAs with no goals after filtering
        
        // Only include allocation if it has KRAs after filtering
        if (filteredKraAllocations.length === 0) {
          return null
        }
        
        return {
          ...alloc,
          allocation_data: {
            ...alloc.allocation_data,
            kra_allocations: filteredKraAllocations
          }
        }
      }).filter(alloc => alloc !== null) // Remove allocations with no KRAs
    }

    // Filter by search term (employee name, email, ID)
    if (searchTerm.trim()) {
      filtered = filtered.filter(alloc => {
        const employee = alloc.employee
        if (!employee) return false
        
        const fullName = `${employee.first_name} ${employee.last_name}`.toLowerCase()
        const email = employee.email?.toLowerCase() || ''
        const employeeId = employee.employee_id?.toString().toLowerCase() || ''
        
        return fullName.includes(searchTerm.toLowerCase()) ||
               email.includes(searchTerm.toLowerCase()) ||
               employeeId.includes(searchTerm.toLowerCase())
      })
    }

    return filtered
  }, [allocations, selectedYears, selectedQuarters, searchTerm])

  // Calculate overall rating for an employee
  const calculateOverallRating = (kraAllocations) => {
    if (!kraAllocations || kraAllocations.length === 0) return 0
    
    const ratings = kraAllocations
      .map(kra => kra.kra_rating)
      .filter(rating => rating !== null && rating !== undefined)
    
    if (ratings.length === 0) return 0
    
    const sum = ratings.reduce((a, b) => a + b, 0)
    return (sum / ratings.length).toFixed(1)
  }

  // Get display years text
  const getYearsDisplayText = () => {
    if (selectedYears.length === 0) return 'All Years'
    if (selectedYears.length === 1) return selectedYears[0]
    return `${selectedYears.length} years selected`
  }

  // Get display quarters text
  const getQuartersDisplayText = () => {
    if (selectedQuarters.length === 0) return 'All Quarters'
    if (selectedQuarters.length === 1) {
      const quarter = quarterOptions.find(q => q.value === selectedQuarters[0])
      return quarter ? quarter.label.split(' ')[0] : selectedQuarters[0]
    }
    return `${selectedQuarters.length} quarters selected`
  }

  // Toggle employee expansion
  const toggleEmployeeExpansion = (employeeId) => {
    setExpandedEmployees(prev => {
      const newSet = new Set(prev)
      if (newSet.has(employeeId)) {
        newSet.delete(employeeId)
      } else {
        newSet.add(employeeId)
      }
      return newSet
    })
  }

  // Toggle KRA expansion
  const toggleKRAExpansion = (employeeId, kraId) => {
    const key = `${employeeId}-${kraId}`
    setExpandedKRAs(prev => {
      const newSet = new Set(prev)
      if (newSet.has(key)) {
        newSet.delete(key)
      } else {
        newSet.add(key)
      }
      return newSet
    })
  }

  // Format date helper
  const formatDate = (dateString) => {
    if (!dateString) return 'N/A'
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }

  // Get status color helper
  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'active':
        return 'bg-green-100 text-green-800'
      case 'completed':
        return 'bg-blue-100 text-blue-800'
      case 'on-hold':
      case 'on_hold':
        return 'bg-yellow-100 text-yellow-800'
      case 'pending':
        return 'bg-red-100 text-red-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  // Render star rating
  const renderStarRating = (rating) => {
    if (!rating || rating === 0) return null
    
    const stars = []
    const fullStars = Math.floor(rating)
    const hasHalfStar = rating % 1 >= 0.5
    
    for (let i = 0; i < 5; i++) {
      if (i < fullStars) {
        stars.push(
          <span key={i} className="text-yellow-400">★</span>
        )
      } else if (i === fullStars && hasHalfStar) {
        stars.push(
          <span key={i} className="text-yellow-400">★</span>
        )
      } else {
        stars.push(
          <span key={i} className="text-gray-300">★</span>
        )
      }
    }
    
    return (
      <div className="flex items-center gap-1">
        {stars}
        <span className="text-sm text-slate-600 ml-1">({rating}/5)</span>
      </div>
    )
  }

  if (!hasPermission('kra-view')) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
        <h2 className="text-xl font-bold text-slate-900 mb-2">Access Denied</h2>
        <p className="text-slate-600">You don't have permission to view Overall KRA Allocations.</p>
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
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Filters and Actions */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200">
        <div className="p-6 border-b border-slate-200">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-slate-900">Overall KRA Allocations</h2>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 border ${
                showFilters || selectedYears.length > 0 || selectedQuarters.length > 0
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"/>
              </svg>
              Filters
              <svg className={`w-4 h-4 transition-transform duration-200 ${showFilters ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
              </svg>
            </button>
          </div>
        </div>

        {/* Expandable Filters Panel */}
        {showFilters && (
          <div className="px-6 py-4 border-b border-slate-200 bg-slate-50">
            <div className="flex items-center justify-between mb-4">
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
            <div className="p-6">
              <div className="flex flex-col md:flex-row gap-4">
                {/* Year Multi-Select */}
                <div className="flex-1">
                  <MultiSelect
                    label="Year"
                    options={yearOptions}
                    selectedValues={selectedYears}
                    onSelectionChange={setSelectedYears}
                    placeholder="All Years"
                    searchPlaceholder="Filter years..."
                  />
                </div>
                
                {/* Quarter Multi-Select */}
                <div className="flex-1">
                  <MultiSelect
                    label="Quarter"
                    options={quarterOptions}
                    selectedValues={selectedQuarters}
                    onSelectionChange={setSelectedQuarters}
                    placeholder="All Quarters"
                    searchPlaceholder="Filter quarters..."
                  />
                </div>
              </div>
              
              {/* Clear Filters Button */}
              <div className="mt-4 flex justify-end">
                <button
                  onClick={() => {
                    setSelectedYears([])
                    setSelectedQuarters([])
                  }}
                  className="text-sm text-slate-600 hover:text-slate-800 transition-colors"
                >
                  Clear all filters
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="p-6">
          <div className="flex flex-wrap items-center gap-4">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[200px]">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <svg className="h-4 w-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                </svg>
              </div>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search Employee..."
                className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              )}
            </div>

            {/* Active Filters Display */}
            {(selectedYears.length > 0 || selectedQuarters.length > 0) && (
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <span className="font-medium">Active Filters:</span>
                {selectedYears.length > 0 && (
                  <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded-md">
                    {getYearsDisplayText()}
                  </span>
                )}
                {selectedQuarters.length > 0 && (
                  <span className="px-2 py-1 bg-purple-100 text-purple-800 rounded-md">
                    {getQuartersDisplayText()}
                  </span>
                )}
              </div>
            )}

            {/* Generate Button */}
            {hasPermission('kra-edit') && (
              <button
                onClick={handleGenerateAllocations}
                disabled={generating || selectedYears.length === 0}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                  generating || selectedYears.length === 0
                    ? 'bg-blue-400 cursor-not-allowed text-white'
                    : 'bg-blue-600 text-white hover:bg-blue-700'
                }`}
              >
                {generating ? (
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    Generating...
                  </div>
                ) : (
                  'Generate Allocations'
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Allocations List */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200">
        <div className="p-6">
          {loading ? (
            <div className="flex justify-center items-center py-12">
              <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></div>
              <span className="ml-3 text-slate-600">Loading allocations...</span>
            </div>
          ) : filteredAllocations.length === 0 ? (
            <div className="text-center py-12">
              <svg className="w-12 h-12 text-slate-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
              </svg>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">No Allocations Found</h3>
              <p className="text-slate-600 mb-4">
                {searchTerm
                  ? 'No employees match your search criteria'
                  : selectedYears.length === 0 && selectedQuarters.length === 0
                    ? 'Please select at least one filter (Year or Quarter) to view allocations, or click "Generate Allocations" to create them.'
                    : 'No allocations found matching the selected filters. Click "Generate Allocations" to create them.'
                }
              </p>
              {hasPermission('kra-edit') && !searchTerm && selectedYears.length > 0 && (
                <button
                  onClick={handleGenerateAllocations}
                  disabled={generating}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
                >
                  Generate Allocations
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredAllocations.map((allocation) => {
                const employee = allocation.employee
                if (!employee) return null
                
                const employeeId = employee.id
                const isExpanded = expandedEmployees.has(employeeId)
                const kraAllocations = allocation.allocation_data?.kra_allocations || []
                const overallRating = calculateOverallRating(kraAllocations)
                
                return (
                  <div key={allocation.id} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                    {/* Employee Header */}
                    <button
                      onClick={() => toggleEmployeeExpansion(employeeId)}
                      className="w-full text-left p-5 hover:bg-slate-50 transition-colors flex justify-between items-center"
                    >
                      <div className="flex items-center gap-3">
                        <svg
                          className={`w-5 h-5 text-slate-400 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`}
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"/>
                        </svg>
                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-2">
                            <span className="text-lg font-semibold text-slate-900">
                              {employee.first_name} {employee.last_name}
                            </span>
                            <span className="text-sm text-slate-500">
                              ({employee.employee_id || `EMP-${employee.id}`})
                            </span>
                          </div>
                          {kraAllocations.length > 0 && (
                            <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs font-semibold rounded-full">
                              {kraAllocations.length} KRA{kraAllocations.length !== 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-slate-500">
                          Year: {allocation.year}
                        </span>
                        {overallRating > 0 && (
                          <div className="flex items-center gap-1">
                            <span className="text-yellow-500 text-lg">⭐</span>
                            <span className="text-lg font-semibold text-slate-900">{overallRating}</span>
                          </div>
                        )}
                      </div>
                    </button>

                    {/* Expanded Details */}
                    {isExpanded && (
                      <div className="border-t border-slate-200 bg-slate-50 p-5 space-y-3">
                        {kraAllocations.length === 0 ? (
                          <p className="text-sm text-slate-500 text-center py-4">
                            No KRA allocations found for this employee
                          </p>
                        ) : (
                          kraAllocations.map((kra, kraIndex) => {
                            const goalsCount = kra.goals?.length || 0
                            const kraKey = `${employeeId}-${kra.kra_id || kraIndex}`
                            const isKRAExpanded = expandedKRAs.has(kraKey)
                            
                            return (
                              <div key={kra.kra_id || kraIndex} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                                {/* KRA Header - Clickable to toggle goals */}
                                <button
                                  onClick={() => toggleKRAExpansion(employeeId, kra.kra_id || kraIndex)}
                                  className="w-full text-left p-4 hover:bg-slate-50 transition-colors flex justify-between items-center"
                                >
                                  <div className="flex items-center gap-3">
                                    <svg
                                      className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isKRAExpanded ? 'rotate-90' : ''}`}
                                      fill="none"
                                      stroke="currentColor"
                                      viewBox="0 0 24 24"
                                    >
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"/>
                                    </svg>
                                    <span className="font-medium text-slate-900">
                                      KRA: {kra.kra_name}
                                    </span>
                                    {goalsCount > 0 && (
                                      <span className="px-2 py-1 bg-green-100 text-green-800 text-xs font-semibold rounded-full">
                                        {goalsCount} Goal{goalsCount !== 1 ? 's' : ''}
                                      </span>
                                    )}
                                  </div>
                                  {kra.kra_rating && (
                                    <div className="flex items-center gap-2">
                                      {renderStarRating(kra.kra_rating)}
                                    </div>
                                  )}
                                </button>
                                
                                {/* Goals Table - Collapsible */}
                                {isKRAExpanded && (
                                  <div className="border-t border-slate-200 bg-slate-50">
                                    {goalsCount > 0 ? (
                                      <div className="p-3">
                                        <div className="overflow-x-auto">
                                          <table className="w-full text-xs">
                                            <thead className="bg-slate-100">
                                              <tr>
                                                <th className="px-3 py-2 text-left font-semibold text-slate-700">Goal Description</th>
                                                <th className="px-3 py-2 text-left font-semibold text-slate-700">Quarter</th>
                                                <th className="px-3 py-2 text-left font-semibold text-slate-700">Start Date</th>
                                                <th className="px-3 py-2 text-left font-semibold text-slate-700">End Date</th>
                                                <th className="px-3 py-2 text-left font-semibold text-slate-700">Status</th>
                                                <th className="px-3 py-2 text-left font-semibold text-slate-700">Weightage</th>
                                                <th className="px-3 py-2 text-left font-semibold text-slate-700">Rating</th>
                                                <th className="px-3 py-2 text-left font-semibold text-slate-700">Rated By</th>
                                              </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-200 bg-white">
                                              {kra.goals.map((goal, goalIndex) => (
                                                  <tr key={goal.goal_id || goalIndex} className="hover:bg-slate-50">
                                                    <td className="px-3 py-3">
                                                      <div className="flex items-center gap-2">
                                                        <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9"/>
                                                        </svg>
                                                        <span className="text-slate-900">{goal.goal_description}</span>
                                                      </div>
                                                    </td>
                                                    <td className="px-3 py-3">
                                                      {goal.quarter ? (
                                                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-purple-100 text-purple-800">
                                                          {goal.quarter}
                                                        </span>
                                                      ) : (
                                                        <span className="text-slate-400">N/A</span>
                                                      )}
                                                    </td>
                                                    <td className="px-3 py-3 text-slate-600">{formatDate(goal.start_date)}</td>
                                                    <td className="px-3 py-3 text-slate-600">{formatDate(goal.end_date)}</td>
                                                    <td className="px-3 py-3">
                                                      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold ${getStatusColor(goal.status)}`}>
                                                        {goal.status || 'N/A'}
                                                      </span>
                                                    </td>
                                                    <td className="px-3 py-3 text-slate-600">{goal.weightage ? `${goal.weightage}%` : '0%'}</td>
                                                    <td className="px-3 py-3">
                                                      {goal.goal_rating ? (
                                                        renderStarRating(goal.goal_rating)
                                                      ) : (
                                                        <span className="text-slate-400">Not rated</span>
                                                      )}
                                                    </td>
                                                    <td className="px-3 py-3 text-slate-600">
                                                      {goal.rated_by && goal.rated_by !== 'N/A' ? goal.rated_by : '-'}
                                                    </td>
                                                  </tr>
                                              ))}
                                            </tbody>
                                          </table>
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="p-3">
                                        <p className="text-sm text-slate-500 italic text-center">No goals assigned</p>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            )
                          })
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default OverallKRAAllocationsTab
