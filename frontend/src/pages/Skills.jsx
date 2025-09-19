import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import Header from '../components/Header.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import apiClient from '../utils/auth.js'

const Skills = () => {
  const { user } = useAuth()
  const [employees, setEmployees] = useState([])
  const [skills, setSkills] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All Departments')
  const [skillLevelFilter, setSkillLevelFilter] = useState('All Skill Levels')

  // Sample skills data for the matrix columns
  const sampleSkills = [
    // Hard Skills
    { id: 'java', name: 'Java', category: 'Hard Skill' },
    { id: 'python', name: 'Python', category: 'Hard Skill' },
    { id: 'javascript', name: 'JavaScript', category: 'Hard Skill' },
    { id: 'react', name: 'React', category: 'Hard Skill' },
    { id: 'aws', name: 'AWS', category: 'Hard Skill' },
    { id: 'docker', name: 'Docker', category: 'Hard Skill' },
    
    // Soft Skills
    { id: 'teamlead', name: 'Team Lead', category: 'Soft Skill' },
    { id: 'mentoring', name: 'Mentoring', category: 'Soft Skill' },
    { id: 'projectmgmt', name: 'Project Mgmt', category: 'Soft Skill' },
    { id: 'clientfacing', name: 'Client Facing', category: 'Soft Skill' },
    
    // Certifications
    { id: 'aws-solutions', name: 'AWS Solutions', category: 'Certification' },
    { id: 'aws-developer', name: 'AWS Developer', category: 'Certification' },
    { id: 'oracle-java', name: 'Oracle Java', category: 'Certification' },
    { id: 'scrum-master', name: 'Scrum Master', category: 'Certification' },
    { id: 'pmp', name: 'PMP', category: 'Certification' }
  ]

  // Sample employee data - this would come from your database
  const sampleEmployees = [
    {
      id: 1,
      first_name: 'Rajesh',
      last_name: 'Kumar',
      designation: 'Senior Developer',
      department: 'Engineering'
    },
    {
      id: 2,
      first_name: 'Priya',
      last_name: 'Sharma',
      designation: 'Team Lead',
      department: 'Engineering'
    },
    {
      id: 3,
      first_name: 'Michael',
      last_name: 'Chen',
      designation: 'DevOps Engineer',
      department: 'Engineering'
    },
    {
      id: 4,
      first_name: 'Lisa',
      last_name: 'Wong',
      designation: 'Full-Stack Developer',
      department: 'Engineering'
    },
    {
      id: 5,
      first_name: 'James',
      last_name: 'Anderson',
      designation: 'QA Engineer',
      department: 'Engineering'
    }
  ]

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
      setEmployees(employeesResponse.data.employees || sampleEmployees)
      
      // Fetch skills from your API
      const skillsResponse = await apiClient.get('/api/skills')
      setSkills(skillsResponse.data.skills || sampleSkills)
      
      } catch (err) {
      console.error('Error fetching data:', err)
      setError('Failed to load skills data')
      // Use sample data as fallback
      setEmployees(sampleEmployees)
      setSkills(sampleSkills)
      } finally {
        setLoading(false)
      }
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

  // Get unique departments for filter dropdown
  const departments = ['All Departments', ...new Set(employees.map(emp => emp.department))]

  // Calculate summary statistics
  const totalEmployees = employees.length
  const totalSkills = sampleSkills.length
  const hardSkillsCount = sampleSkills.filter(s => s.category === 'Hard Skill').length
  const softSkillsCount = sampleSkills.filter(s => s.category === 'Soft Skill').length
  const certificationsCount = sampleSkills.filter(s => s.category === 'Certification').length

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
              <button className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-all duration-200 flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                </svg>
                Manage Skills
              </button>
                    </div>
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
              <span className="text-xs text-slate-500 font-medium">
                Click any cell to edit • Popup editor • Auto-saves on Save • ESC to cancel
              </span>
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
                  <th className="bg-slate-200 border border-slate-200 p-2 text-center font-bold text-slate-700 text-xs uppercase tracking-wider min-w-16">
                    HARD SKILLS
                  </th>
                  
                  {/* Hard Skills Headers */}
                  {sampleSkills.filter(s => s.category === 'Hard Skill').map(skill => (
                    <th key={skill.id} className="bg-slate-50 border border-slate-200 p-2 text-center font-semibold text-slate-900 min-w-24 writing-mode-vertical text-orientation-mixed">
                      {skill.name}
                    </th>
                  ))}
                  
                  {/* Soft Skills Category Header */}
                  <th className="bg-slate-200 border border-slate-200 p-2 text-center font-bold text-slate-700 text-xs uppercase tracking-wider min-w-16">
                    SOFT SKILLS
                  </th>
                  
                  {/* Soft Skills Headers */}
                  {sampleSkills.filter(s => s.category === 'Soft Skill').map(skill => (
                    <th key={skill.id} className="bg-slate-50 border border-slate-200 p-2 text-center font-semibold text-slate-900 min-w-24 writing-mode-vertical text-orientation-mixed">
                      {skill.name}
                    </th>
                  ))}
                  
                  {/* Certifications Category Header */}
                  <th className="bg-slate-200 border border-slate-200 p-2 text-center font-bold text-slate-700 text-xs uppercase tracking-wider min-w-16">
                    CERTIFICATIONS
                  </th>
                  
                  {/* Certifications Headers */}
                  {sampleSkills.filter(s => s.category === 'Certification').map(skill => (
                    <th key={skill.id} className="bg-slate-50 border border-slate-200 p-2 text-center font-semibold text-slate-900 min-w-24 writing-mode-vertical text-orientation-mixed">
                      {skill.name}
                    </th>
                  ))}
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
                    <td className="bg-slate-200 border border-slate-200"></td>
                    
                    {/* Hard Skills Cells - Empty for now */}
                    {sampleSkills.filter(s => s.category === 'Hard Skill').map(skill => (
                      <td key={skill.id} className="border border-slate-200 p-2 text-center cursor-pointer hover:bg-blue-50 hover:border-blue-300 transition-all duration-200 group min-w-24">
                        <div className="text-slate-400 group-hover:text-slate-600 font-medium text-xs">-</div>
                      </td>
                    ))}
                    
                    {/* Soft Skills Category Spacer */}
                    <td className="bg-slate-200 border border-slate-200"></td>
                    
                    {/* Soft Skills Cells - Empty for now */}
                    {sampleSkills.filter(s => s.category === 'Soft Skill').map(skill => (
                      <td key={skill.id} className="border border-slate-200 p-2 text-center cursor-pointer hover:bg-blue-50 hover:border-blue-300 transition-all duration-200 group min-w-24">
                        <div className="text-slate-400 group-hover:text-slate-600 font-medium text-xs">-</div>
                      </td>
                    ))}
                    
                    {/* Certifications Category Spacer */}
                    <td className="bg-slate-200 border border-slate-200"></td>
                    
                    {/* Certifications Cells - Empty for now */}
                    {sampleSkills.filter(s => s.category === 'Certification').map(skill => (
                      <td key={skill.id} className="border border-slate-200 p-2 text-center cursor-pointer hover:bg-blue-50 hover:border-blue-300 transition-all duration-200 group min-w-24">
                        <div className="text-slate-400 group-hover:text-slate-600 font-medium text-xs">-</div>
                      </td>
                    ))}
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
                <div className="text-2xl font-bold text-blue-600 mb-1">0</div>
                <div className="text-sm text-slate-600 font-semibold">Java Experts</div>
                  </div>
              <div className="hover-lift">
                <div className="text-2xl font-bold text-blue-600 mb-1">0</div>
                <div className="text-sm text-slate-600 font-semibold">Team Leads</div>
                    </div>
              <div className="hover-lift">
                <div className="text-2xl font-bold text-blue-600 mb-1">0%</div>
                <div className="text-sm text-slate-600 font-semibold">Skills Coverage</div>
                  </div>
              <div className="hover-lift">
                <div className="text-2xl font-bold text-blue-600 mb-1">0</div>
                <div className="text-sm text-slate-600 font-semibold">Valid Certs</div>
                </div>
              <div className="hover-lift">
                <div className="text-2xl font-bold text-blue-600 mb-1">0</div>
                <div className="text-sm text-slate-600 font-semibold">Skills Gaps</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Skills