import React, { useState, useEffect, useRef, useCallback } from 'react'
import { usePermissions } from '../context/PermissionContext.jsx'
import Header from '../components/Header.jsx'
import LoadingSpinner from '../components/LoadingSpinner.jsx'
import { getCookie } from '../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '../utils/constants.js'
import axios from 'axios'

const NODE_WIDTH = 220
const NODE_HEIGHT = 90
const HORIZONTAL_SPACING = 280  // Space between columns (left to right)
const VERTICAL_SPACING = 110     // Space between nodes in same column (up to down)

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
      
      {/* Collapse/Expand Button (Right side for left-to-right layout) */}
      {node.children && node.children.length > 0 && (
        <circle
          cx={NODE_WIDTH + 15}
          cy={NODE_HEIGHT / 2}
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
          x={NODE_WIDTH + 15}
          y={NODE_HEIGHT / 2 + 5}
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
          {isCollapsed ? '▶' : '◀'}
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

// Connection Line Component (Left to Right)
const ConnectionLine = ({ x1, y1, x2, y2 }) => {
  const midX = (x1 + x2) / 2
  return (
    <path
      d={`M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`}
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
  const [rootEmployee, setRootEmployee] = useState(null) // Selected root employee for hierarchy
  const [showRootSelector, setShowRootSelector] = useState(true) // Show root selector initially
  const [lastClickTime, setLastClickTime] = useState(0)
  const [lastClickedNode, setLastClickedNode] = useState(null)
  const [showAssignModal, setShowAssignModal] = useState(false)
  const [assigningManager, setAssigningManager] = useState(null)
  const [allEmployees, setAllEmployees] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedEmployees, setSelectedEmployees] = useState([])
  const [assigning, setAssigning] = useState(false)
  
  // Column scroll state
  const [columnScrolls, setColumnScrolls] = useState({}) // { columnIndex: scrollPosition }
  const columnRefs = useRef({}) // Refs for each column container
  const nodeRefs = useRef({}) // Refs for each node to get actual positions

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

  // Build column structure (left to right)
  const buildColumns = (node, columnIndex = 0) => {
    if (!node) return []
    
    const columns = []
    const isCollapsed = collapsedNodes.has(node.id)
    const hasChildren = node.children && node.children.length > 0 && !isCollapsed
    
    // Add current node to current column
    if (!columns[columnIndex]) {
      columns[columnIndex] = []
    }
    columns[columnIndex].push({
      node,
      columnIndex,
      parentId: null
    })
    
    // Add children to next column
    if (hasChildren) {
      const childColumns = buildColumns(node.children[0], columnIndex + 1)
      // Merge child columns
      childColumns.forEach((col, idx) => {
        const actualColIndex = columnIndex + 1 + idx
        if (!columns[actualColIndex]) {
          columns[actualColIndex] = []
        }
        columns[actualColIndex].push(...col)
      })
      
      // Add remaining children
      for (let i = 1; i < node.children.length; i++) {
        const child = node.children[i]
        const childCols = buildColumns(child, columnIndex + 1)
        childCols.forEach((col, idx) => {
          const actualColIndex = columnIndex + 1 + idx
          if (!columns[actualColIndex]) {
            columns[actualColIndex] = []
          }
          // Add with parent reference
          col.forEach(item => {
            columns[actualColIndex].push({
              ...item,
              parentId: node.id
            })
          })
        })
      }
    }
    
    return columns
  }

  // Organize nodes into columns (properly maintaining hierarchy)
  const organizeIntoColumns = (node, columnIndex = 0, columns = [], parentId = null) => {
    if (!node) return columns
    
    const isCollapsed = collapsedNodes.has(node.id)
    const hasChildren = node.children && node.children.length > 0 && !isCollapsed
    
    // Ensure column exists
    if (!columns[columnIndex]) {
      columns[columnIndex] = []
    }
    
    // Check if node already exists in this column (avoid duplicates)
    const exists = columns[columnIndex].some(item => item.node.id === node.id)
    if (!exists) {
      // Add current node to column
      columns[columnIndex].push({
        node,
        parentId: parentId
      })
    }
    
    // Process children in next column
    if (hasChildren) {
      node.children.forEach((child) => {
        organizeIntoColumns(child, columnIndex + 1, columns, node.id)
      })
    }
    
    return columns
  }

  // Find employee in tree data
  const findEmployeeInTree = (tree, employeeId) => {
    for (const root of tree) {
      if (root.id === employeeId) {
        return root
      }
      const findInChildren = (node) => {
        if (node.id === employeeId) return node
        if (node.children) {
          for (const child of node.children) {
            const found = findInChildren(child)
            if (found) return found
          }
        }
        return null
      }
      const found = findInChildren(root)
      if (found) return found
    }
    return null
  }

  // Handle column scroll
  const handleColumnScroll = (columnIndex, direction) => {
    const columnElement = columnRefs.current[columnIndex]
    if (!columnElement) return
    
    const scrollAmount = 150 // pixels to scroll
    const currentScroll = columnElement.scrollTop
    const newScroll = direction === 'up' 
      ? Math.max(0, currentScroll - scrollAmount)
      : Math.min(columnElement.scrollHeight - columnElement.clientHeight, currentScroll + scrollAmount)
    
    columnElement.scrollTo({
      top: newScroll,
      behavior: 'smooth'
    })
    
    setColumnScrolls(prev => ({
      ...prev,
      [columnIndex]: newScroll
    }))
  }

  // Organize nodes into columns
  const displayNode = rootEmployee
  const columns = displayNode ? organizeIntoColumns(displayNode, 0, []) : []

  // Update scroll state when column is scrolled manually
  useEffect(() => {
    const handleScroll = (columnIndex) => {
      const columnElement = columnRefs.current[columnIndex]
      if (columnElement) {
        setColumnScrolls(prev => ({
          ...prev,
          [columnIndex]: columnElement.scrollTop
        }))
      }
    }

    // Add scroll listeners to all columns
    const cleanupFunctions = []
    Object.keys(columnRefs.current).forEach((key) => {
      const element = columnRefs.current[key]
      if (element) {
        const scrollHandler = () => handleScroll(parseInt(key))
        element.addEventListener('scroll', scrollHandler)
        cleanupFunctions.push(() => element.removeEventListener('scroll', scrollHandler))
      }
    })

    return () => {
      cleanupFunctions.forEach(cleanup => cleanup())
    }
  }, [columns.length, columnScrolls])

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

  // Handle root employee selection
  const handleRootSelect = (employee) => {
    // Find the employee in the tree data
    const employeeNode = findEmployeeInTree(treeData, employee.id)
    if (employeeNode) {
      setRootEmployee(employeeNode)
      setShowRootSelector(false)
      setSelectedNode(employeeNode)
    } else {
      // If not found in tree, create a simple node structure
      setRootEmployee({
        id: employee.id,
        name: employee.name,
        title: employee.title,
        avatar: employee.avatar,
        team_size: 0,
        children: []
      })
      setShowRootSelector(false)
      setSelectedNode({
        id: employee.id,
        name: employee.name,
        title: employee.title,
        avatar: employee.avatar
      })
    }
  }

  // Handle node click - set as new root on double click
  const handleNodeClick = (node) => {
    const now = Date.now()
    const timeDiff = now - lastClickTime
    
    // Check for double click (within 300ms)
    if (lastClickedNode?.id === node.id && timeDiff < 300) {
      setRootEmployee(node)
      setShowRootSelector(false)
      setLastClickTime(0)
      setLastClickedNode(null)
    } else {
      setSelectedNode(node)
      setLastClickTime(now)
      setLastClickedNode(node)
    }
  }

  // Handle team size badge click - show assigned employees in new column
  const handleTeamSizeClick = (node, e) => {
    e.stopPropagation()
    if (node.children && node.children.length > 0) {
      // Expand the node if collapsed
      if (collapsedNodes.has(node.id)) {
        toggleNode(node.id)
      }
      // The children will automatically show in the next column
      // Scroll to the first child if needed
      setTimeout(() => {
        const firstChild = node.children[0]
        if (firstChild) {
          const childElement = document.getElementById(`node-${firstChild.id}`)
          if (childElement) {
            childElement.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }
        }
      }, 100)
    }
  }

  // Find path from root to selected employee
  const findPathToNode = (rootNode, targetId, path = []) => {
    if (!rootNode) return null
    
    const currentPath = [...path, rootNode.id]
    
    if (rootNode.id === targetId) {
      return currentPath
    }
    
    if (rootNode.children && rootNode.children.length > 0) {
      for (const child of rootNode.children) {
        const result = findPathToNode(child, targetId, currentPath)
        if (result) return result
      }
    }
    
    return null
  }

  // Get path from root to selected node
  const selectedPath = selectedNode && rootEmployee 
    ? findPathToNode(rootEmployee, selectedNode.id) 
    : null


  if (!canView) {
    return (
      <div className="min-h-screen bg-slate-100">
        <Header />
        <main className="max-w-[100%] mx-auto px-2 sm:px-2 lg:px-2 py-2">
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
         <div className="bg-white p-4 animate-slide-in">
           <div className="flex justify-between items-center mb-3">
             <div>
               <h1 className="text-xl font-semibold text-slate-900 mb-1">Employee Tree</h1>
             </div>
             <div className="flex gap-2">
               {columns.length > 0 && (
                 <div className="text-sm text-slate-500">
                   {columns.length} Column{columns.length !== 1 ? 's' : ''}
                 </div>
               )}
             </div>
           </div>

          {/* Root Employee Selector */}
          {showRootSelector && (
            <div className="mb-4 p-4 bg-slate-50 rounded-lg border border-slate-200">
              <p className="text-sm font-medium text-slate-700 mb-3">Select an employee to view their hierarchy:</p>
              <div className="max-h-48 overflow-y-auto" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                <style>{`
                  div::-webkit-scrollbar {
                    display: none;
                    width: 0;
                    height: 0;
                  }
                `}</style>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                  {allEmployees.map((emp) => (
                    <button
                      key={emp.id}
                      onClick={() => handleRootSelect(emp)}
                      className="flex items-center gap-2 p-2 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 hover:border-blue-500 transition-colors text-left"
                    >
                      {emp.avatar ? (
                        <img src={emp.avatar} alt={emp.name} className="w-8 h-8 rounded-full object-cover" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-[#426653] flex items-center justify-center text-white text-xs font-semibold">
                          {emp.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-slate-900 truncate">{emp.name}</p>
                        <p className="text-xs text-slate-500 truncate">{emp.title || 'No Title'}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Change Root Employee Button */}
          {!showRootSelector && rootEmployee && (
            <div className="mb-1 flex justify-between items-center">
              <div className="flex items-center gap-3">
                <span className="text-sm text-slate-600">Viewing hierarchy for:</span>
                <span className="text-sm font-semibold text-slate-900">{rootEmployee.name}</span>
              </div>
              <button
                onClick={() => {
                  setShowRootSelector(true)
                  setRootEmployee(null)
                  setSelectedNode(null)
                }}
                className="px-3 py-1.5 text-sm bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 transition-colors"
              >
                Change Employee
              </button>
            </div>
          )}

          {/* Org Chart Container - Column Layout */}
          <div className="w-full h-[calc(100vh-10px)] border border-slate-200 rounded-lg overflow-hidden bg-white relative">
            {columns.length === 0 ? (
              <div className="flex items-center justify-center h-full">
                <p className="text-slate-500">Select an employee to view their hierarchy</p>
              </div>
            ) : (
              <div className="relative h-full">
                {/* Connection Lines Overlay (SVG) */}
                <svg className="absolute inset-0 pointer-events-none z-0" style={{ width: '100%', height: '100%' }}>
                  {/* Build a map of all nodes with their positions and draw lines for ALL relationships */}
                  {(() => {
                    // First, build a complete map of all nodes with their positions
                    const nodePositionMap = new Map()
                    columns.forEach((column, colIndex) => {
                      column.forEach((item, rowIndex) => {
                        nodePositionMap.set(item.node.id, {
                          columnIndex: colIndex,
                          rowIndex: rowIndex,
                          node: item.node
                        })
                      })
                    })
                    
                    // Now, iterate through ALL nodes and draw lines for every parent-child relationship
                    const allLines = []
                    
                    // Use the tree structure to find all relationships
                    const processNode = (node, parentColumnIndex = null, parentRowIndex = null) => {
                      if (!node) return
                      
                      const isCollapsed = collapsedNodes.has(node.id)
                      const hasChildren = node.children && node.children.length > 0 && !isCollapsed
                      
                      // Get current node's position
                      const currentNodePos = nodePositionMap.get(node.id)
                      if (!currentNodePos) return
                      
                      const currentColumnIndex = currentNodePos.columnIndex
                      const currentRowIndex = currentNodePos.rowIndex
                      
                       // If this node has a parent, draw T-junction pattern line from parent to this node
                       if (parentColumnIndex !== null && parentRowIndex !== null && parentColumnIndex < currentColumnIndex) {
                         const parentColumnScroll = columnScrolls[parentColumnIndex] || 0
                         const childColumnScroll = columnScrolls[currentColumnIndex] || 0
                         
                         const headerHeight = 32
                         const columnPadding = 8 // p-2 = 8px
                         const nodeGap = 8 // space-y-2 = 8px gap between nodes
                         
                         // Calculate exact Y positions at the vertical center of each node
                         // Formula: header + padding + (rowIndex * (nodeHeight + gap)) + (nodeHeight / 2)
                         const baseParentY = headerHeight + columnPadding + (parentRowIndex * (NODE_HEIGHT + nodeGap)) + (NODE_HEIGHT / 2)
                         const baseChildY = headerHeight + columnPadding + (currentRowIndex * (NODE_HEIGHT + nodeGap)) + (NODE_HEIGHT / 2)
                         
                         // Adjust for scroll position
                         const parentY = baseParentY - parentColumnScroll
                         const childY = baseChildY - childColumnScroll
                         
                         const columnWidth = NODE_WIDTH + 60
                         // Parent X: right edge at exact center (column start + padding + node width)
                         const parentX = (parentColumnIndex * columnWidth) + columnPadding + NODE_WIDTH
                         // Child X: left edge at exact center (column start + padding)
                         const childX = (currentColumnIndex * columnWidth) + columnPadding
                         
                         // Get parent node to check for siblings
                         const parentNode = columns[parentColumnIndex]?.[parentRowIndex]?.node
                         const parentChildren = parentNode?.children || []
                         const currentChildIndex = parentChildren.findIndex(c => c.id === node.id)
                         
                         // Calculate vertical trunk position (center Y of all children)
                         // Find all sibling positions to calculate trunk center
                         const siblingPositions = parentChildren
                           .map(child => nodePositionMap.get(child.id))
                           .filter(Boolean)
                           .map(pos => {
                             const scroll = columnScrolls[pos.columnIndex] || 0
                             return headerHeight + columnPadding + (pos.rowIndex * (NODE_HEIGHT + nodeGap)) + (NODE_HEIGHT / 2) - scroll
                           })
                         
                         const trunkY = siblingPositions.length > 0 
                           ? (Math.min(...siblingPositions) + Math.max(...siblingPositions)) / 2
                           : parentY
                         
                         // Horizontal branch position (midpoint between columns)
                         const branchX = (parentX + childX) / 2
                         
                         // Check if this connection is part of the selected path
                         const isInSelectedPath = selectedPath && parentNode &&
                           selectedPath.includes(parentNode.id) && 
                           selectedPath.includes(node.id) &&
                           selectedPath.indexOf(parentNode.id) === selectedPath.indexOf(node.id) - 1
                         
                         // Draw connection lines: parent center -> child center
                         // Pattern: Horizontal from parent -> Vertical trunk -> Horizontal to child
                         allLines.push(
                           <g key={`line-${parentNode?.id || 'unknown'}-${node.id}`}>
                             {/* Step 1: Horizontal line from parent node center to vertical trunk */}
                             <line
                               x1={parentX}
                               y1={parentY}
                               x2={branchX}
                               y2={parentY}
                               stroke={isInSelectedPath ? "#3b82f6" : "#60a5fa"}
                               strokeWidth={isInSelectedPath ? "3" : "2"}
                               opacity={isInSelectedPath ? "1" : "0.8"}
                             />
                             
                             {/* Step 2: Vertical trunk from parent level to child level */}
                             <line
                               x1={branchX}
                               y1={parentY}
                               x2={branchX}
                               y2={childY}
                               stroke={isInSelectedPath ? "#3b82f6" : "#60a5fa"}
                               strokeWidth={isInSelectedPath ? "3" : "2"}
                               opacity={isInSelectedPath ? "1" : "0.8"}
                             />
                             
                             {/* Step 3: Horizontal line from vertical trunk to child node center */}
                             <line
                               x1={branchX}
                               y1={childY}
                               x2={childX}
                               y2={childY}
                               stroke={isInSelectedPath ? "#3b82f6" : "#60a5fa"}
                               strokeWidth={isInSelectedPath ? "3" : "2"}
                               opacity={isInSelectedPath ? "1" : "0.8"}
                             />
                           </g>
                         )
                       }
                      
                      // Process children
                      if (hasChildren) {
                        node.children.forEach((child) => {
                          const childPos = nodePositionMap.get(child.id)
                          if (childPos) {
                            processNode(child, currentColumnIndex, currentRowIndex)
                          }
                        })
                      }
                    }
                    
                    // Start processing from root
                    if (rootEmployee) {
                      processNode(rootEmployee)
                    }
                    
                    return allLines
                  })()}
                  
                </svg>
                
                {/* Columns */}
                <div className="flex h-full overflow-x-auto relative z-10" style={{ overflowY: 'hidden' }}>
                  {columns.map((column, columnIndex) => {
                    const columnLabel = String.fromCharCode(65 + columnIndex) // A, B, C, etc.
                    const columnElement = columnRefs.current[columnIndex]
                    const currentScroll = columnElement?.scrollTop || 0
                    const canScrollUp = currentScroll > 0
                    const canScrollDown = columnElement 
                      ? columnElement.scrollHeight > columnElement.clientHeight + currentScroll + 10
                      : false
                    
                    return (
                      <div
                        key={columnIndex}
                        className="flex-shrink-0 border-r border-slate-200 last:border-r-0 relative"
                        style={{ width: `${NODE_WIDTH + 60}px` }}
                      >
                        {/* Column Header - Zoho Style (minimal) */}
                        <div className="sticky top-0 z-20 bg-white border-b border-slate-200 px-2 py-1.5 flex items-center justify-between min-h-[32px]">
                          <span className="text-xs font-medium text-slate-600">{columnLabel}</span>
                          <div className="flex flex-col gap-0.5">
                            <button
                              onClick={() => handleColumnScroll(columnIndex, 'up')}
                              disabled={!canScrollUp}
                              className="w-5 h-5 flex items-center justify-center bg-white border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                              title="Scroll Up"
                            >
                              <svg className="w-2.5 h-2.5 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 15l7-7 7 7" />
                              </svg>
                            </button>
                            <button
                              onClick={() => handleColumnScroll(columnIndex, 'down')}
                              disabled={!canScrollDown}
                              className="w-5 h-5 flex items-center justify-center bg-white border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                              title="Scroll Down"
                            >
                              <svg className="w-2.5 h-2.5 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                              </svg>
                            </button>
                          </div>
                        </div>
                        
                        {/* Column Content - Scrollable */}
                        <div
                          ref={el => {
                            if (el) columnRefs.current[columnIndex] = el
                          }}
                          className="overflow-y-auto h-[calc(100%-32px)]"
                          style={{ 
                            scrollBehavior: 'smooth',
                            scrollbarWidth: 'none', // Firefox
                            msOverflowStyle: 'none', // IE and Edge
                          }}
                          onScroll={(e) => {
                            e.stopPropagation() // Prevent event bubbling
                            setColumnScrolls(prev => ({
                              ...prev,
                              [columnIndex]: e.target.scrollTop
                            }))
                          }}
                          onWheel={(e) => {
                            e.stopPropagation() // Prevent scrolling parent
                          }}
                        >
                          <style>{`
                            div::-webkit-scrollbar {
                              display: none; /* Chrome, Safari, Opera */
                              width: 0;
                              height: 0;
                            }
                          `}</style>
                          <div className="p-2 space-y-2">
                            {column.map((item, rowIndex) => {
                              const node = item.node
                              const isCollapsed = collapsedNodes.has(node.id)
                              const hasChildren = node.children && node.children.length > 0 && !isCollapsed
                              
                              // Get scroll position for this column to adjust line positions
                              const columnScroll = columnScrolls[columnIndex] || 0
                              
                              return (
                                <div 
                                  key={node.id} 
                                  id={`node-${node.id}`}
                                  className="relative"
                                  data-row-index={rowIndex}
                                  data-column-index={columnIndex}
                                  data-node-y={16 + 32 + (rowIndex * (NODE_HEIGHT + VERTICAL_SPACING)) + (NODE_HEIGHT / 2) - columnScroll}
                                >
                                  {/* Employee Card - Horizontal Layout */}
                                  <div
                                    className={`bg-white rounded-lg border p-2 cursor-pointer transition-all relative flex items-center gap-3 ${
                                      selectedNode?.id === node.id
                                        ? 'border-blue-500 bg-blue-50 shadow-sm'
                                        : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
                                    }`}
                                    style={{ width: `${NODE_WIDTH}px`, height: `${NODE_HEIGHT}px` }}
                                    onClick={() => handleNodeClick(node)}
                                  >
                                    {/* Avatar - Left Side */}
                                    <div className="flex-shrink-0">
                                      {node.avatar ? (
                                        <img
                                          src={node.avatar}
                                          alt={node.name}
                                          className="w-12 h-12 rounded-full object-cover border-2 border-slate-200"
                                        />
                                      ) : (
                                        <div className="w-12 h-12 rounded-full bg-slate-300 flex items-center justify-center text-slate-600 font-semibold text-base border-2 border-slate-200">
                                          {node.name.charAt(0).toUpperCase()}
                                        </div>
                                      )}
                                    </div>
                                    
                                    {/* Name and Title - Right Side */}
                                    <div className="flex-1 min-w-0">
                                      {/* Name */}
                                      <h3 className="text-sm font-semibold text-slate-900 mb-0.5 truncate" title={node.name}>
                                        {node.name}
                                      </h3>
                                      
                                      {/* Title */}
                                      <p className="text-xs text-slate-500 truncate" title={node.title}>
                                        {node.title || 'No Title'}
                                      </p>
                                    </div>
                                    
                                    {/* Team Size Badge - Top Right */}
                                    {node.team_size > 0 && (
                                      <button
                                        onClick={(e) => handleTeamSizeClick(node, e)}
                                        className="absolute top-1.5 right-1.5 bg-blue-500 text-white text-xs font-semibold px-1.5 py-0.5 rounded hover:bg-blue-600 transition-colors cursor-pointer z-20 shadow-sm"
                                        title={`Click to view ${node.team_size} assigned employee(s)`}
                                      >
                                        {node.team_size}
                                      </button>
                                    )}
                                    
                                    {/* Collapse/Expand Button - Right Edge */}
                                    {hasChildren && (
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          toggleNode(node.id)
                                        }}
                                        className="absolute -right-2 top-1/2 transform -translate-y-1/2 w-5 h-5 bg-blue-500 text-white rounded-full flex items-center justify-center hover:bg-blue-600 transition-colors z-10 shadow-sm"
                                        title={isCollapsed ? 'Expand' : 'Collapse'}
                                      >
                                        <span className="text-[10px] font-bold">{isCollapsed ? '▶' : '◀'}</span>
                                      </button>
                                    )}
                                    
                                    {/* Add Employee Button - Bottom Right */}
                                    {canEdit && (
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          handleAddClick(node)
                                        }}
                                        className="absolute -bottom-1 -right-1 w-5 h-5 bg-blue-500 text-white rounded-full flex items-center justify-center hover:bg-blue-600 transition-colors z-10 shadow-sm"
                                        title="Add Employee"
                                      >
                                        <span className="text-xs font-bold">+</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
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
              <div className="flex-1 overflow-y-auto" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                <style>{`
                  div::-webkit-scrollbar {
                    display: none;
                    width: 0;
                    height: 0;
                  }
                `}</style>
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

