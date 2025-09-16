import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import Header from '../components/Header.jsx'

const Skills = () => {
  const { user } = useAuth()
  const [selectedEmployee, setSelectedEmployee] = useState(null)
  const [employees, setEmployees] = useState([])
  const [skills, setSkills] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('all') // all, hard, soft, certified
  const [searchTerm, setSearchTerm] = useState('')
  const [employeeSearchTerm, setEmployeeSearchTerm] = useState('')

  // Mock data for employees
  const mockEmployees = [
    {
      id: 1,
      name: 'John Smith',
      position: 'Senior Developer',
      department: 'Engineering',
      avatar: 'JS',
      skills_count: 8,
      certifications_count: 3
    },
    {
      id: 2,
      name: 'Sarah Johnson',
      position: 'Project Manager',
      department: 'Operations',
      avatar: 'SJ',
      skills_count: 6,
      certifications_count: 2
    },
    {
      id: 3,
      name: 'Mike Chen',
      position: 'DevOps Engineer',
      department: 'Engineering',
      avatar: 'MC',
      skills_count: 10,
      certifications_count: 4
    },
    {
      id: 4,
      name: 'Emily Davis',
      position: 'UX Designer',
      department: 'Design',
      avatar: 'ED',
      skills_count: 7,
      certifications_count: 2
    },
    {
      id: 5,
      name: 'David Wilson',
      position: 'Data Analyst',
      department: 'Analytics',
      avatar: 'DW',
      skills_count: 9,
      certifications_count: 3
    }
  ]

  // Mock data for skills - this would be fetched based on selected employee
  const mockSkillsData = {
    1: [ // John Smith's skills
      {
        employee_skill_id: 1,
        skill_name: 'JavaScript',
        skill_category: 'Hard Skill',
        proficiency_level: 'Advanced',
        years_experience: 5,
        certified: true,
        certification_name: 'JavaScript Developer Certification',
        issuing_organization: 'Mozilla Developer Network',
        certification_date: '2023-06-15',
        expiry_date: '2025-06-15',
        last_assessed: '2024-01-15'
      },
      {
        employee_skill_id: 2,
        skill_name: 'React',
        skill_category: 'Hard Skill',
        proficiency_level: 'Expert',
        years_experience: 4,
        certified: true,
        certification_name: 'React Professional Certification',
        issuing_organization: 'Meta',
        certification_date: '2023-08-20',
        expiry_date: '2025-08-20',
        last_assessed: '2024-01-10'
      },
      {
        employee_skill_id: 3,
        skill_name: 'Node.js',
        skill_category: 'Hard Skill',
        proficiency_level: 'Advanced',
        years_experience: 3,
        certified: false,
        certification_name: null,
        issuing_organization: null,
        certification_date: null,
        expiry_date: null,
        last_assessed: '2023-12-15'
      },
      {
        employee_skill_id: 4,
        skill_name: 'Leadership',
        skill_category: 'Soft Skill',
        proficiency_level: 'Advanced',
        years_experience: 6,
        certified: false,
        certification_name: null,
        issuing_organization: null,
        certification_date: null,
        expiry_date: null,
        last_assessed: '2023-10-05'
      }
    ],
    2: [ // Sarah Johnson's skills
      {
        employee_skill_id: 5,
        skill_name: 'Project Management',
        skill_category: 'Soft Skill',
        proficiency_level: 'Expert',
        years_experience: 8,
        certified: true,
        certification_name: 'PMP Certification',
        issuing_organization: 'Project Management Institute',
        certification_date: '2022-12-10',
        expiry_date: '2025-12-10',
        last_assessed: '2023-12-15'
      },
      {
        employee_skill_id: 6,
        skill_name: 'Agile/Scrum',
        skill_category: 'Soft Skill',
        proficiency_level: 'Advanced',
        years_experience: 5,
        certified: true,
        certification_name: 'Certified Scrum Master',
        issuing_organization: 'Scrum Alliance',
        certification_date: '2023-03-15',
        expiry_date: '2025-03-15',
        last_assessed: '2023-11-20'
      },
      {
        employee_skill_id: 7,
        skill_name: 'Communication',
        skill_category: 'Soft Skill',
        proficiency_level: 'Expert',
        years_experience: 10,
        certified: false,
        certification_name: null,
        issuing_organization: null,
        certification_date: null,
        expiry_date: null,
        last_assessed: '2023-09-10'
      }
    ],
    3: [ // Mike Chen's skills
      {
        employee_skill_id: 8,
        skill_name: 'AWS',
        skill_category: 'Hard Skill',
        proficiency_level: 'Expert',
        years_experience: 4,
        certified: true,
        certification_name: 'AWS Solutions Architect',
        issuing_organization: 'Amazon Web Services',
        certification_date: '2023-09-15',
        expiry_date: '2026-09-15',
        last_assessed: '2024-01-05'
      },
      {
        employee_skill_id: 9,
        skill_name: 'Docker',
        skill_category: 'Hard Skill',
        proficiency_level: 'Advanced',
        years_experience: 3,
        certified: true,
        certification_name: 'Docker Certified Associate',
        issuing_organization: 'Docker Inc.',
        certification_date: '2023-07-20',
        expiry_date: '2025-07-20',
        last_assessed: '2023-12-01'
      },
      {
        employee_skill_id: 10,
        skill_name: 'Kubernetes',
        skill_category: 'Hard Skill',
        proficiency_level: 'Advanced',
        years_experience: 2,
        certified: false,
        certification_name: null,
        issuing_organization: null,
        certification_date: null,
        expiry_date: null,
        last_assessed: '2023-11-15'
      },
      {
        employee_skill_id: 11,
        skill_name: 'Python',
        skill_category: 'Hard Skill',
        proficiency_level: 'Intermediate',
        years_experience: 2,
        certified: false,
        certification_name: null,
        issuing_organization: null,
        certification_date: null,
        expiry_date: null,
        last_assessed: '2023-11-20'
      }
    ]
  }

  useEffect(() => {
    // Simulate API call for employees
    const fetchEmployees = async () => {
      setLoading(true)
      try {
        // In a real app, you would make an API call here
        // const response = await fetch('/api/employees')
        // const data = await response.json()
        
        // For now, use mock data
        await new Promise(resolve => setTimeout(resolve, 800)) // Simulate loading
        setEmployees(mockEmployees)
        // Auto-select first employee
        if (mockEmployees.length > 0) {
          setSelectedEmployee(mockEmployees[0])
        }
      } catch (err) {
        setError('Failed to fetch employees')
        console.error('Error fetching employees:', err)
      } finally {
        setLoading(false)
      }
    }

    fetchEmployees()
  }, [])

  useEffect(() => {
    // Fetch skills when employee is selected
    if (selectedEmployee) {
      const fetchEmployeeSkills = async () => {
        try {
          // In a real app, you would make an API call here
          // const response = await fetch(`/api/employee-skills/employee/${selectedEmployee.id}`)
          // const data = await response.json()
          
          // For now, use mock data
          const employeeSkills = mockSkillsData[selectedEmployee.id] || []
          setSkills(employeeSkills)
        } catch (err) {
          setError('Failed to fetch employee skills')
          console.error('Error fetching employee skills:', err)
        }
      }

      fetchEmployeeSkills()
    }
  }, [selectedEmployee])

  const filteredEmployees = employees.filter(employee => 
    employee.name.toLowerCase().includes(employeeSearchTerm.toLowerCase()) ||
    employee.position.toLowerCase().includes(employeeSearchTerm.toLowerCase()) ||
    employee.department.toLowerCase().includes(employeeSearchTerm.toLowerCase())
  )

  const filteredSkills = skills.filter(skill => {
    const matchesFilter = filter === 'all' || 
      (filter === 'hard' && skill.skill_category === 'Hard Skill') ||
      (filter === 'soft' && skill.skill_category === 'Soft Skill') ||
      (filter === 'certified' && skill.certified)
    
    const matchesSearch = skill.skill_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (skill.certification_name && skill.certification_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (skill.issuing_organization && skill.issuing_organization.toLowerCase().includes(searchTerm.toLowerCase()))
    
    return matchesFilter && matchesSearch
  })

  const getProficiencyColor = (level) => {
    switch (level) {
      case 'Beginner': return 'bg-red-100 text-red-800 border-red-200'
      case 'Intermediate': return 'bg-yellow-100 text-yellow-800 border-yellow-200'
      case 'Advanced': return 'bg-blue-100 text-blue-800 border-blue-200'
      case 'Expert': return 'bg-green-100 text-green-800 border-green-200'
      default: return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  const getCategoryColor = (category) => {
    return category === 'Hard Skill' ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-purple-50 text-purple-700 border-purple-200'
  }

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A'
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }

  const isExpiringSoon = (expiryDate) => {
    if (!expiryDate) return false
    const expiry = new Date(expiryDate)
    const now = new Date()
    const daysUntilExpiry = Math.ceil((expiry - now) / (1000 * 60 * 60 * 24))
    return daysUntilExpiry <= 90 && daysUntilExpiry > 0
  }

  const isExpired = (expiryDate) => {
    if (!expiryDate) return false
    return new Date(expiryDate) < new Date()
  }

  const getExperienceColor = (years) => {
    if (years >= 5) return 'text-green-600'
    if (years >= 3) return 'text-blue-600'
    if (years >= 1) return 'text-yellow-600'
    return 'text-gray-600'
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 font-sans">
        <Header />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse">
            <div className="h-8 bg-slate-200 rounded w-64 mb-4"></div>
            <div className="h-4 bg-slate-200 rounded w-96 mb-8"></div>
            <div className="flex gap-6">
              <div className="w-80 h-96 bg-slate-200 rounded-lg"></div>
              <div className="flex-1 space-y-4">
                {[1, 2, 3].map(i => (
                  <div key={i} className="h-32 bg-slate-200 rounded-lg"></div>
                ))}
              </div>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-100 font-sans">
        <Header />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <div className="text-red-600 text-lg font-semibold mb-2">Error Loading Data</div>
            <p className="text-slate-600">{error}</p>
            <button 
              onClick={() => window.location.reload()} 
              className="btn-primary mt-4"
            >
              Try Again
            </button>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-100 font-sans">
      <Header />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header Section */}
        <div className="mb-8 animate-fade-in">
          <h1 className="page-title">Skills & Certifications</h1>
          <p className="page-subtitle">View and manage employee skills and certifications across the organization</p>
        </div>

        <div className="flex flex-col lg:flex-row gap-6 animate-slide-in">
          {/* Employee List Sidebar */}
          <div className="w-full lg:w-80 flex-shrink-0">
            <div className="card p-6 sticky top-24">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-slate-900">Employees</h2>
                <span className="text-sm text-slate-500">{filteredEmployees.length} total</span>
              </div>
              
              {/* Employee Search */}
              <div className="relative mb-4">
                <input
                  type="text"
                  placeholder="Search employees..."
                  value={employeeSearchTerm}
                  onChange={(e) => setEmployeeSearchTerm(e.target.value)}
                  className="input-field pl-10 text-sm"
                />
                <svg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                </svg>
              </div>

              {/* Employee List */}
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {filteredEmployees.map((employee) => (
                  <button
                    key={employee.id}
                    onClick={() => setSelectedEmployee(employee)}
                    className={`w-full p-3 rounded-lg text-left transition-all duration-200 hover:bg-slate-50 ${
                      selectedEmployee?.id === employee.id 
                        ? 'bg-blue-50 border-2 border-blue-200 shadow-sm' 
                        : 'border border-transparent hover:border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`avatar avatar-sm ${
                        selectedEmployee?.id === employee.id ? 'bg-blue-600' : 'bg-slate-500'
                      }`}>
                        <span className="text-xs font-semibold">{employee.avatar}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-slate-900 truncate">{employee.name}</p>
                        <p className="text-sm text-slate-600 truncate">{employee.position}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-slate-500">{employee.department}</span>
                          <span className="text-xs text-blue-600">•</span>
                          <span className="text-xs text-slate-500">{employee.skills_count} skills</span>
                          {employee.certifications_count > 0 && (
                            <>
                              <span className="text-xs text-slate-500">•</span>
                              <span className="text-xs text-emerald-600">{employee.certifications_count} certs</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Main Content Area */}
          <div className="flex-1 min-w-0">
            {selectedEmployee ? (
              <>
                {/* Selected Employee Header */}
                <div className="card p-6 mb-6">
                  <div className="flex items-center gap-4">
                    <div className="avatar avatar-lg bg-blue-600">
                      <span className="text-xl font-semibold">{selectedEmployee.avatar}</span>
                    </div>
                    <div>
                      <h2 className="text-2xl font-bold text-slate-900">{selectedEmployee.name}</h2>
                      <p className="text-slate-600">{selectedEmployee.position} • {selectedEmployee.department}</p>
                      <div className="flex items-center gap-4 mt-2">
                        <span className="text-sm text-slate-500">
                          {skills.length} skills • {skills.filter(s => s.certified).length} certified
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Filters and Search */}
                <div className="card p-6 mb-6">
                  <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setFilter('all')}
                        className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                          filter === 'all' 
                            ? 'bg-blue-600 text-white shadow-sm' 
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        All Skills
                      </button>
                      <button
                        onClick={() => setFilter('hard')}
                        className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                          filter === 'hard' 
                            ? 'bg-blue-600 text-white shadow-sm' 
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        Hard Skills
                      </button>
                      <button
                        onClick={() => setFilter('soft')}
                        className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                          filter === 'soft' 
                            ? 'bg-blue-600 text-white shadow-sm' 
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        Soft Skills
                      </button>
                      <button
                        onClick={() => setFilter('certified')}
                        className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                          filter === 'certified' 
                            ? 'bg-blue-600 text-white shadow-sm' 
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        Certified Only
                      </button>
                    </div>

                    {/* Search */}
                    <div className="relative w-full sm:w-80">
                      <input
                        type="text"
                        placeholder="Search skills or certifications..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="input-field pl-10"
                      />
                      <svg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Skills Grid */}
                <div className="space-y-4">
                  {filteredSkills.length === 0 ? (
                    <div className="card p-12 text-center">
                      <svg className="w-16 h-16 text-slate-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
                      </svg>
                      <h3 className="text-lg font-semibold text-slate-900 mb-2">No Skills Found</h3>
                      <p className="text-slate-600">
                        {searchTerm ? 'Try adjusting your search terms' : 'No skills match the selected filter'}
                      </p>
                    </div>
                  ) : (
                    filteredSkills.map((skill) => (
                      <div key={skill.employee_skill_id} className="card p-6 hover-lift group">
                        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                          {/* Skill Info */}
                          <div className="flex-1">
                            <div className="flex items-center gap-3 mb-3">
                              <h3 className="text-xl font-semibold text-slate-900 group-hover:text-blue-600 transition-colors">
                                {skill.skill_name}
                              </h3>
                              <span className={`px-3 py-1 rounded-full text-xs font-medium border ${getCategoryColor(skill.skill_category)}`}>
                                {skill.skill_category}
                              </span>
                              <span className={`px-3 py-1 rounded-full text-xs font-medium border ${getProficiencyColor(skill.proficiency_level)}`}>
                                {skill.proficiency_level}
                              </span>
                              {skill.years_experience && (
                                <span className={`text-sm font-medium ${getExperienceColor(skill.years_experience)}`}>
                                  {skill.years_experience} years
                                </span>
                              )}
                            </div>
                            
                            {/* Certification Info */}
                            {skill.certified && skill.certification_name && (
                              <div className="bg-gradient-to-r from-emerald-50 to-green-50 border border-emerald-200 rounded-xl p-4 mb-4">
                                <div className="flex items-center gap-2 mb-3">
                                  <div className="w-8 h-8 bg-emerald-100 rounded-full flex items-center justify-center">
                                    <svg className="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z"/>
                                    </svg>
                                  </div>
                                  <span className="font-semibold text-emerald-800">Certified</span>
                                  {isExpired(skill.expiry_date) && (
                                    <span className="bg-red-100 text-red-800 px-2 py-1 rounded-full text-xs font-medium">
                                      Expired
                                    </span>
                                  )}
                                  {isExpiringSoon(skill.expiry_date) && !isExpired(skill.expiry_date) && (
                                    <span className="bg-yellow-100 text-yellow-800 px-2 py-1 rounded-full text-xs font-medium">
                                      Expiring Soon
                                    </span>
                                  )}
                                </div>
                                <div className="space-y-2">
                                  <p className="text-emerald-800 font-semibold">{skill.certification_name}</p>
                                  {skill.issuing_organization && (
                                    <p className="text-emerald-700 text-sm">Issued by: {skill.issuing_organization}</p>
                                  )}
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                                    <div className="bg-white/50 rounded-lg p-2">
                                      <span className="font-medium text-emerald-800">Certified:</span>
                                      <p className="text-emerald-700">{formatDate(skill.certification_date)}</p>
                                    </div>
                                    <div className="bg-white/50 rounded-lg p-2">
                                      <span className="font-medium text-emerald-800">Expires:</span>
                                      <p className="text-emerald-700">{formatDate(skill.expiry_date)}</p>
                                    </div>
                                    <div className="bg-white/50 rounded-lg p-2">
                                      <span className="font-medium text-emerald-800">Last Assessed:</span>
                                      <p className="text-emerald-700">{formatDate(skill.last_assessed)}</p>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Non-certified skills */}
                            {!skill.certified && (
                              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                                <div className="flex items-center gap-2 mb-2">
                                  <div className="w-6 h-6 bg-slate-200 rounded-full flex items-center justify-center">
                                    <svg className="w-3 h-3 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
                                    </svg>
                                  </div>
                                  <span className="font-semibold text-slate-700">Skill Assessment</span>
                                </div>
                                <p className="text-slate-600 text-sm">
                                  Last assessed: {formatDate(skill.last_assessed)}
                                </p>
                              </div>
                            )}
                          </div>

                          {/* Actions */}
                          <div className="flex gap-2 lg:flex-col">
                            <button className="btn-secondary text-sm flex-1 lg:flex-none">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                              </svg>
                              Edit
                            </button>
                            <button className="btn-primary text-sm flex-1 lg:flex-none">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                              </svg>
                              Add Certification
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Summary Stats */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
                  <div className="card p-4 text-center">
                    <div className="text-xl font-bold text-slate-900 mb-1">{skills.length}</div>
                    <div className="text-sm text-slate-600">Total Skills</div>
                  </div>
                  <div className="card p-4 text-center">
                    <div className="text-xl font-bold text-emerald-600 mb-1">
                      {skills.filter(s => s.certified).length}
                    </div>
                    <div className="text-sm text-slate-600">Certified</div>
                  </div>
                  <div className="card p-4 text-center">
                    <div className="text-xl font-bold text-blue-600 mb-1">
                      {skills.filter(s => s.skill_category === 'Hard Skill').length}
                    </div>
                    <div className="text-sm text-slate-600">Hard Skills</div>
                  </div>
                  <div className="card p-4 text-center">
                    <div className="text-xl font-bold text-purple-600 mb-1">
                      {skills.filter(s => s.skill_category === 'Soft Skill').length}
                    </div>
                    <div className="text-sm text-slate-600">Soft Skills</div>
                  </div>
                </div>
              </>
            ) : (
              <div className="card p-12 text-center">
                <svg className="w-16 h-16 text-slate-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/>
                </svg>
                <h3 className="text-lg font-semibold text-slate-900 mb-2">Select an Employee</h3>
                <p className="text-slate-600">Choose an employee from the list to view their skills and certifications</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

export default Skills
