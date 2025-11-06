import React, { useState, useEffect, useRef } from 'react'
import { getCookie } from '../../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '../../utils/constants.js'
import LoadingSpinner from '../../components/LoadingSpinner.jsx'
import { usePermissions } from '../../context/PermissionContext.jsx'

// Gantt Chart Component using Frappe Gantt
const GanttChartTab = ({
  projects,
  employees,
  customers,
  loading,
  error,
  searchTerm,
  statusFilter,
  filters,
  fetchProjects
}) => {
  const { hasPermission } = usePermissions()
  const [ganttData, setGanttData] = useState([])
  const [ganttLoading, setGanttLoading] = useState(false)
  const [ganttError, setGanttError] = useState(null)
  const [selectedProject, setSelectedProject] = useState(null)
  const [showAIGenerate, setShowAIGenerate] = useState(false)
  const [aiGenerating, setAiGenerating] = useState(false)
  const ganttRef = useRef(null)
  const ganttInstance = useRef(null)

  // Fetch Gantt data
  const fetchGanttData = async () => {
    setGanttLoading(true)
    setGanttError(null)

    try {
      const token = getCookie(TOKEN)
      if (!token) {
        throw new Error('Authentication token not found')
      }

      const response = await fetch(`${getApiBaseUrl()}/api/gantt/timeline`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        throw new Error(`Failed to fetch Gantt data: ${response.status}`)
      }

      const data = await response.json()
      if (data.success) {
        setGanttData(data.data)
      } else {
        throw new Error(data.error || 'Failed to fetch Gantt data')
      }
    } catch (err) {
      console.error('Error fetching Gantt data:', err)
      setGanttError(err.message)
    } finally {
      setGanttLoading(false)
    }
  }

  // Update project progress
  const updateProjectProgress = async (projectId, progress) => {
    try {
      const token = getCookie(TOKEN)
      if (!token) {
        throw new Error('Authentication token not found')
      }

      const response = await fetch(`${getApiBaseUrl()}/api/gantt/projects/${projectId}/progress`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ progress })
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || `Failed to update progress: ${response.status}`)
      }

      const data = await response.json()
      if (data.success) {
        console.log(`Project ${projectId} progress updated to ${progress}%`)
        // Optionally refresh the Gantt data to reflect changes
        // await fetchGanttData()
      } else {
        throw new Error(data.error || 'Failed to update project progress')
      }
    } catch (err) {
      console.error('Error updating project progress:', err)
      alert(`Error updating project progress: ${err.message}`)
    }
  }

  // Generate AI Gantt chart for a project
  const generateAIGantt = async (projectId) => {
    setAiGenerating(true)
    try {
      const token = getCookie(TOKEN)
      if (!token) {
        throw new Error('Authentication token not found')
      }

      const response = await fetch(`${getApiBaseUrl()}/api/gantt/ai-generate/${projectId}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || `Failed to generate AI Gantt: ${response.status}`)
      }

      const data = await response.json()
      if (data.success) {
        // Update the Gantt data with AI-generated tasks
        setGanttData(prevData => {
          // Remove existing AI-generated tasks for this project
          const filteredData = prevData.filter(item =>
            !(item.ai_generated && item.parent === `project_${projectId}`)
          )
          // Add new AI-generated data
          return [...filteredData, ...data.data]
        })
        setShowAIGenerate(false)
        setSelectedProject(null)
      } else {
        throw new Error(data.error || 'Failed to generate AI Gantt')
      }
    } catch (err) {
      console.error('Error generating AI Gantt:', err)
      alert(`Error generating AI Gantt: ${err.message}`)
    } finally {
      setAiGenerating(false)
    }
  }

  // Initialize chart when data changes
  useEffect(() => {
    if (ganttData.length > 0 && ganttRef.current) {
      initializeGantt()
    }

    return () => {
      if (ganttInstance.current) {
        // Frappe Gantt cleanup if needed
        ganttInstance.current = null
      }
    }
  }, [ganttData])

  // Fetch data on component mount
  useEffect(() => {
    fetchGanttData()
  }, [])

  const initializeGantt = async () => {
    if (!ganttRef.current) return

    try {
      // Dynamically import Frappe Gantt
      const Gantt = (await import('frappe-gantt')).default

      // Prepare data for Frappe Gantt
      const tasks = []

      // Group data by parent (projects)
      const projectsMap = new Map()
      const tasksMap = new Map()

      ganttData.forEach(item => {
        if (item.type === 'project') {
          projectsMap.set(item.id, item)
        } else if (item.type === 'task') {
          if (!tasksMap.has(item.parent)) {
            tasksMap.set(item.parent, [])
          }
          tasksMap.get(item.parent).push(item)
        }
      })

      // Create tasks for each project
      let taskId = 1
      projectsMap.forEach((project, projectId) => {
        // Add project as a task
        tasks.push({
          id: `project_${projectId}`,
          name: project.text,
          start: project.start_date,
          end: project.end_date,
          progress: project.progress || 0,
          dependencies: ''
        })

        // Add tasks for this project
        const projectTasks = tasksMap.get(projectId) || []
        projectTasks.forEach(task => {
          tasks.push({
            id: `task_${taskId++}`,
            name: task.text,
            start: task.start_date,
            end: task.end_date,
            progress: task.progress || 0,
            dependencies: `project_${projectId}`
          })
        })
      })

      // Initialize Frappe Gantt
      ganttInstance.current = new Gantt(ganttRef.current, tasks, {
        header_height: 50,
        column_width: 30,
        step: 24,
        view_modes: ['Quarter Day', 'Half Day', 'Day', 'Week', 'Month'],
        bar_height: 20,
        bar_corner_radius: 3,
        arrow_curve: 5,
        padding: 18,
        view_mode: 'Day',
        date_format: 'YYYY-MM-DD',
        custom_popup_html: function(task) {
          return `
            <div class="details-container">
              <h5>${task.name}</h5>
              <p>Expected to finish by ${task.end}</p>
              <p>Progress: ${task.progress}%</p>
            </div>
          `
        }
      })

      // Add event listeners
      ganttInstance.current.on_date_change = function(task, start, end) {
        console.log('Date changed:', task, start, end)
        // Handle date change if needed
      }

      ganttInstance.current.on_progress_change = async function(task, progress) {
        console.log('Progress changed:', task, progress)
        // Handle progress change for projects
        if (task.id.startsWith('project_')) {
          const projectId = task.id.replace('project_', '')
          await updateProjectProgress(projectId, progress * 100) // Convert to percentage
        }
      }

      ganttInstance.current.on_click = function(task) {
        console.log('Task clicked:', task)
        // Handle task click if needed
      }

    } catch (error) {
      console.error('Error initializing Gantt chart:', error)
      setGanttError('Failed to initialize Gantt chart. Please check if required dependencies are installed.')
    }
  }

  if (loading || ganttLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <LoadingSpinner message="Loading Gantt chart..." size="medium" />
      </div>
    )
  }

  if (error || ganttError) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <div className="text-red-800">Error: {error || ganttError}</div>
        <button
          onClick={fetchGanttData}
          className="mt-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Gantt Chart</h2>
          <p className="text-gray-600">Visual project timeline and task management</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={fetchGanttData}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Refresh
          </button>
          {hasPermission('project-edit') && (
            <button
              onClick={() => setShowAIGenerate(true)}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"/>
              </svg>
              AI Generate
            </button>
          )}
        </div>
      </div>

      {/* Chart Container */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="h-96 overflow-auto">
          <svg ref={ganttRef}></svg>
        </div>
      </div>

      {/* Legend */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <h3 className="text-lg font-semibold text-gray-900 mb-3">Legend</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-blue-500 rounded"></div>
            <span>Project</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-blue-300 rounded"></div>
            <span>Task</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-green-500 rounded"></div>
            <span>AI Generated</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-yellow-500 rounded"></div>
            <span>In Progress</span>
          </div>
        </div>
      </div>

      {/* AI Generate Modal */}
      {showAIGenerate && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex items-center mb-4">
              <div className="flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center bg-green-100">
                <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"/>
                </svg>
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-medium text-gray-900">Generate AI Gantt Chart</h3>
                <p className="text-sm text-gray-500">
                  Select a project to generate detailed tasks using AI analysis.
                </p>
              </div>
            </div>

            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Select Project
              </label>
              <select
                value={selectedProject || ''}
                onChange={(e) => setSelectedProject(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Choose a project...</option>
                {projects
                  .filter(p => p.project_files) // Only projects with files
                  .map(project => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))
                }
              </select>
              {projects.filter(p => p.project_files).length === 0 && (
                <p className="text-sm text-gray-500 mt-2">
                  No projects with files available for AI analysis.
                </p>
              )}
            </div>

            <div className="flex justify-end space-x-3">
              <button
                onClick={() => {
                  setShowAIGenerate(false)
                  setSelectedProject(null)
                }}
                disabled={aiGenerating}
                className="px-4 py-2 text-gray-600 hover:text-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => selectedProject && generateAIGantt(selectedProject)}
                disabled={!selectedProject || aiGenerating}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {aiGenerating ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                    Generating...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"/>
                    </svg>
                    Generate
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default GanttChartTab
