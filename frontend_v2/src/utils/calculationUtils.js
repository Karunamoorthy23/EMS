/**
 * Calculation utilities for projects, allocations, and utilization
 * Centralized calculation logic used across multiple tab components
 */

/**
 * Get ISO week number of the year
 * @param {Date} date - Date to get week number for
 * @returns {number} - Week number
 */
export const getWeekNumber = (date) => {
  const d = new Date(date);
  const dayOfWeek = d.getDay() || 7;
  d.setDate(d.getDate() + 4 - dayOfWeek);
  const yearStart = new Date(d.getFullYear(), 0, 1);
  const weekNumber = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return weekNumber;
};

/**
 * Normalize date to start or end of day
 * @param {Date|string} date - Date to normalize
 * @param {boolean} toStartOfDay - True for start of day, false for end of day
 * @returns {Date} - Normalized date
 */
export const normalizeDate = (date, toStartOfDay = true) => {
  const d = date instanceof Date ? new Date(date) : new Date(date);
  if (toStartOfDay) {
    d.setHours(0, 0, 0, 0);
  } else {
    d.setHours(23, 59, 59, 999);
  }
  return d;
};

/**
 * Get current week date range
 * @returns {Object} - { start: Date, end: Date }
 */
export const getCurrentWeekRange = () => {
  const today = new Date();
  const currentWeekStart = new Date(today);
  currentWeekStart.setDate(today.getDate() - today.getDay()); // Start of current week (Sunday)
  const currentWeekEnd = new Date(currentWeekStart);
  currentWeekEnd.setDate(currentWeekStart.getDate() + 6);
  
  return {
    start: normalizeDate(currentWeekStart, true),
    end: normalizeDate(currentWeekEnd, false)
  };
};

/**
 * Check if allocation overlaps with current week
 * @param {Object} allocation - Allocation object with start_date and end_date
 * @param {Date} weekStart - Optional week start (defaults to current week)
 * @param {Date} weekEnd - Optional week end (defaults to current week)
 * @returns {boolean} - True if allocation overlaps with week
 */
export const isAllocationInCurrentWeek = (allocation, weekStart = null, weekEnd = null) => {
  if (!allocation.start_date || !allocation.end_date) return false;
  
  const { start: currentWeekStart, end: currentWeekEnd } = weekStart && weekEnd 
    ? { start: weekStart, end: weekEnd }
    : getCurrentWeekRange();
  
  const allocationStart = new Date(allocation.start_date);
  const allocationEnd = new Date(allocation.end_date);
  
  return allocationStart <= currentWeekEnd && allocationEnd >= currentWeekStart;
};

/**
 * Calculate average utilization for a project
 * @param {string|number} projectId - Project ID
 * @param {Array} employees - Array of employees
 * @param {Array} weeklyAllocations - Array of allocations
 * @returns {number} - Average utilization percentage
 */
export const calculateProjectAvgUtilization = (projectId, employees, weeklyAllocations) => {
  if (!employees || !weeklyAllocations || !Array.isArray(employees) || !Array.isArray(weeklyAllocations)) {
    return 0;
  }

  const { start: currentWeekStart, end: currentWeekEnd } = getCurrentWeekRange();

  // Get all employees allocated to this project in current week
  const projectAllocations = weeklyAllocations.filter(
    alloc => alloc.project_id === projectId && 
             isAllocationInCurrentWeek(alloc, currentWeekStart, currentWeekEnd)
  );

  if (projectAllocations.length === 0) return 0;

  // Calculate average utilization
  const totalUtilization = projectAllocations.reduce((sum, alloc) => {
    return sum + (parseFloat(alloc.allocation_percentage) || 0);
  }, 0);

  return Math.round(totalUtilization / projectAllocations.length);
};

/**
 * Calculate total utilization for an employee
 * @param {string|number} employeeId - Employee ID
 * @param {Array} allocations - Array of allocations
 * @param {Date} weekStart - Optional week start
 * @param {Date} weekEnd - Optional week end
 * @returns {number} - Total utilization percentage
 */
