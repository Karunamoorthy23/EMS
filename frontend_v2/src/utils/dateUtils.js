/**
 * Date utility functions for parsing and formatting dates
 * Optimized with regex caching and early returns
 * Supports multiple input formats and converts to YYYY-MM-DD for storage
 * Displays dates in dd-mm-yyyy format
 */

// Cached regex patterns for performance
const REGEX_PATTERNS = {
  ISO: /^(\d{4})-(\d{2})-(\d{2})$/,
  DASH: /^(\d{1,2})-(\d{1,2})-(\d{4})$/,
  SLASH: /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
  DATE_MONTH: /^(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|january|february|march|april|may|june|july|august|september|october|november|december)$/i,
  DISPLAY: /^(\d{2})-(\d{2})-(\d{4})$/
};

const MONTH_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_NAMES_FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_NAMES_DISPLAY = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Validate date components
 * @param {number} year - Year
 * @param {number} month - Month (1-12)
 * @param {number} day - Day
 * @returns {boolean} - True if valid date
 */
const isValidDate = (year, month, day) => {
  if (year < 1900 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  
  const date = new Date(year, month - 1, day);
  return date.getDate() === day && date.getMonth() === month - 1 && date.getFullYear() === year;
};

/**
 * Format date components to YYYY-MM-DD
 * @param {number} year - Year
 * @param {number} month - Month (1-12)
 * @param {number} day - Day
 * @returns {string} - Date in YYYY-MM-DD format
 */
const formatToStorage = (year, month, day) => {
  const monthStr = String(month).padStart(2, '0');
  const dayStr = String(day).padStart(2, '0');
  return `${year}-${monthStr}-${dayStr}`;
};

/**
 * Parse a date string in various formats and convert to YYYY-MM-DD
 * @param {string} dateString - Date string in any supported format
 * @returns {string|null} - Date in YYYY-MM-DD format or null if invalid
 */
export const parseDateToStorage = (dateString) => {
  if (!dateString || typeof dateString !== 'string') return null;

  const trimmed = dateString.trim();
  if (!trimmed) return null;

  // Check if already in YYYY-MM-DD format
  const isoMatch = trimmed.match(REGEX_PATTERNS.ISO);
  if (isoMatch) {
    const year = parseInt(isoMatch[1]);
    const month = parseInt(isoMatch[2]);
    const day = parseInt(isoMatch[3]);
    return isValidDate(year, month, day) ? trimmed : null;
  }

  // Try date month format (e.g., "09 Jul", "09 July")
  const dateMonthMatch = trimmed.match(REGEX_PATTERNS.DATE_MONTH);
  if (dateMonthMatch) {
    const day = parseInt(dateMonthMatch[1]);
    const monthName = dateMonthMatch[2].toLowerCase();
    const monthIndex = MONTH_NAMES.indexOf(monthName);
    const monthIndexFull = MONTH_NAMES_FULL.indexOf(monthName);
    const month = monthIndex >= 0 ? monthIndex : monthIndexFull;
    
    if (month >= 0 && day >= 1 && day <= 31) {
      const currentYear = new Date().getFullYear();
      if (isValidDate(currentYear, month + 1, day)) {
        return formatToStorage(currentYear, month + 1, day);
      }
    }
  }

  // Try dd-mm-yyyy or mm-dd-yyyy format
  const dashMatch = trimmed.match(REGEX_PATTERNS.DASH);
  if (dashMatch) {
    const part1 = parseInt(dashMatch[1]);
    const part2 = parseInt(dashMatch[2]);
    const year = parseInt(dashMatch[3]);
    
    // Try dd-mm-yyyy first (if part1 > 12, it must be day)
    if (part1 > 12 && isValidDate(year, part2, part1)) {
      return formatToStorage(year, part2, part1);
    }
    
    // Try mm-dd-yyyy
    if (part1 <= 12 && isValidDate(year, part1, part2)) {
      return formatToStorage(year, part1, part2);
    }
  }

  // Try dd/mm/yyyy or mm/dd/yyyy format
  const slashMatch = trimmed.match(REGEX_PATTERNS.SLASH);
  if (slashMatch) {
    const part1 = parseInt(slashMatch[1]);
    const part2 = parseInt(slashMatch[2]);
    const year = parseInt(slashMatch[3]);
    
    // Try dd/mm/yyyy first
    if (part1 > 12 && isValidDate(year, part2, part1)) {
      return formatToStorage(year, part2, part1);
    }
    
    // Try mm/dd/yyyy
    if (part1 <= 12 && isValidDate(year, part1, part2)) {
      return formatToStorage(year, part1, part2);
    }
  }

  // Try JavaScript Date parsing as last resort
  const parsedDate = new Date(trimmed);
  if (!isNaN(parsedDate.getTime())) {
    const year = parsedDate.getFullYear();
    const month = parsedDate.getMonth() + 1;
    const day = parsedDate.getDate();
    if (isValidDate(year, month, day)) {
      return formatToStorage(year, month, day);
    }
  }

  return null;
};

/**
 * Format a date from YYYY-MM-DD storage format to dd-mm-yyyy display format
 * @param {string} dateString - Date in YYYY-MM-DD format
 * @returns {string} - Date in dd-mm-yyyy format or empty string if invalid
 */
export const formatDateForDisplay = (dateString) => {
  if (!dateString || typeof dateString !== 'string') return '';

  const trimmed = dateString.trim();
  if (!trimmed) return '';

  // If already in YYYY-MM-DD format
  const isoMatch = trimmed.match(REGEX_PATTERNS.ISO);
  if (isoMatch) {
    return `${isoMatch[3]}-${isoMatch[2]}-${isoMatch[1]}`;
  }

  // If already in dd-mm-yyyy format
  if (REGEX_PATTERNS.DISPLAY.test(trimmed)) {
    return trimmed;
  }

  // Try to parse and format
  const parsedDate = parseDateToStorage(trimmed);
  if (parsedDate) {
    const parts = parsedDate.split('-');
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }

  return trimmed;
};

/**
 * Format a date from YYYY-MM-DD storage format to date month format (e.g., "09 Jul")
 * @param {string} dateString - Date in YYYY-MM-DD format
 * @returns {string} - Date in "dd MMM" format or empty string if invalid
 */
export const formatDateToMonthFormat = (dateString) => {
  if (!dateString || typeof dateString !== 'string') return '';

  const trimmed = dateString.trim();
  if (!trimmed) return '';

  const storageDate = parseDateToStorage(trimmed);
  if (!storageDate) return trimmed;

  const parts = storageDate.split('-');
  if (parts.length === 3) {
    const month = parseInt(parts[1]) - 1;
    const day = parseInt(parts[2]);
    const dayStr = String(day).padStart(2, '0');
    return `${dayStr} ${MONTH_NAMES_DISPLAY[month]}`;
  }

  return trimmed;
};
