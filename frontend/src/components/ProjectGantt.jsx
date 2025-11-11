import React, { useEffect, useRef, useState } from 'react'
import { getCookie } from '../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '../utils/constants.js'

const ProjectGantt = ({ projectId, project }) => {
  const [ganttData, setGanttData] = useState([])
  const [aiPlan, setAiPlan] = useState(null)
  const [loading, setLoading] = useState(false)
  const [aiGenerating, setAiGenerating] = useState(false)
  const [error, setError] = useState(null)
  const [selectedRow, setSelectedRow] = useState(null)
  const [hoveredRow, setHoveredRow] = useState(null)
  const [viewMode, setViewMode] = useState('detailed') // 'detailed' or 'high-level'
  const [buttonMode, setButtonMode] = useState('generate') // 'generate', 'regenerate_save', 'locked'
  const [showRegenerateModal, setShowRegenerateModal] = useState(false)
  const [regenerateFeedback, setRegenerateFeedback] = useState('')
  const [projectDetails, setProjectDetails] = useState(null)
  const [isEditMode, setIsEditMode] = useState(false) // Edit mode for making changes without saving to DB
  const [isSaving, setIsSaving] = useState(false) // Loading state for save button
  const svgRef = useRef(null)
  const ganttInstance = useRef(null)
  const tableRef = useRef(null)
  const chartRef = useRef(null)
  const isUpdatingFromChart = useRef(false) // Flag to prevent re-initialization loops
  const rowHeight = 48 // Standard row height for tasks/subtasks (48px for uniform height)
  const milestoneRowHeight = 48 // Same height for all rows now that we have horizontal scrolling
  const rowHeightsRef = useRef(new Map()) // Track actual row heights for alignment
  const lastGanttDataRef = useRef(null) // Track previous ganttData to detect structural changes
  const lastViewModeRef = useRef(viewMode) // Track previous viewMode to detect changes

  // Helper to add days to date
  const addDays = (dateStr, days) => {
    if (!dateStr) return null
    try {
      const dt = new Date(dateStr)
      dt.setDate(dt.getDate() + Number(days || 0))
      return dt.toISOString().split('T')[0]
    } catch (e) {
      return null
    }
  }

  // Convert AI Plan to Gantt Data
  const convertAiPlanToGantt = (aiPlan, project) => {
    const ganttData = [{
      id: `project_${project.id}`,
      text: project.name,
      start_date: project.start_date,
      end_date: project.end_date,
      progress: 0,
      completion_percentage: 0,
      type: 'project',
      open: true,
      parent: 0
    }]
    if (!aiPlan || !aiPlan.milestones) return ganttData
    let itemCounter = 1
    aiPlan.milestones.forEach((ms, msIdx) => {
      const msId = `milestone_${ms.id || msIdx + 1}`
      let msStart = null, msEnd = null
      ms.tasks.forEach(t => {
        if (t.start_date && (!msStart || t.start_date < msStart)) msStart = t.start_date
        if (t.end_date && (!msEnd || t.end_date > msEnd)) msEnd = t.end_date
      })
      ganttData.push({
        id: msId,
        text: ms.title,
        start_date: msStart,
        end_date: msEnd,
        progress: (ms.completion || 0) / 100,
        completion_percentage: ms.completion || 0,
        type: 'milestone',
        parent: `project_${project.id}`
      })
      ms.tasks.forEach((t) => {
        const tId = `ai_task_${itemCounter++}`
        ganttData.push({
          id: tId,
          text: t.title,
          start_date: t.start_date,
          end_date: t.end_date,
          progress: (t.completion || 0) / 100,
          completion_percentage: t.completion || 0,
          type: 'task',
          parent: msId
        })
        t.subtasks.forEach(st => {
          const stId = `ai_subtask_${itemCounter++}`
          ganttData.push({
            id: stId,
            text: st.title,
            start_date: st.start_date,
            end_date: st.end_date,
            progress: (st.completion || 0) / 100,
            completion_percentage: st.completion || 0,
            type: 'task',
            parent: tId
          })
        })
      })
    })
    return ganttData
  }

  // Change bar colors to golden brown with green progress indicator
  const applyGoldenBrownColors = () => {
    if (!svgRef.current) return
    
    const bars = svgRef.current.querySelectorAll('.bar')
    const barProgresses = svgRef.current.querySelectorAll('.bar-progress')
    const goldenBrown = '#D4AF37' // Golden brown color for main bar
    const goldenBrownDark = '#B8941F' // Darker shade for stroke
    const green800 = '#166534' // Green-800 for completed portion
    
    // Apply colors to all bars (works for both detailed and high-level view)
    bars.forEach(bar => {
      if (bar) {
        bar.style.fill = goldenBrown
        bar.style.stroke = goldenBrownDark
        bar.setAttribute('fill', goldenBrown)
        bar.setAttribute('stroke', goldenBrownDark)
        
        // For each bar, ensure its progress bar exists and is colored
        const barWrapper = bar.closest('.bar-wrapper') || bar.parentElement
        if (barWrapper) {
          // Try multiple selectors to find progress bar
          let barProgress = barWrapper.querySelector('.bar-progress') ||
                          barWrapper.querySelector('rect.bar-progress') ||
                          barWrapper.querySelector('rect[class*="progress"]') ||
                          barWrapper.querySelector('.progress')
          
          // If still not found, look for any rect that's not the main bar
          if (!barProgress) {
            const allRects = barWrapper.querySelectorAll('rect')
            allRects.forEach(rect => {
              if (rect !== bar && rect.getAttribute('class') !== 'bar') {
                // This might be the progress bar
                const rectX = parseFloat(rect.getAttribute('x') || 0)
                const barX = parseFloat(bar.getAttribute('x') || 0)
                if (Math.abs(rectX - barX) < 1) {
                  barProgress = rect
                }
              }
            })
          }
          
          if (barProgress && barProgress !== bar) {
            barProgress.style.fill = green800
            barProgress.setAttribute('fill', green800)
            barProgress.style.display = ''
            barProgress.setAttribute('display', '')
            barProgress.style.visibility = 'visible'
            barProgress.setAttribute('visibility', 'visible')
            barProgress.style.opacity = '1'
            barProgress.setAttribute('opacity', '1')
          }
        }
      }
    })
    
    // Also apply to any existing progress bars found directly
    barProgresses.forEach(barProgress => {
      if (barProgress) {
        barProgress.style.fill = green800
        barProgress.setAttribute('fill', green800)
        barProgress.style.display = ''
        barProgress.setAttribute('display', '')
        barProgress.style.visibility = 'visible'
        barProgress.setAttribute('visibility', 'visible')
        barProgress.style.opacity = '1'
        barProgress.setAttribute('opacity', '1')
      }
    })
  }

  // Update AI Plan and Gantt Data
  const updateAiPlan = (updatedPlan) => {
    setAiPlan(updatedPlan)
    const newGanttData = convertAiPlanToGantt(updatedPlan, project)
    
    // Check if this is just a completion update (no structural changes)
    const lastData = lastGanttDataRef.current
    const isCompletionOnlyUpdate = lastData && 
      lastData.length === newGanttData.length &&
      newGanttData.every((item, idx) => {
        const lastItem = lastData[idx]
        return lastItem && 
               lastItem.id === item.id &&
               lastItem.start_date === item.start_date &&
               lastItem.end_date === item.end_date &&
               lastItem.text === item.text
      })
    
    // Update progress bars in the chart directly if chart is already initialized
    // Do this BEFORE setting ganttData to avoid triggering re-initialization
    if (ganttInstance.current && svgRef.current && !isUpdatingFromChart.current) {
      // Use requestAnimationFrame for better performance
      requestAnimationFrame(() => {
        updateProgressBarsInChart(newGanttData)
        // Also reapply colors after updating progress
        setTimeout(() => {
          applyGoldenBrownColors()
        }, 50)
      })
    }
    
    // Store current data for next comparison
    lastGanttDataRef.current = newGanttData
    
    // Set ganttData after updating progress bars to minimize re-renders
    setGanttData(newGanttData)
  }

  // Update progress bars in the chart without re-initializing
  const updateProgressBarsInChart = (ganttDataArray) => {
    if (!svgRef.current || !ganttInstance.current) return

    try {
      // Get all bar wrappers once (more efficient)
      const barWrappers = svgRef.current.querySelectorAll('.bar-wrapper')
      if (barWrappers.length === 0) return
      
      // Create a map for faster lookup
      const dataMap = new Map()
      ganttDataArray.forEach(item => {
        if (item.start_date && item.end_date && item.type !== 'project') {
          dataMap.set(item.text, item.progress || 0)
        }
      })
      
      // Update progress bars
      barWrappers.forEach(barWrapper => {
        const bar = barWrapper.querySelector('.bar')
        const barProgress = barWrapper.querySelector('.bar-progress')
        
        if (!bar || !barProgress) return
        
        // Get task name from label
        const label = barWrapper.querySelector('.bar-label')
        const labelText = label?.textContent?.trim() || ''
        
        // Find matching item
        let progress = null
        for (const [text, prog] of dataMap.entries()) {
          if (labelText === text || labelText.includes(text) || text.includes(labelText)) {
            progress = prog
            break
          }
        }
        
        if (progress === null || progress === undefined) return
        
        try {
          // Get bar dimensions
          const barRect = bar.getBBox()
          const barWidth = barRect.width
          const progressWidth = Math.max(0, Math.min(barWidth, barWidth * progress))
          
          // Update progress bar attributes
          barProgress.setAttribute('width', progressWidth.toString())
          barProgress.setAttribute('fill', '#166534') // Green-800
          barProgress.setAttribute('x', barRect.x.toString())
          barProgress.setAttribute('y', barRect.y.toString())
          barProgress.setAttribute('height', barRect.height.toString())
          barProgress.style.display = ''
          barProgress.style.visibility = 'visible'
          barProgress.style.opacity = '1'
        } catch (e) {
          // Fallback: use attributes if getBBox fails
          try {
            const barWidth = parseFloat(bar.getAttribute('width') || '0')
            if (barWidth > 0) {
              const progressWidth = Math.max(0, Math.min(barWidth, barWidth * progress))
              const barX = parseFloat(bar.getAttribute('x') || '0')
              barProgress.setAttribute('width', progressWidth.toString())
              barProgress.setAttribute('fill', '#166534')
              barProgress.setAttribute('x', barX.toString())
              barProgress.setAttribute('y', bar.getAttribute('y') || '0')
              barProgress.setAttribute('height', bar.getAttribute('height') || '20')
              barProgress.style.display = ''
              barProgress.style.visibility = 'visible'
            }
          } catch (err) {
            console.warn('Could not update progress bar:', err)
          }
        }
      })
    } catch (e) {
      console.error('Error updating progress bars:', e)
    }
  }

  // Recursively update parent completions
  const updateParentCompletions = (plan) => {
    plan.milestones.forEach(ms => {
      // First, update task completions based on subtasks
      ms.tasks.forEach(task => {
        if (task.subtasks && task.subtasks.length > 0) {
          const sum = task.subtasks.reduce((acc, st) => acc + (st.completion || 0), 0)
          task.completion = Math.round(sum / task.subtasks.length)
        }
      })
      // Then, update milestone completion based on tasks
      if (ms.tasks.length > 0) {
        const sum = ms.tasks.reduce((acc, t) => acc + (t.completion || 0), 0)
        ms.completion = Math.round(sum / ms.tasks.length)
      } else {
        ms.completion = 0
      }
    })
  }

  // Update parent dates based on children
  const updateParentDates = (plan) => {
    plan.milestones.forEach((ms, msIdx) => {
      ms.tasks.forEach((t, tIdx) => {
        // Update task dates based on subtasks
        if (t.subtasks && t.subtasks.length > 0) {
          let minStart = null, maxEnd = null
          t.subtasks.forEach(st => {
            if (st.start_date) {
              if (!minStart || st.start_date < minStart) minStart = st.start_date
            }
            if (st.end_date) {
              if (!maxEnd || st.end_date > maxEnd) maxEnd = st.end_date
            }
          })
          t.start_date = minStart
          t.end_date = maxEnd
          // Duration = sum of durations of all subtasks
          t.duration_days = t.subtasks.reduce((sum, st) => sum + (st.duration_days || 0), 0)
        }
      })
      // Update milestone dates based on all tasks and subtasks
      let msMinStart = null, msMaxEnd = null
      ms.tasks.forEach(t => {
        // Consider task dates
        if (t.start_date) {
          if (!msMinStart || t.start_date < msMinStart) msMinStart = t.start_date
        }
        if (t.end_date) {
          if (!msMaxEnd || t.end_date > msMaxEnd) msMaxEnd = t.end_date
        }
        // Also consider subtasks
        if (t.subtasks) {
          t.subtasks.forEach(st => {
            if (st.start_date) {
              if (!msMinStart || st.start_date < msMinStart) msMinStart = st.start_date
            }
            if (st.end_date) {
              if (!msMaxEnd || st.end_date > msMaxEnd) msMaxEnd = st.end_date
            }
          })
        }
      })
      ms.start_date = msMinStart
      ms.end_date = msMaxEnd
      // Duration = sum of durations of all tasks
      ms.duration_days = ms.tasks.reduce((sum, t) => sum + (t.duration_days || 0), 0)
    })
  }

  // Create a mapping from Gantt task ID to AI plan structure
  const createTaskIdMapping = (plan) => {
    const mapping = {}
    if (!plan || !plan.milestones) return mapping

    let itemCounter = 1
    plan.milestones.forEach((ms, msIdx) => {
      const msId = `milestone_${ms.id || msIdx + 1}`
      mapping[msId] = { type: 'milestone', msIdx }

      ms.tasks.forEach((t, tIdx) => {
        const tId = `ai_task_${itemCounter++}`
        mapping[tId] = { type: 'task', msIdx, tIdx }

        t.subtasks.forEach((st, sIdx) => {
          const stId = `ai_subtask_${itemCounter++}`
          mapping[stId] = { type: 'subtask', msIdx, tIdx, sIdx }
        })
      })
    })
    return mapping
  }

  // Handle updates from Gantt chart (bar drags, progress changes)
  const handleGanttChartUpdate = (taskId, startDate, endDate, progress) => {
    if (!aiPlan) return

    // Set flag to prevent re-initialization loop
    isUpdatingFromChart.current = true

    const mapping = createTaskIdMapping(aiPlan)
    const taskInfo = mapping[taskId]
    if (!taskInfo) {
      isUpdatingFromChart.current = false
      return
    }

    const updatedPlan = { ...aiPlan }
    let task = null
    let milestone = updatedPlan.milestones[taskInfo.msIdx]

    if (taskInfo.type === 'milestone') {
      task = milestone
    } else if (taskInfo.type === 'task') {
      task = milestone.tasks[taskInfo.tIdx]
    } else if (taskInfo.type === 'subtask') {
      task = milestone.tasks[taskInfo.tIdx].subtasks[taskInfo.sIdx]
    }

    if (!task) {
      isUpdatingFromChart.current = false
      return
    }

    // Update dates
    if (startDate) {
      task.start_date = startDate
    }
    if (endDate) {
      task.end_date = endDate
    }
    if (progress !== undefined) {
      task.completion = Math.round(progress * 100)
    }

    // Recalculate duration
    if (task.start_date && task.end_date) {
      const start = new Date(task.start_date)
      const end = new Date(task.end_date)
      task.duration_days = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1
    }

    // Update parent dates and completions
    updateParentDates(updatedPlan)
    updateParentCompletions(updatedPlan)
    
    // Update state
    setAiPlan(updatedPlan)
    const newGanttData = convertAiPlanToGantt(updatedPlan, project)
    setGanttData(newGanttData)
    
    // Update the chart directly without re-initializing
    if (ganttInstance.current && svgRef.current) {
      try {
        // Find the task in the current chart and update it
        const taskElement = svgRef.current.querySelector(`[data-task-id="${taskId}"]`) || 
                           svgRef.current.querySelector(`.bar-wrapper[data-id="${taskId}"]`)
        
        if (taskElement) {
          // Update progress bar if progress changed
          if (progress !== undefined) {
            const barProgress = taskElement.querySelector('.bar-progress')
            if (barProgress) {
              const bar = taskElement.querySelector('.bar')
              if (bar) {
                const barWidth = parseFloat(bar.getAttribute('width') || bar.getBBox().width)
                const progressWidth = (barWidth * progress)
                barProgress.setAttribute('width', progressWidth)
                barProgress.setAttribute('fill', '#166534') // Green-800
              }
            }
          }
        }
      } catch (e) {
        console.error('Error updating chart directly:', e)
      }
    }

    // Reset flag after a delay
    setTimeout(() => {
      isUpdatingFromChart.current = false
    }, 100)
  }

  // Handle field updates from table
  const handleFieldUpdate = (msIdx, tIdx, stIdx, field, value) => {
    const updatedPlan = { ...aiPlan }
    const task = stIdx !== undefined
      ? updatedPlan.milestones[msIdx].tasks[tIdx].subtasks[stIdx]
      : updatedPlan.milestones[msIdx].tasks[tIdx]

    const milestone = updatedPlan.milestones[msIdx]

    if (field === 'priority') {
      task.priority = value
    } else if (field === 'start_date') {
      // Validation: Prevent child task from starting before milestone start
      if (milestone.start_date && new Date(value) < new Date(milestone.start_date)) {
        return // Invalid - cannot start before milestone
      }
      task.start_date = value
      if (task.end_date && new Date(task.end_date) < new Date(value)) {
        task.end_date = value
      }
      // Recalculate duration
      if (task.start_date && task.end_date) {
        const start = new Date(task.start_date)
        const end = new Date(task.end_date)
        task.duration_days = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1
      }
      // Update parent dates
      updateParentDates(updatedPlan)
    } else if (field === 'end_date') {
      if (task.start_date && new Date(value) < new Date(task.start_date)) {
        return // Invalid
      }
      // Validation: Prevent child task from ending after milestone end (unless milestone auto-extends)
      if (milestone.end_date && new Date(value) > new Date(milestone.end_date)) {
        // Auto-extend milestone end date
        milestone.end_date = value
      }
      task.end_date = value
      // Recalculate duration
      if (task.start_date && task.end_date) {
        const start = new Date(task.start_date)
        const end = new Date(task.end_date)
        task.duration_days = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1
      }
      // Update parent dates
      updateParentDates(updatedPlan)
    } else if (field === 'completion') {
      const numValue = Math.max(0, Math.min(100, Number(value) || 0))
      task.completion = numValue
      // Update parent completions recursively
      updateParentCompletions(updatedPlan)
      // Update parent dates (in case completion affects hierarchy)
      updateParentDates(updatedPlan)
    }

    updateAiPlan(updatedPlan)
  }

  // 🔹 Fetch saved AI plan from DB
  const fetchTimeline = async () => {
    setLoading(true)
    setError(null)
    try {
      const token = getCookie(TOKEN)
      const res = await fetch(`${getApiBaseUrl()}/api/projects/${projectId}`, {
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
      })
      if (!res.ok) throw new Error(`Failed to load project (${res.status})`)
      const body = await res.json()
      if (!body.project) throw new Error('Project not found')

      const pidKey = `project_${projectId}`
      const filtered = (body.data || []).filter(item => item.id === pidKey || item.parent === pidKey)
      lastGanttDataRef.current = filtered // Store for comparison
      setGanttData(filtered)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  // 🔹 Trigger Gemini AI + persist to DB
  const handleAIGenerate = async (feedback = null) => {
    setAiGenerating(true)
    setError(null)
    try {
      const token = getCookie(TOKEN)
      const bodyData = feedback ? { user_feedback: feedback } : {}
      const res = await fetch(`${getApiBaseUrl()}/api/gantt/ai-generate/${projectId}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyData)
      })
      const body = await res.json()
      if (!res.ok || !body.success) {
        throw new Error(body.error || 'AI generation failed')
      }

      // Store the full analysis for table display
      if (body.analysis && body.analysis.milestones) {
        // Add start_date, end_date, completion to tasks and subtasks
        const updatedAnalysis = { ...body.analysis }
        updatedAnalysis.milestones = updatedAnalysis.milestones.map(ms => ({
          ...ms,
          tasks: ms.tasks.map(t => {
            const start = project?.start_date && t.start_offset_days !== undefined
              ? addDays(project.start_date, t.start_offset_days)
              : null
            const end = start && t.duration_days
              ? addDays(start, t.duration_days - 1)
              : null
            return {
              ...t,
              start_date: start,
              end_date: end,
              completion: t.completion || 0,
              subtasks: t.subtasks.map(st => {
                const baseStart = start
                const stOffset = st.start_offset_days !== undefined ? st.start_offset_days : 0
                const stStart = baseStart ? addDays(baseStart, stOffset) : null
                const stFinish = stStart && st.duration_days
                  ? addDays(stStart, st.duration_days - 1)
                  : null
                return {
                  ...st,
                  start_date: stStart,
                  end_date: stFinish,
                  completion: st.completion || 0
                }
              })
            }
          })
        }))
        setAiPlan(updatedAnalysis)
        const newGanttData = convertAiPlanToGantt(updatedAnalysis, project)
        lastGanttDataRef.current = newGanttData // Store for comparison
        setGanttData(newGanttData)
        setButtonMode('regenerate_save') // Switch to regenerate_save mode after generation
      }

      console.log('✅ Gemini Analysis:', {
        milestones: body.analysis?.milestones?.length || 0,
        totalTasks: body.analysis?.milestones?.reduce((sum, m) => sum + (m.tasks?.length || 0), 0) || 0,
        ganttItems: body.data?.length || 0
      })
    } catch (e) {
      console.error('AI Generation Error:', e)
      setError(e.message || 'Failed to generate AI timeline')
    } finally {
      setAiGenerating(false)
    }
  }

  // 🔹 Handle Regenerate with feedback
  const handleRegenerate = () => {
    setShowRegenerateModal(true)
  }

  // 🔹 Handle Save AI Plan
  const handleSave = async () => {
    setIsSaving(true)
    setError(null)
    try {
      const token = getCookie(TOKEN)
      const res = await fetch(`${getApiBaseUrl()}/api/gantt/save-ai-plan/${projectId}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ai_plan: aiPlan })
      })
      const body = await res.json()
      if (!res.ok || !body.success) {
        throw new Error(body.error || 'Save failed')
      }
      setButtonMode('locked') // Lock the plan after saving
      setIsEditMode(false) // Exit edit mode after saving
      console.log('✅ AI Plan saved successfully')
    } catch (e) {
      console.error('Save Error:', e)
      setError(e.message || 'Failed to save AI plan')
    } finally {
      setIsSaving(false)
    }
  }

  // 🔹 Handle Edit Mode Toggle
  const handleEditMode = () => {
    setIsEditMode(true)
  }

  // 🔹 Handle Cancel Edit
  const handleCancelEdit = () => {
    // Reload the saved plan from project to discard changes
    if (project && project.ai_plan && project.ai_plan_status === 'completed') {
      const savedPlan = project.ai_plan
      setAiPlan(savedPlan)
      const convertedData = convertAiPlanToGantt(savedPlan, project)
      lastGanttDataRef.current = convertedData
      setGanttData(convertedData)
    }
    setIsEditMode(false)
  }

  // 🔹 Handle Regenerate Modal Submit
  const handleRegenerateSubmit = () => {
    if (regenerateFeedback.trim()) {
      handleAIGenerate(regenerateFeedback.trim())
      setShowRegenerateModal(false)
      setRegenerateFeedback('')
    }
  }

  // 🔹 Initialize Gantt Chart after data load
  const initialize = async () => {
    if (!svgRef.current) {
      console.log('⚠️ SVG ref not ready, skipping initialization')
      return
    }
    if (ganttData.length === 0) {
      console.log('⚠️ No gantt data, skipping initialization')
      return
    }
    if (isUpdatingFromChart.current) {
      console.log('⚠️ Update from chart, skipping initialization')
      return // Skip if update is from chart itself
    }
    
    console.log('✅ Initializing Gantt chart with', ganttData.length, 'items')

    // Properly destroy previous instance before clearing
    if (ganttInstance.current) {
      try {
        // Remove event handlers to prevent errors
        if (ganttInstance.current.on_date_change) {
          ganttInstance.current.on_date_change = null
        }
        if (ganttInstance.current.on_progress_change) {
          ganttInstance.current.on_progress_change = null
        }
        // Clear any pending operations
        if (ganttInstance.current.svg) {
          ganttInstance.current.svg = null
        }
      } catch (e) {
        // Ignore errors during cleanup
      }
      ganttInstance.current = null
    }

    // Clear SVG after a small delay to ensure frappe-gantt has finished
    // This prevents the "Cannot read properties of undefined" error
    await new Promise(resolve => setTimeout(resolve, 100))
    if (svgRef.current) {
      try {
        // Clear all child nodes safely
        while (svgRef.current.firstChild) {
          svgRef.current.removeChild(svgRef.current.firstChild)
        }
      } catch (e) {
        // If removeChild fails, try innerHTML
        svgRef.current.innerHTML = ''
      }
    }

    const Gantt = (await import('frappe-gantt')).default

    const pidKey = `project_${projectId}`
    let filteredGanttData = ganttData.filter(i => i.start_date && i.end_date)
    if (viewMode === 'high-level') {
      // Only show milestones in high-level view
      filteredGanttData = filteredGanttData.filter(i => i.type === 'milestone')
    }
    const tasks = filteredGanttData
      .map(i => ({
        id: i.id,
        name: i.text,
        start: i.start_date,
        end: i.end_date,
        progress: i.progress || 0, // Ensure progress is always set (0-1 range)
        dependencies: Array.isArray(i.depends_on) ? i.depends_on.join(',') : ''
      }))
      .filter(task => task.id !== pidKey)
      .sort((a, b) => (a.id === pidKey ? -1 : b.id === pidKey ? 1 : 0))
      .map(task => {
        // Ensure all tasks have valid progress values (important for high-level view)
        if (task.progress === undefined || task.progress === null) {
          task.progress = 0
        }
        // Ensure progress is between 0 and 1
        task.progress = Math.max(0, Math.min(1, task.progress))
        return task
      })

    console.log('📊 Creating Gantt chart with', tasks.length, 'tasks')
    if (tasks.length === 0) {
      console.warn('⚠️ No tasks to display in Gantt chart')
    }

    // Calculate the appropriate bar height and padding to match table row heights
    // Use milestoneRowHeight for all bars to ensure alignment with table rows
    try {
      ganttInstance.current = new Gantt(svgRef.current, tasks, {
      header_height: 50,
      column_width: 30,
      view_modes: ['Day', 'Week', 'Month'],
      bar_height: milestoneRowHeight, // Use milestone height for all bars (now 50px)
      padding: 18,
      view_mode: 'Week',
      date_format: 'YYYY-MM-DD',
      bar_corner_radius: 3,
      arrow_curve: 5,
      custom_popup_html: task => `
        <div class="p-2">
          <strong>${task.name}</strong><br/>
          <small>${task.start} → ${task.end}</small><br/>
          <small>Progress: ${(task.progress * 100).toFixed(0)}%</small>
        </div>`
    })
    } catch (error) {
      console.error('❌ Error creating Gantt chart:', error)
      return
    }

    // Add event handlers for bidirectional sync
    if (ganttInstance.current) {
      // Handle date changes when bars are dragged
      ganttInstance.current.on_date_change = (task, start, end) => {
        try {
          const startDate = start ? (start instanceof Date ? start.toISOString().split('T')[0] : start) : null
          const endDate = end ? (end instanceof Date ? end.toISOString().split('T')[0] : end) : null
          handleGanttChartUpdate(task.id, startDate, endDate, undefined)
        } catch (error) {
          console.error('Error handling date change:', error)
        }
      }

      // Handle progress changes when progress bar is adjusted
      ganttInstance.current.on_progress_change = (task, progress) => {
        try {
          handleGanttChartUpdate(task.id, undefined, undefined, progress)
        } catch (error) {
          console.error('Error handling progress change:', error)
        }
      }
    }

    // Apply colors using requestAnimationFrame for better timing
    const applyColorsWithRAF = () => {
      requestAnimationFrame(() => {
        applyGoldenBrownColors()
        // Also apply after a short delay as fallback
        setTimeout(applyGoldenBrownColors, 50)
      })
    }
    
    // Apply colors after a short delay to ensure SVG is rendered
    // Multiple timeouts ensure it works even when view mode changes
    setTimeout(applyColorsWithRAF, 100)
    setTimeout(applyColorsWithRAF, 300)
    setTimeout(applyColorsWithRAF, 500) // Extra delay for view mode changes
    setTimeout(applyColorsWithRAF, 800) // Additional delay for high-level view
    setTimeout(applyColorsWithRAF, 1200) // Final fallback

    // Add event listeners for highlighting
    if (svgRef.current) {
      const bars = svgRef.current.querySelectorAll('.bar')
      bars.forEach((bar, index) => {
        bar.addEventListener('mouseenter', () => {
          setHoveredRow(tasks[index]?.id)
          // Add hover effect
          bar.style.fill = '#E5C158' // Lighter golden brown on hover
        })
        bar.addEventListener('mouseleave', () => {
          setHoveredRow(null)
          // Restore original color
          bar.style.fill = '#D4AF37'
        })
        bar.addEventListener('click', () => setSelectedRow(tasks[index]?.id))
      })
    }

    // Update progress bars for proper initial rendering
    updateProgressBarsInChart(ganttData)
  }

  // 🔹 Handle synchronized scrolling with JS event listeners
  useEffect(() => {
    const tableElement = tableRef.current
    const chartElement = chartRef.current

    if (tableElement && chartElement) {
      const handleTableScroll = () => {
        chartElement.scrollTop = tableElement.scrollTop
      }

      const handleChartScroll = () => {
        tableElement.scrollTop = chartElement.scrollTop
      }

      tableElement.addEventListener('scroll', handleTableScroll)
      chartElement.addEventListener('scroll', handleChartScroll)

      return () => {
        tableElement.removeEventListener('scroll', handleTableScroll)
        chartElement.removeEventListener('scroll', handleChartScroll)
      }
    }
  }, [aiPlan])

  // 🔹 Render editable cell
  const EditableCell = ({ value, type, onChange, min, max }) => {
    const [editing, setEditing] = useState(false)
    const [tempValue, setTempValue] = useState(value)

    const handleSave = () => {
      onChange(tempValue)
      setEditing(false)
    }

    const handleCancel = () => {
      setTempValue(value)
      setEditing(false)
    }

    // Disable editing if not in edit mode
    if (!isEditMode) {
      return (
        <div
          className="cursor-not-allowed px-2 py-1 rounded text-[10px] opacity-75"
        >
          {type === 'number' ? `${value}%` : value}
        </div>
      )
    }

    if (editing) {
      if (type === 'select') {
        return (
          <select
            value={tempValue}
            onChange={(e) => setTempValue(e.target.value)}
            onBlur={handleSave}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSave()
              if (e.key === 'Escape') handleCancel()
            }}
            className="w-full px-2 py-1 text-[10px] border rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
            autoFocus
          >
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        )
      } else if (type === 'date') {
        return (
          <input
            type="date"
            value={tempValue || ''}
            onChange={(e) => setTempValue(e.target.value)}
            onBlur={handleSave}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSave()
              if (e.key === 'Escape') handleCancel()
            }}
            className="w-full px-2 py-1 text-[10px] border rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
            autoFocus
          />
        )
      } else if (type === 'number') {
        return (
          <input
            type="number"
            value={tempValue}
            onChange={(e) => setTempValue(Math.max(min, Math.min(max, Number(e.target.value) || 0)))}
            onBlur={handleSave}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSave()
              if (e.key === 'Escape') handleCancel()
            }}
            className="w-full px-2 py-1 text-[10px] border rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
            min={min}
            max={max}
            autoFocus
          />
        )
      }
    }

    return (
      <div
        onClick={() => isEditMode && setEditing(true)}
        className={`px-2 py-1 rounded text-[10px] ${
          isEditMode 
            ? 'cursor-pointer hover:bg-gray-100' 
            : 'cursor-not-allowed opacity-75'
        }`}
      >
        {type === 'number' ? `${value}%` : value}
      </div>
    )
  }

  // 🔹 Render table beside chart
  const renderPlanTable = () => {
    if (!aiPlan) {
      return (
        <div className="text-sm text-slate-500 p-4">
          No AI plan yet. Click <b>"AI Generate"</b> to create milestones and tasks.
        </div>
      )
    }

    const formatDate = (d) => {
      if (!d) return ''
      try {
        const dt = new Date(d)
        if (isNaN(dt.getTime())) return ''
        return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })
      } catch (e) {
        return ''
      }
    }

    let rowIndex = 0
    return (
      <div
        ref={tableRef}
        className="border border-gray-200 rounded-md overflow-x-auto overflow-y-auto scroll-smooth h-full"
        style={{ minWidth: '100%' }}
      >
        <table className="w-full border-collapse" style={{ minWidth: '800px' }}>
          <thead className="sticky top-0 z-10 bg-slate-50">
            <tr className="text-[10px] font-semibold border-b border-gray-200">
              <th className="px-4 py-2 text-left" style={{ minWidth: '350px', width: '350px' }}>Milestone / Task</th>
              <th className="px-3 py-2 text-left" style={{ minWidth: '100px', width: '100px' }}>Priority</th>
              <th className="px-3 py-2 text-left" style={{ minWidth: '120px', width: '120px' }}>Start</th>
              <th className="px-3 py-2 text-left" style={{ minWidth: '120px', width: '120px' }}>End</th>
              <th className="px-3 py-2 text-left" style={{ minWidth: '100px', width: '100px' }}>Duration</th>
              <th className="px-3 py-2 text-left" style={{ minWidth: '120px', width: '120px' }}>Completion %</th>
            </tr>
          </thead>
          <tbody className="divide-y">
          {(aiPlan.milestones || []).map((ms, idx) => {
            // Calculate milestone dates from tasks
            let msStart = null, msEnd = null
            ms.tasks.forEach(t => {
              if (t.start_date && (!msStart || t.start_date < msStart)) msStart = t.start_date
              if (t.end_date && (!msEnd || t.end_date > msEnd)) msEnd = t.end_date
            })

            const msRowId = `milestone_${ms.id || idx + 1}`
            const isMsSelected = selectedRow === msRowId
            const isMsHovered = hoveredRow === msRowId

            return (
              <React.Fragment key={`ms-${idx}`}>
                <tr
                  ref={(el) => {
                    if (el) {
                      const actualHeight = el.offsetHeight
                      rowHeightsRef.current.set(msRowId, actualHeight)
                    }
                  }}
                  className={`text-[10px] font-semibold cursor-pointer transition-colors ${
                    isMsSelected ? 'bg-blue-100 ring-2 ring-blue-300' :
                    isMsHovered ? 'bg-green-200' : 'bg-green-100'
                  }`}
                  style={{ height: `${milestoneRowHeight}px` }}
                  onClick={() => setSelectedRow(msRowId)}
                  onMouseEnter={() => setHoveredRow(msRowId)}
                  onMouseLeave={() => setHoveredRow(null)}
                >
                  <td className="px-4 py-2 align-middle text-[10px]" style={{ minWidth: '350px', width: '350px' }}>
                    <div className="cursor-pointer whitespace-normal" title={ms.title || `Milestone ${idx + 1}`}>
                      {ms.title || `Milestone ${idx + 1}`}
                    </div>
                  </td>
                  <td className="px-3 py-2 align-middle text-[10px]" style={{ minWidth: '100px', width: '100px' }}>{ms.priority || 'High'}</td>
                  <td className="px-3 py-2 align-middle text-[10px]" style={{ minWidth: '120px', width: '120px' }}>{formatDate(msStart)}</td>
                  <td className="px-3 py-2 align-middle text-[10px]" style={{ minWidth: '120px', width: '120px' }}>{formatDate(msEnd)}</td>
                  <td className="px-3 py-2 align-middle text-[10px]" style={{ minWidth: '100px', width: '100px' }}>
                    {msStart && msEnd ?
                      Math.ceil((new Date(msEnd) - new Date(msStart)) / (1000 * 60 * 60 * 24)) + 1 :
                      ''}
                  </td>
                  <td className="px-3 py-2 align-middle text-[10px]" style={{ minWidth: '120px', width: '120px' }}>
                    <div className="px-2 py-1 text-[10px]">{ms.completion || 0}%</div>
                  </td>
                </tr>
                {viewMode === 'detailed' && (ms.tasks || []).map((t, tIdx) => {
                  rowIndex++
                  const taskRowId = `ai_task_${rowIndex}`
                  const isTaskSelected = selectedRow === taskRowId
                  const isTaskHovered = hoveredRow === taskRowId

                  return (
                    <React.Fragment key={`task-${idx}-${tIdx}`}>
                      <tr
                        ref={(el) => {
                          if (el) {
                            const actualHeight = el.offsetHeight
                            rowHeightsRef.current.set(taskRowId, actualHeight)
                          }
                        }}
                        className={`text-[10px] cursor-pointer transition-colors ${
                          isTaskSelected ? 'bg-blue-100 ring-2 ring-blue-300' :
                          isTaskHovered ? 'bg-blue-50' : 'bg-white'
                        }`}
                        style={{ height: `${milestoneRowHeight}px` }}
                        onClick={() => setSelectedRow(taskRowId)}
                        onMouseEnter={() => setHoveredRow(taskRowId)}
                        onMouseLeave={() => setHoveredRow(null)}
                      >
                        <td className="px-6 py-2 align-middle text-[10px] font-medium" style={{ minWidth: '350px', width: '350px' }}>
                          <div className="cursor-pointer whitespace-normal" title={t.title || `Task ${tIdx + 1}`}>
                            {t.title || `Task ${tIdx + 1}`}
                          </div>
                        </td>
                        <td className="px-3 py-2 align-middle text-[10px]" style={{ minWidth: '100px', width: '100px' }}>
                          <EditableCell
                            value={t.priority || 'Medium'}
                            type="select"
                            onChange={(value) => handleFieldUpdate(idx, tIdx, undefined, 'priority', value)}
                          />
                        </td>
                        <td className="px-3 py-2 align-middle text-[10px]" style={{ minWidth: '120px', width: '120px' }}>
                          <EditableCell
                            value={t.start_date}
                            type="date"
                            onChange={(value) => handleFieldUpdate(idx, tIdx, undefined, 'start_date', value)}
                          />
                        </td>
                        <td className="px-3 py-2 align-middle text-[10px]" style={{ minWidth: '120px', width: '120px' }}>
                          <EditableCell
                            value={t.end_date}
                            type="date"
                            onChange={(value) => handleFieldUpdate(idx, tIdx, undefined, 'end_date', value)}
                          />
                        </td>
                        <td className="px-3 py-2 align-middle text-[10px]" style={{ minWidth: '100px', width: '100px' }}>{t.duration_days || ''} days</td>
                        <td className="px-3 py-2 align-middle text-[10px]" style={{ minWidth: '120px', width: '120px' }}>
                          <EditableCell
                            value={t.completion || 0}
                            type="number"
                            min={0}
                            max={100}
                            onChange={(value) => handleFieldUpdate(idx, tIdx, undefined, 'completion', value)}
                          />
                        </td>
                      </tr>
                      {(t.subtasks || []).map((st, sIdx) => {
                        rowIndex++
                        const subtaskRowId = `ai_subtask_${rowIndex}`
                        const isSubtaskSelected = selectedRow === subtaskRowId
                        const isSubtaskHovered = hoveredRow === subtaskRowId

                        return (
                          <tr
                            key={`sub-${idx}-${tIdx}-${sIdx}`}
                            ref={(el) => {
                              if (el) {
                                const actualHeight = el.offsetHeight
                                rowHeightsRef.current.set(subtaskRowId, actualHeight)
                              }
                            }}
                            className={`text-[10px] cursor-pointer transition-colors ${
                              isSubtaskSelected ? 'bg-blue-100 ring-2 ring-blue-300' :
                              isSubtaskHovered ? 'bg-blue-50' : 'bg-slate-50'
                            }`}
                            style={{ height: `${milestoneRowHeight}px` }}
                            onClick={() => setSelectedRow(subtaskRowId)}
                            onMouseEnter={() => setHoveredRow(subtaskRowId)}
                            onMouseLeave={() => setHoveredRow(null)}
                          >
                            <td className="px-10 py-2 align-middle text-[10px] text-slate-700" style={{ minWidth: '350px', width: '350px' }}>
                              • {st.title || `Subtask ${sIdx + 1}`}
                            </td>
                            <td className="px-3 py-2 align-middle text-[10px]" style={{ minWidth: '100px', width: '100px' }}>
                              <EditableCell
                                value={st.priority || 'Medium'}
                                type="select"
                                onChange={(value) => handleFieldUpdate(idx, tIdx, sIdx, 'priority', value)}
                              />
                            </td>
                            <td className="px-3 py-2 align-middle text-[10px]" style={{ minWidth: '120px', width: '120px' }}>
                              <EditableCell
                                value={st.start_date}
                                type="date"
                                onChange={(value) => handleFieldUpdate(idx, tIdx, sIdx, 'start_date', value)}
                              />
                            </td>
                            <td className="px-3 py-2 align-middle text-[10px]" style={{ minWidth: '120px', width: '120px' }}>
                              <EditableCell
                                value={st.end_date}
                                type="date"
                                onChange={(value) => handleFieldUpdate(idx, tIdx, sIdx, 'end_date', value)}
                              />
                            </td>
                            <td className="px-3 py-2 align-middle text-[10px]" style={{ minWidth: '100px', width: '100px' }}>{st.duration_days || ''} days</td>
                            <td className="px-3 py-2 align-middle text-[10px]" style={{ minWidth: '120px', width: '120px' }}>
                              <EditableCell
                                value={st.completion || 0}
                                type="number"
                                min={0}
                                max={100}
                                onChange={(value) => handleFieldUpdate(idx, tIdx, sIdx, 'completion', value)}
                              />
                            </td>
                          </tr>
                        )
                      })}
                    </React.Fragment>
                  )
                })}
              </React.Fragment>
            )
          })}
          </tbody>
        </table>
      </div>
    )
  }

  // Load saved AI plan from project when component mounts or project changes
  useEffect(() => {
    if (project && project.ai_plan && project.ai_plan_status === 'completed') {
      // Load saved AI plan
      const savedPlan = project.ai_plan
      setAiPlan(savedPlan)
      const convertedData = convertAiPlanToGantt(savedPlan, project)
      lastGanttDataRef.current = convertedData // Store for comparison
      setGanttData(convertedData)
      setButtonMode('locked') // Set to locked since plan is saved
    } else {
      // Fetch timeline data if no saved plan
      fetchTimeline()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, project?.ai_plan, project?.ai_plan_status])

  // Initialize Gantt chart when data is ready
  useEffect(() => {
    // Ensure SVG ref is ready and we have valid data before initializing
    if (!isUpdatingFromChart.current && svgRef.current && ganttData.length > 0) {
      // Check if we have at least one item with valid dates
      const hasValidData = ganttData.some(i => i.start_date && i.end_date)
      if (hasValidData) {
        // Check if this is just a completion update (no structural changes)
        const lastData = lastGanttDataRef.current
        const isCompletionOnlyUpdate = lastData &&
          lastData.length === ganttData.length &&
          ganttData.every((item, idx) => {
            const lastItem = lastData[idx]
            return lastItem &&
                   lastItem.id === item.id &&
                   lastItem.start_date === item.start_date &&
                   lastItem.end_date === item.end_date &&
                   lastItem.text === item.text
          })

        // Check if view mode changed
        const viewModeChanged = lastViewModeRef.current !== viewMode
        lastViewModeRef.current = viewMode

        // Only re-initialize if structure changed, view mode changed, or no instance
        // For completion-only updates, progress bars are already updated in updateAiPlan
        if (!isCompletionOnlyUpdate || viewModeChanged || !ganttInstance.current) {
          // Add a small delay to ensure DOM is fully ready
          const timer = setTimeout(() => {
            initialize()
          }, 150)
          return () => clearTimeout(timer)
        }
      } else {
        console.log('⚠️ Gantt data exists but no items have valid start/end dates')
      }
    }
  }, [ganttData, viewMode])

  // Force initialization when aiPlan is first set (for initial load)
  useEffect(() => {
    if (aiPlan && ganttData.length > 0 && svgRef.current && !ganttInstance.current) {
      // Wait a bit longer for initial render
      const timer = setTimeout(() => {
        if (!isUpdatingFromChart.current) {
          console.log('🔄 Force initializing Gantt chart on aiPlan load')
          initialize()
        }
      }, 200)
      return () => clearTimeout(timer)
    }
  }, [aiPlan])

  // Reapply golden brown colors with green progress when chart is updated
  useEffect(() => {
    if (ganttInstance.current && svgRef.current && ganttData.length > 0) {
      const applyColors = () => {
        if (!svgRef.current) return
        
        const bars = svgRef.current.querySelectorAll('.bar')
        const barProgresses = svgRef.current.querySelectorAll('.bar-progress')
        const goldenBrown = '#D4AF37'
        const goldenBrownDark = '#B8941F'
        const green800 = '#166534' // Green-800 for completed portion
        
        // Apply colors to all bars (works for both detailed and high-level view)
        bars.forEach(bar => {
          if (bar) {
            bar.style.fill = goldenBrown
            bar.style.stroke = goldenBrownDark
            bar.setAttribute('fill', goldenBrown)
            bar.setAttribute('stroke', goldenBrownDark)
            
            // For each bar, find and color its progress bar
            const barWrapper = bar.closest('.bar-wrapper') || bar.parentElement
            if (barWrapper) {
              let barProgress = barWrapper.querySelector('.bar-progress')
              // Try alternative selectors
              if (!barProgress) {
                barProgress = barWrapper.querySelector('rect[class*="progress"]') ||
                            barWrapper.querySelector('.progress') ||
                            barWrapper.querySelector('rect[fill]')
              }
              
              if (barProgress && barProgress !== bar) {
                barProgress.style.fill = green800
                barProgress.setAttribute('fill', green800)
                barProgress.style.display = ''
                barProgress.setAttribute('display', '')
                barProgress.style.visibility = 'visible'
                barProgress.setAttribute('visibility', 'visible')
                barProgress.style.opacity = '1'
                barProgress.setAttribute('opacity', '1')
              }
            }
          }
        })
        
        // Progress bars show completed portion in green-800
        // This is important for high-level view where only milestones are shown
        barProgresses.forEach(barProgress => {
          if (barProgress) {
            barProgress.style.fill = green800
            barProgress.setAttribute('fill', green800)
            barProgress.style.display = ''
            barProgress.setAttribute('display', '')
            barProgress.style.visibility = 'visible'
            barProgress.setAttribute('visibility', 'visible')
            barProgress.style.opacity = '1'
            barProgress.setAttribute('opacity', '1')
          }
        })
      }
      
      // Use requestAnimationFrame for better timing
      const applyWithRAF = () => {
        requestAnimationFrame(() => {
          applyColors()
          setTimeout(applyColors, 50)
        })
      }
      
      // Apply colors after chart initialization/update
      // Multiple timeouts ensure colors are applied even if rendering is delayed
      const timer1 = setTimeout(applyWithRAF, 150)
      const timer2 = setTimeout(applyWithRAF, 400)
      const timer3 = setTimeout(applyWithRAF, 600)
      const timer4 = setTimeout(applyWithRAF, 800) // Extra delay for view mode changes
      const timer5 = setTimeout(applyWithRAF, 1200) // Additional fallback for high-level view
      
      // Also use MutationObserver to watch for DOM changes
      const observer = new MutationObserver(() => {
        applyWithRAF()
      })
      
      if (svgRef.current) {
        observer.observe(svgRef.current, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class', 'fill', 'style']
        })
      }
      
      return () => {
        clearTimeout(timer1)
        clearTimeout(timer2)
        clearTimeout(timer3)
        clearTimeout(timer4)
        clearTimeout(timer5)
        observer.disconnect()
      }
    }
  }, [ganttData, viewMode, aiPlan])

  // Sync chart height with table height for perfect alignment
  useEffect(() => {
    if (tableRef.current && chartRef.current && aiPlan) {
      let totalRows = 0
      if (viewMode === 'high-level') {
        // Only milestones in high-level view
        totalRows = aiPlan.milestones.length
      } else {
        // Calculate total rows - all use milestoneRowHeight now for consistency
        aiPlan.milestones.forEach(ms => {
          totalRows += 1 // Milestone row
          totalRows += ms.tasks.length // Task rows
          totalRows += ms.tasks.reduce((sum, t) => sum + (t.subtasks?.length || 0), 0) // Subtask rows
        })
      }
      const totalHeight = totalRows * milestoneRowHeight
      chartRef.current.style.height = `${Math.max(384, totalHeight + 50)}px` // Add header height
    }
  }, [aiPlan, viewMode])

  if (loading) return <div className="p-6 text-sm text-slate-600">Loading timeline...</div>
  if (error) return <div className="p-6 text-sm text-red-600">{error}</div>

  return (
    <div className="space-y-4 h-full">
      <div className="flex justify-between items-center">
        <div className="flex gap-2 items-center">
          {/* View Toggle Buttons */}
          <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
            <button
              onClick={() => setViewMode('detailed')}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all duration-200 ${
                viewMode === 'detailed'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Detailed View
            </button>
            <button
              onClick={() => setViewMode('high-level')}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all duration-200 ${
                viewMode === 'high-level'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              High-Level View
            </button>
          </div>
          
          {buttonMode === 'generate' && (
            <button onClick={() => handleAIGenerate()} disabled={aiGenerating}
              className="px-3 py-1 text-xs bg-green-600 text-white rounded disabled:opacity-50">
              {aiGenerating ? 'Generating…' : 'AI Generate'}
            </button>
          )}
          {buttonMode === 'regenerate_save' && (
            <>
              <button onClick={handleRegenerate} disabled={aiGenerating}
                className="px-3 py-1 text-xs bg-yellow-600 text-white rounded disabled:opacity-50">
                {aiGenerating ? 'Regenerating…' : 'Regenerate'}
              </button>
              <button onClick={handleSave} disabled={aiGenerating}
                className="px-3 py-1 text-xs bg-blue-600 text-white rounded disabled:opacity-50">
                {aiGenerating ? 'Saving…' : 'Save Plan'}
              </button>
            </>
          )}
          {buttonMode === 'locked' && !isEditMode && (
            <button onClick={handleEditMode}
              className="px-3 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors flex items-center gap-1">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
              </svg>
              Edit
            </button>
          )}
          {isEditMode && (
            <>
              <button onClick={handleSave} disabled={isSaving}
                className="px-3 py-1 text-xs bg-green-600 text-white rounded hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1">
                {isSaving ? (
                  <>
                    <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Saving...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"/>
                    </svg>
                    Save
                  </>
                )}
              </button>
              <button onClick={handleCancelEdit} disabled={isSaving}
                className="px-3 py-1 text-xs bg-gray-500 text-white rounded hover:bg-gray-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
                Cancel
              </button>
            </>
          )}
        </div>
      </div>

      {project && project.start_date && project.end_date && (
        <div className="bg-slate-50 border border-slate-200 rounded p-3">
          <div className="text-xs text-slate-600 mb-2">Project Timeline</div>
          {(() => {
            const start = new Date(project.start_date)
            const end = new Date(project.end_date)
            const today = new Date()

            // Calculate total project duration in days
            const totalDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1

            // Calculate days passed since project start
            const daysPassed = Math.max(0, Math.ceil((today - start) / (1000 * 60 * 60 * 24)) + 1)

            // Calculate today's position on the timeline (capped at 100%)
            const todayPosition = Math.min(100, (daysPassed / totalDays) * 100)

            // Calculate overall project completion from milestones (0-100%)
            const projectCompletion = aiPlan && aiPlan.milestones && aiPlan.milestones.length > 0
              ? Math.min(100, Math.max(0, aiPlan.milestones.reduce((sum, ms) => sum + (ms.completion || 0), 0) / aiPlan.milestones.length))
              : 0

            return (
              <div>
                <div className="relative h-4 bg-gray-200 rounded mb-1">
                  {/* Progress bar showing project completion */}
                  <div
                    className="absolute inset-0 bg-green-500 rounded transition-all duration-300 flex items-center justify-center"
                    style={{ width: `${projectCompletion}%` }}
                  >
                    <span className="text-xs font-medium text-white">
                      {Math.round(projectCompletion)}%
                    </span>
                  </div>
                  {/* Today indicator line */}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-10"
                    style={{ left: `${todayPosition}%` }}
                  ></div>
                </div>
                {/* Today label */}
                <div
                  className="absolute text-xs text-red-600 font-medium"
                  style={{
                    left: `${todayPosition}%`,
                    transform: 'translateX(-50%)',
                    top: '-1.5rem'
                  }}
                >
                  Today
                </div>
                {/* Start and end dates */}
                <div className="flex justify-between text-xs text-slate-500">
                  <span>{start.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })}</span>
                  <span>{end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })}</span>
                </div>
              </div>
            )
          })()}
        </div>
      )}

      <div className="grid grid-cols-2 gap-0 h-full">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 overflow-hidden">
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-semibold">AI Task Breakdown</div>
            {aiPlan && buttonMode === 'locked' && !isEditMode && (
              <button onClick={handleEditMode}
                className="px-2 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors flex items-center gap-1">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                </svg>
                Edit
              </button>
            )}
            {isEditMode && (
              <div className="flex items-center gap-2">
                <button onClick={handleSave} disabled={isSaving}
                  className="px-2 py-1 text-xs bg-green-600 text-white rounded hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1">
                  {isSaving ? (
                    <>
                      <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Saving...
                    </>
                  ) : (
                    <>
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"/>
                      </svg>
                      Save
                    </>
                  )}
                </button>
                <button onClick={handleCancelEdit} disabled={isSaving}
                  className="px-2 py-1 text-xs bg-gray-500 text-white rounded hover:bg-gray-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                  Cancel
                </button>
              </div>
            )}
          </div>
          {aiPlan ? renderPlanTable() : (
            <div className="text-sm text-slate-500 text-center py-8">
              {ganttData.length > 0 ? 'Timeline data loaded. Use AI Generate to create a plan.' : 'No timeline data. Click Refresh to load.'}
            </div>
          )}
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 overflow-hidden">
          <div
            ref={chartRef}
            className="h-full overflow-auto scroll-smooth"
          >
            <svg ref={svgRef}></svg>
          </div>
        </div>
      </div>

      {/* Regenerate Modal */}
      {showRegenerateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-lg shadow-lg max-w-md w-full">
            <h3 className="text-lg font-semibold mb-4">Regenerate AI Plan</h3>
            <p className="text-sm text-slate-600 mb-4">
              Provide feedback to improve the AI-generated plan (e.g., "Add more tasks for testing" or "Make milestones shorter").
            </p>
            <textarea
              value={regenerateFeedback}
              onChange={(e) => setRegenerateFeedback(e.target.value)}
              placeholder="Enter your feedback here..."
              className="w-full p-2 border border-gray-300 rounded mb-4 resize-none"
              rows={4}
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowRegenerateModal(false)}
                className="px-4 py-2 bg-gray-300 text-gray-700 rounded"
              >
                Cancel
              </button>
              <button
                onClick={handleRegenerateSubmit}
                disabled={!regenerateFeedback.trim()}
                className="px-4 py-2 bg-yellow-600 text-white rounded disabled:opacity-50"
              >
                Regenerate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ProjectGantt
