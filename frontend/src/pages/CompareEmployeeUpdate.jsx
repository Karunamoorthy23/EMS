import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Header from '../components/Header.jsx'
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
      
      // Refresh employee data if approved (employee was created/updated)
      if (confirmAction === 'approve') {
        try {
          await refreshEmployees()
          console.log('Employee data refreshed after approval')
        } catch (refreshError) {
          console.error('Error refreshing employees:', refreshError)
          // Don't fail the whole operation if refresh fails
        }
      }
      
      // Navigate back to dashboard after successful action
      // Add timestamp to force refresh
      navigate('/workforce?refresh=' + Date.now())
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
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="flex items-center justify-center h-screen">
          <div className="text-center">
            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-slate-600">Loading comparison data...</p>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="container mx-auto px-4 py-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-6">
            <h2 className="text-xl font-semibold text-red-800 mb-2">Error</h2>
            <p className="text-red-600">{error}</p>
            <button
              onClick={() => navigate('/workforce')}
              className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
            >
              Go Back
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
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <button
                onClick={() => navigate('/workforce')}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
                Back to Workforce
              </button>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 mb-2">
                Compare Employee Update
              </h1>
              <p className="text-slate-600">
                <span className="font-semibold">{employee_name}</span>
                {employee_email && <span className="ml-2 text-slate-500">({employee_email})</span>}
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={handleReject}
                disabled={isProcessing}
                className="px-6 py-2.5 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Reject
              </button>
              <button
                onClick={handleApprove}
                disabled={isProcessing}
                className="px-6 py-2.5 text-sm font-medium text-white bg-green-600 hover:bg-green-700 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Approve
              </button>
            </div>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4">
            <div className="text-sm text-slate-600 mb-1">Total Fields</div>
            <div className="text-2xl font-bold text-slate-900">{changed_count + unchanged_count}</div>
          </div>
          <div className="bg-blue-50 rounded-lg shadow-sm border border-blue-200 p-4">
            <div className="text-sm text-blue-600 mb-1">Changed Fields</div>
            <div className="text-2xl font-bold text-blue-700">{changed_count}</div>
          </div>
          <div className="bg-slate-50 rounded-lg shadow-sm border border-slate-200 p-4">
            <div className="text-sm text-slate-600 mb-1">Unchanged Fields</div>
            <div className="text-2xl font-bold text-slate-700">{unchanged_count}</div>
          </div>
        </div>

        {/* Changed Fields Table */}
        {changed_fields.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 mb-6">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">
                Changed Fields ({changed_count})
              </h2>
              <p className="text-sm text-slate-500 mt-1">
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
          <div className="bg-white rounded-lg shadow-sm border border-slate-200">
            <details className="group">
              <summary className="px-6 py-4 border-b border-slate-200 cursor-pointer list-none">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-slate-900">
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
                <p className="text-sm text-slate-500 mt-1">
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
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 text-center">
            <p className="text-blue-800 font-medium">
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
            className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-4 mb-4">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${
                confirmAction === 'approve' 
                  ? 'bg-green-100' 
                  : 'bg-red-100'
              }`}>
                {confirmAction === 'approve' ? (
                  <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
                    ? 'bg-green-600 hover:bg-green-700 focus:ring-green-500 disabled:bg-green-400 disabled:cursor-not-allowed'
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

