import { useMemo } from 'react';
import { useEmployees } from '../context/EmployeeContext.jsx';
import { useProjectsDataCache } from '../context/ProjectsDataCacheContext.jsx';
import Header from '../components/Header.jsx';
import EmployeeDirectory from './EmployeeDirectory.jsx';

const Dashboard = () => {
  const { getStats } = useEmployees();
  const { getCachedProjects, getCachedAllocations, isLoading, getError } = useProjectsDataCache();
  
  // Get stats from EmployeeContext
  const stats = useMemo(() => getStats(), [getStats]);
  
  // Get cached projects and allocations from ProjectsDataCacheContext
  // This reuses the same cache as the Projects page, preventing duplicate API calls
  const cachedProjects = getCachedProjects();
  const cachedAllocations = getCachedAllocations();
  
  // Transform projects to format expected by EmployeeDirectory
  const projects = useMemo(() => {
    return cachedProjects.map(name => ({ name }));
  }, [cachedProjects]);
  
  // Pass allocations directly
  const weeklyAllocations = cachedAllocations;
  
  // Get loading and error states from cache context
  const allocationLoading = isLoading('projects') || isLoading('allocations');
  const allocationError = getError('projects') || getError('allocations');

  return (
    <div className="min-h-screen bg-slate-100 font-sans">
      <Header />
      
      <main className="w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-4">
        {/* Clean Welcome Section */}
        <div className="mb-4 animate-fade-in">
          <h1 className="page-title text-xl">Employee Directory</h1>
          <p className="page-subtitle">Manage your organization's workforce efficiently</p>
        </div>

        {/* Employee Directory Section - Embedded exactly like frontend */}
        <div className="animate-slide-in">
          <EmployeeDirectory 
            embedded={true} 
            projects={projects}
            weeklyAllocations={weeklyAllocations}
            allocationLoading={allocationLoading}
            allocationError={allocationError}
          />
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
