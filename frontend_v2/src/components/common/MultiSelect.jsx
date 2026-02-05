import { useState, useEffect, useRef } from 'react'
import { cn } from '@utils/helpers'

export const MultiSelect = ({
  label,
  options = [],
  selectedValues = [],
  onSelectionChange,
  placeholder = 'Select options...',
  searchPlaceholder = 'Filter options...',
  required = false,
  className = '',
  error,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const dropdownRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false)
        setSearchTerm('')
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const filteredOptions = options.filter(option =>
    option.label.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const handleOptionToggle = (value) => {
    const newSelection = selectedValues.includes(value)
      ? selectedValues.filter(v => v !== value)
      : [...selectedValues, value]
    
    onSelectionChange([...new Set(newSelection)])
  }

  const handleSelectAll = () => {
    const filteredValues = filteredOptions.map(opt => opt.value)
    const allFilteredSelected = filteredValues.every(value => selectedValues.includes(value))
    
    if (allFilteredSelected) {
      onSelectionChange(selectedValues.filter(v => !filteredValues.includes(v)))
    } else {
      onSelectionChange([...new Set([...selectedValues, ...filteredValues])])
    }
  }

  const getDisplayText = () => {
    if (selectedValues.length === 0) return placeholder
    if (selectedValues.length === 1) {
      const option = options.find(opt => opt.value === selectedValues[0])
      return option ? option.label : placeholder
    }
    return `${selectedValues.length} selected`
  }

  const allFilteredSelected = filteredOptions.length > 0 && 
    filteredOptions.every(opt => selectedValues.includes(opt.value))

  return (
    <div className={cn('relative', className)} ref={dropdownRef}>
      {label && (
        <label className="block text-sm font-medium text-slate-700 mb-2">
          {label}
          {required && <span className="text-red-500 ml-1">*</span>}
        </label>
      )}
      
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-800 focus:border-primary-800 bg-white text-left flex items-center justify-between transition-colors',
          error ? 'border-red-500' : 'border-slate-300'
        )}
      >
        <span className="text-slate-900">{getDisplayText()}</span>
        <svg
          className={cn('w-5 h-5 text-slate-400 transition-transform', isOpen && 'rotate-180')}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-80 overflow-hidden">
          <div className="p-2 border-b border-slate-200">
            <input
              type="text"
              placeholder={searchPlaceholder}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-800"
              onClick={(e) => e.stopPropagation()}
            />
          </div>

          {filteredOptions.length > 0 && (
            <div className="p-2 border-b border-slate-200">
              <button
                type="button"
                onClick={handleSelectAll}
                className="w-full px-3 py-2 text-left text-sm text-primary-800 hover:bg-primary-50 rounded-lg transition-colors"
              >
                {allFilteredSelected ? 'Deselect All' : 'Select All'}
              </button>
            </div>
          )}

          <div className="max-h-60 overflow-y-auto">
            {filteredOptions.length === 0 ? (
              <div className="px-4 py-3 text-sm text-slate-500">No options found</div>
            ) : (
              filteredOptions.map((option) => (
                <label
                  key={option.value}
                  className="flex items-center px-4 py-2 hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={selectedValues.includes(option.value)}
                    onChange={() => handleOptionToggle(option.value)}
                    className="w-4 h-4 text-primary-800 border-slate-300 rounded focus:ring-primary-800"
                  />
                  <span className="ml-3 text-sm text-slate-900">{option.label}</span>
                </label>
              ))
            )}
          </div>
        </div>
      )}

      {error && (
        <span className="text-sm text-red-500 mt-1">{error}</span>
      )}
    </div>
  )
}
