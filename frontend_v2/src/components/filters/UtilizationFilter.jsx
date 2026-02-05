/**
 * Utilization Percentage Filter Component
 * Extracted from Projects.jsx for reusability
 */

import { useState, useEffect, useRef } from 'react';

const UtilizationPercentageFilter = ({
  selectedRanges,
  customRange,
  onRangesChange,
  onCustomRangeChange
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [tempMinValue, setTempMinValue] = useState(customRange?.min || 0);
  const [tempMaxValue, setTempMaxValue] = useState(customRange?.max || 100);
  const dropdownRef = useRef(null);

  const predefinedRanges = [
    { value: '0-25', label: '0–25%', min: 0, max: 25 },
    { value: '26-50', label: '26–50%', min: 26, max: 50 },
    { value: '51-75', label: '51–75%', min: 51, max: 75 },
    { value: '76-100', label: '76–100%', min: 76, max: 100 },
    { value: '100+', label: '100+%', min: 100, max: Infinity }
  ];

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleRangeToggle = (value) => {
    const newSelection = selectedRanges.includes(value)
      ? selectedRanges.filter(v => v !== value)
      : [...selectedRanges, value];
    onRangesChange([...new Set(newSelection)]);
  };

  const handleCustomApply = () => {
    const min = Number(tempMinValue);
    const max = Number(tempMaxValue);
    
    if (min >= 0 && max >= min && max <= 100) {
      onCustomRangeChange({ min, max });
      setShowCustomInput(false);
    }
  };

  const handleCustomClear = () => {
    setTempMinValue(0);
    setTempMaxValue(100);
    onCustomRangeChange(null);
    setShowCustomInput(false);
  };

  const getDisplayText = () => {
    const totalSelected = selectedRanges.length + (customRange ? 1 : 0);
    if (totalSelected === 0) return 'All Ranges';
    if (totalSelected === 1) {
      if (customRange) return `Custom: ${customRange.min}–${customRange.max}%`;
      const range = predefinedRanges.find(r => r.value === selectedRanges[0]);
      return range ? range.label : 'All Ranges';
    }
    return `${totalSelected} ranges selected`;
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <label className="block text-sm font-medium text-slate-700 mb-2">Utilization Percentage</label>
      
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-800 focus:border-green-800 bg-white text-left flex items-center justify-between"
      >
        <span className="text-black">{getDisplayText()}</span>
        <svg 
          className={`w-4 h-4 text-black transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} 
          fill="none" 
          stroke="currentColor" 
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
        </svg>
      </button>

      {(selectedRanges.length > 0 || customRange) && (
        <div className="flex flex-wrap gap-1 mt-2">
          {selectedRanges.map(value => {
            const range = predefinedRanges.find(r => r.value === value);
            if (!range) return null;
            return (
              <span
                key={value}
                className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-800 rounded text-xs font-medium"
              >
                {range.label}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRangeToggle(value);
                  }}
                  className="hover:text-green-900"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </span>
            );
          })}
          {customRange && (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded text-xs font-medium">
              Custom: {customRange.min}–{customRange.max}%
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleCustomClear();
                }}
                className="hover:text-green-900"
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </span>
          )}
        </div>
      )}

      {isOpen && (
        <div className="absolute z-[40] w-full mt-1 bg-white border border-slate-300 rounded-lg shadow-lg max-h-64 overflow-y-auto">
          <div className="p-2">
            {predefinedRanges.map((range) => (
              <label
                key={range.value}
                className="flex items-center px-3 py-2 hover:bg-slate-50 rounded cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selectedRanges.includes(range.value)}
                  onChange={() => handleRangeToggle(range.value)}
                  className="w-4 h-4 text-green-700 border-slate-300 rounded focus:ring-green-800"
                />
                <span className="ml-2 text-sm text-slate-700">{range.label}</span>
              </label>
            ))}

            <div className="border-t border-slate-200 mt-2 pt-2">
              <button
                onClick={() => setShowCustomInput(!showCustomInput)}
                className="w-full flex items-center justify-between px-3 py-2 hover:bg-slate-50 rounded text-left"
              >
                <span className="text-sm font-medium text-green-700">Custom Range</span>
                <svg 
                  className={`w-4 h-4 text-green-700 transition-transform ${showCustomInput ? 'rotate-180' : ''}`}
                  fill="none" 
                  stroke="currentColor" 
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
                </svg>
              </button>

              {showCustomInput && (
                <div className="px-3 pb-3 space-y-3">
                  <div className="flex justify-between items-center text-sm">
                    <span className="font-medium text-slate-700">{tempMinValue || 0}%</span>
                    <span className="text-slate-500">to</span>
                    <span className="font-medium text-slate-700">{tempMaxValue || 100}%</span>
                  </div>
                  
                  <div className="relative h-6 flex items-center">
                    <div className="absolute w-full h-1.5 bg-slate-200 rounded-full pointer-events-none"></div>
                    <div 
                      className="absolute h-1.5 bg-green-700 rounded-full pointer-events-none" 
                      style={{ 
                        left: `${tempMinValue || 0}%`, 
                        width: `${(tempMaxValue || 100) - (tempMinValue || 0)}%`
                      }}
                    ></div>
                    
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={tempMinValue || 0}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (val <= (tempMaxValue || 100)) {
                          setTempMinValue(val);
                        }
                      }}
                      className="slider-min absolute w-full h-1.5 appearance-none bg-transparent cursor-pointer"
                    />
                    
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={tempMaxValue || 100}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (val >= (tempMinValue || 0)) {
                          setTempMaxValue(val);
                        }
                      }}
                      className="slider-max absolute w-full h-1.5 appearance-none bg-transparent cursor-pointer"
                    />
                  </div>
                  
                  <div className="flex gap-2">
                    <button
                      onClick={handleCustomApply}
                      className="flex-1 px-3 py-1.5 text-sm bg-green-700 text-white rounded hover:bg-green-800"
                    >
                      Apply
                    </button>
                    <button
                      onClick={() => {
                        setShowCustomInput(false);
                        setTempMinValue(customRange?.min || 0);
                        setTempMaxValue(customRange?.max || 100);
                      }}
                      className="flex-1 px-3 py-1.5 text-sm bg-slate-200 text-slate-700 rounded hover:bg-slate-300"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UtilizationPercentageFilter;
