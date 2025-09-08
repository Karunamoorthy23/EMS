import { useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useEmployees } from '../context/EmployeeContext.jsx'
import Header from '../components/Header.jsx'
import EmployeeDirectory from './EmployeeDirectory.jsx'
import BulkImport from '../components/BulkImport.jsx'

const Dashboard = () => {
  const { getStats, getAllEmployees, bulkImportEmployees } = useEmployees()
  const [showBulkImportModal, setShowBulkImportModal] = useState(false)
  const [importFile, setImportFile] = useState(null)
  const [isImporting, setIsImporting] = useState(false)
  const [importResults, setImportResults] = useState(null)
  const fileInputRef = useRef(null)
  
  const stats = getStats()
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
    }
  ]

  return (
    <div className="min-h-screen bg-slate-100 font-sans">
      <Header />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Clean Welcome Section */}
        <div className="mb-8 animate-fade-in">
          <h1 className="page-title">Employee List</h1>
          <p className="page-subtitle">Manage your organization's workforce efficiently</p>
        </div>


        {/* Quick Actions */}
        <div className="card p-6 mb-8 animate-slide-in">
          <h2 className="text-xl font-semibold text-slate-900 mb-6">Quick Actions</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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

        {/* Employee Directory Section */}
        <div className="animate-slide-in">
          <EmployeeDirectory embedded={true} />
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

      {/* Bulk Import Modal */}
      {showBulkImportModal && (
        <BulkImport 
          onClose={closeBulkImportModal}
          onImportComplete={(result) => {
            console.log('Import completed:', result)
            closeBulkImportModal()
          }}
        />
      )}
    </div>
  )
}

export default Dashboard