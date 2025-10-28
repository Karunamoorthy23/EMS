import React, { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useEmployees } from '../context/EmployeeContext.jsx'
import { getApiBaseUrl, TOKEN } from '../utils/constants.js'
import { getCookie } from '../utils/helpers.js'
import Header from '../components/Header.jsx'

const EmployeeProfile = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { getAllEmployees } = useEmployees()
  
  // State management
  const [activeTab, setActiveTab] = useState('employee-info')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  
  // Employee data
  const [employee, setEmployee] = useState(null)
  const [projects, setProjects] = useState([])
  const [skills, setSkills] = useState([])
  const [certificates, setCertificates] = useState([])
  const [kraAssignments, setKraAssignments] = useState([])
  
  // KRA expansion state
  const [expandedKras, setExpandedKras] = useState(new Set())
  const [kraGoals, setKraGoals] = useState({}) // Store goals for each KRA
  const [loadingGoals, setLoadingGoals] = useState({})
  
  // Tab switching
  const switchTab = (tabName) => {
    setActiveTab(tabName)
  }

  // Fetch employee data
  const fetchEmployeeData = async () => {
    setLoading(true)
    setError(null)
    
    try {
      const token = getCookie(TOKEN)
      const baseUrl = getApiBaseUrl()
      
      // Fetch employee details
      const employeeResponse = await fetch(`${baseUrl}/api/employees/${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (!employeeResponse.ok) {
        throw new Error(`Failed to fetch employee: ${employeeResponse.status}`)
      }
      
      const employeeData = await employeeResponse.json()
      setEmployee(employeeData.employee || employeeData)
      
      // Fetch projects for this employee (using allocations to get project data)
      const allocationsResponse = await fetch(`${baseUrl}/api/allocations?employee_id=${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (allocationsResponse.ok) {
        const allocationsData = await allocationsResponse.json()
        // Extract unique projects from allocations
        const projectMap = new Map()
        if (allocationsData.allocations && Array.isArray(allocationsData.allocations)) {
          allocationsData.allocations.forEach(allocation => {
            if (allocation.project_id && !projectMap.has(allocation.project_id)) {
              projectMap.set(allocation.project_id, {
                id: allocation.project_id,
                name: allocation.project_name || 'Unknown Project',
                allocation_percentage: allocation.allocation_percentage,
                start_date: allocation.start_date,
                end_date: allocation.end_date,
                role: allocation.role,
                status: allocation.status
              })
            }
          })
        }
        setProjects(Array.from(projectMap.values()))
      }
      
      // Fetch employee skills
      const skillsResponse = await fetch(`${baseUrl}/api/employee-skills?employee_id=${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (skillsResponse.ok) {
        const skillsData = await skillsResponse.json()
        setSkills(skillsData.employee_skills || [])
      }
      
      // Fetch employee certificate assignments
      const certificatesResponse = await fetch(`${baseUrl}/api/certificates/employee-certificates`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (certificatesResponse.ok) {
        const certificatesData = await certificatesResponse.json()
        // Filter certificates for this specific employee
        const employeeCertificates = certificatesData.employee_certificates?.filter(
          cert => cert.emp_id == id
        ) || []
        setCertificates(employeeCertificates)
      }
      
      // Fetch KRA assignments
      const kraResponse = await fetch(`${baseUrl}/api/kra-assignments/employee/${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (kraResponse.ok) {
        const kraData = await kraResponse.json()
        setKraAssignments(kraData.data?.assignments || [])
      }
      
    } catch (err) {
      console.error('Error fetching employee data:', err)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (id) {
      fetchEmployeeData()
    }
  }, [id])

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
        return 'bg-yellow-100 text-yellow-800'
      case 'pending':
        return 'bg-red-100 text-red-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  // Get skill level color helper
  const getSkillLevelColor = (level) => {
    switch (level?.toLowerCase()) {
      case 'expert':
        return 'bg-green-600'
      case 'advanced':
        return 'bg-blue-600'
      case 'intermediate':
        return 'bg-yellow-600'
      case 'beginner':
        return 'bg-red-600'
      default:
        return 'bg-gray-600'
    }
  }

  // Toggle KRA expansion
  const toggleKraExpansion = async (kraId) => {
    const newExpandedKras = new Set(expandedKras)
    
    if (newExpandedKras.has(kraId)) {
      newExpandedKras.delete(kraId)
    } else {
      newExpandedKras.add(kraId)
      // Fetch goals if not already loaded
      if (!kraGoals[kraId]) {
        await fetchKraGoals(kraId)
      }
    }
    
    setExpandedKras(newExpandedKras)
  }

  // Fetch goals for a specific KRA
  const fetchKraGoals = async (kraId) => {
    setLoadingGoals(prev => ({ ...prev, [kraId]: true }))
    
    try {
      const token = getCookie(TOKEN)
      const baseUrl = getApiBaseUrl()
      
      // Fetch all goals for this employee
      const goalsResponse = await fetch(`${baseUrl}/api/goals?employee_id=${id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (goalsResponse.ok) {
        const allGoalsData = await goalsResponse.json()
        // Filter goals by KRA ID
        const filteredGoals = allGoalsData.filter(goal => goal.kra_id === parseInt(kraId))
        setKraGoals(prev => ({ ...prev, [kraId]: filteredGoals || [] }))
      }
    } catch (err) {
      console.error('Error fetching KRA goals:', err)
    } finally {
      setLoadingGoals(prev => ({ ...prev, [kraId]: false }))
    }
  }

  // Helper to render star rating
  const renderStarRating = (rating) => {
    const stars = []
    for (let i = 0; i < 5; i++) {
      stars.push(
        <span key={i} className={i < rating ? 'text-yellow-400' : 'text-gray-300'}>
          ★
        </span>
      )
    }
    return <div className="flex gap-0.5">{stars}</div>
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-slate-600">Loading employee profile...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="text-center">
          <div className="text-red-600 text-xl mb-4">Error</div>
          <p className="text-slate-600 mb-4">{error}</p>
          <button 
            onClick={() => navigate('/workforce')}
            className="btn-primary"
          >
            Back to Workforce
          </button>
        </div>
      </div>
    )
  }

  if (!employee) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="text-center">
          <div className="text-slate-600 text-xl mb-4">Employee not found</div>
          <button 
            onClick={() => navigate('/workforce')}
            className="btn-primary"
          >
            Back to Workforce
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8 animate-fade-in">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 mb-2">Employee Profile</h1>
              <p className="text-slate-600">Comprehensive view of employee information, projects, and performance</p>
            </div>
            <div className="flex items-center gap-3">
              <button 
                onClick={() => navigate('/workforce')}
                className="btn-secondary"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"/>
                </svg>
                Back to Directory
              </button>
              <button 
                onClick={() => navigate(`/employee/${id}/edit`)}
                className="btn-primary"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                </svg>
                Edit Profile
              </button>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 mb-6">
          <div className="border-b border-slate-200">
            <nav className="flex space-x-8 px-6" aria-label="Tabs">
              <button 
                className={`tab-button ${activeTab === 'employee-info' ? 'active' : ''}`}
                onClick={() => switchTab('employee-info')}
              >
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/>
                </svg>
                Employee Info
              </button>
              <button 
                className={`tab-button ${activeTab === 'project-allocations' ? 'active' : ''}`}
                onClick={() => switchTab('project-allocations')}
              >
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/>
                </svg>
                Project Allocations
              </button>
              <button 
                className={`tab-button ${activeTab === 'skills' ? 'active' : ''}`}
                onClick={() => switchTab('skills')}
              >
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
                </svg>
                Skills
              </button>
              <button 
                className={`tab-button ${activeTab === 'certificates' ? 'active' : ''}`}
                onClick={() => switchTab('certificates')}
              >
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z"/>
                </svg>
                Certificates
              </button>
              <button 
                className={`tab-button ${activeTab === 'kra' ? 'active' : ''}`}
                onClick={() => switchTab('kra')}
              >
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
                </svg>
                KRA
              </button>
            </nav>
          </div>
        </div>

        {/* Tab Content */}
        <div className="tab-content">
          {/* Employee Info Tab */}
          {activeTab === 'employee-info' && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 animate-fade-in">
              <div className="flex items-start gap-6">
                {/* Employee Avatar */}
                <div className="w-20 h-20 bg-blue-600 rounded-2xl flex items-center justify-center text-white text-2xl font-bold">
                  {employee.first_name?.[0]}{employee.last_name?.[0]}
                </div>
                
                {/* Employee Details */}
                <div className="flex-1">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {/* Basic Information */}
                    <div className="bg-slate-50 rounded-lg p-4">
                      <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/>
                        </svg>
                        Basic Information
                      </h3>
                      <div className="space-y-3">
                        <div>
                          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Employee ID</label>
                          <p className="text-sm font-mono bg-slate-100 px-3 py-2 rounded-lg mt-1">{employee.employee_id || `EMP-${employee.id}`}</p>
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Full Name</label>
                          <p className="text-sm font-semibold text-slate-900 mt-1">{employee.first_name} {employee.last_name}</p>
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Email</label>
                          <p className="text-sm text-slate-700 mt-1">{employee.email}</p>
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Phone</label>
                          <p className="text-sm text-slate-700 mt-1">{employee.mobile_number || 'N/A'}</p>
                        </div>
                      </div>
                    </div>

                    {/* Job Information */}
                    <div className="bg-slate-50 rounded-lg p-4">
                      <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2-2v2m8 0V6a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2V8a2 2 0 012-2V6"/>
                        </svg>
                        Job Information
                      </h3>
                      <div className="space-y-3">
                        <div>
                          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Position</label>
                          <p className="text-sm font-semibold text-slate-900 mt-1">{employee.designation || 'N/A'}</p>
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Department</label>
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 mt-1">
                            {employee.department || 'N/A'}
                          </span>
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Manager</label>
                          <p className="text-sm text-slate-700 mt-1">{employee.reporting_manager_name || 'N/A'}</p>
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Location</label>
                          <p className="text-sm text-slate-700 mt-1">{employee.work_location_state || employee.city || 'N/A'}</p>
                        </div>
                      </div>
                    </div>

                    {/* Employment Details */}
                    <div className="bg-slate-50 rounded-lg p-4">
                      <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                        </svg>
                        Employment Details
                      </h3>
                      <div className="space-y-3">
                        <div>
                          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Hire Date</label>
                          <p className="text-sm text-slate-700 mt-1">{formatDate(employee.date_of_joining)}</p>
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Experience</label>
                          <p className="text-sm text-slate-700 mt-1">
                            {employee.total_experience ? 
                              `${employee.total_experience} years` : 
                              (employee.date_of_joining ? 
                                Math.floor((new Date() - new Date(employee.date_of_joining)) / (1000 * 60 * 60 * 24 * 365)) + ' years' : 
                                'N/A'
                              )
                            }
                          </p>
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Employment Type</label>
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-800 mt-1">
                            {employee.employment_type || 'Full-time'}
                          </span>
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Status</label>
                          <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-800 mt-1">
                            {employee.employee_status || 'Active'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Project Allocations Tab */}
          {activeTab === 'project-allocations' && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 animate-fade-in">
              <div className="p-6 border-b border-slate-200">
                <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/>
                  </svg>
                  Project Allocations
                </h2>
              </div>
              <div className="p-6">
                {projects.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50">
                        <tr>
                          <th className="px-4 py-3 text-left font-semibold text-slate-700">Project Name</th>
                          <th className="px-4 py-3 text-left font-semibold text-slate-700">Client</th>
                          <th className="px-4 py-3 text-left font-semibold text-slate-700">Allocation %</th>
                          <th className="px-4 py-3 text-left font-semibold text-slate-700">Duration</th>
                          <th className="px-4 py-3 text-left font-semibold text-slate-700">Status</th>
                          <th className="px-4 py-3 text-left font-semibold text-slate-700">Start Date</th>
                          <th className="px-4 py-3 text-left font-semibold text-slate-700">End Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {projects.map((project) => (
                          <tr key={project.id} className="hover:bg-slate-50">
                            <td className="px-4 py-4">
                              <div className="font-semibold text-slate-900">{project.name}</div>
                              <div className="text-xs text-slate-500">{project.type || 'Project'}</div>
                            </td>
                            <td className="px-4 py-4 text-slate-600">{project.customer_name || 'N/A'}</td>
                            <td className="px-4 py-4">
                              <div className="flex items-center gap-2">
                                <div className="w-16 h-2 bg-slate-200 rounded-full overflow-hidden">
                                  <div 
                                    className="h-full bg-blue-600 transition-all duration-300" 
                                    style={{ width: `${project.allocation_percentage || 0}%` }}
                                  ></div>
                                </div>
                                <span className="text-sm font-medium text-slate-700">{project.allocation_percentage || 0}%</span>
                              </div>
                            </td>
                            <td className="px-4 py-4 text-slate-600">
                              {project.start_date && project.end_date ? 
                                Math.ceil((new Date(project.end_date) - new Date(project.start_date)) / (1000 * 60 * 60 * 24 * 30)) + ' months' : 
                                'N/A'
                              }
                            </td>
                            <td className="px-4 py-4">
                              <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold ${getStatusColor(project.status)}`}>
                                {project.status || 'Active'}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-slate-600">{formatDate(project.start_date)}</td>
                            <td className="px-4 py-4 text-slate-600">{formatDate(project.end_date)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <svg className="w-12 h-12 text-slate-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/>
                    </svg>
                    <p className="text-slate-500">No project allocations found</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Skills Tab */}
          {activeTab === 'skills' && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 animate-fade-in">
              <div className="p-6 border-b border-slate-200">
                <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
                  </svg>
                  Technical Skills
                </h2>
              </div>
              <div className="p-6">
                {skills.length > 0 ? (
                  <div className="space-y-6">
                    {/* Skills with progress bars */}
                    <div className="space-y-4">
                      {skills.map((skill, index) => (
                        <div key={skill.id || skill.skill_id || `skill-${index}`}>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-slate-700">{skill.skill?.skill_name || skill.skill_name}</span>
                            <span className="text-sm text-slate-600">{skill.proficiency_level || 'Intermediate'}</span>
                          </div>
                          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div 
                              className={`h-full transition-all duration-300 ${getSkillLevelColor(skill.proficiency_level)}`}
                              style={{ width: `${skill.proficiency_percentage || 50}%` }}
                            ></div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Skill Tags */}
                    <div>
                      <h3 className="text-lg font-semibold text-slate-900 mb-4">All Skills</h3>
                      <div className="flex flex-wrap gap-2">
                        {skills.map((skill, index) => (
                          <span 
                            key={skill.id || skill.skill_id || `skill-tag-${index}`}
                            className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm font-semibold"
                          >
                            {skill.skill?.skill_name || skill.skill_name}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <svg className="w-12 h-12 text-slate-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
                    </svg>
                    <p className="text-slate-500">No skills found</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Certificates Tab */}
          {activeTab === 'certificates' && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 animate-fade-in">
              <div className="p-6 border-b border-slate-200">
                <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z"/>
                  </svg>
                  Certifications
                </h2>
              </div>
              <div className="p-6">
                {certificates.length > 0 ? (
                  <div className="space-y-4">
                    {certificates.map((certificate) => (
                      <div key={certificate.id} className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg">
                        <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                          <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z"/>
                          </svg>
                        </div>
                        <div className="flex-1">
                          <h4 className="font-semibold text-slate-900">{certificate.certificate?.certificate_name || 'Certificate'}</h4>
                          <p className="text-sm text-slate-600">{certificate.certificate?.issued_by || 'N/A'}</p>
                          <p className="text-xs text-slate-500">
                            Started: {formatDate(certificate.start_date)} • 
                            {certificate.expiry_date ? ` Expires: ${formatDate(certificate.expiry_date)}` : ' No Expiry'}
                          </p>
                        </div>
                        <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                          certificate.status === 'Completed' ? 'bg-green-100 text-green-800' :
                          certificate.status === 'In-Progress' ? 'bg-yellow-100 text-yellow-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {certificate.status || 'Not Started'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <svg className="w-12 h-12 text-slate-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z"/>
                    </svg>
                    <p className="text-slate-500">No certificates found</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* KRA Tab */}
          {activeTab === 'kra' && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 animate-fade-in">
              <div className="p-6 border-b border-slate-200">
                <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
                  </svg>
                  Key Result Areas (KRA) - Current Quarter
                </h2>
              </div>
              <div className="p-6">
                {kraAssignments.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50">
                        <tr>
                          <th className="px-4 py-3 text-left font-semibold text-slate-700">KRA</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {kraAssignments.map((assignment) => {
                          const isExpanded = expandedKras.has(assignment.kra_id)
                          const kraId = assignment.kra_id
                          const goals = kraGoals[kraId] || []
                          const isLoading = loadingGoals[kraId]
                          
                          return (
                            <React.Fragment key={assignment.id}>
                              <tr className="hover:bg-slate-50">
                                <td className="px-4 py-4">
                                  <div className="flex items-center gap-2">
                                    <button
                                      onClick={() => toggleKraExpansion(assignment.kra_id)}
                                      className="text-slate-600 hover:text-slate-900 transition-all duration-200 flex items-center gap-1"
                                      disabled={isLoading}
                                    >
                                      {isLoading ? (
                                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                                      ) : (
                                        <svg 
                                          className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`} 
                                          fill="none" 
                                          stroke="currentColor" 
                                          viewBox="0 0 24 24"
                                        >
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"/>
                                        </svg>
                                      )}
                                    </button>
                                    <div>
                                      <div className="font-semibold text-slate-900">{assignment.kra?.kra_name || assignment.kra_name}</div>
                                      <div className="text-xs text-slate-500">{assignment.kra?.description || assignment.description}</div>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                              
                              {/* Expanded Goals Row */}
                              {isExpanded && (
                                <tr>
                                  <td colSpan={1} className="px-4 py-4 bg-slate-50">
                                    <div className="mt-2">
                                      <h4 className="text-sm font-semibold text-slate-700 mb-3">Goals</h4>
                                      {isLoading ? (
                                        <div className="flex items-center justify-center py-4">
                                          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                                          <span className="ml-2 text-slate-600">Loading goals...</span>
                                        </div>
                                      ) : goals.length > 0 ? (
                                        <div className="overflow-x-auto">
                                          <table className="w-full text-xs">
                                            <thead className="bg-slate-100">
                                              <tr>
                                                <th className="px-3 py-2 text-left font-semibold text-slate-700">Goal Description</th>
                                                <th className="px-3 py-2 text-left font-semibold text-slate-700">Start Date</th>
                                                <th className="px-3 py-2 text-left font-semibold text-slate-700">End Date</th>
                                                <th className="px-3 py-2 text-left font-semibold text-slate-700">Status</th>
                                                <th className="px-3 py-2 text-left font-semibold text-slate-700">Rating</th>
                                              </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-200 bg-white">
                                              {goals.map((goal) => (
                                                <tr key={goal.id} className="hover:bg-slate-50">
                                                  <td className="px-3 py-3">
                                                    <div className="flex items-center gap-2">
                                                      <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9"/>
                                                      </svg>
                                                      <span className="text-slate-900">{goal.description}</span>
                                                    </div>
                                                  </td>
                                                  <td className="px-3 py-3 text-slate-600">{goal.start_date ? formatDate(goal.start_date) : 'N/A'}</td>
                                                  <td className="px-3 py-3 text-slate-600">{goal.target_date ? formatDate(goal.target_date) : 'N/A'}</td>
                                                  <td className="px-3 py-3">
                                                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold ${getStatusColor(goal.status)}`}>
                                                      {goal.status || 'N/A'}
                                                    </span>
                                                  </td>
                                                  <td className="px-3 py-3">
                                                    {goal.rating ? (
                                                      <div className="flex items-center gap-1">
                                                        {renderStarRating(goal.rating)}
                                                        <span className="text-xs text-slate-600 ml-1">({goal.rating}/5)</span>
                                                      </div>
                                                    ) : (
                                                      <span className="text-slate-400">Not rated</span>
                                                    )}
                                                  </td>
                                                </tr>
                                              ))}
                                            </tbody>
                                          </table>
                                        </div>
                                      ) : (
                                        <div className="text-center py-6 text-slate-500">
                                          <svg className="w-8 h-8 text-slate-400 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2z"/>
                                          </svg>
                                          <p>No goals found for this KRA</p>
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <svg className="w-12 h-12 text-slate-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
                    </svg>
                    <p className="text-slate-500">No KRA assignments found</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

export default EmployeeProfile
