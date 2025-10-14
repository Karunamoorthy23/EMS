/**
 * Permission utility functions for RBAC
 * Checks user permissions from JWT token
 */

/**
 * Check if user has a specific permission
 * @param {string} permission - The permission to check
 * @returns {boolean} - True if user has permission, false otherwise
 */
export const hasPermission = (permission) => {
  try {
    // Get user data from localStorage (set during login)
    // Try both 'user' and 'user_data' keys for compatibility
    const user = JSON.parse(localStorage.getItem('user') || localStorage.getItem('user_data') || '{}');
    
    // Check if user has the required permission
    return user.permissions?.includes(permission) || false;
  } catch (error) {
    console.error('Error checking permission:', error);
    return false;
  }
};

/**
 * Check if user has any of the provided permissions
 * @param {string[]} permissions - Array of permissions to check
 * @returns {boolean} - True if user has any of the permissions
 */
export const hasAnyPermission = (permissions) => {
  return permissions.some(permission => hasPermission(permission));
};

/**
 * Check if user has all of the provided permissions
 * @param {string[]} permissions - Array of permissions to check
 * @returns {boolean} - True if user has all permissions
 */
export const hasAllPermissions = (permissions) => {
  return permissions.every(permission => hasPermission(permission));
};

/**
 * Get all user permissions
 * @returns {string[]} - Array of user permissions
 */
export const getUserPermissions = () => {
  try {
    // Try both 'user' and 'user_data' keys for compatibility
    const user = JSON.parse(localStorage.getItem('user') || localStorage.getItem('user_data') || '{}');
    return user.permissions || [];
  } catch (error) {
    console.error('Error getting user permissions:', error);
    return [];
  }
};

