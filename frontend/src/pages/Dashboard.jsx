import { useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useEmployees } from '../context/EmployeeContext.jsx'
import Header from '../components/Header.jsx'

const Dashboard = () => {
  const { getStats, getDepartmentOverview, getAllEmployees, bulkImportEmployees } = useEmployees()
  const [showBulkImportModal, setShowBulkImportModal] = useState(false)
  const [showExportModal, setShowExportModal] = useState(false)
  const [importFile, setImportFile] = useState(null)
  const [isImporting, setIsImporting] = useState(false)
  const [importResults, setImportResults] = useState(null)
  const fileInputRef = useRef(null)
  
  const stats = getStats()
  const departmentOverview = getDepartmentOverview()
  const allEmployees = getAllEmployees()

  // Bulk Import Functions
  const handleBulkImportClick = () => {
    setShowBulkImportModal(true)
  }

  const handleFileSelect = (e) => {
    const file = e.target.files[0]
    if (file && (file.type === 'text/csv' || file.name.endsWith('.csv') || 
                 file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || 
                 file.name.endsWith('.xlsx'))) {
      setImportFile(file)
    } else {
      alert('Please select a valid CSV or Excel file')
    }
  }

  const processImportFile = async () => {
    if (!importFile) return

    setIsImporting(true)
    try {
      // Simulate file processing
      await new Promise(resolve => setTimeout(resolve, 2000))
      
      // Mock import results
      const mockResults = {
        total: 15,
        successful: 13,
        failed: 2,
        errors: ['Row 5: Invalid email format', 'Row 12: Missing required field']
      }
      
      setImportResults(mockResults)
      // In real implementation, you'd parse the file and call bulkImportEmployees
    } catch (error) {
      console.error('Import failed:', error)
    } finally {
      setIsImporting(false)
    }
  }

  const closeBulkImportModal = () => {
    setShowBulkImportModal(false)
    setImportFile(null)
    setImportResults(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  // Export Functions
  const handleExportClick = () => {
    setShowExportModal(true)
  }

  const exportToCSV = () => {
    const headers = ['ID', 'First Name', 'Last Name', 'Email', 'Department', 'Title', 'Location']
    const csvData = [
      headers.join(','),
      ...allEmployees.map(emp => [
        emp.id,
        emp.firstName,
        emp.lastName,
        emp.email,
        emp.department,
        emp.title,
        emp.location
      ].join(','))
    ].join('\n')

    const blob = new Blob([csvData], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `employees_export_${new Date().toISOString().split('T')[0]}.csv`
    link.click()
    window.URL.revokeObjectURL(url)
    setShowExportModal(false)
  }

  const exportToExcel = () => {
    // Mock Excel export - in real implementation, use a library like xlsx
    alert('Excel export functionality would be implemented here using a library like xlsx')
    setShowExportModal(false)
  }

  const exportDepartmentReport = () => {
    const reportData = departmentOverview.map(dept => ({
      Department: dept.name,
      Employees: dept.count,
      Manager: dept.manager,
      Locations: dept.locations
    }))

    const csvData = [
      Object.keys(reportData[0]).join(','),
      ...reportData.map(row => Object.values(row).join(','))
    ].join('\n')

    const blob = new Blob([csvData], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `department_report_${new Date().toISOString().split('T')[0]}.csv`
    link.click()
    window.URL.revokeObjectURL(url)
    setShowExportModal(false)
  }

  const quickActions = [
    {
      title: 'Add Employee',
      description: 'Create new profile',
      icon: (
        <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
        </svg>
      ),
      bgColor: 'bg-blue-100 group-hover:bg-blue-200',
      link: '/employee/create',
      onClick: null
    },
    {
      title: 'Bulk Import',
      description: 'Upload CSV/Excel',
      icon: (
        <svg className="w-6 h-6 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6"/>
        </svg>
      ),
      bgColor: 'bg-emerald-100 group-hover:bg-emerald-200',
      link: null,
      onClick: handleBulkImportClick
    },
    {
      title: 'Browse Directory',
      description: 'Search employees',
      icon: (
        <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0"/>
        </svg>
      ),
      bgColor: 'bg-purple-100 group-hover:bg-purple-200',
      link: '/directory',
      onClick: null
    },
    {
      title: 'Export Data',
      description: 'Download reports',
      icon: (
        <svg className="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 10v6m0 0l-3-3m3 3l3-3"/>
        </svg>
      ),
      bgColor: 'bg-amber-100 group-hover:bg-amber-200',
      link: null,
      onClick: handleExportClick
    }
  ]

  return (
    <div className="min-h-screen bg-slate-100 font-sans">
      <Header />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Clean Welcome Section */}
        <div className="mb-8 animate-fade-in">
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">Manage your organization's workforce efficiently</p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8 animate-slide-in">
          <div className="card p-6 hover-lift">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-600">Total Employees</span>
              <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
                <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197"/>
                </svg>
              </div>
            </div>
            <div className="text-3xl font-semibold text-slate-900 mb-2">{stats.totalEmployees}</div>
            <div className="text-sm text-emerald-600 font-medium">+12 this month</div>
          </div>
          
          <div className="card p-6 hover-lift">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-600">Departments</span>
              <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center">
                <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16"/>
                </svg>
              </div>
            </div>
            <div className="text-3xl font-semibold text-slate-900 mb-2">{stats.departments}</div>
            <div className="text-sm text-slate-500 font-medium">Across 4 locations</div>
          </div>
          
          <div className="card p-6 hover-lift">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-600">Recent Updates</span>
              <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center">
                <svg className="w-5 h-5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6"/>
                </svg>
              </div>
            </div>
            <div className="text-3xl font-semibold text-slate-900 mb-2">{stats.recentUpdates}</div>
            <div className="text-sm text-slate-500 font-medium">Last 7 days</div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="card p-6 mb-8 animate-slide-in">
          <h2 className="text-xl font-semibold text-slate-900 mb-6">Quick Actions</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {quickActions.map((action, index) => (
              action.link ? (
                <Link
                  key={index}
                  to={action.link}
                  className="group bg-slate-50 border border-slate-200 rounded-xl p-6 hover:shadow-lg hover:scale-[1.02] transition-all duration-300"
                >
                  <div className="text-center space-y-3">
                    <div className={`w-12 h-12 ${action.bgColor} rounded-xl flex items-center justify-center mx-auto transition-colors`}>
                      {action.icon}
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900">{action.title}</h3>
                      <p className="text-sm text-slate-500 font-medium">{action.description}</p>
                    </div>
                  </div>
                </Link>
              ) : (
                <button
                  key={index}
                  onClick={action.onClick}
                  className="group bg-slate-50 border border-slate-200 rounded-xl p-6 hover:shadow-lg hover:scale-[1.02] transition-all duration-300 text-center"
                >
                  <div className="space-y-3">
                    <div className={`w-12 h-12 ${action.bgColor} rounded-xl flex items-center justify-center mx-auto transition-colors`}>
                      {action.icon}
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900">{action.title}</h3>
                      <p className="text-sm text-slate-500 font-medium">{action.description}</p>
                    </div>
                  </div>
                </button>
              )
            ))}
          </div>
        </div>

        {/* Department Overview */}
        <div className="card p-6 animate-slide-in">
          <h2 className="text-xl font-semibold text-slate-900 mb-6">Department Overview</h2>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-left py-3 px-4 font-semibold text-slate-600">Department</th>
                  <th className="text-left py-3 px-4 font-semibold text-slate-600">Employees</th>
                  <th className="text-left py-3 px-4 font-semibold text-slate-600">Manager</th>
                  <th className="text-left py-3 px-4 font-semibold text-slate-600">Location</th>
                </tr>
              </thead>
              <tbody>
                {departmentOverview.map((dept, index) => (
                  <tr key={index} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-semibold text-slate-900">{dept.name}</td>
                    <td className="py-3 px-4 text-slate-600 font-medium">{dept.count}</td>
                    <td className="py-3 px-4">
                      <span className="text-blue-600 hover:text-blue-700 font-medium cursor-pointer">
                        {dept.manager}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-medium">{dept.locations}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      {/* Bulk Import Modal */}
      {showBulkImportModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="card max-w-lg w-full p-6 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-slate-900">Bulk Import Employees</h2>
              <button 
                onClick={closeBulkImportModal}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>

            {!importResults ? (
              <div className="space-y-6">
                <div className="text-sm text-slate-600 bg-blue-50 p-4 rounded-lg border">
                  <h3 className="font-semibold text-slate-800 mb-2">File Requirements:</h3>
                  <ul className="space-y-1">
                    <li>• CSV or Excel (.xlsx) format</li>
                    <li>• Required columns: firstName, lastName, email, department, title</li>
                    <li>• Optional columns: phone, location, manager, hireDate</li>
                  </ul>
                </div>

                <div className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center">
                  <p className="text-slate-600 mb-4">Drop your CSV or Excel file here, or click to browse</p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.xlsx"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-primary mx-auto"
                  >
                    Choose File
                  </button>
                </div>

                {importFile && (
                  <div className="bg-slate-50 rounded-lg p-4 border">
                    <div className="flex items-center gap-3">
                      <svg className="w-8 h-8 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                      </svg>
                      <div className="flex-1">
                        <p className="font-medium text-slate-900">{importFile.name}</p>
                        <p className="text-sm text-slate-600">{(importFile.size / 1024).toFixed(1)} KB</p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    onClick={closeBulkImportModal}
                    className="btn-secondary flex-1"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={processImportFile}
                    disabled={!importFile || isImporting}
                    className="btn-primary flex-1 disabled:bg-blue-400"
                  >
                    {isImporting ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                        Processing...
                      </>
                    ) : (
                      'Import File'
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="text-center">
                  <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <svg className="w-8 h-8 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                    </svg>
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 mb-2">Import Complete</h3>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-slate-900">{importResults.total}</div>
                    <div className="text-sm text-slate-600">Total Records</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-emerald-600">{importResults.successful}</div>
                    <div className="text-sm text-slate-600">Successful</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-red-600">{importResults.failed}</div>
                    <div className="text-sm text-slate-600">Failed</div>
                  </div>
                </div>

                {importResults.errors && importResults.errors.length > 0 && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                    <h4 className="font-semibold text-red-800 mb-2">Errors:</h4>
                    <ul className="text-sm text-red-600 space-y-1">
                      {importResults.errors.map((error, index) => (
                        <li key={index}>• {error}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <button
                  onClick={closeBulkImportModal}
                  className="btn-primary w-full"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Export Modal */}
      {showExportModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="card max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-slate-900">Export Data</h2>
              <button 
                onClick={() => setShowExportModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>

            <div className="space-y-4">
              <button
                onClick={exportToCSV}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-4 text-left hover:bg-slate-100 transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-emerald-100 rounded-lg flex items-center justify-center group-hover:bg-emerald-200 transition-colors">
                    <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                    </svg>
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">Employee List (CSV)</h3>
                    <p className="text-sm text-slate-600">Download all employee data as CSV file</p>
                  </div>
                </div>
              </button>

              <button
                onClick={exportToExcel}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-4 text-left hover:bg-slate-100 transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center group-hover:bg-blue-200 transition-colors">
                    <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                    </svg>
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">Employee List (Excel)</h3>
                    <p className="text-sm text-slate-600">Download all employee data as Excel file</p>
                  </div>
                </div>
              </button>

              <button
                onClick={exportDepartmentReport}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-4 text-left hover:bg-slate-100 transition-colors group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center group-hover:bg-purple-200 transition-colors">
                    <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
                    </svg>
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">Department Report</h3>
                    <p className="text-sm text-slate-600">Download department overview report</p>
                  </div>
                </div>
              </button>
            </div>

            <div className="mt-6">
              <button
                onClick={() => setShowExportModal(false)}
                className="btn-secondary w-full"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Dashboard