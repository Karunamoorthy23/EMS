import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import apiClient from '../utils/auth.js';
import Header from '../components/Header.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

const ProjectDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [allocations, setAllocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchProjectAllocations();
  }, [id]);

  const fetchProjectAllocations = async () => {
    try {
      setLoading(true);
      const response = await apiClient.get('/api/allocations');
      const projectAllocations = response.data.allocations?.filter(
        alloc => alloc.project_name === decodeURIComponent(id)
      ) || [];
      setAllocations(projectAllocations);
    } catch (err) {
      console.error('Error fetching project allocations:', err);
      setError('Failed to load project details');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <LoadingSpinner message="Loading project details..." fullScreen />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-6">
          <button onClick={() => navigate('/projects')} className="btn-secondary mb-4">
            ← Back to Projects
          </button>
          <h1 className="text-3xl font-bold text-slate-900">{decodeURIComponent(id)}</h1>
          <p className="text-slate-600 mt-2">Project allocations and team members</p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600">
            {error}
          </div>
        )}

        <div className="card p-6">
          <h2 className="text-xl font-semibold text-slate-900 mb-4">Team Allocations</h2>
          {allocations.length > 0 ? (
            <div className="space-y-3">
              {allocations.map((alloc, index) => (
                <div key={index} className="p-4 bg-slate-50 rounded-lg">
                  <div className="font-medium text-slate-900">{alloc.employee_name}</div>
                  <div className="text-sm text-slate-600">
                    {alloc.allocation_percentage}% allocated
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-slate-600">No allocations found for this project</p>
          )}
        </div>
      </main>
    </div>
  );
};

export default ProjectDetails;
