import React, { useState, useEffect, useMemo, memo, useRef } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Sector
} from 'recharts'
import MultiSelect from '../components/MultiSelect.jsx'

const SkillsAnalysis = memo(({ 
  skills, 
  employeeSkills, 
  employees, 
  analysisType, 
  setAnalysisType,
  // Filter props for Skills Matrix
  parentSkillCategories = [],
  departments = [],
  uniqueLocations = [],
  getFilteredSkillsForMatrix = [],
  // Filter states
  skillsMatrixSkillsParentCategoryFilter = [],
  setSkillsMatrixSkillsParentCategoryFilter,
  skillsMatrixSkillsFilter = [],
  setSkillsMatrixSkillsFilter,
  skillsMatrixSkillLevelFilter = [],
  setSkillsMatrixSkillLevelFilter,
  skillsMatrixCertifiedFilter = 'All',
  setSkillsMatrixCertifiedFilter,
  skillsMatrixDepartmentFilter = [],
  setSkillsMatrixDepartmentFilter,
  skillsMatrixLocationFilter = [],
  setSkillsMatrixLocationFilter
}) => {
  const [selectedSkillId, setSelectedSkillId] = useState(null)
  const [showFilters, setShowFilters] = useState(false)
  const [showDownloadMenu, setShowDownloadMenu] = useState(false)
  const [activePieIndex, setActivePieIndex] = useState(null)
  const tableContainerRef = useRef(null)
  const downloadMenuRef = useRef(null)

  // Filter employees based on selected filters
  const filteredEmployees = useMemo(() => {
    return employees.filter(employee => {
      // Filter by department (multi-select)
      const matchesDepartment = skillsMatrixDepartmentFilter.length === 0 || 
                               skillsMatrixDepartmentFilter.includes(employee.department)
      
      // Filter by location (multi-select)
      const matchesLocation = skillsMatrixLocationFilter.length === 0 || 
                             skillsMatrixLocationFilter.includes(employee.city || employee.location)
      
      // Filter by employee status - always show only Active employees
      const matchesStatus = (employee.employee_status || 'Active') === 'Active'
      
      return matchesDepartment && matchesLocation && matchesStatus
    })
  }, [
    employees,
    skillsMatrixDepartmentFilter, 
    skillsMatrixLocationFilter
  ])

  // Filter employeeSkills based on all selected filters
  const filteredEmployeeSkills = useMemo(() => {
    const filteredEmployeeIds = new Set(filteredEmployees.map(emp => emp.id))
    
    return employeeSkills.filter(empSkill => {
      // Filter by employee (department, location, status, assign status)
      if (!filteredEmployeeIds.has(empSkill.emp_id)) {
        return false
      }

      // Filter by selected skills
      if (skillsMatrixSkillsFilter.length > 0) {
        const skill = skills.find(s => s.skill_id === empSkill.skill_id)
        if (!skill || !skillsMatrixSkillsFilter.includes(skill.skill_name)) {
          return false
        }
      }

      // Filter by skill level
      if (skillsMatrixSkillLevelFilter.length > 0) {
        if (!skillsMatrixSkillLevelFilter.includes(empSkill.proficiency_level)) {
          return false
        }
      }

      // Filter by skills parent category
      if (skillsMatrixSkillsParentCategoryFilter.length > 0) {
        const skill = skills.find(s => s.skill_id === empSkill.skill_id)
        if (!skill) return false
        
        // Handle "Others" category
        if (skillsMatrixSkillsParentCategoryFilter.includes('Others')) {
          if (skill.parent_skill && skill.parent_skill.trim() !== '') {
            return false
          }
        } else {
          if (!skill.parent_skill || !skillsMatrixSkillsParentCategoryFilter.includes(skill.parent_skill)) {
            return false
          }
        }
      }

      // Filter by certified status
      if (skillsMatrixCertifiedFilter !== 'All') {
        if (skillsMatrixCertifiedFilter === 'Certified' && !empSkill.certified) {
          return false
        } else if (skillsMatrixCertifiedFilter === 'Not Certified' && empSkill.certified) {
          return false
        }
      }

      return true
    })
  }, [
    employeeSkills,
    filteredEmployees,
    skills,
    skillsMatrixSkillsFilter,
    skillsMatrixSkillLevelFilter,
    skillsMatrixSkillsParentCategoryFilter,
    skillsMatrixCertifiedFilter
  ])

  // Calculate histogram data: skills with employee count (using filtered data)
  const histogramData = useMemo(() => {
    if (!skills || !filteredEmployeeSkills) return []

    // Count employees per skill from filtered data
    const skillCountMap = {}
    filteredEmployeeSkills.forEach(empSkill => {
      if (!skillCountMap[empSkill.skill_id]) {
        skillCountMap[empSkill.skill_id] = 0
      }
      skillCountMap[empSkill.skill_id]++
    })

    // Filter skills based on selected filters
    let filteredSkills = skills

    // Filter by skills parent category
    if (skillsMatrixSkillsParentCategoryFilter.length > 0) {
      filteredSkills = filteredSkills.filter(skill => {
        if (skillsMatrixSkillsParentCategoryFilter.includes('Others')) {
          return !skill.parent_skill || skill.parent_skill.trim() === ''
        }
        return skill.parent_skill && skillsMatrixSkillsParentCategoryFilter.includes(skill.parent_skill)
      })
    }

    // Filter by selected skills
    if (skillsMatrixSkillsFilter.length > 0) {
      filteredSkills = filteredSkills.filter(skill => 
        skillsMatrixSkillsFilter.includes(skill.skill_name)
      )
    }

    // Create data array with skill names and counts (only for filtered skills that have employee count)
    const data = filteredSkills
      .filter(skill => skillCountMap[skill.skill_id] > 0) // Only show skills that have employees
      .map(skill => ({
        skill_id: skill.skill_id,
        skill_name: skill.skill_name,
        employee_count: skillCountMap[skill.skill_id] || 0
      }))

    // Sort by employee count descending
    return data.sort((a, b) => b.employee_count - a.employee_count)
  }, [skills, filteredEmployeeSkills, skillsMatrixSkillsParentCategoryFilter, skillsMatrixSkillsFilter])

  // Calculate pie chart data (using filtered data)
  const pieChartData = useMemo(() => {
    if (!filteredEmployeeSkills || !skills) return []

    // If a skill is selected, show proficiency level distribution for that skill
    if (selectedSkillId) {
      const proficiencyCounts = {
        'Expert': 0,
        'Advanced': 0,
        'Intermediate': 0,
        'Beginner': 0
      }

      filteredEmployeeSkills.forEach(empSkill => {
        if (empSkill.skill_id === selectedSkillId && empSkill.proficiency_level) {
          const level = empSkill.proficiency_level
          if (proficiencyCounts.hasOwnProperty(level)) {
            proficiencyCounts[level]++
          }
        }
      })

      // Convert to array format for pie chart
      const colors = {
        'Expert': '#22C55E',      // Green
        'Advanced': '#3B82F6',    // Blue
        'Intermediate': '#F59E0B', // Yellow
        'Beginner': '#EF4444'     // Red
      }

      return Object.entries(proficiencyCounts)
        .filter(([_, count]) => count > 0)
        .map(([level, count]) => ({
          name: level,
          value: count,
          fill: colors[level] || '#94A3B8'
        }))
    } else {
      // Show all skills by employee count (from filtered data)
      const skillCountMap = {}
      filteredEmployeeSkills.forEach(empSkill => {
        if (!skillCountMap[empSkill.skill_id]) {
          skillCountMap[empSkill.skill_id] = 0
        }
        skillCountMap[empSkill.skill_id]++
      })

      // Filter skills based on selected filters
      let filteredSkills = skills

      // Filter by skills parent category
      if (skillsMatrixSkillsParentCategoryFilter.length > 0) {
        filteredSkills = filteredSkills.filter(skill => {
          if (skillsMatrixSkillsParentCategoryFilter.includes('Others')) {
            return !skill.parent_skill || skill.parent_skill.trim() === ''
          }
          return skill.parent_skill && skillsMatrixSkillsParentCategoryFilter.includes(skill.parent_skill)
        })
      }

      // Filter by selected skills
      if (skillsMatrixSkillsFilter.length > 0) {
        filteredSkills = filteredSkills.filter(skill => 
          skillsMatrixSkillsFilter.includes(skill.skill_name)
        )
      }

      // Get top 10 skills by employee count (only from filtered skills)
      const skillCounts = filteredSkills
        .filter(skill => skillCountMap[skill.skill_id] > 0) // Only show skills that have employees
        .map(skill => ({
          skill_id: skill.skill_id,
          skill_name: skill.skill_name,
          count: skillCountMap[skill.skill_id] || 0
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10)

      // Color palette for pie chart
      const colors = [
        '#3B82F6', // Blue
        '#10B981', // Green
        '#F59E0B', // Yellow
        '#EF4444', // Red
        '#8B5CF6', // Purple
        '#EC4899', // Pink
        '#22C55E', // Emerald
        '#FB923C', // Orange
        '#06B6D4', // Cyan
        '#84CC16'  // Lime
      ]

      return skillCounts.map((item, index) => ({
        name: item.skill_name,
        value: item.count,
        fill: colors[index % colors.length]
      }))
    }
  }, [filteredEmployeeSkills, skills, selectedSkillId, skillsMatrixSkillsParentCategoryFilter, skillsMatrixSkillsFilter])

  // Group employees by proficiency level for selected skill
  const employeesByProficiencyLevel = useMemo(() => {
    if (!selectedSkillId || !filteredEmployeeSkills || !employees) {
      return {
        'Expert': [],
        'Advanced': [],
        'Intermediate': [],
        'Beginner': []
      }
    }

    const grouped = {
      'Expert': [],
      'Advanced': [],
      'Intermediate': [],
      'Beginner': []
    }

    filteredEmployeeSkills.forEach(empSkill => {
      if (empSkill.skill_id === selectedSkillId && empSkill.proficiency_level) {
        const level = empSkill.proficiency_level
        if (grouped.hasOwnProperty(level)) {
          const employee = employees.find(emp => emp.id === empSkill.emp_id)
          if (employee) {
            const employeeName = `${employee.first_name || ''} ${employee.last_name || ''}`.trim() || employee.name || 'Unknown'
            grouped[level].push({
              id: employee.id,
              name: employeeName,
              email: employee.email || '',
              employee_id: employee.employee_id || ''
            })
          }
        }
      }
    })

    // Sort employees by name within each level
    Object.keys(grouped).forEach(level => {
      grouped[level].sort((a, b) => a.name.localeCompare(b.name))
    })

    return grouped
  }, [selectedSkillId, filteredEmployeeSkills, employees])

  // Custom tooltip for histogram
  const HistogramTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload
      return (
        <div className="bg-slate-800 text-white p-3 rounded-lg shadow-lg border border-slate-600">
          <p className="font-semibold">{data.skill_name}</p>
          <p className="text-green-300">Employee Count: {data.employee_count}</p>
        </div>
      )
    }
    return null
  }

  // Custom tooltip for pie chart
  const PieTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload
      return (
        <div className="bg-slate-800 text-white p-3 rounded-lg shadow-lg border border-slate-600">
          <p className="font-semibold">{data.name}</p>
          <p className="text-green-300">Employee Count: {data.value}</p>
        </div>
      )
    }
    return null
  }

  // Custom tick formatter to truncate long skill names
  const formatXAxisTick = (tickItem) => {
    const maxLength = 30 // Maximum characters before truncation
    if (tickItem && tickItem.length > maxLength) {
      return tickItem.substring(0, maxLength) + '...'
    }
    return tickItem
  }

  // Handle bar click in histogram
  const handleBarClick = (data) => {
    if (data && data.skill_id) {
      // Toggle selection - if same skill clicked, deselect
      if (selectedSkillId === data.skill_id) {
        setSelectedSkillId(null)
      } else {
        setSelectedSkillId(data.skill_id)
      }
    }
  }

  // Get selected skill name
  const selectedSkillName = useMemo(() => {
    if (!selectedSkillId) return null
    const skill = skills.find(s => s.skill_id === selectedSkillId)
    return skill ? skill.skill_name : null
  }, [selectedSkillId, skills])

  // Close download menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(event.target)) {
        setShowDownloadMenu(false)
      }
    }

    if (showDownloadMenu) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showDownloadMenu])

  // Sanitize filename by replacing invalid characters
  const sanitizeFileName = (name) => {
    if (!name) return 'Table'
    // Replace spaces and special characters with underscores, remove invalid filename characters
    return name
      .replace(/[<>:"/\\|?*]/g, '') // Remove invalid filename characters
      .replace(/\s+/g, '_') // Replace spaces with underscores
      .replace(/_{2,}/g, '_') // Replace multiple underscores with single underscore
      .trim()
  }

  // Handle Download Screenshot
  const handleDownloadScreenshot = async () => {
    try {
      setShowDownloadMenu(false)
      const html2canvas = (await import('html2canvas')).default
      
      const tableContainer = tableContainerRef.current
      if (!tableContainer) {
        alert('Table not found. Please try again.')
        return
      }

      // Store original styles
      const originalStyles = {
        padding: tableContainer.style.padding,
        margin: tableContainer.style.margin,
        boxSizing: tableContainer.style.boxSizing
      }

      // Hide download button
      const downloadButtonContainer = downloadMenuRef.current
      const originalDownloadButtonDisplay = downloadButtonContainer ? downloadButtonContainer.style.display : null
      if (downloadButtonContainer) {
        downloadButtonContainer.style.display = 'none'
      }

      // Fix skill name truncation (the subtitle under "Employees by Proficiency Level")
      const skillNameElement = tableContainer.querySelector('p.text-sm.text-slate-600.mt-1.truncate')
      const originalSkillNameClass = skillNameElement ? skillNameElement.className : null
      const originalSkillNameStyles = skillNameElement ? {
        whiteSpace: skillNameElement.style.whiteSpace,
        overflow: skillNameElement.style.overflow,
        textOverflow: skillNameElement.style.textOverflow,
        maxWidth: skillNameElement.style.maxWidth
      } : null
      if (skillNameElement) {
        skillNameElement.className = skillNameElement.className.replace('truncate', '').replace('max-w-md', '').trim() + ' break-words'
        skillNameElement.style.whiteSpace = 'normal'
        skillNameElement.style.overflow = 'visible'
        skillNameElement.style.textOverflow = 'clip'
        skillNameElement.style.maxWidth = 'none'
      }

      // Find all employee name elements and remove truncate class
      const employeeNameElements = tableContainer.querySelectorAll('p.text-sm.font-medium.text-slate-900.truncate')
      const originalClasses = []
      employeeNameElements.forEach((el, index) => {
        originalClasses[index] = el.className
        el.className = el.className.replace('truncate', '').trim() + ' break-words'
        el.style.whiteSpace = 'normal'
        el.style.overflow = 'visible'
        el.style.textOverflow = 'clip'
      })

      // Also fix employee ID elements
      const employeeIdElements = tableContainer.querySelectorAll('p.text-xs.text-slate-500.truncate')
      const originalIdClasses = []
      employeeIdElements.forEach((el, index) => {
        originalIdClasses[index] = el.className
        el.className = el.className.replace('truncate', '').trim() + ' break-words'
        el.style.whiteSpace = 'normal'
        el.style.overflow = 'visible'
        el.style.textOverflow = 'clip'
      })

      // Ensure proper padding and box-sizing for capture
      const computedStyle = window.getComputedStyle(tableContainer)
      const currentPadding = computedStyle.padding || '24px' // p-6 = 24px
      tableContainer.style.padding = currentPadding
      tableContainer.style.margin = '0'
      tableContainer.style.boxSizing = 'border-box'

      // Wait for layout to update
      await new Promise(resolve => setTimeout(resolve, 200))

      // Capture the table as canvas
      const canvas = await html2canvas(tableContainer, {
        backgroundColor: '#ffffff',
        scale: 2,
        logging: false,
        useCORS: true,
        allowTaint: true,
        windowWidth: tableContainer.scrollWidth,
        windowHeight: tableContainer.scrollHeight
      })

      // Restore original styles and classes
      tableContainer.style.padding = originalStyles.padding
      tableContainer.style.margin = originalStyles.margin
      tableContainer.style.boxSizing = originalStyles.boxSizing

      // Restore download button
      if (downloadButtonContainer) {
        downloadButtonContainer.style.display = originalDownloadButtonDisplay || ''
      }

      // Restore skill name element
      if (skillNameElement && originalSkillNameClass) {
        skillNameElement.className = originalSkillNameClass
        if (originalSkillNameStyles) {
          skillNameElement.style.whiteSpace = originalSkillNameStyles.whiteSpace || ''
          skillNameElement.style.overflow = originalSkillNameStyles.overflow || ''
          skillNameElement.style.textOverflow = originalSkillNameStyles.textOverflow || ''
          skillNameElement.style.maxWidth = originalSkillNameStyles.maxWidth || ''
        }
      }

      employeeNameElements.forEach((el, index) => {
        el.className = originalClasses[index]
        el.style.whiteSpace = ''
        el.style.overflow = ''
        el.style.textOverflow = ''
      })

      employeeIdElements.forEach((el, index) => {
        el.className = originalIdClasses[index]
        el.style.whiteSpace = ''
        el.style.overflow = ''
        el.style.textOverflow = ''
      })

      // Convert canvas to image and download
      const sanitizedSkillName = sanitizeFileName(selectedSkillName)
      const dateStr = new Date().toISOString().split('T')[0]
      const link = document.createElement('a')
      link.download = `${sanitizedSkillName}_Employees_${dateStr}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
    } catch (error) {
      console.error('Error capturing screenshot:', error)
      alert('Failed to capture screenshot. Please make sure html2canvas is installed.')
    }
  }

  // Handle Download as PDF
  const handleDownloadPDF = async () => {
    try {
      setShowDownloadMenu(false)
      const html2canvas = (await import('html2canvas')).default
      const { jsPDF } = await import('jspdf')
      
      const tableContainer = tableContainerRef.current
      if (!tableContainer) {
        alert('Table not found. Please try again.')
        return
      }

      // Store original styles
      const originalStyles = {
        overflow: tableContainer.style.overflow,
        height: tableContainer.style.height,
        maxHeight: tableContainer.style.maxHeight,
        padding: tableContainer.style.padding,
        margin: tableContainer.style.margin,
        boxSizing: tableContainer.style.boxSizing
      }

      // Hide download button
      const downloadButtonContainer = downloadMenuRef.current
      const originalDownloadButtonDisplay = downloadButtonContainer ? downloadButtonContainer.style.display : null
      if (downloadButtonContainer) {
        downloadButtonContainer.style.display = 'none'
      }

      // Fix skill name truncation (the subtitle under "Employees by Proficiency Level")
      const skillNameElement = tableContainer.querySelector('p.text-sm.text-slate-600.mt-1.truncate')
      const originalSkillNameClass = skillNameElement ? skillNameElement.className : null
      const originalSkillNameStyles = skillNameElement ? {
        whiteSpace: skillNameElement.style.whiteSpace,
        overflow: skillNameElement.style.overflow,
        textOverflow: skillNameElement.style.textOverflow,
        maxWidth: skillNameElement.style.maxWidth
      } : null
      if (skillNameElement) {
        skillNameElement.className = skillNameElement.className.replace('truncate', '').replace('max-w-md', '').trim() + ' break-words'
        skillNameElement.style.whiteSpace = 'normal'
        skillNameElement.style.overflow = 'visible'
        skillNameElement.style.textOverflow = 'clip'
        skillNameElement.style.maxWidth = 'none'
      }

      // Find all employee name elements and remove truncate class
      const employeeNameElements = tableContainer.querySelectorAll('p.text-sm.font-medium.text-slate-900.truncate')
      const originalClasses = []
      employeeNameElements.forEach((el, index) => {
        originalClasses[index] = el.className
        el.className = el.className.replace('truncate', '').trim() + ' break-words'
        el.style.whiteSpace = 'normal'
        el.style.overflow = 'visible'
        el.style.textOverflow = 'clip'
      })

      // Also fix employee ID elements
      const employeeIdElements = tableContainer.querySelectorAll('p.text-xs.text-slate-500.truncate')
      const originalIdClasses = []
      employeeIdElements.forEach((el, index) => {
        originalIdClasses[index] = el.className
        el.className = el.className.replace('truncate', '').trim() + ' break-words'
        el.style.whiteSpace = 'normal'
        el.style.overflow = 'visible'
        el.style.textOverflow = 'clip'
      })

      // Temporarily expand container to show all content
      const computedStyle = window.getComputedStyle(tableContainer)
      const currentPadding = computedStyle.padding || '24px' // p-6 = 24px
      tableContainer.style.overflow = 'visible'
      tableContainer.style.height = 'auto'
      tableContainer.style.maxHeight = 'none'
      tableContainer.style.padding = currentPadding
      tableContainer.style.margin = '0'
      tableContainer.style.boxSizing = 'border-box'

      // Wait for layout to update
      await new Promise(resolve => setTimeout(resolve, 200))

      // Get dimensions
      const fullWidth = Math.max(tableContainer.scrollWidth, tableContainer.offsetWidth)
      const fullHeight = Math.max(tableContainer.scrollHeight, tableContainer.offsetHeight)

      // A4 dimensions
      const scale = 2
      const a4WidthPx = 794 * scale  // 1588px
      const a4HeightPx = 1123 * scale // 2246px
      const a4WidthMm = 210
      const a4HeightMm = 297

      // Find all employee card elements to avoid splitting them (before capture)
      const employeeCards = tableContainer.querySelectorAll('[class*="bg-white rounded-md"]')
      const cardPositions = []
      const containerRect = tableContainer.getBoundingClientRect()
      
      employeeCards.forEach((card) => {
        const rect = card.getBoundingClientRect()
        // Calculate relative positions within container
        const relativeTop = rect.top - containerRect.top
        const relativeBottom = rect.bottom - containerRect.top
        cardPositions.push({ 
          top: relativeTop * scale, 
          bottom: relativeBottom * scale, 
          height: (relativeBottom - relativeTop) * scale 
        })
      })

      // Capture as canvas
      const canvas = await html2canvas(tableContainer, {
        backgroundColor: '#ffffff',
        scale: scale,
        logging: false,
        useCORS: true,
        allowTaint: true,
        windowWidth: fullWidth,
        windowHeight: fullHeight
      })

      // Calculate number of pages
      const canvasHeight = canvas.height
      const canvasWidth = canvas.width

      // Calculate smart page breaks that avoid splitting cards
      const pageBreaks = []
      let currentY = 0
      const buffer = 20 * scale // Buffer in pixels (scaled) to avoid cutting too close to cards

      while (currentY < canvasHeight) {
        const idealPageEnd = currentY + a4HeightPx
        
        // Check if page end would cut through a card
        let adjustedEnd = idealPageEnd
        
        // Find cards that would be split by this page break
        for (const card of cardPositions) {
          // If page end would cut through the middle of a card
          if (idealPageEnd > card.top + buffer && idealPageEnd < card.bottom - buffer) {
            // Move page end to after the card
            adjustedEnd = Math.max(adjustedEnd, card.bottom + (10 * scale)) // Add small gap after card
          }
          // If page end is very close to card start (within buffer), move to after card
          else if (idealPageEnd >= card.top - buffer && idealPageEnd <= card.top + buffer) {
            adjustedEnd = Math.max(adjustedEnd, card.bottom + (10 * scale))
          }
        }
        
        // Don't exceed canvas height
        adjustedEnd = Math.min(adjustedEnd, canvasHeight)
        
        // Ensure we make progress (avoid infinite loop)
        if (adjustedEnd <= currentY) {
          adjustedEnd = Math.min(currentY + a4HeightPx, canvasHeight)
        }
        
        pageBreaks.push({ start: currentY, end: adjustedEnd })
        currentY = adjustedEnd
      }

      const numPages = pageBreaks.length

      // Create PDF in portrait orientation
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      })

      // Split canvas into A4 pages with smart breaks
      for (let page = 0; page < numPages; page++) {
        const { start: yOffset, end: pageEnd } = pageBreaks[page]
        const pageHeight = pageEnd - yOffset

        // Create temporary canvas for this page
        const pageCanvas = document.createElement('canvas')
        pageCanvas.width = canvasWidth
        pageCanvas.height = pageHeight
        const pageCtx = pageCanvas.getContext('2d')

        // Draw portion of full canvas
        pageCtx.drawImage(
          canvas,
          0, yOffset, canvasWidth, pageHeight,
          0, 0, canvasWidth, pageHeight
        )

        // Convert to image data
        const imgData = pageCanvas.toDataURL('image/png', 1.0)

        // Add page (except first)
        if (page > 0) {
          pdf.addPage()
        }

        // Calculate dimensions to fit A4 page
        const imgAspectRatio = pageCanvas.width / pageCanvas.height
        let imgWidth = a4WidthMm
        let imgHeight = a4WidthMm / imgAspectRatio

        // Scale to fit height if needed
        if (imgHeight > a4HeightMm) {
          imgHeight = a4HeightMm
          imgWidth = a4HeightMm * imgAspectRatio
        }

        // Center image
        const xOffset = (a4WidthMm - imgWidth) / 2
        const yOffsetMm = (a4HeightMm - imgHeight) / 2

        // Add image to PDF
        pdf.addImage(imgData, 'PNG', xOffset, yOffsetMm, imgWidth, imgHeight, undefined, 'FAST')
      }

      // Restore original styles
      tableContainer.style.overflow = originalStyles.overflow
      tableContainer.style.height = originalStyles.height
      tableContainer.style.maxHeight = originalStyles.maxHeight
      tableContainer.style.padding = originalStyles.padding
      tableContainer.style.margin = originalStyles.margin
      tableContainer.style.boxSizing = originalStyles.boxSizing

      // Restore download button
      if (downloadButtonContainer) {
        downloadButtonContainer.style.display = originalDownloadButtonDisplay || ''
      }

      // Restore skill name element
      if (skillNameElement && originalSkillNameClass) {
        skillNameElement.className = originalSkillNameClass
        if (originalSkillNameStyles) {
          skillNameElement.style.whiteSpace = originalSkillNameStyles.whiteSpace || ''
          skillNameElement.style.overflow = originalSkillNameStyles.overflow || ''
          skillNameElement.style.textOverflow = originalSkillNameStyles.textOverflow || ''
          skillNameElement.style.maxWidth = originalSkillNameStyles.maxWidth || ''
        }
      }

      // Restore employee name elements
      employeeNameElements.forEach((el, index) => {
        el.className = originalClasses[index]
        el.style.whiteSpace = ''
        el.style.overflow = ''
        el.style.textOverflow = ''
      })

      employeeIdElements.forEach((el, index) => {
        el.className = originalIdClasses[index]
        el.style.whiteSpace = ''
        el.style.overflow = ''
        el.style.textOverflow = ''
      })

      // Save PDF with sanitized skill name
      const sanitizedSkillName = sanitizeFileName(selectedSkillName)
      const dateStr = new Date().toISOString().split('T')[0]
      pdf.save(`${sanitizedSkillName}_Employees_${dateStr}.pdf`)
    } catch (error) {
      console.error('Error generating PDF:', error)
      alert('Failed to generate PDF. Please make sure html2canvas and jspdf are installed.')
    }
  }

  // Calculate chart width based on number of skills
  const chartWidth = useMemo(() => {
    const minWidth = 800
    const barWidth = 60 // Minimum width per bar
    const calculatedWidth = histogramData.length * barWidth
    return Math.max(minWidth, calculatedWidth)
  }, [histogramData.length])

  return (
    <div>
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-200">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-medium font-semibold text-slate-900">Skills Analysis Dashboard</h2>
            <p className="text-sm text-slate-600 mt-1">
              {selectedSkillId 
                ? `Proficiency distribution for: ${selectedSkillName}`
                : 'Comprehensive analysis of skills distribution across employees'
              }
            </p>
          </div>
          <div className="flex items-center gap-3">
            {/* Toggle Buttons */}
            <div className="flex gap-2">
              <button
                onClick={() => setAnalysisType('skills')}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 border ${
                  analysisType === 'skills'
                    ? 'bg-green-700 text-white border-green-700 shadow-md'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                Skills Analysis
              </button>
              <button
                onClick={() => setAnalysisType('certificate')}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 border ${
                  analysisType === 'certificate'
                    ? 'bg-green-700 text-white border-green-700 shadow-md'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                Certificate Analysis
              </button>
            </div>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 border ${
                showFilters ||
                skillsMatrixDepartmentFilter.length > 0 ||
                skillsMatrixLocationFilter.length > 0 ||
                skillsMatrixSkillsParentCategoryFilter.length > 0 ||
                skillsMatrixSkillsFilter.length > 0 ||
                skillsMatrixSkillLevelFilter.length > 0 ||
                skillsMatrixCertifiedFilter !== 'All'
                  ? 'bg-green-700 text-white border-green-700 shadow-md'
                  : 'bg-green-700 text-white border-green-700 hover:bg-green-800'
              }`}
            >
              <svg className="w-4 h-4 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.207A1 1 0 013 6.5V4z"/>
              </svg>
              Filters
            </button>
            {selectedSkillId && (
              <button
                onClick={() => setSelectedSkillId(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Clear Selection
              </button>
            )}
          </div>
        </div>
        
        {/* Filter Options Panel */}
        {showFilters && (
          <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 animate-fade-in">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900">Filter Options</h3>
              <button
                onClick={() => setShowFilters(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
            
            {/* Filter Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 relative" style={{ zIndex: 40 }}>
              <MultiSelect
                label="Skills Parent"
                options={[
                  ...parentSkillCategories.map(category => ({ value: category, label: category })),
                  { value: 'Others', label: 'Others' }
                ]}
                selectedValues={skillsMatrixSkillsParentCategoryFilter}
                onSelectionChange={(values) => {
                  if (setSkillsMatrixSkillsParentCategoryFilter) {
                    setSkillsMatrixSkillsParentCategoryFilter(values)
                    if (values.length > 0) {
                      const filteredSkills = skills.filter(skill => {
                        if (values.includes('Others')) {
                          return !skill.parent_skill || skill.parent_skill.trim() === ''
                        }
                        return skill.parent_skill && values.includes(skill.parent_skill)
                      }).map(skill => skill.skill_name)
                      
                      if (setSkillsMatrixSkillsFilter) {
                        setSkillsMatrixSkillsFilter(prev => 
                          prev.filter(skillName => filteredSkills.includes(skillName))
                        )
                      }
                    }
                  }
                }}
                placeholder="All Categories"
                searchPlaceholder="Filter categories..."
              />

              <MultiSelect
                label="Skills"
                options={getFilteredSkillsForMatrix.map(skill => ({ value: skill.skill_name, label: skill.skill_name }))}
                selectedValues={skillsMatrixSkillsFilter}
                onSelectionChange={setSkillsMatrixSkillsFilter}
                placeholder="All Skills"
                searchPlaceholder="Filter skills..."
              />
              
              <MultiSelect
                label="Skill Level"
                options={[
                  { value: 'Beginner', label: 'Beginner' },
                  { value: 'Intermediate', label: 'Intermediate' },
                  { value: 'Advanced', label: 'Advanced' },
                  { value: 'Expert', label: 'Expert' }
                ]}
                selectedValues={skillsMatrixSkillLevelFilter}
                onSelectionChange={setSkillsMatrixSkillLevelFilter}
                placeholder="All Levels"
                searchPlaceholder="Filter skill levels..."
              />

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Certified
                </label>
                <select
                  value={skillsMatrixCertifiedFilter}
                  onChange={(e) => setSkillsMatrixCertifiedFilter && setSkillsMatrixCertifiedFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 text-sm"
                >
                  <option value="All">All</option>
                  <option value="Certified">Certified</option>
                  <option value="Not Certified">Not Certified</option>
                </select>
              </div>

              <MultiSelect
                label="Department"
                options={departments.map(dept => ({ value: dept, label: dept }))}
                selectedValues={skillsMatrixDepartmentFilter}
                onSelectionChange={setSkillsMatrixDepartmentFilter}
                placeholder="All Departments"
                searchPlaceholder="Filter departments..."
              />

              <MultiSelect
                label="Location"
                options={uniqueLocations.map(location => ({ value: location, label: location }))}
                selectedValues={skillsMatrixLocationFilter}
                onSelectionChange={setSkillsMatrixLocationFilter}
                placeholder="All Locations"
                searchPlaceholder="Filter locations..."
              />
            </div>
            
            {/* Clear All Filters Button */}
            {(skillsMatrixDepartmentFilter.length > 0 || 
              skillsMatrixLocationFilter.length > 0 ||
              skillsMatrixSkillsParentCategoryFilter.length > 0 || 
              skillsMatrixSkillsFilter.length > 0 ||
              skillsMatrixSkillLevelFilter.length > 0 ||
              skillsMatrixCertifiedFilter !== 'All') && (
                <div className="flex justify-end mt-4">
                  <button
                    onClick={() => {
                      setSkillsMatrixDepartmentFilter && setSkillsMatrixDepartmentFilter([])
                      setSkillsMatrixLocationFilter && setSkillsMatrixLocationFilter([])
                      setSkillsMatrixSkillsParentCategoryFilter && setSkillsMatrixSkillsParentCategoryFilter([])
                      setSkillsMatrixSkillsFilter && setSkillsMatrixSkillsFilter([])
                      setSkillsMatrixSkillLevelFilter && setSkillsMatrixSkillLevelFilter([])
                      setSkillsMatrixCertifiedFilter && setSkillsMatrixCertifiedFilter('All')
                    }}
                    className="text-sm text-green-600 hover:text-green-800 font-medium transition-colors duration-200"
                  >
                    Clear all filters
                  </button>
                </div>
              )}
          </div>
        )}
      </div>

      {/* Charts Section */}
      <div className="px-6 pt-4 pb-6 space-y-6">
        {/* Summary Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-gradient-to-br from-green-50 to-green-100 p-2 rounded-xl border border-green-200 shadow-sm">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-12 h-12 bg-green-200 rounded-xl flex items-center justify-center shadow-sm">
                  <svg className="w-6 h-6 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-green-700">Total Skills</p>
                <p className="text-xl font-bold text-green-900">{skills?.length || 0}</p>
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-br from-green-50 to-green-100 p-2 rounded-xl border border-green-200 shadow-sm">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-12 h-12 bg-green-200 rounded-xl flex items-center justify-center shadow-sm">
                  <svg className="w-6 h-6 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-green-700">Total Skill Assignments</p>
                <p className="text-xl font-bold text-green-900">{filteredEmployeeSkills?.length || 0}</p>
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-br from-green-50 to-green-100 p-2 rounded-xl border border-green-200 shadow-sm">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <div className="w-12 h-12 bg-green-200 rounded-xl flex items-center justify-center shadow-sm">
                  <svg className="w-6 h-6 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-green-700">Average Skills per Employee</p>
                <p className="text-xl font-bold text-green-900">
                  {filteredEmployees?.length > 0 
                    ? ((filteredEmployeeSkills?.length || 0) / filteredEmployees.length).toFixed(1)
                    : '0'
                  }
                </p>
              </div>
            </div>
          </div>
        </div>
        
        {/* Histogram Chart */}
        <div className="bg-gradient-to-br from-slate-50 to-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center mb-6">
              <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center mr-3">
                <svg className="w-5 h-5 text-green-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <h3 className="text-medium font-semibold text-slate-900">Skills Distribution</h3>
            </div>
            <div className="h-80 overflow-x-auto overflow-y-hidden">
              <div style={{ minWidth: `${chartWidth}px`, height: '320px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={histogramData}
                    margin={{ top: 20, right: 30, left: 20, bottom: 100 }}
                    barCategoryGap="10%"
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="skill_name"
                    tick={{ fontSize: 12, fill: 'black' }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      angle={-50}
                      textAnchor="end"
                      height={100}
                      interval={0}
                      tickFormatter={formatXAxisTick}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: '#64748b' }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      label={{ value: 'Employee Count', angle: -90, position: 'insideLeft', style: { textAnchor: 'middle', fill: '#64748b' } }}
                    />
                    <Tooltip content={<HistogramTooltip />} />
                    <Bar
                      dataKey="employee_count"
                      radius={[4, 4, 0, 0]}
                      stroke="#1e293b"
                      strokeWidth={1}
                      fill="#3B82F6"
                      onClick={handleBarClick}
                      style={{ cursor: 'pointer' }}
                    >
                      {histogramData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={selectedSkillId === entry.skill_id ? '#10B981' : '#3B82F6'}
                          opacity={selectedSkillId && selectedSkillId !== entry.skill_id ? 0.5 : 1}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-2 text-center">
              Click on a bar to view proficiency distribution for that skill
            </p>
          </div>

          {/* Pie Chart */}
          <div className="bg-gradient-to-br from-slate-50 to-white p-6 rounded-xl border border-slate-200 shadow-sm">
            <style>{`
              .recharts-wrapper * {
                /* This targets all focusable elements inside the chart */
                outline: none !important;
              }
              
              /* A more specific rule that targets the SVG 'g' and 'path' elements */
              g:focus,
              path:focus {
                outline: none !important;
              }
            `}</style>
            <div className="flex items-center mb-4">
              <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center mr-3">
                <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
                </svg>
              </div>
              <h3 className="text-medium font-semibold text-slate-900">
                {selectedSkillId ? 'Proficiency Level Distribution' : 'Top Skills by Employee Count'}
              </h3>
            </div>
            <div className="h-64 mb-4">
              {pieChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart style={{ outline: 'none' }}>
                    <Pie
                      data={pieChartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={selectedSkillId ? 40 :40}
                      outerRadius={selectedSkillId ? 100 : 100}
                      dataKey="value"
                      label={false}
                      activeIndex={activePieIndex}
                      style={{ outline: 'none' }}
                      activeShape={(props) => {
                        const {
                          cx,
                          cy,
                          innerRadius,
                          outerRadius,
                          startAngle,
                          endAngle,
                          fill
                        } = props
                        // Calculate the midpoint angle
                        const midAngle = (startAngle + endAngle) / 2
                        const RADIAN = Math.PI / 180
                        // Move only 2px outward for subtle highlight
                        const offset = 2
                        const x = cx + offset * Math.cos(-midAngle * RADIAN)
                        const y = cy + offset * Math.sin(-midAngle * RADIAN)
                        
                        return (
                          <Sector
                            cx={x}
                            cy={y}
                            innerRadius={innerRadius}
                            outerRadius={outerRadius + offset}
                            startAngle={startAngle}
                            endAngle={endAngle}
                            fill={fill}
                            stroke="none"
                            strokeWidth={0}
                          />
                        )
                      }}
                      isAnimationActive={false}
                      onClick={(data, index) => {
                        // Toggle selection - if same slice clicked, deselect
                        if (activePieIndex === index) {
                          setActivePieIndex(null)
                        } else {
                          setActivePieIndex(index)
                        }
                      }}
                    >
                      {pieChartData.map((entry, index) => (
                        <Cell 
                          key={`cell-${index}`} 
                          fill={entry.fill}
                          style={{ cursor: 'pointer' }}
                        />
                      ))}
                    </Pie>
                    <Tooltip content={<PieTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-slate-500">
                  <p>No data available</p>
                </div>
              )}
            </div>
            {/* Custom Legend */}
            {pieChartData.length > 0 && (
              <div className="border-t border-slate-200 pt-4">
                <div className="flex flex-wrap gap-x-6 gap-y-2 justify-center">
                  {pieChartData.map((entry, index) => (
                    <div key={`legend-${index}`} className="flex items-center gap-2">
                      <div 
                        className="w-3 h-3 rounded-full flex-shrink-0" 
                        style={{ backgroundColor: entry.fill }}
                      />
                      <span className="text-xs text-slate-700">
                        {entry.name.length > 25 ? entry.name.substring(0, 25) + '...' : entry.name} ({entry.value})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Proficiency Level Employee Table - Only show when a skill is selected */}
          {selectedSkillId && (
            <div ref={tableContainerRef} className="bg-gradient-to-br from-slate-50 to-white p-6 rounded-xl border border-slate-200 shadow-sm">
              <div className="mb-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center mr-3">
                      <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                      </svg>
                    </div>
                    <div>
                      <h3 className="text-medium font-semibold text-slate-900">
                        Employees by Proficiency Level
                      </h3>
                      <p className="text-sm text-slate-600 mt-1 truncate max-w-md" title={selectedSkillName}>
                        {selectedSkillName}
                      </p>
                    </div>
                  </div>
                  <div className="relative" ref={downloadMenuRef}>
                    <button
                      onClick={() => setShowDownloadMenu(!showDownloadMenu)}
                      className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                      Download
                    </button>
                    {showDownloadMenu && (
                      <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-slate-200 z-50">
                        <button
                          onClick={handleDownloadScreenshot}
                          className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-2"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                          Download as Screenshot
                        </button>
                        <button
                          onClick={handleDownloadPDF}
                          className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-2 border-t border-slate-200"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                          </svg>
                          Download as PDF
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              
              <div className="space-y-4 overflow-visible">
                {['Expert', 'Advanced', 'Intermediate', 'Beginner'].map((level) => {
                  const employees = employeesByProficiencyLevel[level] || []
                  const count = employees.length
                  const colors = {
                    'Expert': { bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-700', badge: 'bg-green-100 text-green-800' },
                    'Advanced': { bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-700', badge: 'bg-green-100 text-green-800' },
                    'Intermediate': { bg: 'bg-yellow-50', border: 'border-yellow-200', text: 'text-yellow-700', badge: 'bg-yellow-100 text-yellow-800' },
                    'Beginner': { bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-700', badge: 'bg-red-100 text-red-800' }
                  }
                  const colorScheme = colors[level] || colors['Beginner']

                  if (count === 0) return null

                  return (
                    <div key={level} className={`border rounded-lg ${colorScheme.border} ${colorScheme.bg}`}>
                      <div className={`px-4 py-3 border-b ${colorScheme.border} flex items-center justify-between`}>
                        <h4 className={`font-semibold ${colorScheme.text}`}>{level}</h4>
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${colorScheme.badge}`}>
                          {count}
                        </span>
                      </div>
                      <div className="p-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                          {employees.map((employee) => (
                            <div
                              key={employee.id}
                              className="px-4 py-2.5 bg-white rounded-md border border-slate-200 hover:border-slate-300 hover:shadow-sm transition-all min-w-0"
                            >
                              <p className="text-sm font-medium text-slate-900 truncate" title={employee.name}>
                                {employee.name}
                              </p>
                              {employee.employee_id && (
                                <p className="text-xs text-slate-500 truncate mt-1" title={employee.employee_id}>
                                  ID: {employee.employee_id}
                                </p>
                              )}
                            </div>
                          ))}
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
  )
})

SkillsAnalysis.displayName = 'SkillsAnalysis'

export default SkillsAnalysis

