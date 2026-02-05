import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../utils/auth.js';
import Header from '../components/Header.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

const Projects = () => {
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchProjects();
  }, []);

  const fetchProjects = async () => {
    try {
      setLoading(true);
      const response = await apiClient.get('/api/projects/minimal');
      setProjects(response.data.projects || []);
    } catch (err) {
      console.error('Error fetching projects:', err);
      setError('Failed to load projects');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <LoadingSpinner message="Loading projects..." fullScreen />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-slate-900">Projects & Allocations</h1>
          <p className="text-slate-600 mt-2">Manage project allocations and resources</p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {projects.map((project, index) => (
            <div key={index} className="card p-6 hover:shadow-lg transition-shadow cursor-pointer"
                 onClick={() => navigate(`/project/${encodeURIComponent(project)}`)}>
              <h3 className="font-semibold text-slate-900 mb-2">{project}</h3>
              <p className="text-sm text-slate-600">Click to view details</p>
            </div>
          ))}
        </div>

        {projects.length === 0 && !error && (
          <div className="card p-8 text-center">
            <p className="text-slate-600">No projects found</p>
          </div>
        )}
      </main>
    </div>
  );
};

export default Projects;
