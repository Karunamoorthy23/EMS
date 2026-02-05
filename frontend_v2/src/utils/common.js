/**
 * Common utility functions shared across components
 * Centralizes repeated logic to avoid code duplication
 */

/**
 * Get initials from first and last name
 * @param {string} firstName - First name
 * @param {string} lastName - Last name
 * @returns {string} - Initials (e.g., "JD")
 */
export const getInitials = (firstName = '', lastName = '') => {
  const first = (firstName || '').charAt(0).toUpperCase()
  const last = (lastName || '').charAt(0).toUpperCase()
  return `${first}${last}` || '?'
}

/**
 * Format time ago from date string
 * @param {string} dateString - ISO date string
 * @returns {string} - Human readable time ago
 */
export const formatTimeAgo = (dateString) => {
  if (!dateString) return 'Unknown'
  
  const date = new Date(dateString)
  const now = new Date()
  const diffMs = now - date
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins} min${diffMins > 1 ? 's' : ''} ago`
  if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`
  if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`
  return date.toLocaleDateString()
}

/**
 * Safely decode URI component
 * @param {string} str - String to decode
 * @returns {string} - Decoded string or original if decode fails
 */
export const safeDecodeURI = (str) => {
  try {
    return decodeURIComponent(str)
  } catch {
    return str
  }
}

/**
 * Safely encode URI component
 * @param {string} str - String to encode
 * @returns {string} - Encoded string
 */
export const safeEncodeURI = (str) => {
  try {
    return encodeURIComponent(str)
  } catch {
    return str
  }
}

/**
 * Truncate text with ellipsis
 * @param {string} text - Text to truncate
 * @param {number} maxLength - Maximum length
 * @returns {string} - Truncated text
 */
export const truncateText = (text, maxLength = 50) => {
  if (!text || text.length <= maxLength) return text
  return `${text.substring(0, maxLength)}...`
}

/**
 * Capitalize first letter of string
 * @param {string} str - String to capitalize
 * @returns {string} - Capitalized string
 */
export const capitalize = (str) => {
  if (!str) return ''
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase()
}

/**
 * Format number with commas
 * @param {number} num - Number to format
 * @returns {string} - Formatted number
 */
export const formatNumber = (num) => {
  if (num === null || num === undefined) return '0'
  return num.toLocaleString()
}

/**
 * Check if value is empty (null, undefined, empty string, empty array)
 * @param {any} value - Value to check
 * @returns {boolean} - True if empty
 */
export const isEmpty = (value) => {
  if (value === null || value === undefined) return true
  if (typeof value === 'string') return value.trim() === ''
  if (Array.isArray(value)) return value.length === 0
  if (typeof value === 'object') return Object.keys(value).length === 0
  return false
}

/**
 * Deep clone an object
 * @param {Object} obj - Object to clone
 * @returns {Object} - Cloned object
 */
export const deepClone = (obj) => {
  if (obj === null || typeof obj !== 'object') return obj
  return JSON.parse(JSON.stringify(obj))
}

/**
 * Get nested object value safely
 * @param {Object} obj - Object to get value from
 * @param {string} path - Dot-separated path (e.g., 'user.profile.name')
 * @param {any} defaultValue - Default value if path not found
 * @returns {any} - Value at path or default
 */
export const getNestedValue = (obj, path, defaultValue = undefined) => {
  if (!obj || !path) return defaultValue
  
  const keys = path.split('.')
  let result = obj
  
  for (const key of keys) {
    if (result === null || result === undefined) return defaultValue
    result = result[key]
  }
  
  return result !== undefined ? result : defaultValue
}

/**
 * Sort array of objects by key
 * @param {Array} arr - Array to sort
 * @param {string} key - Key to sort by
 * @param {string} order - 'asc' or 'desc'
 * @returns {Array} - Sorted array
 */
export const sortByKey = (arr, key, order = 'asc') => {
  if (!Array.isArray(arr)) return []
  
  return [...arr].sort((a, b) => {
    const aVal = getNestedValue(a, key, '')
    const bVal = getNestedValue(b, key, '')
    
    if (typeof aVal === 'string' && typeof bVal === 'string') {
      return order === 'asc' 
        ? aVal.localeCompare(bVal)
        : bVal.localeCompare(aVal)
    }
    
    return order === 'asc' ? aVal - bVal : bVal - aVal
  })
}

/**
 * Filter array by search term across multiple fields
 * @param {Array} arr - Array to filter
 * @param {string} searchTerm - Search term
 * @param {Array} fields - Fields to search in
 * @returns {Array} - Filtered array
 */
export const filterBySearch = (arr, searchTerm, fields = []) => {
  if (!Array.isArray(arr) || !searchTerm) return arr
  
  const term = searchTerm.toLowerCase().trim()
  
  return arr.filter(item => {
    return fields.some(field => {
      const value = getNestedValue(item, field, '')
      return String(value).toLowerCase().includes(term)
    })
  })
}

/**
 * Group array by key
 * @param {Array} arr - Array to group
 * @param {string} key - Key to group by
 * @returns {Object} - Grouped object
 */
export const groupBy = (arr, key) => {
  if (!Array.isArray(arr)) return {}
  
  return arr.reduce((groups, item) => {
    const value = getNestedValue(item, key, 'Unknown')
    if (!groups[value]) {
      groups[value] = []
    }
    groups[value].push(item)
    return groups
  }, {})
}

/**
 * Create a unique ID
 * @returns {string} - Unique ID
 */
export const generateId = () => {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

export default {
  getInitials,
  formatTimeAgo,
  safeDecodeURI,
  safeEncodeURI,
  truncateText,
  capitalize,
  formatNumber,
  isEmpty,
  deepClone,
  getNestedValue,
  sortByKey,
  filterBySearch,
  groupBy,
  generateId
}
