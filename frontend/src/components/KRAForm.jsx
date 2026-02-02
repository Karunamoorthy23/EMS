import React, { useState, useEffect, useRef, useMemo } from 'react'
import { useDepartments } from '../hooks/useKRAs.js'
import { useEmployees } from '../context/EmployeeContext.jsx'
import MultiSelect from './MultiSelect.jsx'

const KRAForm = ({ 
  isOpen, 
  onClose, 
  onSubmit, 
  editingKRA = null, 
  loading = false,
  existingKRAs = [],
  filterOptions = null, // Departments and roles from filter-cascading API
  cascadingData = null, // Department -> roles mapping for cascading
  filterOptionsLoading = false // Loading state for filter options
}) => {
  const [formData, setFormData] = useState({
    kra_title: '',
    department_id: [], // Numeric IDs when available
    department_names: [], // Department names from employees
    role: [], // Roles array
    impact: 'Low',
    year: new Date().getFullYear().toString(), // Set current year as default
    description: '',
    expectations: ['']
  })

  const [errors, setErrors] = useState({})

  // Get employees for department ID resolution (still needed for backward compatibility)
  const { getAllEmployees } = useEmployees()
  const allEmployees = getAllEmployees()

  // Use the departments hook (still needed for department ID resolution)
  const { 
    departments, 
    loading: departmentsLoading, 
    error: departmentsError,
    fetchDepartments
  } = useDepartments()

  // Fetch departments when modal opens and list is empty (for ID resolution)
  useEffect(() => {
    if (isOpen && departments.length === 0 && !departmentsLoading) {
      fetchDepartments().catch(() => {
        // allow retry on reopen
      })
    }
  }, [isOpen, departments.length, departmentsLoading, fetchDepartments])

  // Get departments from filterOptions (optimized API) or fallback to departments table/employees
  const departmentOptions = useMemo(() => {
    // Priority 1: Use filterOptions if provided (from filter-cascading API)
    if (filterOptions && filterOptions.departments && filterOptions.departments.length > 0) {
      return filterOptions.departments.map(dept => ({
        value: dept,
        label: dept
      })).sort((a, b) => a.label.localeCompare(b.label))
    }
    
    // Priority 2: Use departments table
    const deptList = (departments || [])
      .filter(dept => dept.department_name)
      .map(dept => ({
        value: dept.department_name,
        label: dept.department_name,
        id: dept.department_id
      }))
    if (deptList.length > 0) {
      return deptList.sort((a, b) => a.label.localeCompare(b.label))
    }
    
    // Priority 3: Fallback to employee departments (names only)
    return [...new Set(allEmployees.map(emp => emp.department).filter(Boolean))]
      .map(name => ({ value: name, label: name }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [filterOptions, departments, allEmployees])

  // Get roles filtered by selected departments (cascading) - use cascadingData if available
  const roleOptions = useMemo(() => {
    const selectedDeptNames = formData.department_names || []
    
    // Priority 1: Use cascadingData if provided (from filter-cascading API)
    if (cascadingData && cascadingData.department_roles) {
      if (selectedDeptNames.length === 0) {
        // If no departments selected, show all roles from filterOptions
        if (filterOptions && filterOptions.roles && filterOptions.roles.length > 0) {
          return filterOptions.roles.map(role => ({ value: role, label: role }))
        }
      } else {
        // Show only roles that belong to selected departments using cascading data
        const availableRoles = new Set()
        selectedDeptNames.forEach(dept => {
          const rolesForDept = cascadingData.department_roles[dept] || []
          rolesForDept.forEach(role => availableRoles.add(role))
        })
        
        if (availableRoles.size > 0) {
          return Array.from(availableRoles).sort().map(role => ({ value: role, label: role }))
        }
      }
    }
    
    // Priority 2: Fallback to employee-based logic
    if (selectedDeptNames.length === 0) {
      // If no departments selected, show all roles
      return [...new Set(allEmployees
        .map(emp => emp.designation || emp.title)
        .filter(Boolean)
      )].sort().map(role => ({ value: role, label: role }))
    } else {
      // Only show roles that belong to the selected departments
      return [...new Set(allEmployees
        .filter(emp => 
          emp.department && 
          selectedDeptNames.includes(emp.department) &&
          (emp.designation || emp.title)
        )
        .map(emp => emp.designation || emp.title)
        .filter(Boolean)
      )].sort().map(role => ({ value: role, label: role }))
    }
  }, [cascadingData, filterOptions, allEmployees, formData.department_names])

  // Initialize form data when editing or when modal opens
  useEffect(() => {
    if (editingKRA) {
      // Resolve department names and IDs from editingKRA
      let departmentNames = []
      if (editingKRA.departments && Array.isArray(editingKRA.departments)) {
        departmentNames = editingKRA.departments.filter(Boolean)
      } else if (editingKRA.department) {
        departmentNames = [editingKRA.department]
      } else if (editingKRA.department_id) {
        // Try to resolve names from IDs
        const rawIds = Array.isArray(editingKRA.department_id) ? editingKRA.department_id : [editingKRA.department_id]
        departmentNames = rawIds.map(id => {
          if (typeof id === 'number') {
            const deptObj = departments.find(dept => dept.department_id === id)
            return deptObj ? deptObj.department_name : null
          }
          if (typeof id === 'string') return id
          return null
        }).filter(Boolean)
      }

      // Resolve numeric IDs when possible
      const departmentIds = departmentNames.map(name => {
        const deptObj = departments.find(dept => dept.department_name === name)
        return deptObj ? deptObj.department_id : null
      }).filter(id => id !== null)
      
      // Handle role - convert to array if needed
      let roles = []
      if (editingKRA.role) {
        if (Array.isArray(editingKRA.role)) {
          roles = editingKRA.role
        } else {
          // Single value - convert to array for backward compatibility
          roles = [editingKRA.role]
        }
      }
      
      setFormData({
        kra_title: editingKRA.kra_title || editingKRA.kraTitle || '',
        department_id: departmentIds,
        department_names: departmentNames,
        role: roles,
        impact: editingKRA.impact || 'Low',
        year: editingKRA.year || new Date().getFullYear().toString(), // Default to current year if empty
        description: editingKRA.description || '',
        expectations: editingKRA.expectations && editingKRA.expectations.length > 0 
          ? editingKRA.expectations 
          : ['']
      })
    } else {
      // Reset form for new KRA only when modal first opens (not when departments change)
      setFormData({
        kra_title: '',
        department_id: [],
        department_names: [],
        role: [],
        impact: 'Low',
        year: new Date().getFullYear().toString(), // Set current year as default
        description: '',
        expectations: ['']
      })
    }
    setErrors({})
  }, [editingKRA, isOpen, departments])



  const impacts = ['Low', 'Medium', 'High']

  // YearPicker Component
  const YearPicker = ({ value, onChange }) => {
    const [isOpen, setIsOpen] = useState(false)
    const [decadeStart, setDecadeStart] = useState(() => {
      const currentYear = new Date().getFullYear()
      return Math.floor(currentYear / 12) * 12
    })
    const dropdownRef = useRef(null)

    useEffect(() => {
      const handleClickOutside = (event) => {
        if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
          setIsOpen(false)
        }
      }
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    // When opening, navigate to the decade containing the selected year
    useEffect(() => {
      if (isOpen && value) {
        const selectedYear = parseInt(value)
        const yearDecadeStart = Math.floor(selectedYear / 12) * 12
        setDecadeStart(yearDecadeStart)
      }
    }, [isOpen, value])

    // Generate years for current decade (12 years: decade start to decade start + 11)
    const getDecadeYears = () => {
      const years = []
      for (let i = 0; i < 12; i++) {
        years.push(decadeStart + i)
      }
      return years
    }

    const navigateDecade = (direction) => {
      setDecadeStart(prev => prev + (direction === 'next' ? 12 : -12))
    }

    return (
      <div ref={dropdownRef} className="relative">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`w-full px-3 py-2 text-left border rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700 bg-white flex items-center justify-between text-sm ${
            errors.year ? 'border-red-300' : 'border-slate-300'
          }`}
          disabled={loading}
        >
          <span className={value ? 'text-slate-900' : 'text-slate-500'}>
            {value || 'Select Year'}
          </span>
          <svg 
            className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} 
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
          </svg>
        </button>

        {isOpen && (
          <div className="absolute z-50 mt-1 bg-white border border-slate-300 rounded-lg shadow-lg p-3 w-[280px]">
            {/* Decade Navigation */}
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                onClick={() => navigateDecade('prev')}
                className="p-1 hover:bg-slate-100 rounded transition-colors"
              >
                <svg className="w-5 h-5 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"/>
                </svg>
              </button>
              <span className="text-sm font-medium text-slate-700">
                {decadeStart} - {decadeStart + 11}
              </span>
              <button
                type="button"
                onClick={() => navigateDecade('next')}
                className="p-1 hover:bg-slate-100 rounded transition-colors"
              >
                <svg className="w-5 h-5 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"/>
                </svg>
              </button>
            </div>

            {/* Years Grid */}
            <div className="grid grid-cols-3 gap-2">
              {getDecadeYears().map(year => (
                <button
                  key={year}
                  type="button"
                  onClick={() => {
                    onChange(year.toString())
                    setIsOpen(false)
                  }}
                  className={`px-3 py-2 text-sm rounded-lg transition-colors ${
                    value === year.toString()
                      ? 'bg-green-700 text-white font-medium'
                      : 'bg-slate-50 text-slate-700 hover:bg-green-50 hover:text-green-700'
                  }`}
                >
                  {year}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    )
  }

  // Handle department selection change (department names from employees)
  const handleDepartmentChange = (selectedDeptNames) => {
    setFormData(prev => {
      const newData = { ...prev, department_names: selectedDeptNames }
      
      // Resolve numeric department IDs when available
      const resolvedIds = selectedDeptNames.map(name => {
        const deptObj = departments.find(dept => dept.department_name === name)
        return deptObj ? deptObj.department_id : null
      }).filter(id => id !== null)
      newData.department_id = resolvedIds
      
      // Clear roles that are no longer valid for selected departments
      if (selectedDeptNames.length === 0) {
        newData.role = []
      } else {
        // Filter roles to only keep those valid for selected departments
        // Use cascadingData if available, otherwise fallback to employee-based logic
        if (cascadingData && cascadingData.department_roles) {
          const validRolesSet = new Set()
          selectedDeptNames.forEach(dept => {
            const rolesForDept = cascadingData.department_roles[dept] || []
            rolesForDept.forEach(role => validRolesSet.add(role))
          })
          const validRoles = prev.role.filter(role => validRolesSet.has(role))
          newData.role = validRoles
        } else {
          // Fallback to employee-based validation
          const validRoles = prev.role.filter(role => {
            return allEmployees.some(emp => {
              const empRole = emp.designation || emp.title
              if (empRole !== role) return false
              return emp.department && selectedDeptNames.includes(emp.department)
            })
          })
          newData.role = validRoles
        }
      }
      return newData
    })
    
    // Clear error when user makes selection
    if (errors.department) {
      setErrors(prev => ({ ...prev, department: '' }))
    }
  }

  // Handle role selection change
  const handleRoleChange = (selectedRoles) => {
    setFormData(prev => ({ ...prev, role: selectedRoles }))
    
    // Clear error when user makes selection
    if (errors.role) {
      setErrors(prev => ({ ...prev, role: '' }))
    }
  }


  const validateForm = () => {
    const newErrors = {}

    if (!formData.kra_title.trim()) {
      newErrors.kra_title = 'KRA Title is required'
    }

    if (!formData.department_names || formData.department_names.length === 0) {
      newErrors.department = 'At least one department is required'
    }

    if (!formData.role || formData.role.length === 0) {
      newErrors.role = 'At least one role is required'
    }

    if (!formData.description.trim()) {
      newErrors.description = 'Description is required'
    }

    // Validate expectations
    const validExpectations = formData.expectations.filter(exp => exp.trim() !== '')
    if (validExpectations.length === 0) {
      newErrors.expectations = 'At least one expectation is required'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    
    if (!validateForm()) {
      return
    }

    // Filter out empty expectations
    const validExpectations = formData.expectations.filter(exp => exp.trim() !== '')
    
    // Department names selected from employees
    const departmentNames = formData.department_names || []

    // Resolve numeric department IDs when available (for backend convenience)
    const resolvedDepartmentIds = departmentNames.map(name => {
      const deptObj = departments.find(dept => dept.department_name === name)
      return deptObj ? deptObj.department_id : null
    }).filter(id => id !== null)
    
    const kraData = {
      ...formData,
      department_id: resolvedDepartmentIds, // numeric IDs when available
      department_names: departmentNames, // names from departments table
      department: departmentNames.length > 0 ? departmentNames[0] : '', // backward compatibility
      expectations: validExpectations
    }

    const result = await onSubmit(kraData)
    
    if (result.success) {
      onClose()
    }
  }

  const handleInputChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))
    
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({
        ...prev,
        [field]: ''
      }))
    }
  }

  const handleExpectationChange = (index, value) => {
    const newExpectations = [...formData.expectations]
    newExpectations[index] = value
    setFormData(prev => ({
      ...prev,
      expectations: newExpectations
    }))
    
    if (errors.expectations) {
      setErrors(prev => ({
        ...prev,
        expectations: ''
      }))
    }
  }

  const addExpectation = () => {
    setFormData(prev => ({
      ...prev,
      expectations: [...prev.expectations, '']
    }))
  }

  const removeExpectation = (index) => {
    if (formData.expectations.length > 1) {
      const newExpectations = formData.expectations.filter((_, i) => i !== index)
      setFormData(prev => ({
        ...prev,
        expectations: newExpectations
      }))
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-200">
          <h3 className="text-xl font-bold text-slate-900">
            {editingKRA ? 'Edit KRA' : 'Add New KRA'}
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 transition-colors"
            disabled={loading}
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* KRA Title */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              KRA Title *
            </label>
            <input
              type="text"
              value={formData.kra_title || ''}
              onChange={(e) => handleInputChange('kra_title', e.target.value)}
              className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700 ${
                errors.kra_title ? 'border-red-300' : 'border-slate-300'
              }`}
              placeholder="Enter KRA title"
              disabled={loading}
            />
            {errors.kra_title && (
              <p className="mt-1 text-sm text-red-600">{errors.kra_title}</p>
            )}
          </div>

          {/* Department and Role */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <MultiSelect
                label="Department *"
                options={departmentOptions}
                selectedValues={formData.department_names || []}
                onSelectionChange={handleDepartmentChange}
                placeholder="Select departments..."
                searchPlaceholder="Filter departments..."
                loading={filterOptionsLoading}
              />
              {errors.department && (
                <p className="mt-1 text-sm text-red-600">{errors.department}</p>
              )}
              {departmentsError && (
                <p className="mt-1 text-sm text-red-600">{departmentsError}</p>
              )}
            </div>

            <div>
              <MultiSelect
                label="Role *"
                options={roleOptions}
                selectedValues={formData.role || []}
                onSelectionChange={handleRoleChange}
                placeholder={(formData.department_names || []).length > 0 ? "Filtered by Departments" : "Select roles..."}
                searchPlaceholder="Filter roles..."
                loading={filterOptionsLoading}
              />
              {errors.role && (
                <p className="mt-1 text-sm text-red-600">{errors.role}</p>
              )}
            </div>
          </div>

          {/* Impact and Year */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Impact Level
              </label>
              <div className="flex gap-4">
                {impacts.map(impact => (
                  <label key={impact} className="flex items-center">
                    <input
                      type="radio"
                      name="impact"
                      value={impact}
                      checked={formData.impact === impact}
                      onChange={(e) => handleInputChange('impact', e.target.value)}
                      className="mr-2"
                      disabled={loading}
                    />
                    <span className="text-sm">{impact}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Year
              </label>
              <YearPicker
                value={formData.year || ''}
                onChange={(value) => handleInputChange('year', value ? parseInt(value) : '')}
              />
              {errors.year && (
                <p className="mt-1 text-sm text-red-600">{errors.year}</p>
              )}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Description *
            </label>
            <textarea
              value={formData.description || ''}
              onChange={(e) => handleInputChange('description', e.target.value)}
              rows={4}
              className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700 ${
                errors.description ? 'border-red-300' : 'border-slate-300'
              }`}
              placeholder="Describe the KRA in detail"
              disabled={loading}
            />
            {errors.description && (
              <p className="mt-1 text-sm text-red-600">{errors.description}</p>
            )}
          </div>

          {/* Expectations */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Expectations / Outcomes *
            </label>
            <div className="space-y-3">
              {formData.expectations.map((expectation, index) => (
                <div key={index} className="flex gap-2">
                  <input
                    type="text"
                    value={expectation || ''}
                    onChange={(e) => handleExpectationChange(index, e.target.value)}
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800"
                    placeholder={`Expectation ${index + 1}`}
                    disabled={loading}
                  />
                  {formData.expectations.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeExpectation(index)}
                      className="px-3 py-2 text-red-600 hover:text-red-800 transition-colors"
                      disabled={loading}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                      </svg>
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={addExpectation}
                className="text-green-700 hover:text-green-800 text-sm font-medium transition-colors"
                disabled={loading}
              >
                + Add Another Expectation
              </button>
            </div>
            {errors.expectations && (
              <p className="mt-1 text-sm text-red-600">{errors.expectations}</p>
            )}
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-6 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-600 hover:text-slate-800 font-medium transition-colors"
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-green-700 text-white font-medium rounded-lg hover:bg-green-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={loading}
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  {editingKRA ? 'Updating...' : 'Creating...'}
                </div>
              ) : (
                editingKRA ? 'Update KRA' : 'Create KRA'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default KRAForm
