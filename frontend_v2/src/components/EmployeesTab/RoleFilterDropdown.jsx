/**
 * RoleFilterDropdown - Dropdown component for filtering employees by role
 * Extracted for better separation of concerns and reusability
 */

import React, { memo } from 'react'

const RoleFilterDropdown = memo(({ 
  roles, 
  selectedRoleFilter, 
  onRoleFilterToggle, 
  onClearFilter 
}) => {
  return (
    <div className="absolute top-full left-0 mt-2 w-64 bg-white border border-slate-200 rounded-lg shadow-lg z-10">
      <div className="p-3 border-b border-slate-200">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-medium text-slate-900">Filter by Role</h4>
          {selectedRoleFilter.length > 0 && (
            <button
              onClick={onClearFilter}
              className="text-xs text-green-700 hover:text-green-800"
            >
              Clear All
            </button>
          )}
        </div>
      </div>
      <div className="max-h-48 overflow-y-auto">
        {roles.map((role) => (
          <label key={role.id} className="flex items-center space-x-2 p-3 hover:bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={selectedRoleFilter.includes(role.id)}
              onChange={() => onRoleFilterToggle(role.id)}
              className="rounded border-slate-300 text-green-700 focus:ring-green-700"
            />
            <span className="text-sm text-slate-700">{role.role_name}</span>
          </label>
        ))}
        <label className="flex items-center space-x-2 p-3 hover:bg-slate-50 cursor-pointer border-t border-slate-200">
          <input
            type="checkbox"
            checked={selectedRoleFilter.includes('no-role')}
            onChange={() => onRoleFilterToggle('no-role')}
            className="rounded border-slate-300 text-green-700 focus:ring-green-700"
          />
          <span className="text-sm text-slate-700">No Role Assigned</span>
        </label>
      </div>
    </div>
  )
})

RoleFilterDropdown.displayName = 'RoleFilterDropdown'

export default RoleFilterDropdown
