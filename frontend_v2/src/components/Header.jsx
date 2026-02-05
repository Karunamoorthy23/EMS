import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { usePermissions } from '../context/PermissionContext.jsx';
import { useEmployees } from '../context/EmployeeContext.jsx';
import apiClient from '../utils/auth.js';
import { TOKEN } from '../utils/constants.js';
import { getCookie } from '../utils/helpers.js';

const Header = () => {
  const { user, logout } = useAuth();
  const { hasPermission, loading: permissionsLoading } = usePermissions();
  const { refreshEmployees } = useEmployees();
  const location = useLocation();
  const navigate = useNavigate();
  const [showProfileTooltip, setShowProfileTooltip] = useState(false);
  const [employeeId, setEmployeeId] = useState(null);
  
  // Fetch current user's employee ID
  useEffect(() => {
    const fetchMyEmployeeId = async () => {
      if (!user?.email) return;
      try {
        const token = getCookie(TOKEN);
        if (!token) return;
        const response = await apiClient.get('/api/employees/me');
        if (response.data?.id) {
          setEmployeeId(response.data.id);
        }
      } catch (err) {
        console.error('Error fetching current user employee:', err);
      }
    };
    fetchMyEmployeeId();
  }, [user?.email]);
  
  const handleProfileClick = () => {
    if (employeeId) {
      navigate(`/employee-profile/${employeeId}`);
    }
  };

  const isActive = (path) => {
    if (path === '/workforce') {
      return location.pathname === '/workforce' || location.pathname === '/directory';
    }
    return location.pathname === path;
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="bg-white backdrop-blur-sm border-b border-slate-200 sticky top-0 z-50">
      <div className="w-[97%] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo and Brand */}
          <div className="flex items-center space-x-4">
            <Link 
              to="/workforce" 
              className="text-xl font-bold text-slate-800 cursor-pointer hover:opacity-80 transition-opacity duration-200"
            >
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-green-700 rounded-lg flex items-center justify-center">
                  <span className="text-sm font-bold text-white">SS</span>
                </div>
                <span className="hidden sm:inline">SquareShift</span>
              </div>
            </Link>
          </div>
          
          {/* Navigation */}
          <nav className="flex gap-8">
            {(permissionsLoading || hasPermission('view-workforce')) && (
              <Link 
                to="/workforce" 
                className={`font-medium transition-colors ${
                  isActive('/workforce') 
                    ? 'text-slate-900 border-b-2 border-green-800 pb-1' 
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Workforce
              </Link>
            )}
            {(permissionsLoading || hasPermission('projects&allocations-view')) && (
              <Link 
                to="/projects" 
                className={`font-medium transition-colors ${
                  isActive('/projects') 
                    ? 'text-slate-900 border-b-2 border-green-800 pb-1' 
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Projects & Allocations
              </Link>
            )}
            {(permissionsLoading || hasPermission('skills-view')) && (
              <Link 
                to="/skills" 
                className={`font-medium transition-colors ${
                  isActive('/skills') 
                    ? 'text-slate-900 border-b-2 border-green-800 pb-1' 
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Skills
              </Link>
            )}
          </nav>
          
          {/* Right side - User Menu */}
          <div className="flex items-center gap-4">
            {/* User Profile */}
            <div 
              className="relative"
              onMouseEnter={() => setShowProfileTooltip(true)}
              onMouseLeave={() => setShowProfileTooltip(false)}
            >
              <button 
                onClick={handleProfileClick}
                className="flex items-center gap-2 text-slate-700 hover:text-slate-900 transition-colors"
              >
                <div className="w-8 h-8 bg-green-700 rounded-full flex items-center justify-center">
                  <span className="text-sm font-semibold text-white">
                    {user?.initials || user?.name?.charAt(0) || 'U'}
                  </span>
                </div>
                <span className="hidden md:inline font-medium">
                  {user?.displayName || user?.name || 'User'}
                </span>
              </button>
              
              {/* Profile Tooltip */}
              {showProfileTooltip && (
                <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-lg z-50 animate-fade-in">
                  <div className="p-3 border-b border-slate-100">
                    <p className="font-medium text-slate-900">{user?.displayName || user?.name}</p>
                    <p className="text-sm text-slate-500">{user?.email}</p>
                  </div>
                  <div className="p-2">
                    <button
                      onClick={handleLogout}
                      className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;
