import React, { useEffect, useRef, useState } from 'react'
import { getCookie } from '../utils/helpers.js'
import { TOKEN, getApiBaseUrl } from '../utils/constants.js'

const ProjectGantt = ({ projectId, project }) => {
  const [ganttData, setGanttData] = useState([])
  const [aiPlan, setAiPlan] = useState(null)
  const [loading, setLoading] = useState(false)
  const [aiGenerating, setAiGenerating] = useState(false)
  const [error, setError] = useState(null)
  const svgRef = useRef(null)
  const ganttInstance = useRef(null)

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
  const handleAIGenerate = async () => {
    setAiGenerating(true)
    setError(null)
    try {
      const token = getCookie(TOKEN)
      const res = await fetch(`${getApiBaseUrl()}/api/gantt/ai-generate/${projectId}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }
      })
      const body = await res.json()
      if (!res.ok || !body.success) {
        throw new Error(body.error || 'AI generation failed')
      }

      // Store the full analysis for table display
      if (body.analysis && body.analysis.milestones) {
        setAiPlan(body.analysis)
      }

      // Update Gantt data with filtered items
      const pidKey = `project_${projectId}`
      const filtered = (body.data || []).filter(item => {
        // Include project itself, milestones, tasks, and subtasks
        return item.id === pidKey || 
               item.parent === pidKey || 
               (item.parent && item.parent.startsWith('milestone_')) ||
               (item.parent && item.parent.startsWith('ai_task_'))
      })

      setGanttData(filtered)

      console.log('✅ Gemini Analysis:', {
        milestones: body.analysis?.milestones?.length || 0,
        totalTasks: body.analysis?.milestones?.reduce((sum, m) => sum + (m.tasks?.length || 0), 0) || 0,
        ganttItems: filtered.length
      })
    } catch (e) {
      console.error('AI Generation Error:', e)
      setError(e.message || 'Failed to generate AI timeline')
    } finally {
      setAiGenerating(false)
    }
  }

  // 🔹 Initialize Gantt Chart after data load
  const initialize = async () => {
    if (!svgRef.current || ganttData.length === 0) return
    const Gantt = (await import('frappe-gantt')).default

    const pidKey = `project_${projectId}`
    const tasks = ganttData
      .filter(i => i.start_date && i.end_date)
      .map(i => ({
        id: i.id,
        name: i.text,
        start: i.start_date,
        end: i.end_date,
        progress: i.progress || 0,
        dependencies: Array.isArray(i.depends_on) ? i.depends_on.join(',') : ''
      }))
      .sort((a, b) => (a.id === pidKey ? -1 : b.id === pidKey ? 1 : 0))

    ganttInstance.current = new Gantt(svgRef.current, tasks, {
      header_height: 50,
      column_width: 30,
      view_modes: ['Day', 'Week', 'Month'],
      bar_height: 20,
      padding: 18,
      view_mode: 'Week',
      date_format: 'YYYY-MM-DD',
      custom_popup_html: task => `
        <div class="p-2">
          <strong>${task.name}</strong><br/>
          <small>${task.start} → ${task.end}</small><br/>
          <small>Progress: ${(task.progress * 100).toFixed(0)}%</small>
        </div>`
    })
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

    const projectStart = project?.start_date || null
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

    // Calculate milestone dates
    const calculateMilestoneDates = (milestone) => {
      const dates = []
      milestone.tasks?.forEach(task => {
        if (projectStart && task.start_offset_days !== undefined) {
          const start = addDays(projectStart, task.start_offset_days)
          const end = addDays(start, (task.duration_days || 0) - 1)
          if (start) dates.push({ start, end })
        }
      })
      return dates
    }

    return (
      <div className="border border-gray-200 rounded-md overflow-hidden max-h-[600px] overflow-y-auto">
        <div className="grid grid-cols-6 text-xs font-semibold bg-slate-50 border-b border-gray-200 sticky top-0 z-10">
          <div className="px-3 py-2 col-span-2">Milestone / Task</div>
          <div className="px-3 py-2">Priority</div>
          <div className="px-3 py-2">Start</div>
          <div className="px-3 py-2">End</div>
          <div className="px-3 py-2">Duration</div>
        </div>
        <div className="divide-y">
          {(aiPlan.milestones || []).map((ms, idx) => {
            const msDates = calculateMilestoneDates(ms)
            const msStart = msDates.length > 0 ? msDates[0].start : null
            const msEnd = msDates.length > 0 ? msDates[msDates.length - 1].end : null
            
            return (
              <React.Fragment key={`ms-${idx}`}>
                <div className="grid grid-cols-6 bg-slate-100 font-semibold">
                  <div className="px-3 py-2 col-span-2">
                    {ms.title || `Milestone ${idx + 1}`}
                  </div>
                  <div className="px-3 py-2">{ms.priority || 'High'}</div>
                  <div className="px-3 py-2">{formatDate(msStart)}</div>
                  <div className="px-3 py-2">{formatDate(msEnd)}</div>
                  <div className="px-3 py-2">
                    {msStart && msEnd ? 
                      Math.ceil((new Date(msEnd) - new Date(msStart)) / (1000 * 60 * 60 * 24)) + 1 : 
                      ''}
                  </div>
                </div>
                {(ms.tasks || []).map((t, tIdx) => {
                  const start = projectStart && t.start_offset_days !== undefined 
                    ? addDays(projectStart, t.start_offset_days) 
                    : null
                  const finish = start && t.duration_days 
                    ? addDays(start, t.duration_days - 1)
                    : null
                  return (
                    <React.Fragment key={`task-${idx}-${tIdx}`}>
                      <div className="grid grid-cols-6 text-sm bg-white">
                        <div className="px-6 py-2 col-span-2 font-medium">{t.title || `Task ${tIdx + 1}`}</div>
                        <div className="px-3 py-2">{t.priority || 'Medium'}</div>
                        <div className="px-3 py-2">{formatDate(start)}</div>
                        <div className="px-3 py-2">{formatDate(finish)}</div>
                        <div className="px-3 py-2">{t.duration_days || ''} days</div>
                      </div>
                      {(t.subtasks || []).map((st, sIdx) => {
                        const baseStart = projectStart && t.start_offset_days !== undefined
                          ? addDays(projectStart, t.start_offset_days)
                          : null
                        const stOffset = st.start_offset_days !== undefined ? st.start_offset_days : 0
                        const stStart = baseStart ? addDays(baseStart, stOffset) : null
                        const stFinish = stStart && st.duration_days
                          ? addDays(stStart, st.duration_days - 1)
                          : null
                        return (
                          <div key={`sub-${idx}-${tIdx}-${sIdx}`} className="grid grid-cols-6 text-xs bg-slate-50">
                            <div className="px-10 py-1 col-span-2 text-slate-700">• {st.title || `Subtask ${sIdx + 1}`}</div>
                            <div className="px-3 py-1 text-slate-600"></div>
                            <div className="px-3 py-1">{formatDate(stStart)}</div>
                            <div className="px-3 py-1">{formatDate(stFinish)}</div>
                            <div className="px-3 py-1">{st.duration_days || ''} days</div>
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
  useEffect(() => { initialize() }, [ganttData])

  if (loading) return <div className="p-6 text-sm text-slate-600">Loading timeline...</div>
  if (error) return <div className="p-6 text-sm text-red-600">{error}</div>

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="text-sm text-slate-700">Project Timeline Overview</div>
        <div className="flex gap-2">
          <button onClick={fetchTimeline} className="px-3 py-2 bg-blue-600 text-white rounded">Refresh</button>
          <button onClick={handleAIGenerate} disabled={aiGenerating}
            className="px-3 py-2 bg-green-600 text-white rounded disabled:opacity-50">
            {aiGenerating ? 'Generating…' : 'AI Generate'}
          </button>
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 overflow-auto">
          <div className="text-sm font-semibold mb-3">AI Task Breakdown</div>
          {renderPlanTable()}
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="h-96 overflow-auto">
            <svg ref={svgRef}></svg>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ProjectGantt
