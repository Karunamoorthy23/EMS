/**
 * Excel export utilities
 * Centralized logic for exporting data to Excel format
 */

import * as XLSX from 'xlsx';

/**
 * Export data to Excel file
 * @param {Array} data - Array of objects to export
 * @param {string} filename - Output filename (without extension)
 * @param {string} sheetName - Sheet name
 */
export const exportToExcel = (data, filename = 'export', sheetName = 'Sheet1') => {
  if (!data || data.length === 0) {
    console.warn('No data to export');
    return;
  }

  try {
    // Create worksheet from data
    const worksheet = XLSX.utils.json_to_sheet(data);
    
    // Create workbook
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
    
    // Generate Excel file and trigger download
    XLSX.writeFile(workbook, `${filename}.xlsx`);
  } catch (error) {
    console.error('Error exporting to Excel:', error);
    throw new Error('Failed to export data to Excel');
  }
};

/**
 * Export multiple sheets to Excel
 * @param {Array} sheets - Array of {data, sheetName} objects
 * @param {string} filename - Output filename
 */
export const exportMultipleSheetsToExcel = (sheets, filename = 'export') => {
  if (!sheets || sheets.length === 0) {
    console.warn('No sheets to export');
    return;
  }

  try {
    const workbook = XLSX.utils.book_new();
    
    sheets.forEach(({ data, sheetName = 'Sheet' }) => {
      if (data && data.length > 0) {
        const worksheet = XLSX.utils.json_to_sheet(data);
        XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
      }
    });
    
    XLSX.writeFile(workbook, `${filename}.xlsx`);
  } catch (error) {
    console.error('Error exporting multiple sheets:', error);
    throw new Error('Failed to export data to Excel');
  }
};

/**
 * Read Excel file and parse to JSON
 * @param {File} file - Excel file to read
 * @returns {Promise<Array>} - Parsed data
 */
export const readExcelFile = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        
        // Get first sheet
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        
        // Convert to JSON
        const jsonData = XLSX.utils.sheet_to_json(worksheet);
        resolve(jsonData);
      } catch (error) {
        reject(new Error('Failed to parse Excel file'));
      }
    };
    
    reader.onerror = () => {
      reject(new Error('Failed to read file'));
    };
    
    reader.readAsArrayBuffer(file);
  });
};

/**
 * Read all sheets from Excel file
 * @param {File} file - Excel file to read
 * @returns {Promise<Object>} - Object with sheet names as keys
 */
export const readAllExcelSheets = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        
        const allSheets = {};
        workbook.SheetNames.forEach(sheetName => {
          const worksheet = workbook.Sheets[sheetName];
          allSheets[sheetName] = XLSX.utils.sheet_to_json(worksheet);
        });
        
        resolve(allSheets);
      } catch (error) {
        reject(new Error('Failed to parse Excel file'));
      }
    };
    
    reader.onerror = () => {
      reject(new Error('Failed to read file'));
    };
    
    reader.readAsArrayBuffer(file);
  });
};

/**
 * Format data for Excel export (flatten nested objects)
 * @param {Array} data - Data to format
 * @param {Object} columnMapping - Optional column name mapping
 * @returns {Array} - Formatted data
 */
export const formatDataForExport = (data, columnMapping = {}) => {
  if (!data || data.length === 0) return [];
  
  return data.map(item => {
    const formatted = {};
    
    Object.entries(item).forEach(([key, value]) => {
      const columnName = columnMapping[key] || key;
      
      // Handle nested objects
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        formatted[columnName] = JSON.stringify(value);
      } else if (Array.isArray(value)) {
        formatted[columnName] = value.join(', ');
      } else {
        formatted[columnName] = value;
      }
    });
    
    return formatted;
  });
};

export default {
  exportToExcel,
  exportMultipleSheetsToExcel,
  readExcelFile,
  readAllExcelSheets,
  formatDataForExport
};
