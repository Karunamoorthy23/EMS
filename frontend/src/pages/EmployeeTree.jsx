import React, { useState, useEffect, useRef, useCallback } from 'react'
import { usePermissions } from '../context/PermissionContext.jsx'
import Header from '../components/Header.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { getCookie } from '../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '../utils/constants.js'
import axios from 'axios'

const NODE_WIDTH = 200
const NODE_HEIGHT = 120
const HORIZONTAL_SPACING = 250
const VERTICAL_SPACING = 150

// Employee Node Component
const EmployeeNode = ({ node, x, y, isCollapsed, onToggle, onAddClick, canEdit, selectedNode, onNodeClick }) => {
  const isSelected = selectedNode?.id === node.id
  
  return (
    <g transform={`translate(${x}, ${y})`}>
      {/* Node Container */}
      <g 
        className="cursor-pointer"
        onClick={() => onNodeClick && onNodeClick(node)}
      >
        {/* Background */}
        <rect
          width={NODE_WIDTH}
          height={NODE_HEIGHT}
          rx={8}
          fill={isSelected ? '#dcfce7' : 'white'}
          stroke={isSelected ? '#166534' : '#e2e8f0'}
          strokeWidth={isSelected ? 2 : 1}
          className="transition-all duration-200 hover:shadow-lg"
        />
        
        {/* Avatar */}
        <defs>
          <clipPath id={`avatar-clip-${node.id}`}>
            <circle cx={NODE_WIDTH / 2} cy={35} r={25} />
          </clipPath>
        </defs>
        {node.avatar ? (
          <image
            href={node.avatar}
            x={NODE_WIDTH / 2 - 25}
            y={10}
            width={50}
            height={50}
            clipPath={`url(#avatar-clip-${node.id})`}
            className="object-cover"
          />
        ) : (
          <>
            <circle
              cx={NODE_WIDTH / 2}
              cy={35}
              r={25}
              fill="#426653"
              className="flex items-center justify-center"
            />
            <text
              x={NODE_WIDTH / 2}
              y={40}
              textAnchor="middle"
              fill="white"
              fontSize="20"
              fontWeight="bold"
            >
              {node.name.charAt(0).toUpperCase()}
            </text>
          </>
        )}
        
        {/* Name */}
        <text
          x={NODE_WIDTH / 2}
          y={75}
          textAnchor="middle"
          fill="#1e293b"
          fontSize="13"
          fontWeight="600"
          className="select-none"
        >
          {node.name.length > 20 ? node.name.substring(0, 20) + '...' : node.name}
        </text>
        
        {/* Title */}
        <text
          x={NODE_WIDTH / 2}
          y={92}
          textAnchor="middle"
          fill="#64748b"
          fontSize="11"
          className="select-none"
        >
          {node.title ? (node.title.length > 25 ? node.title.substring(0, 25) + '...' : node.title) : 'No Title'}
        </text>
        
        {/* Team Size Badge */}
        {node.team_size > 0 && (
          <>
            <rect
              x={NODE_WIDTH - 45}
              y={5}
              width={40}
              height={20}
              rx={10}
              fill="#3b82f6"
              className="select-none"
            />
            <text
              x={NODE_WIDTH - 25}
              y={18}
              textAnchor="middle"
              fill="white"
              fontSize="11"
              fontWeight="bold"
              className="select-none"
            >
              {node.team_size}
            </text>
          </>
        )}
      </g>
      
      {/* Collapse/Expand Button */}
      {node.children && node.children.length > 0 && (
        <circle
          cx={NODE_WIDTH / 2}
          cy={NODE_HEIGHT + 15}
          r={12}
          fill="#166534"
          className="cursor-pointer hover:fill-green-700 transition-colors"
          onClick={(e) => {
            e.stopPropagation()
            onToggle(node.id)
          }}
        />
      )}
      {node.children && node.children.length > 0 && (
        <text
          x={NODE_WIDTH / 2}
          y={NODE_HEIGHT + 20}
          textAnchor="middle"
          fill="white"
          fontSize="14"
          fontWeight="bold"
          className="cursor-pointer select-none"
          onClick={(e) => {
            e.stopPropagation()
            onToggle(node.id)
          }}
        >
          {isCollapsed ? '+' : '−'}
        </text>
      )}
      
      {/* Add Employee Button */}
      {canEdit && (
        <g
          className="cursor-pointer"
          onClick={(e) => {
            e.stopPropagation()
            onAddClick(node)
          }}
        >
          <circle
            cx={NODE_WIDTH - 20}
            cy={NODE_HEIGHT - 20}
            r={15}
            fill="#3b82f6"
            className="hover:fill-blue-600 transition-colors"
          />
          <text
            x={NODE_WIDTH - 20}
            y={NODE_HEIGHT - 15}
            textAnchor="middle"
            fill="white"
            fontSize="18"
            fontWeight="bold"
            className="select-none"
          >
            +
          </text>
        </g>
      )}
    </g>
  )
}

