import React, { useState, useEffect, useMemo, useCallback } from 'react'
import Header from '../components/Header.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { getCookie } from '../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '../utils/constants.js'

// CSS for animations
const animationStyles = `
  @keyframes fade-in {
    from {
      opacity: 0;
      transform: translateY(-10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  
  .animate-fade-in {
    animation: fade-in 0.2s ease-out;
  }
  
  .tab-content {
    transition: opacity 0.15s ease-in-out;
  }
  
  .tab-content.loading {
    opacity: 0.7;
  }
  
  .tab-content.loaded {
    opacity: 1;
  }
`


// Customer Project Creation/Edit Modal
const CustomerProjectModal = ({ isOpen, onClose, onSave, employees, editingCustomer, isCreating, isUpdating }) => {
  const [formData, setFormData] = useState({
    customer_name: '',
    customer_email: '',
    customer_phone: '',
    description: ''
  })

  const [errors, setErrors] = useState({})

  // Populate form data when editing
  useEffect(() => {
    if (editingCustomer) {
      setFormData({
        customer_name: editingCustomer.name || '',
        customer_email: editingCustomer.email || '',
        customer_phone: editingCustomer.phone || '',
        description: editingCustomer.description || ''
      })
    } else {
      setFormData({
        customer_name: '',
        customer_email: '',
        customer_phone: '',
        description: ''
      })
    }
    setErrors({})
  }, [editingCustomer])

  const handleInputChange = (e) => {
    const { name, value } = e.target
    let processedValue = value
    
    // Format phone number - only allow digits and limit to 10
    if (name === 'customer_phone') {
      const digitsOnly = value.replace(/\D/g, '')
      processedValue = digitsOnly.slice(0, 10)
    }
    
    setFormData(prev => ({
      ...prev,
      [name]: processedValue
    }))
    
    // Clear error when user starts typing
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }))
    }
  }

  const validateForm = () => {
    const newErrors = {}
    
    if (!formData.customer_name.trim()) {
      newErrors.customer_name = 'Customer name is required'
    }
    
    // Email validation
    if (!formData.customer_email.trim()) {
      newErrors.customer_email = 'Customer email is required'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.customer_email)) {
      newErrors.customer_email = 'Please enter a valid email address'
    }
    
    // Phone validation - must be exactly 10 digits
    if (!formData.customer_phone.trim()) {
      newErrors.customer_phone = 'Customer phone is required'
    } else if (!/^\d{10}$/.test(formData.customer_phone.replace(/\D/g, ''))) {
      newErrors.customer_phone = 'Phone number must be exactly 10 digits'
    }
    
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    
    if (validateForm()) {
      onSave(formData)
      // Reset form
      setFormData({
        customer_name: '',
        customer_email: '',
        customer_phone: '',
        description: ''
      })
      setErrors({})
    }
  }

  const handleClose = () => {
    setFormData({
      customer_name: '',
      customer_email: '',
      customer_phone: '',
      description: ''
    })
    setErrors({})
    onClose()
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-slate-900">
              {editingCustomer ? 'Edit Customer' : 'Add Customer Project'}
            </h2>
            <button
              onClick={handleClose}
              className="text-slate-400 hover:text-slate-600 transition-colors"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
              </svg>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Customer Information Section */}
            <div className="bg-slate-50 rounded-lg p-4">
              <h3 className="text-lg font-semibold text-slate-900 mb-4">Customer Information</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Customer Name *
                  </label>
                  <input
                    type="text"
                    name="customer_name"
                    value={formData.customer_name}
                    onChange={handleInputChange}
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                      errors.customer_name ? 'border-red-300' : 'border-slate-300'
                    }`}
                    placeholder="Enter customer name"
                  />
                  {errors.customer_name && (
                    <p className="mt-1 text-sm text-red-600">{errors.customer_name}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Customer Email *
                  </label>
                  <input
                    type="email"
                    name="customer_email"
                    value={formData.customer_email}
                    onChange={handleInputChange}
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                      errors.customer_email ? 'border-red-300' : 'border-slate-300'
                    }`}
                    placeholder="Enter customer email"
                  />
                  {errors.customer_email && (
                    <p className="mt-1 text-sm text-red-600">{errors.customer_email}</p>
                  )}
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Customer Phone *
                  </label>
                  <input
                    type="tel"
                    name="customer_phone"
                    value={formData.customer_phone}
                    onChange={handleInputChange}
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                      errors.customer_phone ? 'border-red-300' : 'border-slate-300'
                    }`}
                    placeholder="Enter 10-digit phone number"
                    maxLength="10"
                  />
                  {errors.customer_phone && (
                    <p className="mt-1 text-sm text-red-600">{errors.customer_phone}</p>
                  )}
                  {!errors.customer_phone && formData.customer_phone && (
                    <p className="mt-1 text-sm text-slate-500">
                      {formData.customer_phone.length}/10 digits
                    </p>
                  )}
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Description
                  </label>
                  <textarea
                    name="description"
                    value={formData.description}
                    onChange={handleInputChange}
                    rows={3}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Enter customer description"
                  />
                </div>
              </div>
            </div>


            {/* Action Buttons */}
            <div className="flex justify-end gap-3 pt-4">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isCreating || isUpdating}
                className="px-6 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {(isCreating || isUpdating) && (
                  <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                )}
                {editingCustomer ? (isUpdating ? 'Updating...' : 'Update Customer') : (isCreating ? 'Creating...' : 'Create Project')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}

const CustomerProjects = () => {
  const { isAuthenticated } = useAuth()
  const [searchTerm, setSearchTerm] = useState('')
  const [projects, setProjects] = useState([])
  const [allProjects, setAllProjects] = useState([])
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState(null)
  const [isCreating, setIsCreating] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [expandedCustomers, setExpandedCustomers] = useState(new Set())

  // Fetch data
  const fetchData = useCallback(async () => {
    if (!isAuthenticated()) {
      setError('Please log in to view customer projects')
      setLoading(false)
      return
    }

    const token = getCookie(TOKEN)
    if (!token) {
      setError('Authentication token not found')
      setLoading(false)
      return
    }

    try {
      setLoading(true)
      setError(null)
      
      const baseUrl = getApiBaseUrl()
      
      // Fetch customers, employees, and projects
      const [customersResponse, employeesResponse, projectsResponse] = await Promise.all([
        fetch(`${baseUrl}/api/customers`, {
          headers: { 
            'Authorization': `Bearer ${token}`, 
            'Content-Type': 'application/json' 
          }
        }),
        fetch(`${baseUrl}/api/employees`, {
          headers: { 
            'Authorization': `Bearer ${token}`, 
            'Content-Type': 'application/json' 
          }
        }),
        fetch(`${baseUrl}/api/projects`, {
          headers: { 
            'Authorization': `Bearer ${token}`, 
            'Content-Type': 'application/json' 
          }
        })
      ])
      
      if (!customersResponse.ok) {
        throw new Error('Failed to fetch customers')
      }
      if (!employeesResponse.ok) {
        throw new Error('Failed to fetch employees')
      }
      if (!projectsResponse.ok) {
        throw new Error('Failed to fetch projects')
      }
      
      const customersData = await customersResponse.json()
      const employeesData = await employeesResponse.json()
      const projectsData = await projectsResponse.json()
      
      setProjects(customersData.customers || [])
      setAllProjects(projectsData.projects || [])
      setEmployees(employeesData.employees || [])
      
    } catch (err) {
      console.error('Error fetching data:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Create customer project
  const handleCreateProject = async (projectData) => {
    const token = getCookie(TOKEN)
    if (!token) return

    try {
      setIsCreating(true)
      const baseUrl = getApiBaseUrl()
      
      // First, create the customer
      const customerResponse = await fetch(`${baseUrl}/api/customers`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: projectData.customer_name,
          email: projectData.customer_email,
          phone: projectData.customer_phone,
          description: projectData.description
        })
      })

      if (!customerResponse.ok) {
        throw new Error('Failed to create customer')
      }

      const customerData = await customerResponse.json()
      const customerId = customerData.customer.id

      // Then, create the project linked to this customer
      const projectResponse = await fetch(`${baseUrl}/api/projects`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: `${projectData.customer_name} - Customer Project`, // Auto-generate project name
          description: projectData.description, // Include description
          customer_id: customerId, // Link to the customer
          project_type: 'Customer Project', // Set as customer project
          custom_project_type: 'Staff Augmented', // Default custom project type
          status: 'Planning', // Default status
          priority: 'Medium', // Default priority
          project_tab: 'active'
        })
      })

      if (!projectResponse.ok) {
        throw new Error('Failed to create project')
      }

      // Refresh customers list
      await fetchData()
      setShowCreateModal(false)
    } catch (err) {
      console.error('Error creating customer project:', err)
      setError(err.message)
    } finally {
      setIsCreating(false)
    }
  }

  // Edit customer
  const handleEditCustomer = (customer) => {
    setEditingCustomer(customer)
    setShowEditModal(true)
  }

  // Update customer
  const handleUpdateCustomer = async (customerData) => {
    const token = getCookie(TOKEN)
    if (!token) return

    try {
      setIsUpdating(true)
      const baseUrl = getApiBaseUrl()
      
      const response = await fetch(`${baseUrl}/api/customers/${editingCustomer.id}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: customerData.customer_name,
          email: customerData.customer_email,
          phone: customerData.customer_phone,
          description: customerData.description
        })
      })

      if (!response.ok) {
        throw new Error('Failed to update customer')
      }

      // Refresh customers list
      await fetchData()
      setShowEditModal(false)
      setEditingCustomer(null)
    } catch (err) {
      console.error('Error updating customer:', err)
      setError(err.message)
    } finally {
      setIsUpdating(false)
    }
  }

  // Delete customer
  const handleDeleteCustomer = async (customerId) => {
    if (!window.confirm('Are you sure you want to delete this customer? This will also delete all their projects.')) {
return
    }

    const token = getCookie(TOKEN)
    if (!token) return

    try {
      setIsDeleting(true)
      const baseUrl = getApiBaseUrl()
      
      const response = await fetch(`${baseUrl}/api/customers/${customerId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        const errorData = await response.json()
        
        // Handle specific error for live projects
        if (errorData.code === 'HAS_LIVE_PROJECTS') {
          setError(`Cannot delete customer. Customer has ${errorData.live_projects_count} live project(s). Please complete or cancel all projects before deleting the customer.`)
        } else {
          throw new Error(errorData.error || 'Failed to delete customer')
        }
        return
      }

      // Refresh customers list
      await fetchData()
    } catch (err) {
      console.error('Error deleting customer:', err)
      setError(err.message)
    } finally {
      setIsDeleting(false)
    }
  }

  // Toggle customer expansion
  const toggleCustomerExpansion = (customerId) => {
    const newExpanded = new Set(expandedCustomers)
    if (newExpanded.has(customerId)) {
      newExpanded.delete(customerId)
    } else {
      newExpanded.add(customerId)
    }
    setExpandedCustomers(newExpanded)
  }

  // Get projects for a specific customer
  const getCustomerProjects = (customerId) => {
    return allProjects.filter(project => project.customer_id === customerId)
  }

  // Filter customers based on search
  const filteredCustomers = useMemo(() => {
    // Filter customers (all customers are customer projects)
    let filtered = projects

    // Search filter
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase()
      filtered = filtered.filter(customer => 
        customer.name?.toLowerCase().includes(searchLower) ||
        customer.email?.toLowerCase().includes(searchLower) ||
        customer.description?.toLowerCase().includes(searchLower)
      )
    }

    return filtered
  }, [projects, searchTerm])

  // Memoize customer statistics
  const customerStats = useMemo(() => {
    const totalCustomers = projects.length
    const totalProjects = projects.reduce((sum, customer) => {
      return sum + (customer.project_count || 0)
    }, 0)

    return { totalCustomers, totalProjects }
  }, [projects])

  // Format currency
  const formatCurrency = useCallback((amount) => {
    if (!amount) return '$0'
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount)
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <LoadingSpinner message="Loading customer projects..." fullScreen={false} />
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="text-red-800">Error: {error}</div>
            <button 
              onClick={fetchData}
              className="mt-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <style>{animationStyles}</style>
      <Header />
      
      <div className="w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header Section */}
        <div className="mb-8">    
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Customer Projects</h1>
          <p className="text-slate-600 text-md">Manage and track all customer projects with enhanced visibility and control</p>
        </div>

        {/* Main Content */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          {/* Header Panel */}
          <div className="px-6 py-4 border-b border-slate-200">
            <div className="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-4">
              {/* Search Bar */}
              <div className="flex items-center gap-3">
                <div className="flex items-center bg-white border border-slate-300 rounded-lg px-3 py-2 min-w-[300px]">
                  <svg className="w-4 h-4 text-slate-400 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                  </svg>
                  <input
                    type="text"
                    placeholder="Search projects, customers, owners..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="flex-1 outline-none text-sm"
                  />
                </div>
              </div>
              
              {/* Summary Cards */}
              <div className="flex gap-4">
                <div className="bg-blue-50 rounded-lg px-4 py-2 border border-blue-200">
                  <div className="text-sm font-medium text-blue-600">Total Customers</div>
                  <div className="text-lg font-bold text-blue-900">{customerStats.totalCustomers}</div>
                </div>
                <div className="bg-green-50 rounded-lg px-4 py-2 border border-green-200">
                  <div className="text-sm font-medium text-green-600">Total Projects</div>
                  <div className="text-lg font-bold text-green-900">{customerStats.totalProjects}</div>
                </div>
              </div>
            </div>
          </div>


          {/* Projects List Header */}
          <div className="px-6 py-4 border-b border-slate-200">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                Customers ({filteredCustomers.length} customers)
              </h2>
              <button
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"/>
                </svg>
                Add Customer Project
              </button>
            </div>
          </div>

          {/* Customer Projects Table */}
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    CUSTOMER NAME
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    EMAIL
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    PHONE NUMBER
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    PROJECT COUNT
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    ACTIONS
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="px-6 py-12 text-center text-slate-500">
                      No customers found
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((customer) => {
                    const customerProjects = getCustomerProjects(customer.id)
                    const isExpanded = expandedCustomers.has(customer.id)
                    
                    return (
                      <React.Fragment key={customer.id}>
                        {/* Customer Row */}
                        <tr className="hover:bg-slate-50">
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => toggleCustomerExpansion(customer.id)}
                                className="text-slate-400 hover:text-slate-600 transition-colors"
                                title={isExpanded ? "Collapse" : "Expand"}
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
                              <div>
                                <div className="text-sm font-medium text-slate-900">{customer.name}</div>
                                <div className="text-sm text-slate-500">{customer.description || 'No description'}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                            {customer.email}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                            {customer.phone || 'N/A'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                            <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                              {customerProjects.length} project{customerProjects.length !== 1 ? 's' : ''}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                            <div className="flex items-center gap-2">
                              <button 
                                onClick={() => handleEditCustomer(customer)}
                                className="text-blue-600 hover:text-blue-900" 
                                title="Edit Customer"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                                </svg>
                              </button>
                              <button 
                                onClick={() => handleDeleteCustomer(customer.id)}
                                disabled={isDeleting}
                                className="text-red-600 hover:text-red-900 disabled:opacity-50 disabled:cursor-not-allowed" 
                                title="Delete Customer"
                              >
                                {isDeleting ? (
                                  <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                  </svg>
                                ) : (
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                                  </svg>
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                        
                        {/* Expanded Projects Row */}
                        {isExpanded && (
                          <tr className="bg-slate-50">
                            <td colSpan="5" className="px-6 py-4">
                              <div className="ml-6">
                                <h4 className="text-sm font-medium text-slate-700 mb-3">Projects for {customer.name}</h4>
                                {customerProjects.length === 0 ? (
                                  <p className="text-sm text-slate-500">No projects found for this customer.</p>
                                ) : (
                                  <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                                    <table className="w-full">
                                      <thead className="bg-slate-50">
                                        <tr>
                                          <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                            PROJECT
                                          </th>
                                          <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                            STATUS
                                          </th>
                                          <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                            PRIORITY
                                          </th>
                                          <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                            PROJECT MANAGER
                                          </th>
                                          <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                            TIMELINE
                                          </th>
                                          <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                            BUDGET
                                          </th>
                                          <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                            TEAM
                                          </th>
                                          <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                            UTILIZATION
                                          </th>
                                        </tr>
                                      </thead>
                                      <tbody className="bg-white divide-y divide-slate-200">
                                        {customerProjects.map((project) => {
                                          const projectManager = employees.find(emp => emp.id === project.project_manager_id)
                                          
                                          return (
                                            <tr key={project.id} className="hover:bg-slate-50">
                                              <td className="px-4 py-3 whitespace-nowrap">
                                                <div>
                                                  <div className="text-sm font-medium text-slate-900">{project.name}</div>
                                                  <div className="text-sm text-slate-500">{project.description || 'N/A'}</div>
                                                  {project.custom_project_type && (
                                                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-purple-100 text-purple-800 mt-1">
                                                      {project.custom_project_type}
                                                    </span>
                                                  )}
                                                </div>
                                              </td>
                                              <td className="px-4 py-3 whitespace-nowrap">
                                                <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                                                  project.status === 'Active' ? 'bg-green-100 text-green-800' :
                                                  project.status === 'Planning' ? 'bg-yellow-100 text-yellow-800' :
                                                  project.status === 'Completed' ? 'bg-blue-100 text-blue-800' :
                                                  'bg-gray-100 text-gray-800'
                                                }`}>
                                                  {project.status}
                                                </span>
                                              </td>
                                              <td className="px-4 py-3 whitespace-nowrap">
                                                <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                                                  project.priority === 'High' ? 'bg-orange-100 text-orange-800' :
                                                  project.priority === 'Urgent' ? 'bg-red-100 text-red-800' :
                                                  project.priority === 'Low' ? 'bg-green-100 text-green-800' :
                                                  'bg-yellow-100 text-yellow-800'
                                                }`}>
                                                  {project.priority}
                                                </span>
                                              </td>
                                              <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-900">
                                                {projectManager ? `${projectManager.first_name} ${projectManager.last_name}` : 'N/A'}
                                              </td>
                                              <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-900">
                                                {project.start_date && project.end_date 
                                                  ? `${new Date(project.start_date).toLocaleDateString()} - ${new Date(project.end_date).toLocaleDateString()}`
                                                  : 'N/A'
                                                }
                                              </td>
                                              <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-900">
                                                <div>{project.budget ? `$${project.budget.toLocaleString()}` : 'N/A'}</div>
                                                <div className="text-slate-500">Spent: ${(project.spent_budget || 0).toLocaleString()}</div>
                                              </td>
                                              <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-900">
                                                0 members
                                              </td>
                                              <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-900">
                                                <div>Avg: 0.0%</div>
                                                <div className="w-full bg-gray-200 rounded-full h-1.5 mt-1">
                                                  <div className="bg-gray-400 h-1.5 rounded-full" style={{width: '0%'}}></div>
                                                </div>
                                              </td>
                                            </tr>
                                          )
                                        })}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Customer Project Creation Modal */}
        <CustomerProjectModal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onSave={handleCreateProject}
          employees={employees}
          editingCustomer={null}
          isCreating={isCreating}
          isUpdating={isUpdating}
        />

        {/* Customer Edit Modal */}
        <CustomerProjectModal
          isOpen={showEditModal}
          onClose={() => {
            setShowEditModal(false)
            setEditingCustomer(null)
          }}
          onSave={handleUpdateCustomer}
          employees={employees}
          editingCustomer={editingCustomer}
          isCreating={isCreating}
          isUpdating={isUpdating}
        />
      </div>
    </div>
  )
}

export default CustomerProjects
