import React, { useState, useEffect, useRef } from 'react'

const KRAForm = ({ 
  isOpen, 
  onClose, 
  onSubmit, 
  editingKRA = null, 
  loading = false,
  existingKRAs = []
}) => {
  const [formData, setFormData] = useState({
    kraTitle: '',
    department: '',
    role: '',
    impact: 'Low',
    description: '',
    expectations: ['']
  })

  const [errors, setErrors] = useState({})
  const [departmentSearch, setDepartmentSearch] = useState('')
  const [roleSearch, setRoleSearch] = useState('')
  const [showDepartmentDropdown, setShowDepartmentDropdown] = useState(false)
  const [showRoleDropdown, setShowRoleDropdown] = useState(false)
  const [departmentEditMode, setDepartmentEditMode] = useState(false)
  const [roleEditMode, setRoleEditMode] = useState(false)
  const departmentRef = useRef(null)
  const roleRef = useRef(null)

  // Initialize form data when editing
  useEffect(() => {
    if (editingKRA) {
      setFormData({
        kraTitle: editingKRA.kraTitle || '',
        department: editingKRA.department || '',
        role: editingKRA.role || '',
        impact: editingKRA.impact || 'Low',
        description: editingKRA.description || '',
        expectations: editingKRA.expectations && editingKRA.expectations.length > 0 
          ? editingKRA.expectations 
          : ['']
      })
      setDepartmentSearch(editingKRA.department || '')
      setRoleSearch(editingKRA.role || '')
    } else {
      // Reset form for new KRA
      setFormData({
        kraTitle: '',
        department: '',
        role: '',
        impact: 'Low',
        description: '',
        expectations: ['']
      })
      setDepartmentSearch('')
      setRoleSearch('')
    }
    setErrors({})
    setShowDepartmentDropdown(false)
    setShowRoleDropdown(false)
    setDepartmentEditMode(false)
    setRoleEditMode(false)
  }, [editingKRA, isOpen])

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (departmentRef.current && !departmentRef.current.contains(event.target)) {
        setShowDepartmentDropdown(false)
      }
      if (roleRef.current && !roleRef.current.contains(event.target)) {
        setShowRoleDropdown(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  // Dynamic departments and roles from existing KRAs
  const departments = ['', ...new Set(existingKRAs.map(kra => kra.department).filter(Boolean))].sort()
  const roles = ['', ...new Set(existingKRAs.map(kra => kra.role).filter(Boolean))].sort()

  const impacts = ['Low', 'Medium', 'High']

  // Filtered options based on search
  const filteredDepartments = departments.filter(dept => 
    dept.toLowerCase().includes(departmentSearch.toLowerCase())
  )

  const filteredRoles = roles.filter(role => 
    role.toLowerCase().includes(roleSearch.toLowerCase())
  )

  // Search handlers
  const handleDepartmentSearch = (value) => {
    setDepartmentSearch(value)
    setFormData(prev => ({ ...prev, department: value }))
    setShowDepartmentDropdown(true)
  }

  const handleRoleSearch = (value) => {
    setRoleSearch(value)
    setFormData(prev => ({ ...prev, role: value }))
    setShowRoleDropdown(true)
  }

  // Handle department input focus - show dropdown with current value
  const handleDepartmentFocus = () => {
    setShowDepartmentDropdown(true)
    setDepartmentEditMode(true)
    // If we're editing and the current value exists in the list, don't change the search
    if (editingKRA && departments.includes(formData.department)) {
      setDepartmentSearch(formData.department)
    }
  }

  // Handle role input focus - show dropdown with current value
  const handleRoleFocus = () => {
    setShowRoleDropdown(true)
    setRoleEditMode(true)
    // If we're editing and the current value exists in the list, don't change the search
    if (editingKRA && roles.includes(formData.role)) {
      setRoleSearch(formData.role)
    }
  }

  const selectDepartment = (dept) => {
    setFormData(prev => ({ ...prev, department: dept }))
    setDepartmentSearch(dept)
    setShowDepartmentDropdown(false)
    setDepartmentEditMode(false)
  }

  const selectRole = (role) => {
    setFormData(prev => ({ ...prev, role: role }))
    setRoleSearch(role)
    setShowRoleDropdown(false)
    setRoleEditMode(false)
  }

  // Add new department
  const addNewDepartment = () => {
    if (departmentSearch.trim()) {
      const dept = departmentSearch.trim()
      setFormData(prev => ({ ...prev, department: dept }))
      setDepartmentSearch(dept)
      setShowDepartmentDropdown(false)
    }
  }

  // Add new role
  const addNewRole = () => {
    if (roleSearch.trim()) {
      const role = roleSearch.trim()
      setFormData(prev => ({ ...prev, role: role }))
      setRoleSearch(role)
      setShowRoleDropdown(false)
    }
  }

  const validateForm = () => {
    const newErrors = {}

    if (!formData.kraTitle.trim()) {
      newErrors.kraTitle = 'KRA Title is required'
    }

    if (!formData.department) {
      newErrors.department = 'Department is required'
    }

    if (!formData.role) {
      newErrors.role = 'Role is required'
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
    
    const kraData = {
      ...formData,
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
              value={formData.kraTitle}
              onChange={(e) => handleInputChange('kraTitle', e.target.value)}
              className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                errors.kraTitle ? 'border-red-300' : 'border-slate-300'
              }`}
              placeholder="Enter KRA title"
              disabled={loading}
            />
            {errors.kraTitle && (
              <p className="mt-1 text-sm text-red-600">{errors.kraTitle}</p>
            )}
          </div>

          {/* Department and Role */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Department *
              </label>
              <div className="relative" ref={departmentRef}>
                <input
                  type="text"
                  value={departmentSearch}
                  onChange={(e) => handleDepartmentSearch(e.target.value)}
                  onFocus={handleDepartmentFocus}
                  placeholder="Search or type department..."
                  className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    errors.department ? 'border-red-300' : 'border-slate-300'
                  }`}
                  disabled={loading}
                />
                <div className="absolute right-3 top-1/2 transform -translate-y-1/2 flex items-center gap-1">
                  {departmentSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setDepartmentSearch('')
                        setFormData(prev => ({ ...prev, department: '' }))
                      }}
                      className="text-slate-400 hover:text-slate-600"
                      disabled={loading}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                      </svg>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowDepartmentDropdown(!showDepartmentDropdown)}
                    className="text-slate-400 hover:text-slate-600"
                    disabled={loading}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                    </svg>
                  </button>
                </div>
                
                {showDepartmentDropdown && (
                  <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                    {filteredDepartments.length > 0 ? (
                      filteredDepartments.filter(dept => dept).map(dept => (
                        <button
                          key={dept}
                          type="button"
                          onClick={() => selectDepartment(dept)}
                          className="w-full px-3 py-2 text-left hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
                        >
                          {dept}
                        </button>
                      ))
                    ) : (
                      <div className="px-3 py-2 text-slate-500 text-sm">
                        {departments.length <= 1 ? 'No departments available. Type to add new one.' : 'No departments found'}
                      </div>
                    )}
                    
                    {/* Add New Department */}
                    {departmentSearch && !departments.includes(departmentSearch) && (
                      <div className="border-t border-slate-200">
                        <button
                          type="button"
                          onClick={addNewDepartment}
                          className="w-full px-3 py-2 text-left text-blue-600 hover:bg-blue-50 focus:bg-blue-50 focus:outline-none flex items-center gap-2"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                          </svg>
                          Add "{departmentSearch}"
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
              {errors.department && (
                <p className="mt-1 text-sm text-red-600">{errors.department}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Role *
              </label>
              <div className="relative" ref={roleRef}>
                <input
                  type="text"
                  value={roleSearch}
                  onChange={(e) => handleRoleSearch(e.target.value)}
                  onFocus={handleRoleFocus}
                  placeholder="Search or type role..."
                  className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    errors.role ? 'border-red-300' : 'border-slate-300'
                  }`}
                  disabled={loading}
                />
                <div className="absolute right-3 top-1/2 transform -translate-y-1/2 flex items-center gap-1">
                  {roleSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setRoleSearch('')
                        setFormData(prev => ({ ...prev, role: '' }))
                      }}
                      className="text-slate-400 hover:text-slate-600"
                      disabled={loading}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                      </svg>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowRoleDropdown(!showRoleDropdown)}
                    className="text-slate-400 hover:text-slate-600"
                    disabled={loading}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                    </svg>
                  </button>
                </div>
                
                {showRoleDropdown && (
                  <div className="absolute z-10 w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                    {filteredRoles.length > 0 ? (
                      filteredRoles.filter(role => role).map(role => (
                        <button
                          key={role}
                          type="button"
                          onClick={() => selectRole(role)}
                          className="w-full px-3 py-2 text-left hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
                        >
                          {role}
                        </button>
                      ))
                    ) : (
                      <div className="px-3 py-2 text-slate-500 text-sm">
                        {roles.length <= 1 ? 'No roles available. Type to add new one.' : 'No roles found'}
                      </div>
                    )}
                    
                    {/* Add New Role */}
                    {roleSearch && !roles.includes(roleSearch) && (
                      <div className="border-t border-slate-200">
                        <button
                          type="button"
                          onClick={addNewRole}
                          className="w-full px-3 py-2 text-left text-blue-600 hover:bg-blue-50 focus:bg-blue-50 focus:outline-none flex items-center gap-2"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                          </svg>
                          Add "{roleSearch}"
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
              {errors.role && (
                <p className="mt-1 text-sm text-red-600">{errors.role}</p>
              )}
            </div>
          </div>

          {/* Impact */}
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

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Description *
            </label>
            <textarea
              value={formData.description}
              onChange={(e) => handleInputChange('description', e.target.value)}
              rows={4}
              className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${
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
              Expectations / KPIs / Goals *
            </label>
            <div className="space-y-3">
              {formData.expectations.map((expectation, index) => (
                <div key={index} className="flex gap-2">
                  <input
                    type="text"
                    value={expectation}
                    onChange={(e) => handleExpectationChange(index, e.target.value)}
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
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
                className="text-blue-600 hover:text-blue-800 text-sm font-medium transition-colors"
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
              className="px-4 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
