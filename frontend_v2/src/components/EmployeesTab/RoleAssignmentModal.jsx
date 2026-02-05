/**
 * RoleAssignmentModal - Modal for assigning roles to employees
 * Extracted for better separation of concerns
 */

import React, { memo } from 'react'

// Reusable icon components
const SearchIcon = ({ className = "h-4 w-4" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
  </svg>
)

const CloseIcon = ({ className = "w-6 h-6" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
  </svg>
)

const SpinnerIcon = ({ className = "h-4 w-4" }) => (
  <svg className={`${className} animate-spin`} fill="none" viewBox="0 0 24 24">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
  </svg>
)

const RoleAssignmentModal = memo(({
  selectedEmployee,
  filteredRoles,
  roleSearchTerm,
  formData,
  isUpdating,
  onClose,
  onRoleSearchChange,
  onRoleSelect,
  onSubmit
}) => {
  if (!selectedEmployee) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-200">
          <h3 className="text-lg font-semibold text-slate-900">
            Manage Roles for {selectedEmployee.first_name} {selectedEmployee.last_name}
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 transition-colors"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6">
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Assign Role
              </label>
              
              {/* Role Search Bar */}
              <div className="mb-3">
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <SearchIcon className="h-4 w-4 text-slate-400" />
                  </div>
                  <input
                    type="text"
                    placeholder="Search roles..."
                    value={roleSearchTerm}
                    onChange={(e) => onRoleSearchChange(e.target.value)}
                    className="block w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-700 focus:border-green-700"
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-60 overflow-y-auto border border-slate-300 rounded-lg p-3 bg-slate-50">
                {filteredRoles.length > 0 ? (
                  <>
                    {filteredRoles.map((role) => (
                      <label key={role.id} className="flex items-center space-x-2 p-2 hover:bg-white rounded transition-colors">
                        <input
                          type="radio"
                          name="role_selection"
                          value={role.id}
                          checked={formData.role_ids.includes(role.id)}
                          onChange={() => onRoleSelect([role.id])}
                          className="rounded border-slate-300 text-green-700 focus:ring-green-700"
                        />
                        <span className="text-sm text-slate-700">
                          {role.role_name}
                        </span>
                      </label>
                    ))}
                    <label className="flex items-center space-x-2 p-2 hover:bg-white rounded transition-colors">
                      <input
                        type="radio"
                        name="role_selection"
                        value=""
                        checked={formData.role_ids.length === 0}
                        onChange={() => onRoleSelect([])}
                        className="rounded border-slate-300 text-green-700 focus:ring-green-700"
                      />
                      <span className="text-sm text-slate-700">
                        No Role
                      </span>
                    </label>
                  </>
                ) : (
                  <div className="col-span-2 text-center py-4 text-slate-500">
                    {roleSearchTerm ? 'No roles found matching your search.' : 'No roles available.'}
                  </div>
                )}
              </div>
            </div>
          </form>
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-3 p-6 border-t border-slate-200 bg-slate-50 rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-slate-600 hover:text-slate-800 font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onSubmit}
            disabled={isUpdating}
            className="px-4 py-2 text-sm font-medium text-white bg-green-700 rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2"
          >
            {isUpdating ? (
              <>
                <SpinnerIcon />
                Updating...
              </>
            ) : (
              'Update Role'
            )}
          </button>
        </div>
      </div>
    </div>
  )
})

RoleAssignmentModal.displayName = 'RoleAssignmentModal'

export default RoleAssignmentModal
