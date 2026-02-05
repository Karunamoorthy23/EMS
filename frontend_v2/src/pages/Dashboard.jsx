import { useState, useEffect, useCallback } from 'react';
import { useEmployees } from '../context/EmployeeContext.jsx';
import Header from '../components/Header.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { getCookie } from '../utils/helpers.js';
import { TOKEN, getApiBaseUrl } from '../utils/constants.js';

const Dashboard = () => {
  const { getStats, getAllEmployees } = useEmployees();
  
  const stats = getStats();
  const allEmployees = getAllEmployees();
  
  // State for allocation data
  const [projects, setProjects] = useState([]);
  const [weeklyAllocations, setWeeklyAllocations] = useState([]);
  const [allocationLoading, setAllocationLoading] = useState(false);
  const [allocationError, setAllocationError] = useState(null);

  // Fetch allocation data
  const fetchAllocationData = useCallback(async () => {
    const token = getCookie(TOKEN);
    if (!token) {
      setAllocationError('Authentication token not found');
      return;
    }

    try {
      setAllocationLoading(true);
      setAllocationError(null);
      
      const baseUrl = getApiBaseUrl();
      
      const [minimalProjectsResponse, allocationsResponse] = await Promise.all([
        fetch(`${baseUrl}/api/projects/minimal`, {
          headers: { 
            'Authorization': `Bearer ${token}`, 
            'Content-Type': 'application/json' 
          }
        }),
        fetch(`${baseUrl}/api/allocations`, {
          headers: { 
            'Authorization': `Bearer ${token}`, 
            'Content-Type': 'application/json' 
          }
        })
      ]);
      
      if (minimalProjectsResponse.ok) {
        const minimalData = await minimalProjectsResponse.json();
        const projectNames = minimalData.projects || [];
        const filterProjects = projectNames.map(name => ({ name }));
        setProjects(filterProjects);
      } else {
        console.error('Error fetching projects:', minimalProjectsResponse.status);
        setAllocationError(`Failed to load projects: ${minimalProjectsResponse.status}`);
      }
      
      if (allocationsResponse.ok) {
        const allocationsData = await allocationsResponse.json();
        setWeeklyAllocations(allocationsData.allocations || []);
      } else {
        console.error('Error fetching allocations:', allocationsResponse.status);
      }
      
    } catch (err) {
      console.error('Error fetching allocation data:', err);
      setAllocationError('Failed to load allocation data');
    } finally {
      setAllocationLoading(false);
    }
  }, []);

  // Fetch data on mount
  useEffect(() => {
    fetchAllocationData();
  }, [fetchAllocationData]);

  return (
    <div className="min-h-screen bg-slate-100 font-sans">
      <Header />
      
      <main className="w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-4">
        {/* Clean Welcome Section */}
        <div className="mb-4 animate-fade-in">
          <h1 className="page-title text-xl">Employee Directory</h1>
          <p className="page-subtitle">Manage your organization's workforce efficiently</p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="card p-4">
            <div className="text-sm text-slate-500 font-medium">Total Employees</div>
            <div className="text-2xl font-bold text-slate-900">{stats.total}</div>
          </div>
          <div className="card p-4">
            <div className="text-sm text-slate-500 font-medium">Active</div>
            <div className="text-2xl font-bold text-green-600">{stats.active}</div>
          </div>
          <div className="card p-4">
            <div className="text-sm text-slate-500 font-medium">Projects</div>
            <div className="text-2xl font-bold text-blue-600">{projects.length}</div>
          </div>
        </div>

        {/* Employee List Placeholder */}
        <div className="card p-6 animate-slide-in">
          <h2 className="section-title mb-4">Recent Employees</h2>
          {allEmployees.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              <p>No employees loaded yet.</p>
              <p className="text-sm mt-2">Employee data will appear here once loaded.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {allEmployees.slice(0, 5).map((emp, index) => (
                <div key={emp.id || index} className="flex items-center gap-4 p-3 bg-slate-50 rounded-lg">
                  <div className="avatar avatar-sm bg-green-700">
                    {(emp.first_name || emp.firstName || '?')[0]}
                    {(emp.last_name || emp.lastName || '?')[0]}
                  </div>
                  <div>
                    <div className="font-medium text-slate-900">
                      {emp.first_name || emp.firstName} {emp.last_name || emp.lastName}
                    </div>
                    <div className="text-sm text-slate-500">{emp.designation || emp.title || 'N/A'}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
