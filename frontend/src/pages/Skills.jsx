import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import Header from '../components/Header.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import apiClient from '../utils/auth.js'

const Skills = () => {
  const { user } = useAuth()
  const [employees, setEmployees] = useState([])
  const [skills, setSkills] = useState([])
  const [employeeSkills, setEmployeeSkills] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All Departments')
  const [skillLevelFilter, setSkillLevelFilter] = useState('All Skill Levels')
  const [categoryFilter, setCategoryFilter] = useState('All Categories')
  
  // Modal states
  const [showSkillModal, setShowSkillModal] = useState(false)
  const [showEmployeeSkillModal, setShowEmployeeSkillModal] = useState(false)
  const [editingSkill, setEditingSkill] = useState(null)
  const [editingEmployeeSkill, setEditingEmployeeSkill] = useState(null)
  const [selectedEmployee, setSelectedEmployee] = useState(null)
  const [selectedSkill, setSelectedSkill] = useState(null)
  
  // Form states
  const [skillForm, setSkillForm] = useState({
    skill_name: '',
    skill_category: 'Hard Skill'
  })
  const [employeeSkillForm, setEmployeeSkillForm] = useState({
    emp_id: '',
    skill_id: '',
    proficiency_level: 'Beginner',
    certified: false,
    certification_name: '',
    certification_date: '',
    expiry_date: '',
    last_assessed: ''
  })

  useEffect(() => {
    if (user) {
      fetchData()
    }
  }, [user])

  const fetchData = async () => {
    setLoading(true)
    try {
      // Fetch employees from your API
      const employeesResponse = await apiClient.get('/api/employees')
      setEmployees(employeesResponse.data.employees || [])
      
      // Fetch skills from your API
      const skillsResponse = await apiClient.get('/api/skills')
      setSkills(skillsResponse.data.skills || [])
      
      // Fetch employee skills from your API
      const employeeSkillsResponse = await apiClient.get('/api/employee-skills')
      setEmployeeSkills(employeeSkillsResponse.data.employee_skills || [])
      
    } catch (err) {
      console.error('Error fetching data:', err)
      setError('Failed to load skills data')
    } finally {
      setLoading(false)
    }
  }

  // Skill management functions
  const handleCreateSkill = async (e) => {
    e.preventDefault()
    try {
      const response = await apiClient.post('/api/skills', skillForm)
      setSkills([...skills, response.data.skill])
      setSkillForm({ skill_name: '', skill_category: 'Hard Skill' })
      setShowSkillModal(false)
    } catch (err) {
      console.error('Error creating skill:', err)
      setError('Failed to create skill')
    }
  }

  const handleUpdateSkill = async (e) => {
    e.preventDefault()
    try {
      const response = await apiClient.put(`/api/skills/${editingSkill.skill_id}`, skillForm)
      setSkills(skills.map(skill => 
        skill.skill_id === editingSkill.skill_id ? response.data.skill : skill
      ))
      setEditingSkill(null)
      setSkillForm({ skill_name: '', skill_category: 'Hard Skill' })
      setShowSkillModal(false)
    } catch (err) {
      console.error('Error updating skill:', err)
      setError('Failed to update skill')
    }
  }

  const handleDeleteSkill = async (skillId) => {
    if (window.confirm('Are you sure you want to delete this skill?')) {
      try {
        await apiClient.delete(`/api/skills/${skillId}`)
        setSkills(skills.filter(skill => skill.skill_id !== skillId))
        setEmployeeSkills(employeeSkills.filter(es => es.skill_id !== skillId))
      } catch (err) {
        console.error('Error deleting skill:', err)
        setError('Failed to delete skill')
      }
    }
  }

  // Employee skill management functions
  const handleCreateEmployeeSkill = async (e) => {
    e.preventDefault()
    try {
      const response = await apiClient.post('/api/employee-skills', employeeSkillForm)
      setEmployeeSkills([...employeeSkills, response.data.employee_skill])
      setEmployeeSkillForm({
        emp_id: '',
        skill_id: '',
        proficiency_level: 'Beginner',
        certified: false,
        certification_name: '',
        certification_date: '',
        expiry_date: '',
        last_assessed: ''
      })
      setShowEmployeeSkillModal(false)
    } catch (err) {
      console.error('Error creating employee skill:', err)
      setError('Failed to create employee skill')
    }
  }

  const handleUpdateEmployeeSkill = async (e) => {
    e.preventDefault()
    try {
      const response = await apiClient.put(`/api/employee-skills/${editingEmployeeSkill.employee_skill_id}`, employeeSkillForm)
      setEmployeeSkills(employeeSkills.map(es => 
        es.employee_skill_id === editingEmployeeSkill.employee_skill_id ? response.data.employee_skill : es
      ))
      setEditingEmployeeSkill(null)
      setEmployeeSkillForm({
        emp_id: '',
        skill_id: '',
        proficiency_level: 'Beginner',
        certified: false,
        certification_name: '',
        certification_date: '',
        expiry_date: '',
        last_assessed: ''
      })
      setShowEmployeeSkillModal(false)
    } catch (err) {
      console.error('Error updating employee skill:', err)
      setError('Failed to update employee skill')
    }
  }

  const handleDeleteEmployeeSkill = async (employeeSkillId) => {
    if (window.confirm('Are you sure you want to delete this employee skill?')) {
      try {
        await apiClient.delete(`/api/employee-skills/${employeeSkillId}`)
        setEmployeeSkills(employeeSkills.filter(es => es.employee_skill_id !== employeeSkillId))
      } catch (err) {
        console.error('Error deleting employee skill:', err)
        setError('Failed to delete employee skill')
      }
    }
  }

  // Get employee skill for a specific employee and skill
  const getEmployeeSkill = (employeeId, skillId) => {
    return employeeSkills.find(es => es.emp_id === employeeId && es.skill_id === skillId)
  }

  // Handle cell click in the matrix
  const handleCellClick = (employee, skill) => {
    setSelectedEmployee(employee)
    setSelectedSkill(skill)
    const existingEmployeeSkill = getEmployeeSkill(employee.id, skill.skill_id)
    
    if (existingEmployeeSkill) {
      setEditingEmployeeSkill(existingEmployeeSkill)
      setEmployeeSkillForm({
        emp_id: existingEmployeeSkill.emp_id,
        skill_id: existingEmployeeSkill.skill_id,
        proficiency_level: existingEmployeeSkill.proficiency_level,
        certified: existingEmployeeSkill.certified,
        certification_name: existingEmployeeSkill.certification_name || '',
        certification_date: existingEmployeeSkill.certification_date || '',
        expiry_date: existingEmployeeSkill.expiry_date || '',
        last_assessed: existingEmployeeSkill.last_assessed || ''
      })
    } else {
      setEditingEmployeeSkill(null)
      setEmployeeSkillForm({
        emp_id: employee.id,
        skill_id: skill.skill_id,
        proficiency_level: 'Beginner',
        certified: false,
        certification_name: '',
        certification_date: '',
        expiry_date: '',
        last_assessed: ''
      })
    }
    setShowEmployeeSkillModal(true)
  }

  // Filter employees based on search and department
  const filteredEmployees = employees.filter(employee => {
    const fullName = `${employee.first_name} ${employee.last_name}`.toLowerCase()
    const matchesSearch = fullName.includes(searchTerm.toLowerCase()) ||
                         employee.designation.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesDepartment = departmentFilter === 'All Departments' || 
                             employee.department === departmentFilter
    return matchesSearch && matchesDepartment
  })

  // Filter skills based on category
  const filteredSkills = skills.filter(skill => {
    return categoryFilter === 'All Categories' || skill.skill_category === categoryFilter
  })

  // Get unique departments for filter dropdown
  const departments = ['All Departments', ...new Set(employees.map(emp => emp.department))]

  // Calculate summary statistics
  const totalEmployees = employees.length
  const totalSkills = skills.length
  const hardSkillsCount = skills.filter(s => s.skill_category === 'Hard Skill').length
  const softSkillsCount = skills.filter(s => s.skill_category === 'Soft Skill').length
  const certificationsCount = skills.filter(s => s.skill_category === 'Certification').length
  
  // Calculate skill coverage statistics
  const totalPossibleSkills = totalEmployees * totalSkills
  const assignedSkills = employeeSkills.length
  const skillsCoverage = totalPossibleSkills > 0 ? Math.round((assignedSkills / totalPossibleSkills) * 100) : 0
  
  // Count experts by skill
  const javaExperts = employeeSkills.filter(es => 
    es.skill.skill_name === 'Java' && es.proficiency_level === 'Expert'
  ).length
  
  const teamLeads = employeeSkills.filter(es => 
    es.skill.skill_name === 'Team Lead' && es.proficiency_level === 'Expert'
  ).length
  
  // Count valid certifications
  const validCerts = employeeSkills.filter(es => 
    es.certified && (!es.expiry_date || new Date(es.expiry_date) > new Date())
  ).length
  
  // Count skills gaps (employees with no skills in a category)
  const skillsGaps = 0 // This would need more complex logic to calculate actual gaps

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="w-[90%] mx-auto px-6 py-8">
          <LoadingSpinner message="Loading skills data..." fullScreen={false} />
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Header />
        <div className="w-[90%] mx-auto px-6 py-8">
          <div className="card p-6 bg-red-50 border-red-200">
            <p className="text-red-800 font-medium">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      
      <div className="w-[90%] mx-auto px-6 py-8">
        {/* Page Header */}
        <div className="mb-8 animate-fade-in">
          <h1 className="page-title">Skills & Certifications Matrix</h1>
          <p className="page-subtitle">Manage and track employee skills across the organization</p>
        </div>

        {/* Header Bar */}
        <div className="card p-6 mb-6 animate-fade-in">
          <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center justify-between">
            <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center flex-1">
              {/* Search Box */}
              <input
                type="text"
                placeholder="Search employees, skills..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full sm:w-64 px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
              />
              
              {/* Quick Filters */}
              <div className="flex gap-2">
                <select
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white min-w-32 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                >
                  {departments.map(dept => (
                    <option key={dept} value={dept}>{dept}</option>
                  ))}
                </select>
                
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white min-w-32 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                >
                  <option value="All Categories">All Categories</option>
                  <option value="Hard Skill">Hard Skills</option>
                  <option value="Soft Skill">Soft Skills</option>
                  <option value="Certification">Certifications</option>
                </select>
                
                <select
                  value={skillLevelFilter}
                  onChange={(e) => setSkillLevelFilter(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white min-w-32 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                >
                  <option value="All Skill Levels">All Skill Levels</option>
                  <option value="Expert Only">Expert Only</option>
                  <option value="Advanced+">Advanced+</option>
                  <option value="Beginner">Beginner</option>
                </select>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2">
              <button className="px-3 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition-all duration-200 flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                </svg>
                Export
              </button>
              <button className="px-3 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition-all duration-200 flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10"/>
                </svg>
                Import
              </button>
              <button 
                onClick={() => {
                  setEditingSkill(null)
                  setSkillForm({ skill_name: '', skill_category: 'Hard Skill' })
                  setShowSkillModal(true)
                }}
                className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-all duration-200 flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                </svg>
                Add Skill
              </button>
            </div>
          </div>
        </div>

        {/* Skills Management Section */}
        <div className="card p-6 mb-6 animate-fade-in">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold text-slate-900">Skills Management</h3>
            <button 
              onClick={() => {
                setEditingSkill(null)
                setSkillForm({ skill_name: '', skill_category: 'Hard Skill' })
                setShowSkillModal(true)
              }}
              className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-all duration-200 flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
              </svg>
              Add Skill
            </button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {skills.map(skill => (
              <div key={skill.skill_id} className="border border-slate-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start mb-2">
                  <h4 className="font-semibold text-slate-900">{skill.skill_name}</h4>
                  <div className="flex gap-1">
                    <button
                      onClick={() => {
                        setEditingSkill(skill)
                        setSkillForm({
                          skill_name: skill.skill_name,
                          skill_category: skill.skill_category
                        })
                        setShowSkillModal(true)
                      }}
                      className="text-blue-600 hover:text-blue-800 text-sm"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteSkill(skill.skill_id)}
                      className="text-red-600 hover:text-red-800 text-sm ml-2"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                    skill.skill_category === 'Hard Skill' ? 'bg-blue-100 text-blue-800' :
                    skill.skill_category === 'Soft Skill' ? 'bg-green-100 text-green-800' :
                    'bg-purple-100 text-purple-800'
                  }`}>
                    {skill.skill_category}
                  </span>
                  <span className="text-sm text-slate-500">
                    {employeeSkills.filter(es => es.skill_id === skill.skill_id).length} employees
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Skills Matrix Container */}
        <div className="card overflow-hidden animate-fade-in">
          {/* Matrix Header */}
          <div className="card-header">
            <div className="flex justify-between items-center">
              <span className="section-title">
                <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
                      </svg>
                Skills & Certifications Matrix 
              </span>
              <div className="flex items-center gap-4 text-xs text-slate-500 font-medium">
                <span>Click any cell to edit • Popup editor • Auto-saves on Save • ESC to cancel</span>
                <div className="flex items-center gap-2">
                  <span>Legend:</span>
                  <div className="flex items-center gap-1">
                    <div className="w-3 h-3 bg-green-100 text-green-800 rounded-full text-xs flex items-center justify-center font-semibold">E</div>
                    <span>Expert</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-3 h-3 bg-blue-100 text-blue-800 rounded-full text-xs flex items-center justify-center font-semibold">A</div>
                    <span>Advanced</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-3 h-3 bg-yellow-100 text-yellow-800 rounded-full text-xs flex items-center justify-center font-semibold">I</div>
                    <span>Intermediate</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="w-3 h-3 bg-gray-100 text-gray-800 rounded-full text-xs flex items-center justify-center font-semibold">B</div>
                    <span>Beginner</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <div className="text-green-600">✓</div>
                    <span>Certified</span>
                  </div>
                </div>
              </div>
                  </div>
                </div>

          {/* Skills Matrix Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className="bg-slate-50 border border-slate-200 p-4 text-left font-semibold text-slate-900 min-w-48 sticky left-0 z-10">
                    Employee
                  </th>
                  
                  {/* Hard Skills Category Header */}
                  {filteredSkills.filter(s => s.skill_category === 'Hard Skill').length > 0 && (
                    <>
                      <th className="bg-slate-200 border border-slate-200 p-2 text-center font-bold text-slate-700 text-xs uppercase tracking-wider min-w-16">
                        HARD SKILLS
                      </th>
                      
                      {/* Hard Skills Headers */}
                      {filteredSkills.filter(s => s.skill_category === 'Hard Skill').map(skill => (
                        <th key={skill.skill_id} className="bg-slate-50 border border-slate-200 p-2 text-center font-semibold text-slate-900 min-w-24 writing-mode-vertical text-orientation-mixed">
                          <div className="max-w-24 overflow-hidden whitespace-nowrap hover:overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
                            {skill.skill_name}
                          </div>
                        </th>
                      ))}
                    </>
                  )}
                  
                  {/* Soft Skills Category Header */}
                  {filteredSkills.filter(s => s.skill_category === 'Soft Skill').length > 0 && (
                    <>
                      <th className="bg-slate-200 border border-slate-200 p-2 text-center font-bold text-slate-700 text-xs uppercase tracking-wider min-w-16">
                        SOFT SKILLS
                      </th>
                      
                      {/* Soft Skills Headers */}
                      {filteredSkills.filter(s => s.skill_category === 'Soft Skill').map(skill => (
                        <th key={skill.skill_id} className="bg-slate-50 border border-slate-200 p-2 text-center font-semibold text-slate-900 min-w-24 writing-mode-vertical text-orientation-mixed">
                          <div className="max-w-24 overflow-hidden whitespace-nowrap hover:overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
                            {skill.skill_name}
                          </div>
                        </th>
                      ))}
                    </>
                  )}
                  
                  {/* Certifications Category Header */}
                  {filteredSkills.filter(s => s.skill_category === 'Certification').length > 0 && (
                    <>
                      <th className="bg-slate-200 border border-slate-200 p-2 text-center font-bold text-slate-700 text-xs uppercase tracking-wider min-w-16">
                        CERTIFICATIONS
                      </th>
                      
                      {/* Certifications Headers */}
                      {filteredSkills.filter(s => s.skill_category === 'Certification').map(skill => (
                        <th key={skill.skill_id} className="bg-slate-50 border border-slate-200 p-2 text-center font-semibold text-slate-900 min-w-24 writing-mode-vertical text-orientation-mixed">
                          <div className="max-w-24 overflow-hidden whitespace-nowrap hover:overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
                            {skill.skill_name}
                          </div>
                        </th>
                      ))}
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map(employee => (
                  <tr key={employee.id} className="hover:bg-slate-50 transition-colors border-b border-slate-200">
                    {/* Employee Cell */}
                    <td className="border border-slate-200 p-4 bg-slate-50 border-r-2 border-r-slate-400 sticky left-0 z-10">
                      <div className="flex items-center gap-3">
                        <div className="avatar avatar-sm bg-blue-600">
                          <span className="text-xs font-semibold">
                            {employee.first_name?.[0]}{employee.last_name?.[0]}
                          </span>
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900 text-sm">
                            {employee.first_name} {employee.last_name}
                          </div>
                          <div className="text-xs text-slate-500 font-medium">
                            {employee.designation}
                          </div>
                        </div>
                      </div>
                    </td>
                    
                    {/* Hard Skills Category Spacer */}
                    {filteredSkills.filter(s => s.skill_category === 'Hard Skill').length > 0 && (
                      <td className="bg-slate-200 border border-slate-200"></td>
                    )}
                    
                    {/* Hard Skills Cells */}
                    {filteredSkills.filter(s => s.skill_category === 'Hard Skill').map(skill => {
                      const employeeSkill = getEmployeeSkill(employee.id, skill.skill_id)
                      return (
                        <td 
                          key={skill.skill_id} 
                          onClick={() => handleCellClick(employee, skill)}
                          className="border border-slate-200 p-2 text-center cursor-pointer hover:bg-blue-50 hover:border-blue-300 transition-all duration-200 group min-w-24"
                        >
                          {employeeSkill ? (
                            <div className="flex flex-col items-center gap-1">
                              <div className={`px-2 py-1 rounded-full text-xs font-medium ${
                                employeeSkill.proficiency_level === 'Expert' ? 'bg-green-100 text-green-800' :
                                employeeSkill.proficiency_level === 'Advanced' ? 'bg-blue-100 text-blue-800' :
                                employeeSkill.proficiency_level === 'Intermediate' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-gray-100 text-gray-800'
                              }`}>
                                {employeeSkill.proficiency_level.charAt(0)}
                              </div>
                              {employeeSkill.certified && (
                                <div className="text-xs text-green-600" title="Certified">
                                  ✓
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="text-slate-400 group-hover:text-slate-600 font-medium text-xs">-</div>
                          )}
                        </td>
                      )
                    })}
                    
                    {/* Soft Skills Category Spacer */}
                    {filteredSkills.filter(s => s.skill_category === 'Soft Skill').length > 0 && (
                      <td className="bg-slate-200 border border-slate-200"></td>
                    )}
                    
                    {/* Soft Skills Cells */}
                    {filteredSkills.filter(s => s.skill_category === 'Soft Skill').map(skill => {
                      const employeeSkill = getEmployeeSkill(employee.id, skill.skill_id)
                      return (
                        <td 
                          key={skill.skill_id} 
                          onClick={() => handleCellClick(employee, skill)}
                          className="border border-slate-200 p-2 text-center cursor-pointer hover:bg-blue-50 hover:border-blue-300 transition-all duration-200 group min-w-24"
                        >
                          {employeeSkill ? (
                            <div className="flex flex-col items-center gap-1">
                              <div className={`px-2 py-1 rounded-full text-xs font-medium ${
                                employeeSkill.proficiency_level === 'Expert' ? 'bg-green-100 text-green-800' :
                                employeeSkill.proficiency_level === 'Advanced' ? 'bg-blue-100 text-blue-800' :
                                employeeSkill.proficiency_level === 'Intermediate' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-gray-100 text-gray-800'
                              }`}>
                                {employeeSkill.proficiency_level.charAt(0)}
                              </div>
                              {employeeSkill.certified && (
                                <div className="text-xs text-green-600" title="Certified">
                                  ✓
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="text-slate-400 group-hover:text-slate-600 font-medium text-xs">-</div>
                          )}
                        </td>
                      )
                    })}
                    
                    {/* Certifications Category Spacer */}
                    {filteredSkills.filter(s => s.skill_category === 'Certification').length > 0 && (
                      <td className="bg-slate-200 border border-slate-200"></td>
                    )}
                    
                    {/* Certifications Cells */}
                    {filteredSkills.filter(s => s.skill_category === 'Certification').map(skill => {
                      const employeeSkill = getEmployeeSkill(employee.id, skill.skill_id)
                      return (
                        <td 
                          key={skill.skill_id} 
                          onClick={() => handleCellClick(employee, skill)}
                          className="border border-slate-200 p-2 text-center cursor-pointer hover:bg-blue-50 hover:border-blue-300 transition-all duration-200 group min-w-24"
                        >
                          {employeeSkill ? (
                            <div className="flex flex-col items-center gap-1">
                              <div className={`px-2 py-1 rounded-full text-xs font-medium ${
                                employeeSkill.proficiency_level === 'Expert' ? 'bg-green-100 text-green-800' :
                                employeeSkill.proficiency_level === 'Advanced' ? 'bg-blue-100 text-blue-800' :
                                employeeSkill.proficiency_level === 'Intermediate' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-gray-100 text-gray-800'
                              }`}>
                                {employeeSkill.proficiency_level.charAt(0)}
                              </div>
                              {employeeSkill.certified && (
                                <div className="text-xs text-green-600" title="Certified">
                                  ✓
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="text-slate-400 group-hover:text-slate-600 font-medium text-xs">-</div>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Summary Stats */}
          <div className="bg-slate-100 border-t-2 border-slate-300 p-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-6 text-center">
              <div className="hover-lift">
                <div className="text-2xl font-bold text-blue-600 mb-1">{totalEmployees}</div>
                <div className="text-sm text-slate-600 font-semibold">Total Employees</div>
              </div>
              <div className="hover-lift">
                <div className="text-2xl font-bold text-blue-600 mb-1">{hardSkillsCount}</div>
                <div className="text-sm text-slate-600 font-semibold">Hard Skills</div>
              </div>
              <div className="hover-lift">
                <div className="text-2xl font-bold text-blue-600 mb-1">{softSkillsCount}</div>
                <div className="text-sm text-slate-600 font-semibold">Soft Skills</div>
              </div>
              <div className="hover-lift">
                <div className="text-2xl font-bold text-blue-600 mb-1">{certificationsCount}</div>
                <div className="text-sm text-slate-600 font-semibold">Certifications</div>
              </div>
              <div className="hover-lift">
                <div className="text-2xl font-bold text-blue-600 mb-1">{javaExperts}</div>
                <div className="text-sm text-slate-600 font-semibold">Java Experts</div>
              </div>
              <div className="hover-lift">
                <div className="text-2xl font-bold text-blue-600 mb-1">{teamLeads}</div>
                <div className="text-sm text-slate-600 font-semibold">Team Leads</div>
              </div>
              <div className="hover-lift">
                <div className="text-2xl font-bold text-blue-600 mb-1">{skillsCoverage}%</div>
                <div className="text-sm text-slate-600 font-semibold">Skills Coverage</div>
              </div>
              <div className="hover-lift">
                <div className="text-2xl font-bold text-blue-600 mb-1">{validCerts}</div>
                <div className="text-sm text-slate-600 font-semibold">Valid Certs</div>
              </div>
              <div className="hover-lift">
                <div className="text-2xl font-bold text-blue-600 mb-1">{skillsGaps}</div>
                <div className="text-sm text-slate-600 font-semibold">Skills Gaps</div>
              </div>
            </div>
          </div>
        </div>

        {/* Skill Management Modal */}
        {showSkillModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
              <h3 className="text-lg font-semibold mb-4">
                {editingSkill ? 'Edit Skill' : 'Add New Skill'}
              </h3>
              <form onSubmit={editingSkill ? handleUpdateSkill : handleCreateSkill}>
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Skill Name
                  </label>
                  <input
                    type="text"
                    value={skillForm.skill_name}
                    onChange={(e) => setSkillForm({...skillForm, skill_name: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                </div>
                <div className="mb-6">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Category
                  </label>
                  <select
                    value={skillForm.skill_category}
                    onChange={(e) => setSkillForm({...skillForm, skill_category: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  >
                    <option value="Hard Skill">Hard Skill</option>
                    <option value="Soft Skill">Soft Skill</option>
                    <option value="Certification">Certification</option>
                  </select>
                </div>
                <div className="flex gap-3 justify-end">
                  <button
                    type="button"
                    onClick={() => setShowSkillModal(false)}
                    className="px-4 py-2 text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                  >
                    {editingSkill ? 'Update' : 'Create'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Employee Skill Modal */}
        {showEmployeeSkillModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-semibold mb-4">
                {editingEmployeeSkill ? 'Edit Employee Skill' : 'Add Employee Skill'}
              </h3>
              <form onSubmit={editingEmployeeSkill ? handleUpdateEmployeeSkill : handleCreateEmployeeSkill}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Employee
                    </label>
                    <select
                      value={employeeSkillForm.emp_id}
                      onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, emp_id: e.target.value})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    >
                      <option value="">Select Employee</option>
                      {employees.map(emp => (
                        <option key={emp.id} value={emp.id}>
                          {emp.first_name} {emp.last_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Skill
                    </label>
                    <select
                      value={employeeSkillForm.skill_id}
                      onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, skill_id: e.target.value})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    >
                      <option value="">Select Skill</option>
                      {skills.map(skill => (
                        <option key={skill.skill_id} value={skill.skill_id}>
                          {skill.skill_name} ({skill.skill_category})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Proficiency Level
                    </label>
                    <select
                      value={employeeSkillForm.proficiency_level}
                      onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, proficiency_level: e.target.value})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    >
                      <option value="Beginner">Beginner</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                      <option value="Expert">Expert</option>
                    </select>
                  </div>
                  <div className="flex items-center">
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={employeeSkillForm.certified}
                        onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, certified: e.target.checked})}
                        className="mr-2"
                      />
                      <span className="text-sm font-medium text-slate-700">Certified</span>
                    </label>
                  </div>
                </div>

                {employeeSkillForm.certified && (
                  <>
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-slate-700 mb-2">
                        Certification Name
                      </label>
                      <input
                        type="text"
                        value={employeeSkillForm.certification_name}
                        onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, certification_name: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          Certification Date
                        </label>
                        <input
                          type="date"
                          value={employeeSkillForm.certification_date}
                          onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, certification_date: e.target.value})}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          Expiry Date
                        </label>
                        <input
                          type="date"
                          value={employeeSkillForm.expiry_date}
                          onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, expiry_date: e.target.value})}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div className="mb-6">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Last Assessed
                  </label>
                  <input
                    type="date"
                    value={employeeSkillForm.last_assessed}
                    onChange={(e) => setEmployeeSkillForm({...employeeSkillForm, last_assessed: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="flex gap-3 justify-end">
                  <button
                    type="button"
                    onClick={() => setShowEmployeeSkillModal(false)}
                    className="px-4 py-2 text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  {editingEmployeeSkill && (
                    <button
                      type="button"
                      onClick={() => handleDeleteEmployeeSkill(editingEmployeeSkill.employee_skill_id)}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
                    >
                      Delete
                    </button>
                  )}
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                  >
                    {editingEmployeeSkill ? 'Update' : 'Create'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default Skills