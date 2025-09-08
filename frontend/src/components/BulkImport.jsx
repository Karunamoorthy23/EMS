import { useState } from 'react'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { useEmployees } from '../context/EmployeeContext.jsx'

const BulkImport = ({ onClose, onImportComplete }) => {
  const [dragActive, setDragActive] = useState(false)
  const [file, setFile] = useState(null)
  const [parsedData, setParsedData] = useState(null)
  const [errors, setErrors] = useState([])
  const [loading, setLoading] = useState(false)
  const [currentStep, setCurrentStep] = useState('upload') // 'upload', 'preview', 'importing'
  
  const { addEmployee } = useEmployees()

  const handleDrag = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelection(e.dataTransfer.files[0])
    }
  }

  const handleFileInput = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelection(e.target.files[0])
    }
  }

  const handleFileSelection = (selectedFile) => {
    const fileType = selectedFile.name.split('.').pop().toLowerCase()
    
    if (!['csv', 'xlsx', 'xls'].includes(fileType)) {
      setErrors(['Please select a CSV or Excel file'])
      return
    }
    
    setFile(selectedFile)
    setErrors([])
    parseFile(selectedFile)
  }

  const parseFile = (file) => {
    setLoading(true)
    const fileType = file.name.split('.').pop().toLowerCase()
    
    if (fileType === 'csv') {
      parseCSV(file)
    } else if (fileType === 'xlsx' || fileType === 'xls') {
      parseExcel(file)
    }
  }

  const parseCSV = (file) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        processData(results.data, results.errors)
        setLoading(false)
      },
      error: (error) => {
        setErrors([`CSV parsing error: ${error.message}`])
        setLoading(false)
      }
    })
  }

  const parseExcel = (file) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result)
        const workbook = XLSX.read(data, { type: 'array' })
        const sheetName = workbook.SheetNames[0]
        const worksheet = workbook.Sheets[sheetName]
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 })
        
        // Convert to objects with headers
        const headers = jsonData[0]
        const rows = jsonData.slice(1).map(row => {
          const obj = {}
          headers.forEach((header, index) => {
            obj[header] = row[index] || ''
          })
          return obj
        })
        
        processData(rows, [])
        setLoading(false)
      } catch (error) {
        setErrors([`Excel parsing error: ${error.message}`])
        setLoading(false)
      }
    }
    reader.readAsArrayBuffer(file)
  }

  const processData = (data, parseErrors) => {
    const validationErrors = []
    const processedData = []

    // Required fields mapping
    const fieldMapping = {
      'firstName': ['firstName', 'first_name', 'first name', 'fname'],
      'lastName': ['lastName', 'last_name', 'last name', 'lname'],
      'email': ['email', 'email_address', 'email address'],
      'title': ['title', 'position', 'job_title', 'job title'],
      'department': ['department', 'dept'],
      'location': ['location', 'office', 'city'],
      'phone': ['phone', 'phone_number', 'phone number', 'mobile'],
      'manager': ['manager', 'manager_name', 'supervisor'],
      'hireDate': ['hireDate', 'hire_date', 'hire date', 'start_date', 'start date'],
      'salary': ['salary', 'annual_salary', 'compensation'],
      'employmentType': ['employmentType', 'employment_type', 'employment type', 'type'],
      'address': ['address', 'home_address', 'street_address'],
      'dateOfBirth': ['dateOfBirth', 'date_of_birth', 'date of birth', 'dob']
    }

    data.forEach((row, index) => {
      const employee = {}
      
      // Map fields using flexible column names
      Object.keys(fieldMapping).forEach(field => {
        const possibleNames = fieldMapping[field]
        const matchedKey = Object.keys(row).find(key => 
          possibleNames.some(name => 
            key.toLowerCase().replace(/[^a-z0-9]/g, '') === name.toLowerCase().replace(/[^a-z0-9]/g, '')
          )
        )
        
        if (matchedKey && row[matchedKey]) {
          employee[field] = String(row[matchedKey]).trim()
        }
      })

      // Validate required fields
      const requiredFields = ['firstName', 'lastName', 'email']
      const missingFields = requiredFields.filter(field => !employee[field])
      
      if (missingFields.length > 0) {
        validationErrors.push(`Row ${index + 2}: Missing required fields: ${missingFields.join(', ')}`)
      } else {
        // Set defaults for optional fields
        employee.status = 'Active'
        employee.skills = []
        employee.certifications = []
        employee.directReports = []
        
        // Clean up salary field
        if (employee.salary) {
          employee.salary = employee.salary.replace(/[^0-9.]/g, '')
          if (employee.salary && !isNaN(employee.salary)) {
            employee.salary = `$${parseFloat(employee.salary).toLocaleString()}`
          }
        }
        
        processedData.push(employee)
      }
    })

    if (parseErrors && parseErrors.length > 0) {
      validationErrors.push(...parseErrors.map(err => err.message))
    }

    setErrors(validationErrors)
    setParsedData(processedData)
    setCurrentStep('preview')
  }

  const handleImport = async () => {
    if (!parsedData || parsedData.length === 0) return
    
    setLoading(true)
    setCurrentStep('importing')
    
    try {
      let successCount = 0
      let errorCount = 0
      const importErrors = []

      for (const employee of parsedData) {
        const result = await addEmployee(employee)
        if (result.success) {
          successCount++
        } else {
          errorCount++
          importErrors.push(`Failed to import ${employee.firstName} ${employee.lastName}: ${result.error}`)
        }
      }

      setLoading(false)
      
      if (errorCount === 0) {
        onImportComplete({
          success: true,
          message: `Successfully imported ${successCount} employees`,
          count: successCount
        })
        onClose()
      } else {
        setErrors(importErrors)
        setCurrentStep('preview')
      }
    } catch (error) {
      setLoading(false)
      setErrors([`Import failed: ${error.message}`])
      setCurrentStep('preview')
    }
  }

  const resetForm = () => {
    setFile(null)
    setParsedData(null)
    setErrors([])
    setCurrentStep('upload')
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-200">
          <h2 className="text-2xl font-semibold text-slate-900">Bulk Import Employees</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-6 overflow-y-auto max-h-[calc(90vh-120px)]">
          {currentStep === 'upload' && (
            <div>
              {/* File Upload Area */}
              <div
                className={`border-2 border-dashed rounded-xl p-12 text-center transition-all ${
                  dragActive
                    ? 'border-blue-400 bg-blue-50'
                    : 'border-slate-300 hover:border-slate-400'
                }`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
              >
                <div className="space-y-4">
                  <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto">
                    <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                    </svg>
                  </div>
                  <div>
                    <p className="text-lg font-medium text-slate-900 mb-2">
                      Drop your CSV or Excel file here
                    </p>
                    <p className="text-slate-500 mb-4">
                      Supported formats: .csv, .xlsx, .xls
                    </p>
                    <input
                      type="file"
                      id="file-upload"
                      className="hidden"
                      accept=".csv,.xlsx,.xls"
                      onChange={handleFileInput}
                    />
                    <label
                      htmlFor="file-upload"
                      className="btn-primary inline-block cursor-pointer"
                    >
                      Choose File
                    </label>
                  </div>
                </div>
              </div>

              {/* Template Information */}
              <div className="mt-8 bg-slate-50 rounded-xl p-6">
                <h3 className="font-semibold text-slate-900 mb-3">Expected File Format</h3>
                <p className="text-sm text-slate-600 mb-4">
                  Your file should contain the following columns (column names are flexible):
                </p>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                  <div>
                    <span className="font-medium text-slate-900">Required:</span>
                    <ul className="text-slate-600 mt-1 space-y-1">
                      <li>• First Name</li>
                      <li>• Last Name</li>
                      <li>• Email</li>
                    </ul>
                  </div>
                  <div>
                    <span className="font-medium text-slate-900">Optional:</span>
                    <ul className="text-slate-600 mt-1 space-y-1">
                      <li>• Title/Position</li>
                      <li>• Department</li>
                      <li>• Location</li>
                      <li>• Phone</li>
                    </ul>
                  </div>
                  <div>
                    <span className="font-medium text-slate-900">Additional:</span>
                    <ul className="text-slate-600 mt-1 space-y-1">
                      <li>• Manager</li>
                      <li>• Hire Date</li>
                      <li>• Salary</li>
                      <li>• Employment Type</li>
                    </ul>
                  </div>
                </div>
              </div>

              {errors.length > 0 && (
                <div className="mt-6 bg-red-50 border border-red-200 rounded-xl p-4">
                  <h4 className="font-medium text-red-800 mb-2">Upload Errors</h4>
                  <ul className="text-sm text-red-600 space-y-1">
                    {errors.map((error, index) => (
                      <li key={index}>• {error}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {currentStep === 'preview' && parsedData && (
            <div>
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    Preview Import Data
                  </h3>
                  <p className="text-slate-600">
                    Found {parsedData.length} employees ready to import
                  </p>
                </div>
                <button
                  onClick={resetForm}
                  className="text-slate-500 hover:text-slate-700 transition-colors"
                >
                  Upload Different File
                </button>
              </div>

              {errors.length > 0 && (
                <div className="mb-6 bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <h4 className="font-medium text-amber-800 mb-2">Validation Warnings</h4>
                  <ul className="text-sm text-amber-700 space-y-1 max-h-32 overflow-y-auto">
                    {errors.map((error, index) => (
                      <li key={index}>• {error}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto max-h-96">
                  <table className="w-full">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="text-left py-3 px-4 font-semibold text-slate-600">Name</th>
                        <th className="text-left py-3 px-4 font-semibold text-slate-600">Email</th>
                        <th className="text-left py-3 px-4 font-semibold text-slate-600">Title</th>
                        <th className="text-left py-3 px-4 font-semibold text-slate-600">Department</th>
                        <th className="text-left py-3 px-4 font-semibold text-slate-600">Location</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedData.map((employee, index) => (
                        <tr key={index} className="border-b border-slate-100 hover:bg-slate-50">
                          <td className="py-3 px-4 font-medium text-slate-900">
                            {employee.firstName} {employee.lastName}
                          </td>
                          <td className="py-3 px-4 text-slate-600">{employee.email}</td>
                          <td className="py-3 px-4 text-slate-600">{employee.title || 'N/A'}</td>
                          <td className="py-3 px-4 text-slate-600">{employee.department || 'N/A'}</td>
                          <td className="py-3 px-4 text-slate-600">{employee.location || 'N/A'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex items-center justify-end space-x-4 mt-6">
                <button
                  onClick={resetForm}
                  className="px-6 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleImport}
                  disabled={parsedData.length === 0}
                  className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Import {parsedData.length} Employees
                </button>
              </div>
            </div>
          )}

          {currentStep === 'importing' && (
            <div className="text-center py-12">
              <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              </div>
              <h3 className="text-lg font-semibold text-slate-900 mb-2">Importing Employees...</h3>
              <p className="text-slate-600">Please wait while we process your data</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default BulkImport