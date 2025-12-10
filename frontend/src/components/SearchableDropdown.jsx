import React, { useState, useEffect, useLayoutEffect, useRef } from 'react'

const SearchableDropdown = ({
  options,
  value,
  onChange,
  placeholder = "Search...",
  className = "",
  inputClassName = "",
  disabled = false
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [filteredOptions, setFilteredOptions] = useState(options || [])
  const dropdownRef = useRef(null)
  const inputRef = useRef(null)
  const dropdownMenuRef = useRef(null)
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, left: 0, width: 200 })
  const justOpenedRef = useRef(false)

  useEffect(() => {
    if (!Array.isArray(options)) {
      setFilteredOptions([])
      return
    }
    if (searchTerm.trim() === '') {
      setFilteredOptions(options)
    } else {
      const filtered = options.filter(option => {
        if (!option || typeof option !== 'object') return false
        const label = option.label || ''
        const valStr = option.value !== undefined ? String(option.value) : ''
        return label.toLowerCase().includes(searchTerm.toLowerCase()) ||
          valStr.toLowerCase().includes(searchTerm.toLowerCase())
      })
      setFilteredOptions(filtered)
    }
  }, [searchTerm, options])

  useEffect(() => {
    if (!isOpen) return
    
    const handleClickOutside = (event) => {
      // Don't close if we just opened (prevent immediate closing on first click)
      if (justOpenedRef.current) {
        return
      }
      // Don't close if clicking on the input field or its container
      if (inputRef.current && (inputRef.current === event.target || inputRef.current.contains(event.target))) {
        return
      }
      // Don't close if clicking on the dropdown menu
      if (dropdownMenuRef.current && dropdownMenuRef.current.contains(event.target)) {
        return
      }
      // Don't close if clicking on the dropdown container
      if (dropdownRef.current && dropdownRef.current.contains(event.target)) {
        return
      }
      // Close if clicking outside all of the above
      setIsOpen(false)
      setSearchTerm('')
    }
    // Use click event instead of mousedown to avoid conflicts with focus events
    document.addEventListener('click', handleClickOutside, true)
    
    return () => {
      document.removeEventListener('click', handleClickOutside, true)
    }
  }, [isOpen])

  // Update dropdown position on scroll/resize when open
  useEffect(() => {
    if (isOpen) {
      const updatePosition = () => {
        calculateAndSetPosition()
      }
      
      window.addEventListener('scroll', updatePosition, true)
      window.addEventListener('resize', updatePosition)
      return () => {
        window.removeEventListener('scroll', updatePosition, true)
        window.removeEventListener('resize', updatePosition)
      }
    }
  }, [isOpen])

  // Helper function to calculate and set dropdown position synchronously
  const calculateAndSetPosition = () => {
    if (inputRef.current) {
      const rect = inputRef.current.getBoundingClientRect()
      // Make dropdown wider to show full employee names (minimum 250px, or input width if larger)
      const minWidth = 250
      setDropdownPosition({
        top: rect.bottom + 4,
        left: rect.left,
        width: Math.max(minWidth, rect.width)
      })
    }
  }

  // Calculate position synchronously before browser paints when dropdown opens
  useLayoutEffect(() => {
    if (isOpen) {
      calculateAndSetPosition()
    } else {
      // Clear search term when dropdown closes to ensure selected value displays
      setSearchTerm('')
      // Reset the just opened flag
      justOpenedRef.current = false
    }
  }, [isOpen])

  const handleOptionSelect = (option) => {
    // Clear search term first to ensure selected value displays
    setSearchTerm('')
    // Then update the value
    onChange(option.value)
    // Close dropdown
    setIsOpen(false)
  }

  const handleClearSelection = () => {
    onChange('')
    setSearchTerm('')
    if (inputRef.current) {
      inputRef.current.focus()
    }
  }

  const handleInputFocus = () => {
    // Calculate position synchronously before opening
    calculateAndSetPosition()
    setIsOpen(true)
    // Set flag to prevent immediate closing
    justOpenedRef.current = true
    setTimeout(() => {
      justOpenedRef.current = false
    }, 100)
    if (inputRef.current) {
      inputRef.current.focus()
    }
  }

  const handleInputChange = (e) => {
    const newSearchTerm = e.target.value
    setSearchTerm(newSearchTerm)
    if (!isOpen) {
      // Calculate position synchronously before opening
      calculateAndSetPosition()
      setIsOpen(true)
      // Set flag to prevent immediate closing
      justOpenedRef.current = true
      setTimeout(() => {
        justOpenedRef.current = false
      }, 100)
    }
  }

  const handleKeyDown = (e) => {
    if ((e.key === 'Backspace' || e.key === 'Delete') && value && searchTerm === '') {
      onChange('')
      setSearchTerm('')
    }
  }

  const getDisplayValue = () => {
    // If user is typing, show the search term
    if (searchTerm !== '') {
      return searchTerm
    }
    // If we have a value and options, find and display the selected option's label
    if (value !== null && value !== undefined && value !== '' && Array.isArray(options) && options.length > 0) {
      // Use string comparison to handle type mismatches (e.g. number vs string IDs)
      const selectedOption = options.find(option => 
        option && 
        option.value !== null && 
        option.value !== undefined && 
        String(option.value) === String(value)
      )
      if (selectedOption) {
        return selectedOption.label || ''
      }
    }
    return ''
  }

  return (
    <div className={`relative h-full ${className}`} ref={dropdownRef}>
      <div className="relative h-full">
        <input
          ref={inputRef}
          type="text"
          value={getDisplayValue()}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={handleInputFocus}
          placeholder={placeholder}
          disabled={disabled}
          className={`w-full h-full ${inputClassName || 'px-2 py-1 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-transparent'} whitespace-nowrap overflow-hidden text-ellipsis transition-all duration-300 ${disabled ? 'bg-slate-100 cursor-not-allowed' : ''}`}
        />
        {!disabled && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-3">
            {value && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  handleClearSelection()
                }}
                className="mr-2 p-1 text-slate-400 hover:text-slate-600 transition-colors"
                title="Clear selection"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                if (!isOpen) {
                  // Calculate position synchronously before opening
                  calculateAndSetPosition()
                  // Set flag to prevent immediate closing
                  justOpenedRef.current = true
                  setTimeout(() => {
                    justOpenedRef.current = false
                  }, 100)
                }
                setIsOpen(!isOpen)
                if (!isOpen && inputRef.current) {
                  inputRef.current.focus()
                }
              }}
              className="p-1 text-slate-400 hover:text-slate-600 transition-colors"
              title={isOpen ? "Close dropdown" : "Open dropdown"}
              disabled={disabled}
            >
              <svg
                className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {isOpen && (
        <div 
          ref={dropdownMenuRef}
          className="fixed bg-white border border-slate-300 rounded-lg shadow-lg max-h-60 overflow-hidden" 
          style={{ 
            zIndex: 9999,
            top: `${dropdownPosition.top}px`,
            left: `${dropdownPosition.left}px`,
            width: `${dropdownPosition.width}px`
          }}
        >
          <div className="max-h-60 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100 hover:scrollbar-thumb-gray-400">
            {value && (
              <button
                onClick={() => handleClearSelection()}
                className="w-full text-left px-3 py-2 text-sm hover:bg-slate-100 transition-colors text-slate-500 border-b border-slate-200"
              >
                <span className="flex items-center gap-2">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  Clear selection
                </span>
              </button>
            )}
            {!Array.isArray(filteredOptions) || filteredOptions.length === 0 ? (
              <div className="px-3 py-2 text-sm text-slate-500">No options found</div>
            ) : (
              filteredOptions.map((option, index) => {
                if (!option || typeof option !== 'object') return null
                return (
                  <button
                    key={option.value !== undefined ? `${option.value}-${index}` : `opt-${index}`}
                    onClick={() => handleOptionSelect(option)}
                    className={`w-full text-left px-3 py-2 text-sm hover:bg-slate-100 transition-colors ${String(value) === String(option.value) ? 'bg-blue-50 text-blue-600' : 'text-slate-900'
                      }`}
                  >
                    {option.label || 'Unknown'}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default SearchableDropdown


