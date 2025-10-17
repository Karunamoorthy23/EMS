import React from 'react'
import Header from '../components/Header.jsx'
import { usePermissions } from '../context/PermissionContext.jsx'
import { useKRAs } from '../hooks/useKRAs.js'
import KRAManagementTab from './tabs/KRAManagementTab.jsx'

const KRA = () => {
  const { hasPermission } = usePermissions()
  const { 
    kras, 
    loading, 
    error, 
    createKRA, 
    updateKRA, 
    deleteKRA, 
    refresh,
    clearError 
  } = useKRAs()

  // Check permission
  if (!hasPermission('kra-view')) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <div className="w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
            <h2 className="text-xl font-bold text-slate-900 mb-2">Access Denied</h2>
            <p className="text-slate-600">You don't have permission to view KRA Management.</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      <div className="w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Title */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900">
            Key Result Areas (KRA)
          </h1>
          <p className="text-slate-600 mt-1">
            Manage and track key result areas for your organization
          </p>
        </div>

        {/* Error Display */}
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center">
                <svg className="w-5 h-5 text-red-400 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
                </svg>
                <p className="text-red-800">Error: {error}</p>
              </div>
              <button
                onClick={clearError}
                className="text-red-600 hover:text-red-800 transition-colors"
                title="Dismiss error"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Tab Navigation - Single tab for now */}
        <div className="flex space-x-1 mb-8 bg-slate-100 p-1 rounded-lg">
          <button
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-white text-blue-600 shadow-sm"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
            </svg>
            KRA Management
          </button>
        </div>

        {/* Tab Content */}
        <KRAManagementTab 
          kras={kras}
          loading={loading}
          onAdd={createKRA}
          onUpdate={updateKRA}
          onDelete={deleteKRA}
          onRefresh={refresh}
        />
      </div>
    </div>
  )
}

export default KRA