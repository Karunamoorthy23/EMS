/**
 * Permission utility functions for RBAC
 * DEPRECATED: Use usePermissions() from PermissionContext instead
 * This file is kept for backward compatibility only
 * 
 * Note: These functions are provided as fallbacks but should not be used
 * in new code. Always use the PermissionContext hook instead.
 */

/**
 * Check if user has a specific permission (DEPRECATED)
 * @param {string} permission - The permission to check
 * @returns {boolean} - True if user has permission, false otherwise
 * @deprecated Use usePermissions().hasPermission() instead
 */
export const hasPermission = (permission) => {
  if (process.env.NODE_ENV === 'development') {
    console.warn('permissionUtils.hasPermission() is deprecated. Use usePermissions().hasPermission() from PermissionContext instead.');
  }
  
  try {
    const user = JSON.parse(localStorage.getItem('user') || localStorage.getItem('user_data') || '{}');
    return user.permissions?.includes(permission) || false;
  } catch (error) {
    console.error('Error checking permission:', error);
    return false;
  }
};

/**
 * Check if user has any of the provided permissions (DEPRECATED)
 * @param {string[]} permissions - Array of permissions to check
 * @returns {boolean} - True if user has any of the permissions
 * @deprecated Use usePermissions().hasAnyPermission() instead
 */
export const hasAnyPermission = (permissions) => {
  if (process.env.NODE_ENV === 'development') {
    console.warn('permissionUtils.hasAnyPermission() is deprecated. Use usePermissions().hasAnyPermission() from PermissionContext instead.');
  }
  return permissions.some(permission => hasPermission(permission));
};

/**
 * Check if user has all of the provided permissions (DEPRECATED)
 * @param {string[]} permissions - Array of permissions to check
 * @returns {boolean} - True if user has all permissions
 * @deprecated Use usePermissions().hasAllPermissions() instead
 */
export const hasAllPermissions = (permissions) => {
  if (process.env.NODE_ENV === 'development') {
    console.warn('permissionUtils.hasAllPermissions() is deprecated. Use usePermissions().hasAllPermissions() from PermissionContext instead.');
  }
  return permissions.every(permission => hasPermission(permission));
};

/**
 * Get all user permissions (DEPRECATED)
 * @returns {string[]} - Array of user permissions
 * @deprecated Use usePermissions().permissions instead
 */
export const getUserPermissions = () => {
  if (process.env.NODE_ENV === 'development') {
    console.warn('permissionUtils.getUserPermissions() is deprecated. Use usePermissions().permissions from PermissionContext instead.');
  }
  try {
    const user = JSON.parse(localStorage.getItem('user') || localStorage.getItem('user_data') || '{}');
    return user.permissions || [];
  } catch (error) {
    console.error('Error getting user permissions:', error);
    return [];
  }
};
