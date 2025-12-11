import React, { useState, useMemo, memo } from 'react'
import MultiSelect from '../components/MultiSelect.jsx'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell
} from 'recharts'

const CertificateAnalysis = memo(({ 
  certificates, 
  employeeCertificates, 
  employees, 
  analysisType, 
  setAnalysisType,
  // Filter props for Certificate Matrix
  parentCertificateCategories = [],
  departments = [],
  uniqueLocations = [],
  getFilteredCertificatesForMatrix = [],
  // Filter states
  certificateMatrixCertificateParentCategoryFilter = [],
  setCertificateMatrixCertificateParentCategoryFilter,
  certificateMatrixCertificatesFilter = [],
  setCertificateMatrixCertificatesFilter,
  certificateMatrixCertificateStatusFilter = [],
  setCertificateMatrixCertificateStatusFilter,
  certificateMatrixDepartmentFilter = [],
  setCertificateMatrixDepartmentFilter,
  certificateMatrixLocationFilter = [],
  setCertificateMatrixLocationFilter,
  certificateMatrixStatusFilter = ['Active'],
  setCertificateMatrixStatusFilter
}) => {
  const [showFilters, setShowFilters] = useState(false)

  // Filter employees based on selected filters
  const filteredEmployees = useMemo(() => {
    return employees.filter(employee => {
      // Filter by department (multi-select)
      const matchesDepartment = certificateMatrixDepartmentFilter.length === 0 || 
                               certificateMatrixDepartmentFilter.includes(employee.department)
      
      // Filter by location (multi-select)
      const matchesLocation = certificateMatrixLocationFilter.length === 0 || 
                             certificateMatrixLocationFilter.includes(employee.city || employee.location)
      
      // Filter by employee status (multi-select)
      const matchesStatus = certificateMatrixStatusFilter.length === 0 || 
                           certificateMatrixStatusFilter.includes(employee.employee_status || 'Active')
      
      return matchesDepartment && matchesLocation && matchesStatus
    })
  }, [
    employees,
    certificateMatrixDepartmentFilter, 
    certificateMatrixLocationFilter, 
    certificateMatrixStatusFilter
  ])

  // Filter employeeCertificates based on all selected filters
  const filteredEmployeeCertificates = useMemo(() => {
    const filteredEmployeeIds = new Set(filteredEmployees.map(emp => emp.id))
    
    return employeeCertificates.filter(empCert => {
      // Filter by employee (department, location, status, assign status)
      if (!filteredEmployeeIds.has(empCert.emp_id)) {
        return false
      }

      // Filter by selected certificates
      if (certificateMatrixCertificatesFilter.length > 0) {
        const cert = certificates.find(c => c.certificate_id === empCert.certificate_id)
        if (!cert || !certificateMatrixCertificatesFilter.includes(cert.certificate_name)) {
          return false
        }
      }

      // Filter by certificate status (In-Progress, Completed)
      if (certificateMatrixCertificateStatusFilter.length > 0) {
        if (!certificateMatrixCertificateStatusFilter.includes(empCert.status)) {
          return false
        }
      }

      // Filter by certificate parent category
      if (certificateMatrixCertificateParentCategoryFilter.length > 0) {
        const cert = certificates.find(c => c.certificate_id === empCert.certificate_id)
        if (!cert) return false
        
        // Handle "Others" category
        if (certificateMatrixCertificateParentCategoryFilter.includes('Others')) {
          if (cert.certificate_category && cert.certificate_category.trim() !== '') {
            return false
          }
        } else {
          if (!cert.certificate_category || !certificateMatrixCertificateParentCategoryFilter.includes(cert.certificate_category)) {
            return false
          }
        }
      }

      return true
    })
  }, [
    employeeCertificates,
    filteredEmployees,
    certificates,
    certificateMatrixCertificatesFilter,
    certificateMatrixCertificateStatusFilter,
    certificateMatrixCertificateParentCategoryFilter
  ])

  // Calculate histogram data: certificates with employee counts
  const histogramData = useMemo(() => {
    if (!certificates || !filteredEmployeeCertificates) return []

    // Count employees per certificate with status breakdown
    const certificateStats = {}
    filteredEmployeeCertificates.forEach(empCert => {
      if (!certificateStats[empCert.certificate_id]) {
        certificateStats[empCert.certificate_id] = {
          total: 0,
          inProgress: 0,
          completed: 0
        }
      }
      certificateStats[empCert.certificate_id].total++
      if (empCert.status === 'In-Progress') {
        certificateStats[empCert.certificate_id].inProgress++
      } else if (empCert.status === 'Completed') {
        certificateStats[empCert.certificate_id].completed++
      }
    })

    // Filter certificates based on selected filters
    let filteredCerts = certificates

    // Filter by certificate parent category
    if (certificateMatrixCertificateParentCategoryFilter.length > 0) {
      filteredCerts = filteredCerts.filter(cert => {
        if (certificateMatrixCertificateParentCategoryFilter.includes('Others')) {
          return !cert.certificate_category || cert.certificate_category.trim() === ''
        }
        return cert.certificate_category && certificateMatrixCertificateParentCategoryFilter.includes(cert.certificate_category)
      })
    }

    // Filter by selected certificates
    if (certificateMatrixCertificatesFilter.length > 0) {
      filteredCerts = filteredCerts.filter(cert => 
        certificateMatrixCertificatesFilter.includes(cert.certificate_name)
      )
    }

    // Create data array with certificate names and counts (only for certificates that have employees)
    const data = filteredCerts
      .filter(cert => certificateStats[cert.certificate_id]?.total > 0) // Only show certificates that have employees
      .map(cert => {
        const stats = certificateStats[cert.certificate_id] || { total: 0, inProgress: 0, completed: 0 }
        return {
          certificate_id: cert.certificate_id,
          certificate_name: cert.certificate_name,
          employee_count: stats.total,
          in_progress_count: stats.inProgress,
          completed_count: stats.completed
        }
      })

    // Sort by employee count descending
    return data.sort((a, b) => b.employee_count - a.employee_count)
  }, [certificates, filteredEmployeeCertificates, certificateMatrixCertificateParentCategoryFilter, certificateMatrixCertificatesFilter])

  // Calculate chart width based on number of certificates
  const chartWidth = useMemo(() => {
    const minWidth = 800
    const barWidth = 60 // Minimum width per bar
    const calculatedWidth = histogramData.length * barWidth
    return Math.max(minWidth, calculatedWidth)
  }, [histogramData.length])

  // Custom tooltip for histogram
  const HistogramTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload
      return (
        <div className="bg-slate-800 text-white p-3 rounded-lg shadow-lg border border-slate-600">
          <p className="font-semibold">{data.certificate_name}</p>
          <p className="text-green-300">Total Employee Count: {data.employee_count}</p>
          <p className="text-yellow-300">In Progress: {data.in_progress_count}</p>
          <p className="text-blue-300">Completed: {data.completed_count}</p>
        </div>
      )
    }
    return null
  }

  return (
    <div>
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-200">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-medium font-semibold text-slate-900">Certificate Analysis Dashboard</h2>
            <p className="text-sm text-slate-600 mt-1">
              Comprehensive analysis of certificate distribution across employees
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
                certificateMatrixDepartmentFilter.length > 0 ||
                certificateMatrixLocationFilter.length > 0 ||
                certificateMatrixCertificateParentCategoryFilter.length > 0 ||
                certificateMatrixCertificatesFilter.length > 0 ||
                certificateMatrixCertificateStatusFilter.length > 0 ||
                (certificateMatrixStatusFilter.length > 0 && !(certificateMatrixStatusFilter.length === 1 && certificateMatrixStatusFilter.includes('Active')))
                  ? 'bg-green-700 text-white border-green-700 shadow-md'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <svg className="w-4 h-4 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.207A1 1 0 013 6.5V4z"/>
              </svg>
              Filters
            </button>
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
                label="Certificate Parent"
                options={[
                  ...parentCertificateCategories.map(category => ({ value: category, label: category })),
                  { value: 'Others', label: 'Others' }
                ]}
                selectedValues={certificateMatrixCertificateParentCategoryFilter}
                onSelectionChange={(values) => {
                  if (setCertificateMatrixCertificateParentCategoryFilter) {
                    setCertificateMatrixCertificateParentCategoryFilter(values)
                    if (values.length > 0) {
                      const filteredCertificates = certificates.filter(certificate => {
                        if (values.includes('Others')) {
                          return !certificate.certificate_category || certificate.certificate_category.trim() === ''
                        }
                        return certificate.certificate_category && values.includes(certificate.certificate_category)
                      }).map(certificate => certificate.certificate_name)
                      
                      if (setCertificateMatrixCertificatesFilter) {
                        setCertificateMatrixCertificatesFilter(prev => 
                          prev.filter(certName => filteredCertificates.includes(certName))
                        )
                      }
                    }
                  }
                }}
                placeholder="All Categories"
                searchPlaceholder="Filter categories..."
              />

              <MultiSelect
                label="Certificates"
                options={getFilteredCertificatesForMatrix.map(certificate => ({ 
                  value: certificate.certificate_name, 
                  label: certificate.certificate_name 
                }))}
                selectedValues={certificateMatrixCertificatesFilter}
                onSelectionChange={setCertificateMatrixCertificatesFilter}
                placeholder="All Certificates"
                searchPlaceholder="Filter certificates..."
              />
              
              <MultiSelect
                label="Certificate Status"
                options={[
                  { value: 'In-Progress', label: 'In Progress' },
                  { value: 'Completed', label: 'Completed' }
                ]}
                selectedValues={certificateMatrixCertificateStatusFilter}
                onSelectionChange={setCertificateMatrixCertificateStatusFilter}
                placeholder="All Statuses"
                searchPlaceholder="Filter statuses..."
              />

              <MultiSelect
                label="Department"
                options={departments.map(dept => ({ value: dept, label: dept }))}
                selectedValues={certificateMatrixDepartmentFilter}
                onSelectionChange={setCertificateMatrixDepartmentFilter}
                placeholder="All Departments"
                searchPlaceholder="Filter departments..."
              />

              <MultiSelect
                label="Location"
                options={uniqueLocations.map(location => ({ value: location, label: location }))}
                selectedValues={certificateMatrixLocationFilter}
                onSelectionChange={setCertificateMatrixLocationFilter}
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
                selectedValues={certificateMatrixStatusFilter}
                onSelectionChange={setCertificateMatrixStatusFilter}
                placeholder="All Status"
                searchPlaceholder="Filter status..."
              />
            </div>
            
            {/* Clear All Filters Button */}
            {(certificateMatrixDepartmentFilter.length > 0 || 
              certificateMatrixLocationFilter.length > 0 ||
              certificateMatrixCertificateParentCategoryFilter.length > 0 || 
              certificateMatrixCertificatesFilter.length > 0 ||
              certificateMatrixCertificateStatusFilter.length > 0 ||
              (certificateMatrixStatusFilter.length > 0 && !(certificateMatrixStatusFilter.length === 1 && certificateMatrixStatusFilter.includes('Active')))) && (
                <div className="flex justify-end mt-4">
                  <button
                    onClick={() => {
                      setCertificateMatrixDepartmentFilter && setCertificateMatrixDepartmentFilter([])
                      setCertificateMatrixLocationFilter && setCertificateMatrixLocationFilter([])
                      setCertificateMatrixCertificateParentCategoryFilter && setCertificateMatrixCertificateParentCategoryFilter([])
                      setCertificateMatrixCertificatesFilter && setCertificateMatrixCertificatesFilter([])
                      setCertificateMatrixCertificateStatusFilter && setCertificateMatrixCertificateStatusFilter([])
                      setCertificateMatrixStatusFilter && setCertificateMatrixStatusFilter(['Active'])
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
          <div className="flex items-center mb-4">
            <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center mr-3">
              <svg className="w-5 h-5 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <h3 className="text-medium font-semibold text-slate-900">Certificates Distribution</h3>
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
                    dataKey="certificate_name"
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
                  >
                    {histogramData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill="#3B82F6" />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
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
                <p className="text-sm font-medium text-green-700">Total Certificates</p>
                <p className="text-2xl font-bold text-green-900">{certificates?.length || 0}</p>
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
                <p className="text-sm font-medium text-blue-700">Total Certificate Assignments</p>
                <p className="text-2xl font-bold text-blue-900">{filteredEmployeeCertificates?.length || 0}</p>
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
                <p className="text-sm font-medium text-purple-700">Average Certificates per Employee</p>
                <p className="text-2xl font-bold text-purple-900">
                  {filteredEmployees?.length > 0 
                    ? ((filteredEmployeeCertificates?.length || 0) / filteredEmployees.length).toFixed(1)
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

CertificateAnalysis.displayName = 'CertificateAnalysis'

export default CertificateAnalysis

