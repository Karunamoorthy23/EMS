import React, { useState, useEffect, useMemo, memo } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from 'recharts'
import MultiSelect from '../components/MultiSelect.jsx'

const SkillsAnalysis = memo(({ 
  skills, 
  employeeSkills, 
  employees, 
  analysisType, 
  setAnalysisType,
  // Filter props for Skills Matrix
  parentSkillCategories = [],
  departments = [],
  uniqueLocations = [],
  getFilteredSkillsForMatrix = [],
  // Filter states
  skillsMatrixSkillsParentCategoryFilter = [],
  setSkillsMatrixSkillsParentCategoryFilter,
  skillsMatrixSkillsFilter = [],
  setSkillsMatrixSkillsFilter,
  skillsMatrixSkillLevelFilter = [],
  setSkillsMatrixSkillLevelFilter,
  skillsMatrixCertifiedFilter = 'All',
  setSkillsMatrixCertifiedFilter,
  skillsMatrixDepartmentFilter = [],
  setSkillsMatrixDepartmentFilter,
  skillsMatrixLocationFilter = [],
  setSkillsMatrixLocationFilter,
  skillsMatrixStatusFilter = ['Active'],
  setSkillsMatrixStatusFilter
}) => {
  const [selectedSkillId, setSelectedSkillId] = useState(null)
  const [showFilters, setShowFilters] = useState(false)

  // Filter employees based on selected filters
  const filteredEmployees = useMemo(() => {
    return employees.filter(employee => {
      // Filter by department (multi-select)
      const matchesDepartment = skillsMatrixDepartmentFilter.length === 0 || 
                               skillsMatrixDepartmentFilter.includes(employee.department)
      
      // Filter by location (multi-select)
      const matchesLocation = skillsMatrixLocationFilter.length === 0 || 
                             skillsMatrixLocationFilter.includes(employee.city || employee.location)
      
      // Filter by employee status (multi-select)
      const matchesStatus = skillsMatrixStatusFilter.length === 0 || 
                           skillsMatrixStatusFilter.includes(employee.employee_status || 'Active')
      
      return matchesDepartment && matchesLocation && matchesStatus
    })
  }, [
    employees,
    skillsMatrixDepartmentFilter, 
    skillsMatrixLocationFilter, 
    skillsMatrixStatusFilter
  ])

  // Filter employeeSkills based on all selected filters
  const filteredEmployeeSkills = useMemo(() => {
    const filteredEmployeeIds = new Set(filteredEmployees.map(emp => emp.id))
    
    return employeeSkills.filter(empSkill => {
      // Filter by employee (department, location, status, assign status)
      if (!filteredEmployeeIds.has(empSkill.emp_id)) {
        return false
      }

      // Filter by selected skills
      if (skillsMatrixSkillsFilter.length > 0) {
        const skill = skills.find(s => s.skill_id === empSkill.skill_id)
        if (!skill || !skillsMatrixSkillsFilter.includes(skill.skill_name)) {
          return false
        }
      }

      // Filter by skill level
      if (skillsMatrixSkillLevelFilter.length > 0) {
        if (!skillsMatrixSkillLevelFilter.includes(empSkill.proficiency_level)) {
          return false
        }
      }

      // Filter by skills parent category
      if (skillsMatrixSkillsParentCategoryFilter.length > 0) {
        const skill = skills.find(s => s.skill_id === empSkill.skill_id)
        if (!skill) return false
        
        // Handle "Others" category
        if (skillsMatrixSkillsParentCategoryFilter.includes('Others')) {
          if (skill.parent_skill && skill.parent_skill.trim() !== '') {
            return false
          }
        } else {
          if (!skill.parent_skill || !skillsMatrixSkillsParentCategoryFilter.includes(skill.parent_skill)) {
            return false
          }
        }
      }

      // Filter by certified status
      if (skillsMatrixCertifiedFilter !== 'All') {
        if (skillsMatrixCertifiedFilter === 'Certified' && !empSkill.certified) {
          return false
        } else if (skillsMatrixCertifiedFilter === 'Not Certified' && empSkill.certified) {
          return false
        }
      }

      return true
    })
  }, [
    employeeSkills,
    filteredEmployees,
    skills,
    skillsMatrixSkillsFilter,
    skillsMatrixSkillLevelFilter,
    skillsMatrixSkillsParentCategoryFilter,
    skillsMatrixCertifiedFilter
  ])

  // Calculate histogram data: skills with employee count (using filtered data)
  const histogramData = useMemo(() => {
    if (!skills || !filteredEmployeeSkills) return []

    // Count employees per skill from filtered data
    const skillCountMap = {}
    filteredEmployeeSkills.forEach(empSkill => {
      if (!skillCountMap[empSkill.skill_id]) {
        skillCountMap[empSkill.skill_id] = 0
      }
      skillCountMap[empSkill.skill_id]++
    })

    // Filter skills based on selected filters
    let filteredSkills = skills

    // Filter by skills parent category
    if (skillsMatrixSkillsParentCategoryFilter.length > 0) {
      filteredSkills = filteredSkills.filter(skill => {
        if (skillsMatrixSkillsParentCategoryFilter.includes('Others')) {
          return !skill.parent_skill || skill.parent_skill.trim() === ''
        }
        return skill.parent_skill && skillsMatrixSkillsParentCategoryFilter.includes(skill.parent_skill)
      })
    }

    // Filter by selected skills
    if (skillsMatrixSkillsFilter.length > 0) {
      filteredSkills = filteredSkills.filter(skill => 
        skillsMatrixSkillsFilter.includes(skill.skill_name)
      )
    }

    // Create data array with skill names and counts (only for filtered skills that have employee count)
    const data = filteredSkills
      .filter(skill => skillCountMap[skill.skill_id] > 0) // Only show skills that have employees
      .map(skill => ({
        skill_id: skill.skill_id,
        skill_name: skill.skill_name,
        employee_count: skillCountMap[skill.skill_id] || 0
      }))

    // Sort by employee count descending
    return data.sort((a, b) => b.employee_count - a.employee_count)
  }, [skills, filteredEmployeeSkills, skillsMatrixSkillsParentCategoryFilter, skillsMatrixSkillsFilter])

  // Calculate pie chart data (using filtered data)
  const pieChartData = useMemo(() => {
    if (!filteredEmployeeSkills || !skills) return []

    // If a skill is selected, show proficiency level distribution for that skill
    if (selectedSkillId) {
      const proficiencyCounts = {
        'Expert': 0,
        'Advanced': 0,
        'Intermediate': 0,
        'Beginner': 0
      }

      filteredEmployeeSkills.forEach(empSkill => {
        if (empSkill.skill_id === selectedSkillId && empSkill.proficiency_level) {
          const level = empSkill.proficiency_level
          if (proficiencyCounts.hasOwnProperty(level)) {
            proficiencyCounts[level]++
          }
        }
      })

      // Convert to array format for pie chart
      const colors = {
        'Expert': '#22C55E',      // Green
        'Advanced': '#3B82F6',    // Blue
        'Intermediate': '#F59E0B', // Yellow
        'Beginner': '#EF4444'     // Red
      }

      return Object.entries(proficiencyCounts)
        .filter(([_, count]) => count > 0)
        .map(([level, count]) => ({
          name: level,
          value: count,
          fill: colors[level] || '#94A3B8'
        }))
    } else {
      // Show all skills by employee count (from filtered data)
      const skillCountMap = {}
      filteredEmployeeSkills.forEach(empSkill => {
        if (!skillCountMap[empSkill.skill_id]) {
          skillCountMap[empSkill.skill_id] = 0
        }
        skillCountMap[empSkill.skill_id]++
      })

      // Filter skills based on selected filters
      let filteredSkills = skills

      // Filter by skills parent category
      if (skillsMatrixSkillsParentCategoryFilter.length > 0) {
        filteredSkills = filteredSkills.filter(skill => {
          if (skillsMatrixSkillsParentCategoryFilter.includes('Others')) {
            return !skill.parent_skill || skill.parent_skill.trim() === ''
          }
          return skill.parent_skill && skillsMatrixSkillsParentCategoryFilter.includes(skill.parent_skill)
        })
      }

      // Filter by selected skills
      if (skillsMatrixSkillsFilter.length > 0) {
        filteredSkills = filteredSkills.filter(skill => 
          skillsMatrixSkillsFilter.includes(skill.skill_name)
        )
      }

      // Get top 10 skills by employee count (only from filtered skills)
      const skillCounts = filteredSkills
        .filter(skill => skillCountMap[skill.skill_id] > 0) // Only show skills that have employees
        .map(skill => ({
          skill_id: skill.skill_id,
          skill_name: skill.skill_name,
          count: skillCountMap[skill.skill_id] || 0
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10)

      // Color palette for pie chart
      const colors = [
        '#3B82F6', // Blue
        '#10B981', // Green
        '#F59E0B', // Yellow
        '#EF4444', // Red
        '#8B5CF6', // Purple
        '#EC4899', // Pink
        '#22C55E', // Emerald
        '#FB923C', // Orange
        '#06B6D4', // Cyan
        '#84CC16'  // Lime
      ]

      return skillCounts.map((item, index) => ({
        name: item.skill_name,
        value: item.count,
        fill: colors[index % colors.length]
      }))
    }
  }, [filteredEmployeeSkills, skills, selectedSkillId, skillsMatrixSkillsParentCategoryFilter, skillsMatrixSkillsFilter])

  // Custom tooltip for histogram
  const HistogramTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload
      return (
        <div className="bg-slate-800 text-white p-3 rounded-lg shadow-lg border border-slate-600">
          <p className="font-semibold">{data.skill_name}</p>
          <p className="text-green-300">Employee Count: {data.employee_count}</p>
        </div>
      )
    }
    return null
  }

  // Custom tooltip for pie chart
  const PieTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload
      return (
        <div className="bg-slate-800 text-white p-3 rounded-lg shadow-lg border border-slate-600">
          <p className="font-semibold">{data.name}</p>
          <p className="text-green-300">Employee Count: {data.value}</p>
        </div>
      )
    }
    return null
  }

  // Handle bar click in histogram
  const handleBarClick = (data) => {
    if (data && data.skill_id) {
      // Toggle selection - if same skill clicked, deselect
      if (selectedSkillId === data.skill_id) {
        setSelectedSkillId(null)
      } else {
        setSelectedSkillId(data.skill_id)
      }
    }
  }

  // Get selected skill name
  const selectedSkillName = useMemo(() => {
    if (!selectedSkillId) return null
    const skill = skills.find(s => s.skill_id === selectedSkillId)
    return skill ? skill.skill_name : null
  }, [selectedSkillId, skills])

  // Calculate chart width based on number of skills
  const chartWidth = useMemo(() => {
    const minWidth = 800
    const barWidth = 60 // Minimum width per bar
    const calculatedWidth = histogramData.length * barWidth
    return Math.max(minWidth, calculatedWidth)
  }, [histogramData.length])

  return (
    <div>
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-200">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-medium font-semibold text-slate-900">Skills Analysis Dashboard</h2>
            <p className="text-sm text-slate-600 mt-1">
              {selectedSkillId 
                ? `Proficiency distribution for: ${selectedSkillName}`
                : 'Comprehensive analysis of skills distribution across employees'
              }
            </p>
          </div>
          <div className="flex items-center gap-3">
            {/* Toggle Buttons */}
            <div className="flex gap-2">
              <button
                onClick={() => setAnalysisType('skills')}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 border ${
                  analysisType === 'skills'
                    ? 'bg-green-700 text-white border-green-700 shadow-md'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                Skills Analysis
              </button>
              <button
                onClick={() => setAnalysisType('certificate')}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 border ${
                  analysisType === 'certificate'
                    ? 'bg-green-700 text-white border-green-700 shadow-md'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                Certificate Analysis
              </button>
            </div>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 border ${
                showFilters ||
                skillsMatrixDepartmentFilter.length > 0 ||
                skillsMatrixLocationFilter.length > 0 ||
                skillsMatrixSkillsParentCategoryFilter.length > 0 ||
                skillsMatrixSkillsFilter.length > 0 ||
                skillsMatrixSkillLevelFilter.length > 0 ||
                skillsMatrixCertifiedFilter !== 'All' ||
                (skillsMatrixStatusFilter.length > 0 && !(skillsMatrixStatusFilter.length === 1 && skillsMatrixStatusFilter.includes('Active')))
                  ? 'bg-green-700 text-white border-green-700 shadow-md'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <svg className="w-4 h-4 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.207A1 1 0 013 6.5V4z"/>
              </svg>
              Filters
            </button>
            {selectedSkillId && (
              <button
                onClick={() => setSelectedSkillId(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Clear Selection
              </button>
            )}
          </div>
        </div>
        
        {/* Filter Options Panel */}
        {showFilters && (
          <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 animate-fade-in">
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
            
            {/* Filter Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 relative" style={{ zIndex: 40 }}>
              <MultiSelect
                label="Skills Parent"
                options={[
                  ...parentSkillCategories.map(category => ({ value: category, label: category })),
                  { value: 'Others', label: 'Others' }
                ]}
                selectedValues={skillsMatrixSkillsParentCategoryFilter}
                onSelectionChange={(values) => {
                  if (setSkillsMatrixSkillsParentCategoryFilter) {
                    setSkillsMatrixSkillsParentCategoryFilter(values)
                    if (values.length > 0) {
                      const filteredSkills = skills.filter(skill => {
                        if (values.includes('Others')) {
                          return !skill.parent_skill || skill.parent_skill.trim() === ''
                        }
                        return skill.parent_skill && values.includes(skill.parent_skill)
                      }).map(skill => skill.skill_name)
                      
                      if (setSkillsMatrixSkillsFilter) {
                        setSkillsMatrixSkillsFilter(prev => 
                          prev.filter(skillName => filteredSkills.includes(skillName))
                        )
                      }
                    }
                  }
                }}
                placeholder="All Categories"
                searchPlaceholder="Filter categories..."
              />

              <MultiSelect
                label="Skills"
                options={getFilteredSkillsForMatrix.map(skill => ({ value: skill.skill_name, label: skill.skill_name }))}
                selectedValues={skillsMatrixSkillsFilter}
                onSelectionChange={setSkillsMatrixSkillsFilter}
                placeholder="All Skills"
                searchPlaceholder="Filter skills..."
              />
              
              <MultiSelect
                label="Skill Level"
                options={[
                  { value: 'Beginner', label: 'Beginner' },
                  { value: 'Intermediate', label: 'Intermediate' },
                  { value: 'Advanced', label: 'Advanced' },
                  { value: 'Expert', label: 'Expert' }
                ]}
                selectedValues={skillsMatrixSkillLevelFilter}
                onSelectionChange={setSkillsMatrixSkillLevelFilter}
                placeholder="All Levels"
                searchPlaceholder="Filter skill levels..."
              />

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Certified
                </label>
                <select
                  value={skillsMatrixCertifiedFilter}
                  onChange={(e) => setSkillsMatrixCertifiedFilter && setSkillsMatrixCertifiedFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 text-sm"
                >
                  <option value="All">All</option>
                  <option value="Certified">Certified</option>
                  <option value="Not Certified">Not Certified</option>
                </select>
              </div>

              <MultiSelect
                label="Department"
                options={departments.map(dept => ({ value: dept, label: dept }))}
                selectedValues={skillsMatrixDepartmentFilter}
                onSelectionChange={setSkillsMatrixDepartmentFilter}
                placeholder="All Departments"
                searchPlaceholder="Filter departments..."
              />

              <MultiSelect
                label="Location"
                options={uniqueLocations.map(location => ({ value: location, label: location }))}
                selectedValues={skillsMatrixLocationFilter}
                onSelectionChange={setSkillsMatrixLocationFilter}
                placeholder="All Locations"
                searchPlaceholder="Filter locations..."
              />

              <MultiSelect
                label="Status"
                options={[
                  { value: 'Active', label: 'Active' },
                  { value: 'Inactive', label: 'Inactive' },
                  { value: 'Resigned', label: 'Resigned' },
                  { value: 'Terminated', label: 'Terminated' }
                ]}
                selectedValues={skillsMatrixStatusFilter}
                onSelectionChange={setSkillsMatrixStatusFilter}
                placeholder="All Status"
                searchPlaceholder="Filter status..."
              />
            </div>
            
            {/* Clear All Filters Button */}
            {(skillsMatrixDepartmentFilter.length > 0 || 
              skillsMatrixLocationFilter.length > 0 ||
              skillsMatrixSkillsParentCategoryFilter.length > 0 || 
              skillsMatrixSkillsFilter.length > 0 ||
              skillsMatrixSkillLevelFilter.length > 0 ||
              skillsMatrixCertifiedFilter !== 'All' ||
              (skillsMatrixStatusFilter.length > 0 && !(skillsMatrixStatusFilter.length === 1 && skillsMatrixStatusFilter.includes('Active')))) && (
                <div className="flex justify-end mt-4">
                  <button
                    onClick={() => {
                      setSkillsMatrixDepartmentFilter && setSkillsMatrixDepartmentFilter([])
                      setSkillsMatrixLocationFilter && setSkillsMatrixLocationFilter([])
                      setSkillsMatrixSkillsParentCategoryFilter && setSkillsMatrixSkillsParentCategoryFilter([])
                      setSkillsMatrixSkillsFilter && setSkillsMatrixSkillsFilter([])
                      setSkillsMatrixSkillLevelFilter && setSkillsMatrixSkillLevelFilter([])
                      setSkillsMatrixCertifiedFilter && setSkillsMatrixCertifiedFilter('All')
                      setSkillsMatrixStatusFilter && setSkillsMatrixStatusFilter(['Active'])
                    }}
                    className="text-sm text-blue-600 hover:text-blue-800 font-medium transition-colors duration-200"
                  >
                    Clear all filters
                  </button>
                </div>
              )}
          </div>
        )}
      </div>

      {/* Charts Section */}
      <div className="px-6 pt-4 pb-6 space-y-6">
        
        {/* Histogram Chart */}
        <div className="bg-gradient-to-br from-slate-50 to-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center mb-6">
              <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center mr-3">
                <svg className="w-5 h-5 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <h3 className="text-medium font-semibold text-slate-900">Skills Distribution</h3>
            </div>
            <div className="h-80 overflow-x-auto overflow-y-hidden">
              <div style={{ minWidth: `${chartWidth}px`, height: '320px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={histogramData}
                    margin={{ top: 20, right: 30, left: 20, bottom: 100 }}
                    barCategoryGap="10%"
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="skill_name"
                    tick={{ fontSize: 8, fill: '#64748b' }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      angle={-45}
                      textAnchor="end"
                      height={100}
                      interval={0}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: '#64748b' }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      label={{ value: 'Employee Count', angle: -90, position: 'insideLeft', style: { textAnchor: 'middle', fill: '#64748b' } }}
                    />
                    <Tooltip content={<HistogramTooltip />} />
                    <Bar
                      dataKey="employee_count"
                      radius={[4, 4, 0, 0]}
                      stroke="#1e293b"
                      strokeWidth={1}
                      fill="#3B82F6"
                      onClick={handleBarClick}
                      style={{ cursor: 'pointer' }}
                    >
                      {histogramData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={selectedSkillId === entry.skill_id ? '#10B981' : '#3B82F6'}
                          opacity={selectedSkillId && selectedSkillId !== entry.skill_id ? 0.5 : 1}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-2 text-center">
              Click on a bar to view proficiency distribution for that skill
            </p>
          </div>

          {/* Pie Chart */}
          <div className="bg-gradient-to-br from-slate-50 to-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center mb-4">
              <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center mr-3">
                <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
                </svg>
              </div>
              <h3 className="text-medium font-semibold text-slate-900">
                {selectedSkillId ? 'Proficiency Level Distribution' : 'Top Skills by Employee Count'}
              </h3>
            </div>
            <div className="h-64 mb-4">
              {pieChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieChartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={selectedSkillId ? 50 : 50}
                      outerRadius={selectedSkillId ? 100 : 100}
                      dataKey="value"
                      label={false}
                    >
                      {pieChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip content={<PieTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-slate-500">
                  <p>No data available</p>
                </div>
              )}
            </div>
            {/* Custom Legend */}
            {pieChartData.length > 0 && (
              <div className="border-t border-slate-200 pt-4">
                <div className="flex flex-wrap gap-x-6 gap-y-2 justify-center">
                  {pieChartData.map((entry, index) => (
                    <div key={`legend-${index}`} className="flex items-center gap-2">
                      <div 
                        className="w-3 h-3 rounded-full flex-shrink-0" 
                        style={{ backgroundColor: entry.fill }}
                      />
                      <span className="text-xs text-slate-700">
                        {entry.name.length > 25 ? entry.name.substring(0, 25) + '...' : entry.name} ({entry.value})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

        {/* Summary Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-gradient-to-br from-green-50 to-green-100 p-6 rounded-xl border border-green-200 shadow-sm">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-12 h-12 bg-green-200 rounded-xl flex items-center justify-center shadow-sm">
                  <svg className="w-6 h-6 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-green-700">Total Skills</p>
                <p className="text-2xl font-bold text-green-900">{skills?.length || 0}</p>
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-6 rounded-xl border border-blue-200 shadow-sm">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-12 h-12 bg-blue-200 rounded-xl flex items-center justify-center shadow-sm">
                  <svg className="w-6 h-6 text-blue-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-blue-700">Total Skill Assignments</p>
                <p className="text-2xl font-bold text-blue-900">{filteredEmployeeSkills?.length || 0}</p>
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-br from-purple-50 to-purple-100 p-6 rounded-xl border border-purple-200 shadow-sm">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-12 h-12 bg-purple-200 rounded-xl flex items-center justify-center shadow-sm">
                  <svg className="w-6 h-6 text-purple-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-purple-700">Average Skills per Employee</p>
                <p className="text-2xl font-bold text-purple-900">
                  {filteredEmployees?.length > 0 
                    ? ((filteredEmployeeSkills?.length || 0) / filteredEmployees.length).toFixed(1)
                    : '0'
                  }
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
})

SkillsAnalysis.displayName = 'SkillsAnalysis'

export default SkillsAnalysis

