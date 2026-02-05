/**
 * EmployeeRow - Memoized table row component for employee display
 * Prevents unnecessary re-renders when other rows change
 */

import React, { memo } from 'react'

// Reusable icon components to avoid inline SVG duplication
const SpinnerIcon = ({ className = "w-3 h-3" }) => (
  <svg className={`${className} animate-spin`} fill="none" viewBox="0 0 24 24">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
  </svg>
)

const CloseIcon = ({ className = "w-3 h-3" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
  </svg>
)

const SettingsIcon = ({ className = "w-4 h-4" }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/>
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
  </svg>
)

const EmployeeRow = memo(({ 
  employee, 
  removingRole, 
  onRemoveRole, 
  onEditRoles 
}) => {
  return (
    <tr className="hover:bg-green-50 transition-all duration-200">
      <td className="py-3 px-4">
        <span className="font-mono text-sm text-slate-600">{employee.employee_id}</span>
      </td>
      <td className="py-3 px-4">
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
            <span className="text-green-700 font-medium text-sm">
              {employee.first_name?.charAt(0) || 'E'}
            </span>
          </div>
          <div>
            <p className="font-medium text-slate-900">
              {employee.first_name} {employee.last_name}
            </p>
          </div>
        </div>
      </td>
      <td className="py-3 px-4">
        <span className="text-slate-600">{employee.email}</span>
      </td>
      <td className="py-3 px-4">
        <div className="flex flex-wrap gap-1">
          {employee.role ? (
            <div className="flex items-center space-x-1">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                {employee.role.role_name}
              </span>
              <button
                onClick={() => onRemoveRole(employee.id, employee.role.id)}
                disabled={removingRole === employee.role.id}
                className="text-red-400 hover:text-red-600 transition-colors p-0.5 rounded hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed"
                title="Remove role"
              >
                {removingRole === employee.role.id ? (
                  <SpinnerIcon />
                ) : (
                  <CloseIcon />
                )}
              </button>
            </div>
          ) : (
            <span className="text-slate-400">No role assigned</span>
          )}
        </div>
      </td>
      <td className="py-3 px-4 text-right">
        <button
          onClick={() => onEditRoles(employee)}
          className="text-green-700 hover:text-green-800 transition-colors p-1 rounded hover:bg-green-50 inline-flex items-center gap-1"
          title="Manage roles"
        >
          <SettingsIcon />
          <span className="text-sm">Manage Roles</span>
        </button>
      </td>
    </tr>
  )
}, (prevProps, nextProps) => {
  // Custom comparison for memo - only re-render if these specific props change
  return (
    prevProps.employee.id === nextProps.employee.id &&
    prevProps.employee.role?.id === nextProps.employee.role?.id &&
    prevProps.employee.role?.role_name === nextProps.employee.role?.role_name &&
    prevProps.removingRole === nextProps.removingRole
  )
})

EmployeeRow.displayName = 'EmployeeRow'

export default EmployeeRow
