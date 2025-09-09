import { useState } from 'react'
import Header from '../components/Header.jsx'

const ProjectAllocations = () => {
  const [allocations, setAllocations] = useState([
    {
      id: 1,
      employeeId: 'EMP001',
      employeeName: 'John Smith',
      projectId: 1,
      projectName: 'Employee Management System',
      role: 'Lead Developer',
      allocationPercentage: 100,
      startDate: '2024-01-15',
      endDate: '2024-06-30',
      status: 'Active'
    },
    {
      id: 2,
      employeeId: 'EMP002',
      employeeName: 'Alice Johnson',
      projectId: 1,
      projectName: 'Employee Management System',
      role: 'Frontend Developer',
      allocationPercentage: 80,
      startDate: '2024-01-15',
      endDate: '2024-06-30',
      status: 'Active'
    },
    {
      id: 3,
      employeeId: 'EMP003',
      employeeName: 'Bob Wilson',
      projectId: 2,
      projectName: 'SSO Integration',
      role: 'Backend Developer',
      allocationPercentage: 100,
      startDate: '2024-02-01',
      endDate: '2024-04-30',
      status: 'Active'
    },
    {
      id: 4,
      employeeId: 'EMP004',
      employeeName: 'Carol Davis',
      projectId: 2,
      projectName: 'SSO Integration',
      role: 'DevOps Engineer',
      allocationPercentage: 50,
      startDate: '2024-02-01',
      endDate: '2024-04-30',
      status: 'Active'
    },
    {
      id: 5,
      employeeId: 'EMP005',
      employeeName: 'David Brown',
      projectId: 3,
      projectName: 'Mobile App Development',
      role: 'Mobile Developer',
      allocationPercentage: 100,
      startDate: '2024-05-01',
      endDate: '2024-12-31',
      status: 'Planning'
    }
  ])

  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newAllocation, setNewAllocation] = useState({
    employeeId: '',
    employeeName: '',
    projectId: '',
    projectName: '',
    role: '',
    allocationPercentage: 100,
    startDate: '',
    endDate: '',
    status: 'Active'
  })

  const getStatusColor = (status) => {
    switch (status) {
      case 'Active':
        return 'bg-green-100 text-green-800'
      case 'Planning':
        return 'bg-yellow-100 text-yellow-800'
      case 'Completed':
        return 'bg-blue-100 text-blue-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const handleCreateAllocation = () => {
    const allocation = {
      ...newAllocation,
      id: Math.max(...allocations.map(a => a.id)) + 1
    }
    setAllocations([...allocations, allocation])
    setNewAllocation({
      employeeId: '',
      employeeName: '',
      projectId: '',
      projectName: '',
      role: '',
      allocationPercentage: 100,
      startDate: '',
      endDate: '',
      status: 'Active'
    })
    setShowCreateModal(false)
  }

  const handleDeleteAllocation = (id) => {
    if (window.confirm('Are you sure you want to delete this allocation?')) {
      setAllocations(allocations.filter(allocation => allocation.id !== id))
    }
  }

  // Calculate stats
  const totalAllocations = allocations.length
  const activeAllocations = allocations.filter(a => a.status === 'Active').length
  const totalAllocationPercentage = allocations.reduce((sum, a) => sum + a.allocationPercentage, 0)

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header Section */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Project Allocations</h1>
          <p className="text-slate-600">Manage employee project assignments and resource allocation</p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
            <div className="flex items-center">
              <div className="p-2 bg-blue-100 rounded-lg">
                <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"/>
                </svg>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-slate-600">Total Allocations</p>
                <p className="text-2xl font-bold text-slate-900">{totalAllocations}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
            <div className="flex items-center">
              <div className="p-2 bg-green-100 rounded-lg">
                <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                </svg>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-slate-600">Active Allocations</p>
                <p className="text-2xl font-bold text-slate-900">{activeAllocations}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
            <div className="flex items-center">
              <div className="p-2 bg-purple-100 rounded-lg">
                <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
                </svg>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-slate-600">Total Allocation %</p>
                <p className="text-2xl font-bold text-slate-900">{totalAllocationPercentage}%</p>
              </div>
            </div>
          </div>
        </div>

        {/* Allocations Table */}
        <div className="bg-white rounded-lg shadow-sm border border-slate-200">
          <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
            <h2 className="text-lg font-semibold text-slate-900">All Allocations</h2>
            <button
              onClick={() => setShowCreateModal(true)}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
            >
              + Add Allocation
            </button>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Employee
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Project
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Role
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Allocation
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Timeline
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {allocations.map((allocation) => (
                  <tr key={allocation.id} className="hover:bg-slate-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>
                        <div className="text-sm font-medium text-slate-900">
                          {allocation.employeeName}
                        </div>
                        <div className="text-sm text-slate-500">
                          {allocation.employeeId}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>
                        <div className="text-sm font-medium text-slate-900">
                          {allocation.projectName}
                        </div>
                        <div className="text-sm text-slate-500">
                          ID: {allocation.projectId}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                      {allocation.role}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="w-16 bg-slate-200 rounded-full h-2 mr-2">
                          <div 
                            className="bg-blue-600 h-2 rounded-full" 
                            style={{ width: `${allocation.allocationPercentage}%` }}
                          ></div>
                        </div>
                        <span className="text-sm text-slate-600">{allocation.allocationPercentage}%</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(allocation.status)}`}>
                        {allocation.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                      {allocation.startDate} - {allocation.endDate}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                      <button
                        onClick={() => handleDeleteAllocation(allocation.id)}
                        className="text-red-600 hover:text-red-800"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Create Allocation Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 w-full max-w-md">
              <h3 className="text-lg font-semibold mb-4">Create New Allocation</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Employee ID</label>
                  <input
                    type="text"
                    value={newAllocation.employeeId}
                    onChange={(e) => setNewAllocation({...newAllocation, employeeId: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="EMP001"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Employee Name</label>
                  <input
                    type="text"
                    value={newAllocation.employeeName}
                    onChange={(e) => setNewAllocation({...newAllocation, employeeName: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="John Smith"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Project ID</label>
                  <input
                    type="text"
                    value={newAllocation.projectId}
                    onChange={(e) => setNewAllocation({...newAllocation, projectId: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="1"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Project Name</label>
                  <input
                    type="text"
                    value={newAllocation.projectName}
                    onChange={(e) => setNewAllocation({...newAllocation, projectName: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Employee Management System"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Role</label>
                  <input
                    type="text"
                    value={newAllocation.role}
                    onChange={(e) => setNewAllocation({...newAllocation, role: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Lead Developer"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Allocation Percentage</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={newAllocation.allocationPercentage}
                    onChange={(e) => setNewAllocation({...newAllocation, allocationPercentage: parseInt(e.target.value)})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Start Date</label>
                    <input
                      type="date"
                      value={newAllocation.startDate}
                      onChange={(e) => setNewAllocation({...newAllocation, startDate: e.target.value})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">End Date</label>
                    <input
                      type="date"
                      value={newAllocation.endDate}
                      onChange={(e) => setNewAllocation({...newAllocation, endDate: e.target.value})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={newAllocation.status}
                    onChange={(e) => setNewAllocation({...newAllocation, status: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Planning">Planning</option>
                    <option value="Active">Active</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateAllocation}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Create Allocation
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default ProjectAllocations