// Connection Line Component
const ConnectionLine = ({ x1, y1, x2, y2 }) => {
  const midY = (y1 + y2) / 2
  return (
    <path
      d={`M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`}
      fill="none"
      stroke="#cbd5e1"
      strokeWidth="2"
      markerEnd="url(#arrowhead)"
    />
  )
}

const EmployeeTree = () => {
  const { hasPermission } = usePermissions()
  const [treeData, setTreeData] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [collapsedNodes, setCollapsedNodes] = useState(new Set())
  const [selectedNode, setSelectedNode] = useState(null)
  const [showAssignModal, setShowAssignModal] = useState(false)
  const [assigningManager, setAssigningManager] = useState(null)
  const [allEmployees, setAllEmployees] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedEmployees, setSelectedEmployees] = useState([])
  const [assigning, setAssigning] = useState(false)
  
  // Pan and Zoom state
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const svgRef = useRef(null)
  const containerRef = useRef(null)

  const apiBaseUrl = getApiBaseUrl()

  // Check permissions
  const canView = hasPermission('view-employee-tree')
  const canEdit = hasPermission('edit-employee-tree')

  // Fetch employee tree
  const fetchTree = useCallback(async () => {
    try {
      setLoading(true)
      const token = getCookie(TOKEN)
      const response = await axios.get(`${apiBaseUrl}/api/employee-tree`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      
      if (response.data.success) {
        setTreeData(response.data.tree || [])
      } else {
        setError(response.data.error || 'Failed to fetch employee tree')
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to fetch employee tree')
      console.error('Error fetching tree:', err)
    } finally {
      setLoading(false)
    }
  }, [apiBaseUrl])

  // Fetch all employees for assignment
  const fetchAllEmployees = useCallback(async () => {
    try {
      const token = getCookie(TOKEN)
      const response = await axios.get(`${apiBaseUrl}/api/employee-tree/employees`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      
      if (response.data.success) {
        setAllEmployees(response.data.employees || [])
      }
    } catch (err) {
      console.error('Error fetching employees:', err)
    }
  }, [apiBaseUrl])

  useEffect(() => {
    if (canView) {
      fetchTree()
      fetchAllEmployees()
    }
  }, [canView, fetchTree, fetchAllEmployees])

  // Toggle node collapse
  const toggleNode = (nodeId) => {
    setCollapsedNodes(prev => {
      const newSet = new Set(prev)
      if (newSet.has(nodeId)) {
        newSet.delete(nodeId)
      } else {
        newSet.add(nodeId)
      }
      return newSet
    })
  }

  // Calculate node positions (recursive layout)
  const calculateLayout = (nodes, level = 0, startX = 0, startY = 0) => {
    if (!nodes || nodes.length === 0) return []
    
    const positions = []
    const nodeCount = nodes.length
    const totalWidth = (nodeCount - 1) * HORIZONTAL_SPACING
    const startXCentered = startX - totalWidth / 2
    
    nodes.forEach((node, index) => {
      const isCollapsed = collapsedNodes.has(node.id)
      const hasChildren = node.children && node.children.length > 0 && !isCollapsed
      
      const x = startXCentered + index * HORIZONTAL_SPACING
      const y = startY + level * (NODE_HEIGHT + VERTICAL_SPACING)
      
      positions.push({
        node,
        x,
        y,
        level
      })
      
      if (hasChildren) {
        const childPositions = calculateLayout(
          node.children,
          level + 1,
          x,
          y + NODE_HEIGHT + VERTICAL_SPACING
        )
        positions.push(...childPositions)
      }
    })
    
    return positions
  }

  // Handle pan
  const handleMouseDown = (e) => {
    if (e.button === 0 && !e.target.closest('circle, rect, text')) { // Left mouse button, not on node
      setIsDragging(true)
      setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y })
    }
  }

  const handleMouseMove = (e) => {
    if (isDragging) {
      setPan({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y
      })
    }
  }

  const handleMouseUp = () => {
    setIsDragging(false)
  }

  // Handle assign button click
  const handleAddClick = (node) => {
    if (!canEdit) return
    setAssigningManager(node)
    setShowAssignModal(true)
    setSelectedEmployees([])
    setSearchTerm('')
  }

  // Handle employee selection
  const handleEmployeeToggle = (employeeId) => {
    setSelectedEmployees(prev => {
      if (prev.includes(employeeId)) {
        return prev.filter(id => id !== employeeId)
      } else {
        return [...prev, employeeId]
      }
    })
  }

  // Handle select all
  const handleSelectAll = () => {
    const filtered = filteredEmployees.map(emp => emp.id)
    const allSelected = filtered.every(id => selectedEmployees.includes(id))
    
    if (allSelected) {
      setSelectedEmployees(prev => prev.filter(id => !filtered.includes(id)))
    } else {
      setSelectedEmployees(prev => [...new Set([...prev, ...filtered])])
    }
  }

  // Filter employees (exclude the manager being assigned to)
  const filteredEmployees = allEmployees.filter(emp => {
    // Exclude the manager themselves
    if (assigningManager && emp.id === assigningManager.id) return false
    
    // Apply search filter
    if (!searchTerm) return true
    const search = searchTerm.toLowerCase()
    return (
      emp.name.toLowerCase().includes(search) ||
      emp.email.toLowerCase().includes(search) ||
      emp.employee_id.toLowerCase().includes(search)
    )
  })

  // Handle assign
  const handleAssign = async () => {
    if (!assigningManager || selectedEmployees.length === 0) return

    try {
      setAssigning(true)
      const token = getCookie(TOKEN)
      await axios.post(
        `${apiBaseUrl}/api/employee-tree/assign`,
        {
          manager_id: assigningManager.id,
          employee_ids: selectedEmployees
        },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      )

      setShowAssignModal(false)
      setAssigningManager(null)
      setSelectedEmployees([])
      fetchTree() // Refresh tree
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to assign employees')
    } finally {
      setAssigning(false)
    }
  }

  // Render tree
  const positions = calculateLayout(treeData, 0, 0, 100)
  const minX = positions.length > 0 ? Math.min(...positions.map(p => p.x)) - NODE_WIDTH / 2 : -200
  const maxX = positions.length > 0 ? Math.max(...positions.map(p => p.x)) + NODE_WIDTH / 2 : 200
  const minY = positions.length > 0 ? Math.min(...positions.map(p => p.y)) - NODE_HEIGHT / 2 : 0
  const maxY = positions.length > 0 ? Math.max(...positions.map(p => p.y)) + NODE_HEIGHT / 2 : 400

  const svgWidth = Math.max(2000, (maxX - minX) + 400)
  const svgHeight = Math.max(1000, (maxY - minY) + 400)
  
  const viewBoxX = minX - 200
  const viewBoxY = minY - 200

  if (!canView) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <main className="max-w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="card p-8 text-center">
            <div className="mx-auto w-24 h-24 bg-slate-100 rounded-full flex items-center justify-center mb-4">
              <svg className="w-12 h-12 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
              </svg>
            </div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">Access Denied</h2>
            <p className="text-slate-600">You don't have permission to view Employee Tree.</p>
          </div>
        </main>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <main className="max-w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <LoadingSpinner message="Loading employee tree..." fullScreen={false} />
        </main>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <main className="max-w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-800">{error}</p>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <Header />
      <main className="max-w-[97%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8 animate-fade-in">
          <h1 className="page-title">Employee Tree</h1>
          <p className="page-subtitle">Visualize your organization's hierarchical structure</p>
        </div>

        <div className="card p-6 animate-slide-in">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">Organization Chart</h2>
            </div>
            <div className="flex gap-2">
              {/* Zoom Controls */}
              <div className="flex items-center gap-1 border border-slate-300 rounded-lg overflow-hidden">
                <button
                  onClick={() => setZoom(prev => Math.max(0.3, Math.min(3, prev - 0.1)))}
                  className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 transition-colors border-r border-slate-300"
                  title="Zoom Out"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM13 10H7" />
                  </svg>
                </button>
                <span className="px-3 py-2 bg-slate-50 text-slate-700 text-sm font-medium min-w-[60px] text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={() => setZoom(prev => Math.max(0.3, Math.min(3, prev + 0.1)))}
                  className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
                  title="Zoom In"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v6m3-3H7" />
                  </svg>
                </button>
              </div>
              <button
                onClick={() => {
                  setPan({ x: 0, y: 0 })
                  setZoom(1)
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-sm font-medium text-slate-700 transition-colors"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Org Chart Container */}
          <div
            ref={containerRef}
            className="w-full h-[calc(100vh-320px)] border-2 border-slate-200 rounded-xl overflow-hidden bg-slate-50 relative shadow-sm"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            style={{
              cursor: isDragging ? 'grabbing' : 'grab'
            }}
          >
            <div
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: '0 0',
                width: '100%',
                height: '100%'
              }}
            >
              <svg
                ref={svgRef}
                width={svgWidth}
                height={svgHeight}
                viewBox={`${viewBoxX} ${viewBoxY} ${svgWidth} ${svgHeight}`}
                preserveAspectRatio="none"
              >
                <defs>
                  <marker
                    id="arrowhead"
                    markerWidth="10"
                    markerHeight="10"
                    refX="9"
                    refY="3"
                    orient="auto"
                  >
                    <polygon points="0 0, 10 3, 0 6" fill="#cbd5e1" />
                  </marker>
                </defs>
                <g>

              {/* Connection Lines */}
              {positions.map((pos, idx) => {
                if (!pos.node.children || collapsedNodes.has(pos.node.id)) return null
                
                return pos.node.children.map((child, childIdx) => {
                  const childPos = positions.find(p => p.node.id === child.id)
                  if (!childPos) return null
                  
                  return (
                    <ConnectionLine
                      key={`line-${pos.node.id}-${child.id}`}
                      x1={pos.x + NODE_WIDTH / 2}
                      y1={pos.y + NODE_HEIGHT}
                      x2={childPos.x + NODE_WIDTH / 2}
                      y2={childPos.y}
                    />
                  )
                })
              })}

              {/* Employee Nodes */}
              {positions.map((pos) => (
                <EmployeeNode
                  key={pos.node.id}
                  node={pos.node}
                  x={pos.x}
                  y={pos.y}
                  isCollapsed={collapsedNodes.has(pos.node.id)}
                  onToggle={toggleNode}
                  onAddClick={handleAddClick}
                  canEdit={canEdit}
                  selectedNode={selectedNode}
                  onNodeClick={setSelectedNode}
                />
              ))}
                </g>
              </svg>
            </div>
          </div>
        </div>
      </main>

      {/* Assign Employee Modal */}
      {showAssignModal && assigningManager && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 max-h-[80vh] flex flex-col">
            <div className="p-6 border-b border-slate-200">
              <h2 className="text-xl font-bold text-slate-900">
                Assign Employees to {assigningManager.name}
              </h2>
            </div>

            <div className="p-6 flex-1 overflow-hidden flex flex-col">
              {/* Search */}
              <div className="mb-4">
                <input
                  type="text"
                  placeholder="Search employees..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Select All */}
              {filteredEmployees.length > 0 && (
                <div className="mb-3 pb-3 border-b border-slate-200">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={filteredEmployees.every(emp => selectedEmployees.includes(emp.id))}
                      onChange={handleSelectAll}
                      className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                    />
                    <span className="text-sm font-medium text-slate-700">
                      Select All ({filteredEmployees.length})
                    </span>
                  </label>
                </div>
              )}

              {/* Employee List */}
              <div className="flex-1 overflow-y-auto scrollbar-thin">
                {filteredEmployees.length === 0 ? (
                  <p className="text-slate-500 text-center py-8">No employees found</p>
                ) : (
                  <div className="space-y-2">
                    {filteredEmployees.map((emp) => (
                      <label
                        key={emp.id}
                        className="flex items-center gap-3 p-3 hover:bg-slate-50 rounded-lg cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedEmployees.includes(emp.id)}
                          onChange={() => handleEmployeeToggle(emp.id)}
                          className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                        />
                        <div className="flex items-center gap-3 flex-1">
                          {emp.avatar ? (
                            <img
                              src={emp.avatar}
                              alt={emp.name}
                              className="w-10 h-10 rounded-full object-cover"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-[#426653] flex items-center justify-center text-white font-semibold">
                              {emp.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <p className="text-sm font-medium text-slate-900">{emp.name}</p>
                            <p className="text-xs text-slate-500">{emp.title || 'No Title'}</p>
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="p-6 border-t border-slate-200 flex gap-3">
              <button
                onClick={() => {
                  setShowAssignModal(false)
                  setAssigningManager(null)
                  setSelectedEmployees([])
                  setSearchTerm('')
                }}
                className="flex-1 px-4 py-2 border border-slate-300 rounded-lg text-slate-700 font-medium hover:bg-slate-50"
                disabled={assigning}
              >
                Cancel
              </button>
              <button
                onClick={handleAssign}
                disabled={selectedEmployees.length === 0 || assigning}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {assigning ? 'Assigning...' : `Assign (${selectedEmployees.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default EmployeeTree