export const calculateEmployeeUtilization = (employeeId, allocations, weekStart = null, weekEnd = null) => {
  if (!allocations || !Array.isArray(allocations)) return 0;

  const { start: currentWeekStart, end: currentWeekEnd } = weekStart && weekEnd
    ? { start: weekStart, end: weekEnd }
    : getCurrentWeekRange();

  // Get all allocations for this employee in the specified week
  const employeeAllocations = allocations.filter(
    alloc => (alloc.employee_id === employeeId || alloc.employeeId === employeeId) &&
             isAllocationInCurrentWeek(alloc, currentWeekStart, currentWeekEnd)
  );

  // Sum up allocation percentages
  const totalUtilization = employeeAllocations.reduce((sum, alloc) => {
    return sum + (parseFloat(alloc.allocation_percentage) || 0);
  }, 0);

  return Math.round(totalUtilization);
};

/**
 * Calculate week range based on view type
 * @param {Date} currentDate - Current date
 * @param {string} viewType - 'month' or 'quarter'
 * @returns {Object} - { month1Start, month1End, month2Start, month2End }
 */
export const calculateWeekRange = (currentDate, viewType = 'month') => {
  const today = new Date(currentDate);
  
  if (viewType === 'quarter') {
    return {
      month1Start: new Date(today.getFullYear(), today.getMonth(), 1),
      month1End: new Date(today.getFullYear(), today.getMonth() + 1, 0),
      month2Start: new Date(today.getFullYear(), today.getMonth() + 1, 1),
      month2End: new Date(today.getFullYear(), today.getMonth() + 3, 0)
    };
  } else {
    return {
      month1Start: new Date(today.getFullYear(), today.getMonth(), 1),
      month1End: new Date(today.getFullYear(), today.getMonth() + 1, 0),
      month2Start: new Date(today.getFullYear(), today.getMonth() + 1, 1),
      month2End: new Date(today.getFullYear(), today.getMonth() + 2, 0)
    };
  }
};

/**
 * Check if two dates are the same day
 * @param {Date} date1 - First date
 * @param {Date} date2 - Second date
 * @returns {boolean} - True if same day
 */
export const isSameDay = (date1, date2) => {
  const d1 = normalizeDate(date1, true);
  const d2 = normalizeDate(date2, true);
  return d1.getTime() === d2.getTime();
};

/**
 * Format utilization percentage for display
 * @param {number} utilization - Utilization percentage
 * @returns {string} - Formatted string with color class
 */
export const formatUtilization = (utilization) => {
  const util = Math.round(utilization || 0);
  return {
    value: util,
    display: `${util}%`,
    colorClass: util > 100 ? 'text-red-600' : util > 75 ? 'text-green-600' : 'text-slate-600'
  };
};

/**
 * Group allocations by employee
 * @param {Array} allocations - Array of allocations
 * @returns {Object} - Allocations grouped by employee ID
 */
export const groupAllocationsByEmployee = (allocations) => {
  if (!Array.isArray(allocations)) return {};
  
  return allocations.reduce((groups, alloc) => {
    const empId = alloc.employee_id || alloc.employeeId;
    if (!groups[empId]) {
      groups[empId] = [];
    }
    groups[empId].push(alloc);
    return groups;
  }, {});
};

/**
 * Group allocations by project
 * @param {Array} allocations - Array of allocations
 * @returns {Object} - Allocations grouped by project ID
 */
export const groupAllocationsByProject = (allocations) => {
  if (!Array.isArray(allocations)) return {};
  
  return allocations.reduce((groups, alloc) => {
    const projId = alloc.project_id || alloc.projectId;
    if (!groups[projId]) {
      groups[projId] = [];
    }
    groups[projId].push(alloc);
    return groups;
  }, {});
};

export default {
  getWeekNumber,
  normalizeDate,
  getCurrentWeekRange,
  isAllocationInCurrentWeek,
  calculateProjectAvgUtilization,
  calculateEmployeeUtilization,
  calculateWeekRange,
  isSameDay,
  formatUtilization,
  groupAllocationsByEmployee,
  groupAllocationsByProject
};
