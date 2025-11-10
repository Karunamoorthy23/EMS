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
  const svgRef = useRef(null)
  const ganttInstance = useRef(null)
  const tableRef = useRef(null)
  const chartRef = useRef(null)
  const rowHeight = 60 // Adjusted for potential text wrapping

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
            type: 'task',
            parent: tId
          })
        })
      })
    })
    return ganttData
  }

  // Update AI Plan and Gantt Data
  const updateAiPlan = (updatedPlan) => {
    setAiPlan(updatedPlan)
    setGanttData(convertAiPlanToGantt(updatedPlan, project))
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

  // Handle field updates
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

  // 🔹 Fetch saved milestones/tasks/subtasks from DB (via timeline)
  const fetchTimeline = async () => {
    setLoading(true)
    setError(null)
    try {
      const token = getCookie(TOKEN)
      const res = await fetch(`${getApiBaseUrl()}/api/gantt/timeline`, {
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
      })
      if (!res.ok) throw new Error(`Failed to load timeline (${res.status})`)
      const body = await res.json()
      if (!body.success) throw new Error(body.error || 'Failed to load timeline')

      const pidKey = `project_${projectId}`
      const filtered = (body.data || []).filter(item => item.id === pidKey || item.parent === pidKey)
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
        setGanttData(convertAiPlanToGantt(updatedAnalysis, project))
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
    setAiGenerating(true)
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
      console.log('✅ AI Plan saved successfully')
    } catch (e) {
      console.error('Save Error:', e)
      setError(e.message || 'Failed to save AI plan')
    } finally {
      setAiGenerating(false)
    }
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
    if (!svgRef.current || ganttData.length === 0) return

    // Clear previous chart instance
    if (svgRef.current) svgRef.current.innerHTML = ''
    if (ganttInstance.current) {
      ganttInstance.current = null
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
        progress: i.progress || 0,
        dependencies: Array.isArray(i.depends_on) ? i.depends_on.join(',') : ''
      }))
      .filter(task => task.id !== pidKey)
      .sort((a, b) => (a.id === pidKey ? -1 : b.id === pidKey ? 1 : 0))

    ganttInstance.current = new Gantt(svgRef.current, tasks, {
      header_height: 50,
      column_width: 30,
      view_modes: ['Day', 'Week', 'Month'],
      bar_height: rowHeight,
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

    // Add event listeners for highlighting
    if (svgRef.current) {
      const bars = svgRef.current.querySelectorAll('.bar')
      bars.forEach((bar, index) => {
        bar.addEventListener('mouseenter', () => setHoveredRow(tasks[index]?.id))
        bar.addEventListener('mouseleave', () => setHoveredRow(null))
        bar.addEventListener('click', () => setSelectedRow(tasks[index]?.id))
      })
    }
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
            className="w-full px-2 py-1 text-xs border rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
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
            className="w-full px-2 py-1 text-xs border rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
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
            className="w-full px-2 py-1 text-xs border rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
            min={min}
            max={max}
            autoFocus
          />
        )
      }
    }

    return (
      <div
        onClick={() => setEditing(true)}
        className="cursor-pointer hover:bg-gray-100 px-2 py-1 rounded"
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
        className="border border-gray-200 rounded-md overflow-hidden h-full overflow-y-auto scroll-smooth"
      >
        <div className="grid grid-cols-7 text-xs font-semibold bg-slate-50 border-b border-gray-200 sticky top-0 z-10">
          <div className="px-3 py-2 col-span-2">Milestone / Task</div>
          <div className="px-3 py-2">Priority</div>
          <div className="px-3 py-2">Start</div>
          <div className="px-3 py-2">End</div>
          <div className="px-3 py-2">Duration</div>
          <div className="px-3 py-2">Completion %</div>
        </div>
        <div className="divide-y">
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
                <div
                  className={`grid grid-cols-7 font-semibold cursor-pointer transition-colors ${
                    isMsSelected ? 'bg-blue-100 ring-2 ring-blue-300' :
                    isMsHovered ? 'bg-blue-50' : 'bg-slate-100'
                  }`}
                  style={{ height: `${rowHeight}px` }}
                  onClick={() => setSelectedRow(msRowId)}
                  onMouseEnter={() => setHoveredRow(msRowId)}
                  onMouseLeave={() => setHoveredRow(null)}
                >
                  <div className="px-3 py-2 col-span-2">
                    <div className="break-words overflow-hidden text-ellipsis cursor-pointer" title={ms.title || `Milestone ${idx + 1}`}>
                      {ms.title || `Milestone ${idx + 1}`}
                    </div>
                  </div>
                  <div className="px-3 py-2">{ms.priority || 'High'}</div>
                  <div className="px-3 py-2">{formatDate(msStart)}</div>
                  <div className="px-3 py-2">{formatDate(msEnd)}</div>
                  <div className="px-3 py-2">
                    {msStart && msEnd ?
                      Math.ceil((new Date(msEnd) - new Date(msStart)) / (1000 * 60 * 60 * 24)) + 1 :
                      ''}
                  </div>
                  <div className="px-3 py-2">
                    <div className="px-2 py-1 text-xs">{ms.completion || 0}%</div>
                  </div>
                </div>
                {viewMode === 'detailed' && (ms.tasks || []).map((t, tIdx) => {
                  const taskRowId = `ai_task_${rowIndex + 1}`
                  const isTaskSelected = selectedRow === taskRowId
                  const isTaskHovered = hoveredRow === taskRowId

                  return (
                    <React.Fragment key={`task-${idx}-${tIdx}`}>
                      <div
                        className={`grid grid-cols-7 text-sm cursor-pointer transition-colors ${
                          isTaskSelected ? 'bg-blue-100 ring-2 ring-blue-300' :
                          isTaskHovered ? 'bg-blue-50' : 'bg-white'
                        }`}
                        style={{ height: `${rowHeight}px` }}
                        onClick={() => setSelectedRow(taskRowId)}
                        onMouseEnter={() => setHoveredRow(taskRowId)}
                        onMouseLeave={() => setHoveredRow(null)}
                      >
                        <div className="px-6 py-2 col-span-2 font-medium">
                          <div className="break-words overflow-hidden text-ellipsis cursor-pointer" title={t.title || `Task ${tIdx + 1}`}>
                            {t.title || `Task ${tIdx + 1}`}
                          </div>
                        </div>
                        <div className="px-3 py-2">
                          <EditableCell
                            value={t.priority || 'Medium'}
                            type="select"
                            onChange={(value) => handleFieldUpdate(idx, tIdx, undefined, 'priority', value)}
                          />
                        </div>
                        <div className="px-3 py-2">
                          <EditableCell
                            value={t.start_date}
                            type="date"
                            onChange={(value) => handleFieldUpdate(idx, tIdx, undefined, 'start_date', value)}
                          />
                        </div>
                        <div className="px-3 py-2">
                          <EditableCell
                            value={t.end_date}
                            type="date"
                            onChange={(value) => handleFieldUpdate(idx, tIdx, undefined, 'end_date', value)}
                          />
                        </div>
                        <div className="px-3 py-2">{t.duration_days || ''} days</div>
                        <div className="px-3 py-2">
                          <EditableCell
                            value={t.completion || 0}
                            type="number"
                            min={0}
                            max={100}
                            onChange={(value) => handleFieldUpdate(idx, tIdx, undefined, 'completion', value)}
                          />
                        </div>
                      </div>
                      {(t.subtasks || []).map((st, sIdx) => {
                        const subtaskRowId = `ai_subtask_${rowIndex + 2 + sIdx}`
                        const isSubtaskSelected = selectedRow === subtaskRowId
                        const isSubtaskHovered = hoveredRow === subtaskRowId

                        return (
                          <div
                            key={`sub-${idx}-${tIdx}-${sIdx}`}
                            className={`grid grid-cols-7 text-xs cursor-pointer transition-colors ${
                              isSubtaskSelected ? 'bg-blue-100 ring-2 ring-blue-300' :
                              isSubtaskHovered ? 'bg-blue-50' : 'bg-slate-50'
                            }`}
                            style={{ height: `${rowHeight}px` }}
                            onClick={() => setSelectedRow(subtaskRowId)}
                            onMouseEnter={() => setHoveredRow(subtaskRowId)}
                            onMouseLeave={() => setHoveredRow(null)}
                          >
                            <div className="px-10 py-1 col-span-2 text-slate-700">• {st.title || `Subtask ${sIdx + 1}`}</div>
                            <div className="px-3 py-1">
                              <EditableCell
                                value={st.priority || 'Medium'}
                                type="select"
                                onChange={(value) => handleFieldUpdate(idx, tIdx, sIdx, 'priority', value)}
                              />
                            </div>
                            <div className="px-3 py-1">
                              <EditableCell
                                value={st.start_date}
                                type="date"
                                onChange={(value) => handleFieldUpdate(idx, tIdx, sIdx, 'start_date', value)}
                              />
                            </div>
                            <div className="px-3 py-1">
                              <EditableCell
                                value={st.end_date}
                                type="date"
                                onChange={(value) => handleFieldUpdate(idx, tIdx, sIdx, 'end_date', value)}
                              />
                            </div>
                            <div className="px-3 py-1">{st.duration_days || ''} days</div>
                            <div className="px-3 py-1">
                              <EditableCell
                                value={st.completion || 0}
                                type="number"
                                min={0}
                                max={100}
                                onChange={(value) => handleFieldUpdate(idx, tIdx, sIdx, 'completion', value)}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </React.Fragment>
                  )
                })}
              </React.Fragment>
            )
          })}
        </div>
      </div>
    )
  }

  useEffect(() => { fetchTimeline() }, [projectId])
  useEffect(() => { initialize() }, [ganttData, viewMode])

  // Sync chart height with table height for perfect alignment
  useEffect(() => {
    if (tableRef.current && chartRef.current && aiPlan) {
      let totalRows
      if (viewMode === 'high-level') {
        totalRows = aiPlan.milestones.length
      } else {
        totalRows = aiPlan.milestones.reduce((sum, ms) =>
          sum + 1 + ms.tasks.length + ms.tasks.reduce((s, t) => s + t.subtasks.length, 0), 0)
      }
      const tableHeight = totalRows * rowHeight
      chartRef.current.style.height = `${Math.max(384, tableHeight)}px` // Minimum 384px (h-96)
    }
  }, [aiPlan, viewMode])

  if (loading) return <div className="p-6 text-sm text-slate-600">Loading timeline...</div>
  if (error) return <div className="p-6 text-sm text-red-600">{error}</div>

  return (
    <div className="space-y-4 h-full">
      <div className="flex justify-between items-center">
        <div className="text-sm text-slate-700">Project Timeline Overview</div>
        <div className="flex gap-2">
          <button onClick={() => setViewMode(viewMode === 'detailed' ? 'high-level' : 'detailed')} className="px-3 py-2 bg-gray-600 text-white rounded">
            {viewMode === 'detailed' ? 'High-Level View' : 'Detailed View'}
          </button>
          <button onClick={fetchTimeline} className="px-3 py-2 bg-blue-600 text-white rounded">Refresh</button>
          {buttonMode === 'generate' && (
            <button onClick={() => handleAIGenerate()} disabled={aiGenerating}
              className="px-3 py-2 bg-green-600 text-white rounded disabled:opacity-50">
              {aiGenerating ? 'Generating…' : 'AI Generate'}
            </button>
          )}
          {buttonMode === 'regenerate_save' && (
            <>
              <button onClick={handleRegenerate} disabled={aiGenerating}
                className="px-3 py-2 bg-yellow-600 text-white rounded disabled:opacity-50">
                {aiGenerating ? 'Regenerating…' : 'Regenerate'}
              </button>
              <button onClick={handleSave} disabled={aiGenerating}
                className="px-3 py-2 bg-blue-600 text-white rounded disabled:opacity-50">
                {aiGenerating ? 'Saving…' : 'Save Plan'}
              </button>
            </>
          )}
          {buttonMode === 'locked' && (
            <span className="px-3 py-2 text-sm text-slate-500">Plan Saved</span>
          )}
        </div>
      </div>

      {aiPlan && (
        <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded p-2">
          {(() => {
            const mCount = aiPlan.milestones?.length || 0
            const tCount = aiPlan.milestones?.reduce((s, m) => s + (m.tasks?.length || 0), 0) || 0
            const stCount = aiPlan.milestones?.reduce(
              (s, m) => s + (m.tasks?.reduce((x, t) => x + (t.subtasks?.length || 0), 0) || 0), 0)
            return <span>AI Plan: {mCount} milestones, {tCount} tasks, {stCount} subtasks</span>
          })()}
        </div>
      )}

      <div className="grid grid-cols-2 gap-0 h-full">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 overflow-hidden">
          <div className="text-sm font-semibold mb-3">AI Task Breakdown</div>
          {renderPlanTable()}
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
