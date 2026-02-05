import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import Header from '../../components/Header.jsx';

const Culture = () => {
  const location = useLocation();
  const [activeTab, setActiveTab] = useState(() => {
    if (location.pathname.includes('/performance')) return 'performance';
    if (location.pathname.includes('/morale')) return 'morale';
    return 'overview';
  });

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-slate-900">Culture & Performance</h1>
          <p className="text-slate-600 mt-2">Employee engagement and performance tracking</p>
        </div>

        <div className="card p-6">
          <div className="flex gap-4 mb-6 border-b border-slate-200">
            <button
              onClick={() => setActiveTab('overview')}
              className={`pb-2 px-4 font-medium transition-colors ${
                activeTab === 'overview'
                  ? 'text-green-700 border-b-2 border-green-700'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveTab('performance')}
              className={`pb-2 px-4 font-medium transition-colors ${
                activeTab === 'performance'
                  ? 'text-green-700 border-b-2 border-green-700'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Performance Evaluator
            </button>
            <button
              onClick={() => setActiveTab('morale')}
              className={`pb-2 px-4 font-medium transition-colors ${
                activeTab === 'morale'
                  ? 'text-green-700 border-b-2 border-green-700'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Morale Tracker
            </button>
          </div>

          <div className="py-4">
            {activeTab === 'overview' && (
              <div className="text-center py-12 text-slate-600">
                <p className="text-lg">Culture Overview</p>
                <p className="text-sm mt-2">Organization culture metrics and insights</p>
              </div>
            )}
            {activeTab === 'performance' && (
              <div className="text-center py-12 text-slate-600">
                <p className="text-lg">Performance Evaluator</p>
                <p className="text-sm mt-2">Evaluate and track employee performance</p>
              </div>
            )}
            {activeTab === 'morale' && (
              <div className="text-center py-12 text-slate-600">
                <p className="text-lg">Morale Tracker</p>
                <p className="text-sm mt-2">Monitor team morale and engagement</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default Culture;
