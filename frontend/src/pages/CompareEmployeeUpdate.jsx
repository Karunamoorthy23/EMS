import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Header from '../components/Header.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import apiClient from '../utils/auth.js'
import { useEmployees } from '../context/EmployeeContext.jsx'

const CompareEmployeeUpdate = () => {
  const { updateId } = useParams()
  const navigate = useNavigate()
  const { refreshEmployees } = useEmployees()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [comparisonData, setComparisonData] = useState(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [showConfirmModal, setShowConfirmModal] = useState(false)
  const [confirmAction, setConfirmAction] = useState(null) // 'approve' or 'reject'
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    fetchComparisonData()
  }, [updateId])

  const fetchComparisonData = async () => {
    try {
      setLoading(true)
      setError(null)
      const response = await apiClient.get(`/api/pending-updates/${updateId}/compare`)
      setComparisonData(response.data)
    } catch (err) {
      console.error('Error fetching comparison data:', err)
      setError(err.response?.data?.error || 'Failed to load comparison data')
    } finally {
      setLoading(false)
    }
  }

  const handleApprove = () => {
    setConfirmAction('approve')
    setShowConfirmModal(true)
  }

  const handleReject = () => {
    setConfirmAction('reject')
    setShowConfirmModal(true)
  }

  const executeAction = async () => {
    if (!confirmAction || isProcessing) return

    setIsProcessing(true)
    try {
      const endpoint = confirmAction === 'approve' 
        ? `/api/pending-updates/${updateId}/approve`
        : `/api/pending-updates/${updateId}/reject`
      
      await apiClient.put(endpoint)
      
      // Always refresh employee data first (for both approve and reject) to ensure data is up-to-date
      // This prevents infinite refresh issues when navigating to the Workforce page
      // The refreshEmployees() function calls the Employees API and updates the context state
      try {
        await refreshEmployees()
        console.log('Employee data refreshed before navigation')
      } catch (refreshError) {
        console.error('Error refreshing employees:', refreshError)
        // Continue navigation even if refresh fails
      }
      
      // Set success message
      const actionText = confirmAction === 'approve' ? 'approved' : 'rejected'
      const updateTypeText = comparisonData?.update_type === 'CREATE' ? 'employee creation' : 'employee update'
      const message = `Employee ${updateTypeText} ${actionText} successfully!`
      setSuccessMessage(message)
      
      // Show success message briefly, then navigate
      setTimeout(() => {
        // Navigate back to workforce after successful action and data refresh
        navigate('/workforce', { state: { message } })
      }, 1500)
    } catch (err) {
      console.error(`Error ${confirmAction}ing update:`, err)
      alert(`Failed to ${confirmAction} update. Please try again.`)
    } finally {
      setIsProcessing(false)
      setShowConfirmModal(false)
      setConfirmAction(null)
    }
  }

  const formatValue = (value) => {
    if (value === null || value === undefined || value === '') {
      return <span className="text-slate-400 italic">Not set</span>
    }
    if (typeof value === 'boolean') {
      return value ? 'Yes' : 'No'
    }
    if (typeof value === 'object') {
      return JSON.stringify(value)
    }
    return String(value)
  }

  if (loading) {
    return (
      <div className="h-screen bg-slate-100 overflow-hidden">
        <Header />
        <div className="flex items-center justify-center h-[calc(100vh-64px)]">
          <LoadingSpinner message="Loading comparison data..." size="medium" />
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="w-[97%] mx-auto px-6 py-2">
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <h2 className="text-lg font-semibold text-red-800 mb-2">Error</h2>
            <p className="text-red-600">{error}</p>
            <button
              onClick={() => navigate('/workforce')}
              className="mt-4 text-slate-600 hover:text-slate-800 flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"/>
              </svg>
              Back to Workforce
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!comparisonData) {
    return null
  }

  const { changed_fields, unchanged_fields, employee_name, employee_email, changed_count, unchanged_count } = comparisonData

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      <div className="w-[97%] mx-auto px-6 py-2">
        {/* Success Message */}
        {successMessage && (
          <div className="mb-4 animate-slide-in">
            <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-5 h-5 bg-green-100 rounded-full flex items-center justify-center">
                  <svg className="w-3 h-3 text-green-700" fill="currentColor" viewBox="0 0 24 24">
                    <path fillRule="evenodd" d="M19.916 4.626a.75.75 0 01.208 1.04l-9 13.5a.75.75 0 01-1.154.114l-6-6a.75.75 0 011.06-1.06l5.353 5.353 8.493-12.739a.75.75 0 011.04-.208z" clipRule="evenodd" />
                  </svg>
                </div>
                <p className="text-green-800 font-medium">{successMessage}</p>
              </div>
              <button
                onClick={() => setSuccessMessage('')}
                className="text-green-700 hover:text-green-800 transition-colors"
                title="Close message"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Back Button */}
        <div className="mb-2">
              <button
                onClick={() => navigate('/workforce')}
            className="text-slate-600 hover:text-slate-800 flex items-center gap-2"
              >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"/>
                </svg>
                Back to Workforce
              </button>
            </div>

        {/* Header */}
        <div className="bg-white border border-slate-200 rounded-lg p-3 mb-2">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="page-title text-xl">Compare Employee Update</h1>
              <p className="page-subtitle">
                <span className="font-semibold">{employee_name}</span>
                {employee_email && <span className="ml-2">({employee_email})</span>}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleReject}
                disabled={isProcessing}
                className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Reject
              </button>
              <button
                onClick={handleApprove}
                disabled={isProcessing}
                className="px-3 py-1.5 text-xs font-medium text-white bg-green-700 hover:bg-green-700 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Approve
              </button>
            </div>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
          <div className="bg-white border border-slate-200 rounded-lg p-3">
            <div className="text-xs text-slate-600 mb-1">Total Fields</div>
            <div className="text-xl font-bold text-slate-900">{changed_count + unchanged_count}</div>
          </div>
          <div className="bg-white border border-blue-200 rounded-lg p-3">
            <div className="text-xs text-blue-600 mb-1">Changed Fields</div>
            <div className="text-xl font-bold text-blue-700">{changed_count}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-3">
            <div className="text-xs text-slate-600 mb-1">Unchanged Fields</div>
            <div className="text-xl font-bold text-slate-700">{unchanged_count}</div>
          </div>
        </div>

        {/* Changed Fields Table */}
        {changed_fields.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-lg mb-2">
            <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 rounded-t-lg">
              <h2 className="section-title">
                Changed Fields ({changed_count})
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Fields that will be updated if approved
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                      Field
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                      Current Value
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                      New Value
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {changed_fields.map((field, index) => (
                    <tr key={index} className="hover:bg-slate-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="text-sm font-medium text-slate-900">
                          {field.field_label}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-slate-600 bg-red-50 px-3 py-2 rounded border border-red-200">
                          {formatValue(field.existing_value)}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-slate-900 bg-green-50 px-3 py-2 rounded border border-green-200 font-medium">
                          {formatValue(field.incoming_value)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Unchanged Fields Table (Collapsible) */}
        {unchanged_fields.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-lg">
            <details className="group">
              <summary className="bg-slate-50 border-b border-slate-200 px-6 py-3 cursor-pointer list-none rounded-t-lg">
                <div className="flex items-center justify-between">
                  <h2 className="section-title">
                    Unchanged Fields ({unchanged_count})
                  </h2>
                  <svg
                    className="w-5 h-5 text-slate-500 transform transition-transform group-open:rotate-180"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Fields that will remain the same
                </p>
              </summary>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Field
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                        Value
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {unchanged_fields.map((field, index) => (
                      <tr key={index} className="hover:bg-slate-50">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="text-sm font-medium text-slate-900">
                            {field.field_label}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm text-slate-600">
                            {formatValue(field.existing_value)}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
        )}

        {/* No Changes Message */}
        {changed_fields.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-lg p-4 text-center">
            <p className="text-slate-700 font-medium">
              No changes detected. All fields match the existing employee record.
            </p>
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      {showConfirmModal && confirmAction && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100] p-4"
          onClick={() => {
            if (!isProcessing) {
              setShowConfirmModal(false)
              setConfirmAction(null)
            }
          }}
        >
          <div
            className="bg-white rounded-lg shadow-lg max-w-md w-full p-4 mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-4 mb-4">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${
                confirmAction === 'approve' 
                  ? 'bg-green-100' 
                  : 'bg-red-100'
              }`}>
                {confirmAction === 'approve' ? (
                  <svg className="w-6 h-6 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                ) : (
                  <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                )}
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-slate-900">
                  {confirmAction === 'approve' ? 'Approve Update' : 'Reject Update'}
                </h3>
              </div>
            </div>

            <div className="mb-6">
              <p className="text-slate-700 mb-2">
                Are you sure you want to {confirmAction} the update for{' '}
                <span className="font-semibold text-slate-900">{employee_name}</span>?
              </p>
              {confirmAction === 'approve' && changed_count > 0 && (
                <p className="text-sm text-slate-500">
                  This will update {changed_count} field{changed_count > 1 ? 's' : ''} in the employee record.
                </p>
              )}
            </div>

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => {
                  if (!isProcessing) {
                    setShowConfirmModal(false)
                    setConfirmAction(null)
                  }
                }}
                disabled={isProcessing}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                onClick={executeAction}
                disabled={isProcessing}
                className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 flex items-center gap-2 justify-center min-w-[100px] ${
                  confirmAction === 'approve'
                    ? 'bg-green-700 hover:bg-green-700 focus:ring-green-700 disabled:bg-green-700 disabled:cursor-not-allowed'
                    : 'bg-red-600 hover:bg-red-700 focus:ring-red-500 disabled:bg-red-400 disabled:cursor-not-allowed'
                }`}
              >
                {isProcessing ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Processing...</span>
                  </>
                ) : (
                  confirmAction === 'approve' ? 'Approve' : 'Reject'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default CompareEmployeeUpdate

