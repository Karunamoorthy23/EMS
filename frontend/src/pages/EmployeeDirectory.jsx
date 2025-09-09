import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useEmployees } from '../context/EmployeeContext.jsx'
import Header from '../components/Header.jsx'
import BulkImport from '../components/BulkImport.jsx'

const EmployeeDirectory = ({ embedded = false }) => {
  const { searchEmployees, getAllEmployees } = useEmployees()
  const [searchTerm, setSearchTerm] = useState('')
  const [filters, setFilters] = useState({
    department: '',
    location: '',
    role: ''
  })
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' })
  const [showFilters, setShowFilters] = useState(false)
  const [showBulkImportModal, setShowBulkImportModal] = useState(false)

  const allEmployees = getAllEmployees()
  
  // Get unique values for filter dropdowns
  const uniqueDepartments = [...new Set(allEmployees.map(emp => emp.department))]
  const uniqueLocations = [...new Set(allEmployees.map(emp => emp.location))]
  const uniqueRoles = ['Manager', 'Director', 'Senior', 'Junior']

  // Count active filters
  const activeFiltersCount = Object.values(filters).filter(value => value !== '').length

  // Filter and sort employees
  const filteredAndSortedEmployees = useMemo(() => {
    let filtered = searchEmployees(searchTerm, filters)

    // Apply sorting
    if (sortConfig.key) {
      filtered.sort((a, b) => {
        let aValue = a[sortConfig.key]
        let bValue = b[sortConfig.key]
        
        if (sortConfig.key === 'name') {
          aValue = `${a.firstName} ${a.lastName}`
          bValue = `${b.firstName} ${b.lastName}`
        }
        
        if (aValue < bValue) {
          return sortConfig.direction === 'asc' ? -1 : 1
        }
        if (aValue > bValue) {
          return sortConfig.direction === 'asc' ? 1 : -1
        }
        return 0
      })
    }

    return filtered
  }, [searchTerm, filters, sortConfig, searchEmployees])

  const handleSort = (key) => {
    let direction = 'asc'
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc'
    }
    setSortConfig({ key, direction })
  }

  const clearFilters = () => {
    setSearchTerm('')
    setFilters({
      department: '',
      location: '',
      role: ''
    })
    setSortConfig({ key: null, direction: 'asc' })
  }

  const removeFilter = (filterKey) => {
    setFilters(prev => ({ ...prev, [filterKey]: '' }))
  }

  const SortIcon = ({ column }) => (
    <svg 
      className={`w-4 h-4 transition-transform duration-200 ${
        sortConfig.key === column && sortConfig.direction === 'desc' ? 'rotate-180' : ''
      } ${sortConfig.key === column ? 'text-blue-600' : 'text-slate-400'}`}
      fill="none" 
      stroke="currentColor" 
      viewBox="0 0 24 24"
    >
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16V4m0 0L3 8m4-4l4 4"/>
    </svg>
  )

  return (
    <div className={embedded ? "" : "min-h-screen bg-slate-100 font-sans"}>
      {!embedded && <Header />}
      
      <main className={embedded ? "" : "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8"}>
        {!embedded && (
          <div className="mb-8 animate-fade-in">
            <h1 className="page-title">Employee Directory</h1>
            <p className="page-subtitle">Manage and search your organization's workforce</p>
          </div>
        )}

        <div className="card p-6 animate-slide-in">
          {/* Enhanced Search Bar */}
          <div className="mb-6">
            <div className="relative w-full mb-6">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <svg className="h-5 w-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                </svg>
              </div>
              <input 
                type="text" 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search employees by name, employee ID, email, or department..." 
                className="input-field pl-12 text-lg py-4 shadow-sm"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              )}
            </div>
            
            {/* Cool Filter Controls */}
            <div className="flex flex-wrap gap-4 items-center justify-between">
              <div className="flex items-center gap-3">
                {/* Filter Toggle Button */}
                <button
                  onClick={() => setShowFilters(!showFilters)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold transition-all duration-300 border-2 ${
                    showFilters || activeFiltersCount > 0
                      ? 'bg-blue-600 text-white border-blue-600 shadow-lg'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300 hover:shadow-md'
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"/>
                  </svg>
                  Filters
                  {activeFiltersCount > 0 && (
                    <span className="bg-white text-blue-600 px-2 py-0.5 rounded-full text-xs font-bold">
                      {activeFiltersCount}
                    </span>
                  )}
                  <svg className={`w-4 h-4 transition-transform duration-200 ${showFilters ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                  </svg>
                </button>

                {/* Sort Quick Actions */}
                <div className="flex items-center gap-2">
                  <span className="text-sm text-slate-600 font-medium">Sort by:</span>
                  <button
                    onClick={() => handleSort('name')}
                    className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-all duration-200 ${
                      sortConfig.key === 'name' 
                        ? 'bg-blue-100 text-blue-700 border border-blue-200' 
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Name
                  </button>
                  <button
                    onClick={() => handleSort('department')}
                    className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-all duration-200 ${
                      sortConfig.key === 'department' 
                        ? 'bg-blue-100 text-blue-700 border border-blue-200' 
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Department
                  </button>
                  <button
                    onClick={() => handleSort('title')}
                    className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-all duration-200 ${
                      sortConfig.key === 'title' 
                        ? 'bg-blue-100 text-blue-700 border border-blue-200' 
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Designation
                  </button>
                  <button
                    onClick={() => handleSort('experience')}
                    className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-all duration-200 ${
                      sortConfig.key === 'experience' 
                        ? 'bg-blue-100 text-blue-700 border border-blue-200' 
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Experience
                  </button>
                </div>
              </div>
              
              {/* Action Buttons */}
              <div className="flex gap-3">
                <Link 
                  to="/employee/create" 
                  className="btn-primary"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                  </svg>
                  Add Employee
                </Link>
                <button
                  onClick={() => setShowBulkImportModal(true)}
                  className="btn-secondary"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6"/>
                  </svg>
                  Bulk Import
                </button>
              </div>
            </div>

            {/* Advanced Filter Panel */}
            {showFilters && (
              <div className="mt-4 p-4 bg-slate-50 rounded-xl border border-slate-200 animate-fade-in">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                  {/* Department Filter */}
                  <div className="space-y-2">
                    <label className="block text-sm font-semibold text-slate-700">Department</label>
                    <div className="relative">
                      <select 
                        value={filters.department}
                        onChange={(e) => setFilters({...filters, department: e.target.value})}
                        className="w-full px-4 py-3 text-slate-700 bg-white border-2 border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-medium transition-all duration-200 appearance-none cursor-pointer"
                      >
                        <option value="">All Departments</option>
                        {uniqueDepartments.map(dept => (
                          <option key={dept} value={dept}>{dept}</option>
                        ))}
                      </select>
                      <div className="absolute inset-y-0 right-0 flex items-center px-3 pointer-events-none">
                        <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                        </svg>
                      </div>
                    </div>
                  </div>
                  
                  {/* Location Filter */}
                  <div className="space-y-2">
                    <label className="block text-sm font-semibold text-slate-700">Location</label>
                    <div className="relative">
                      <select 
                        value={filters.location}
                        onChange={(e) => setFilters({...filters, location: e.target.value})}
                        className="w-full px-4 py-3 text-slate-700 bg-white border-2 border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-medium transition-all duration-200 appearance-none cursor-pointer"
                      >
                        <option value="">All Locations</option>
                        {uniqueLocations.map(location => (
                          <option key={location} value={location}>{location}</option>
                        ))}
                      </select>
                      <div className="absolute inset-y-0 right-0 flex items-center px-3 pointer-events-none">
                        <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                        </svg>
                      </div>
                    </div>
                  </div>
                  
                  {/* Role Filter */}
                  <div className="space-y-2">
                    <label className="block text-sm font-semibold text-slate-700">Role Level</label>
                    <div className="relative">
                      <select 
                        value={filters.role}
                        onChange={(e) => setFilters({...filters, role: e.target.value})}
                        className="w-full px-4 py-3 text-slate-700 bg-white border-2 border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-medium transition-all duration-200 appearance-none cursor-pointer"
                      >
                        <option value="">All Roles</option>
                        {uniqueRoles.map(role => (
                          <option key={role} value={role}>{role}</option>
                        ))}
                      </select>
                      <div className="absolute inset-y-0 right-0 flex items-center px-3 pointer-events-none">
                        <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Active Filters Display */}
                {activeFiltersCount > 0 && (
                  <div className="flex flex-wrap gap-2 mb-4">
                    <span className="text-sm font-semibold text-slate-700">Active filters:</span>
                    {filters.department && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm font-medium">
                        Department: {filters.department}
                        <button
                          onClick={() => removeFilter('department')}
                          className="ml-1 text-blue-600 hover:text-blue-800 transition-colors"
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                          </svg>
                        </button>
                      </span>
                    )}
                    {filters.location && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 bg-purple-100 text-purple-800 rounded-full text-sm font-medium">
                        Location: {filters.location}
                        <button
                          onClick={() => removeFilter('location')}
                          className="ml-1 text-purple-600 hover:text-purple-800 transition-colors"
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                          </svg>
                        </button>
                      </span>
                    )}
                    {filters.role && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-sm font-medium">
                        Role: {filters.role}
                        <button
                          onClick={() => removeFilter('role')}
                          className="ml-1 text-emerald-600 hover:text-emerald-800 transition-colors"
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                          </svg>
                        </button>
                      </span>
                    )}
                  </div>
                )}

                {/* Filter Actions */}
                <div className="flex justify-end gap-2">
                  <button 
                    onClick={clearFilters}
                    className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800 font-medium transition-colors"
                  >
                    Clear All
                  </button>
                  <button 
                    onClick={() => setShowFilters(false)}
                    className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    Apply Filters
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Enhanced Table */}
          <div className="overflow-x-auto rounded-xl border-2 border-slate-200 shadow-sm">
            <table className="w-full">
              <thead className="bg-gradient-to-r from-slate-50 to-slate-100">
                <tr>
                  <th 
                    className="text-left py-4 px-6 font-semibold text-slate-700 cursor-pointer hover:bg-slate-200 transition-all duration-200 group"
                    onClick={() => handleSort('name')}
                  >
                    <div className="flex items-center gap-2">
                      Name
                      <SortIcon column="name" />
                    </div>
                  </th>
                  <th className="text-left py-4 px-6 font-semibold text-slate-700">Employee ID</th>
                  <th 
                    className="text-left py-4 px-6 font-semibold text-slate-700 cursor-pointer hover:bg-slate-200 transition-all duration-200 group"
                    onClick={() => handleSort('title')}
                  >
                    <div className="flex items-center gap-2">
                      Designation
                      <SortIcon column="title" />
                    </div>
                  </th>
                  <th 
                    className="text-left py-4 px-6 font-semibold text-slate-700 cursor-pointer hover:bg-slate-200 transition-all duration-200 group"
                    onClick={() => handleSort('department')}
                  >
                    <div className="flex items-center gap-2">
                      Department
                      <SortIcon column="department" />
                    </div>
                  </th>
                  <th className="text-left py-4 px-6 font-semibold text-slate-700">Email Address</th>
                  <th 
                    className="text-left py-4 px-6 font-semibold text-slate-700 cursor-pointer hover:bg-slate-200 transition-all duration-200 group"
                    onClick={() => handleSort('experience')}
                  >
                    <div className="flex items-center gap-2">
                      Total Experience
                      <SortIcon column="experience" />
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {filteredAndSortedEmployees.map((employee) => (
                  <tr key={employee.id} className="hover:bg-blue-50 transition-all duration-200 group">
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <Link 
                          to={`/employee/${employee.id}`}
                          className="text-blue-600 hover:text-blue-700 font-semibold hover:underline transition-all duration-200"
                        >
                          {employee.firstName} {employee.lastName}
                        </Link>
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      <span className="font-mono text-sm bg-slate-100 px-2 py-1 rounded text-slate-700">
                        {employee.employeeId || employee.id}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-slate-700 font-medium">{employee.title || 'N/A'}</td>
                    <td className="py-4 px-6">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                        {employee.department || 'N/A'}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-slate-600 font-medium">{employee.email || 'N/A'}</td>
                    <td className="py-4 px-6">
                      <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                        {employee.experience || 'N/A'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Enhanced Results Footer */}
          <div className="flex items-center justify-between mt-6 pt-6 border-t-2 border-slate-200">
            <div className="flex items-center gap-4">
              <div className="text-sm text-slate-600 font-medium">
                Showing <span className="font-bold text-slate-900">{filteredAndSortedEmployees.length}</span> of <span className="font-bold text-slate-900">{allEmployees.length}</span> employees
              </div>
              {searchTerm && (
                <div className="text-xs text-blue-600 bg-blue-50 px-2 py-1 rounded-full font-medium">
                  Search: "{searchTerm}"
                </div>
              )}
              {filteredAndSortedEmployees.length !== allEmployees.length && !searchTerm && (
                <div className="text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded-full font-medium">
                  Filtered results
                </div>
              )}
            </div>
            {(activeFiltersCount > 0 || searchTerm) && (
              <button 
                onClick={clearFilters}
                className="text-sm bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg font-semibold transition-all duration-200 flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
                </svg>
                Reset All Filters
              </button>
            )}
          </div>
        </div>
      </main>

      {/* Bulk Import Modal */}
      {showBulkImportModal && (
        <BulkImport 
          onClose={() => setShowBulkImportModal(false)}
          onImportComplete={(result) => {
            console.log('Import completed:', result)
            setShowBulkImportModal(false)
          }}
        />
      )}
    </div>
  )
}

export default EmployeeDirectory