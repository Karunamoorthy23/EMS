import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { getCookie } from '../utils/helpers.js';
import { TOKEN, getApiBaseUrl } from '../utils/constants.js';
import { useAuth } from './AuthContext.jsx';

const PermissionContext = createContext();

export const usePermissions = () => {
  const context = useContext(PermissionContext);
  if (!context) {
    throw new Error('usePermissions must be used within a PermissionProvider');
  }
  return context;
};

export const PermissionProvider = ({ children }) => {
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [hasFetched, setHasFetched] = useState(false);
  const { user } = useAuth();
  const previousUserRef = useRef(null);

  // Fetch user permissions from API
  const fetchUserPermissions = async (forceRefresh = false) => {
    if (hasFetched && !forceRefresh) {
      console.log('PermissionContext: Permissions already fetched, skipping...');
      return permissions;
    }

    const token = getCookie(TOKEN);
    if (!token) {
      console.warn('No authentication token found for permission fetch');
      return [];
    }

    console.log('PermissionContext: Fetching permissions (page refresh or login)');
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/user/user_info`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch user info: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      
      // Get permissions from response
      const userPermissions = data.permissions || [];
      
      console.log('PermissionContext: Fetched user permissions:', userPermissions.length, 'permissions');
      
      setPermissions(userPermissions);
      setHasFetched(true);
      
      return userPermissions;
    } catch (err) {
      console.error('Error fetching user permissions:', err);
      setError(err.message);
      setPermissions([]);
      return [];
    } finally {
      setLoading(false);
    }
  };

  // Check if user has a specific permission
  const hasPermission = (permission) => {
    if (!permission) return false;
    return permissions.includes(permission);
  };

  // Check if user has any of the specified permissions
  const hasAnyPermission = (permissionList) => {
    if (!Array.isArray(permissionList) || permissionList.length === 0) return false;
    return permissionList.some(permission => hasPermission(permission));
  };

  // Check if user has all of the specified permissions
  const hasAllPermissions = (permissionList) => {
    if (!Array.isArray(permissionList) || permissionList.length === 0) return false;
    return permissionList.every(permission => hasPermission(permission));
  };

  // Clear permissions (useful for logout)
  const clearPermissions = () => {
    setPermissions([]);
    setError(null);
    setHasFetched(false);
  };

  // Refresh permissions (for manual use only - forces refresh)
  const refreshPermissions = async () => {
    console.log('PermissionContext: Manual refresh requested');
    return await fetchUserPermissions(true);
  };

  // Watch for user state changes to fetch permissions when user logs in
  useEffect(() => {
    const token = getCookie(TOKEN);
    const previousUser = previousUserRef.current;
    
    const userJustLoggedIn = previousUser === null && user !== null && previousUser !== user;
    const userJustLoggedOut = previousUser !== null && user === null;
    
    if (userJustLoggedOut) {
      console.log('PermissionContext: User logged out, clearing permissions');
      setPermissions([]);
      setHasFetched(false);
      previousUserRef.current = null;
      return;
    }
    
    if (token) {
      if (userJustLoggedIn || (!hasFetched && user)) {
        console.log('PermissionContext: User logged in or permissions not fetched, fetching permissions');
        fetchUserPermissions();
      }
    } else {
      if (permissions.length > 0 || hasFetched) {
        console.log('PermissionContext: No token found, clearing permissions');
        setPermissions([]);
        setHasFetched(false);
      }
    }
    
    previousUserRef.current = user;
  }, [user, hasFetched]);

  const value = {
    permissions,
    loading,
    error,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    clearPermissions,
    refreshPermissions,
    fetchUserPermissions
  };

  return (
    <PermissionContext.Provider value={value}>
      {children}
    </PermissionContext.Provider>
  );
};

export default PermissionContext;
