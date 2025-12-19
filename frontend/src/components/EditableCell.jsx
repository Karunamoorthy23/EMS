import React, { useEffect, useState, useRef } from 'react'

const EditableCell = ({ value, type, onChange, min, max, isEditMode, suffix, options, disabled = false }) => {
  const [editing, setEditing] = useState(false);
  const [tempValue, setTempValue] = useState(value);
  const prevValueRef = useRef(value); // Track previous value to detect external changes

  // Update tempValue when the external 'value' prop changes from outside (not from our edit)
  useEffect(() => {
    if (!editing) {
      // Only update if value changed from outside (different from what we have)
      // This handles external updates while preserving our edits until parent confirms
      if (value !== prevValueRef.current && value !== tempValue) {
        // Value changed from outside - update tempValue
        setTempValue(value);
      }
      prevValueRef.current = value;
    }
  }, [value, editing, tempValue]);

  const handleSave = () => {
    const valueToSave = tempValue;
    onChange(valueToSave); // Call parent's onChange with the edited value
    setEditing(false);    // Then exit editing mode
    // Keep tempValue as is - it will be the displayed value
    // When parent updates value prop, useEffect will sync it if it's different
  };

  const handleCancel = () => {
    setTempValue(value); // Revert to original value from props
    prevValueRef.current = value; // Update ref to match
    setEditing(false);
  };

  // ✏️ Active editing mode
  if (editing) {
    if (type === "select") {
      return (
        <select
          value={tempValue}
          onChange={(e) => {
            const newValue = e.target.value;
            setTempValue(newValue);
            onChange(newValue); // Save immediately on change
            setEditing(false); // Exit editing mode after selection
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSave();
            if (e.key === "Escape") handleCancel();
          }}
          className="w-full px-1 py-1 text-xs border rounded focus:outline-none focus:ring-1 focus:ring-green-500"
          autoFocus
        >
          {Array.isArray(options) && options.length > 0 ? (
            options.map(opt => (
              <option key={String(opt.value)} value={opt.value}>{opt.label}</option>
            ))
          ) : (
            <>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </>
          )}
        </select>
      );
    } else if (type === "date") {
      return (
        <input
          type="date"
          value={tempValue || ""}
          onChange={(e) => { const v = e.target.value; setTempValue(v); onChange(v); setEditing(false); }}
          onBlur={handleSave}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSave();
            if (e.key === "Escape") handleCancel();
          }}
          className="w-full px-1 py-1 text-xs border rounded focus:outline-none focus:ring-1 focus:ring-green-500"
          autoFocus
        />
      );
    } else if (type === "number") {
      return (
        <input
          type="number"
          value={tempValue}
          onChange={(e) => setTempValue(e.target.value)}
          onBlur={() => {
            const val = Math.max(min ?? 0, Math.min(max ?? 100, Number(tempValue) || 0));
            onChange(val);
            setEditing(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              const val = Math.max(min ?? 0, Math.min(max ?? 100, Number(tempValue) || 0));
              onChange(val);
              setEditing(false);
            }
            if (e.key === "Escape") handleCancel();
          }}
          className="w-full px-1 py-1 text-xs border rounded focus:outline-none focus:ring-1 focus:ring-green-500"
          min={min}
          max={max}
          autoFocus
        />
      );
    } else {
      // default text input (title editing, etc.)
      return (
        <input
          type="text"
          value={tempValue}
          onChange={(e) => setTempValue(e.target.value)}
          onBlur={handleSave}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSave();
            if (e.key === "Escape") handleCancel();
          }}
          className="w-full px-1 py-1 text-xs border rounded focus:outline-none focus:ring-1 focus:ring-green-500"
          autoFocus
        />
      );
    }
  }

  // 🧱 Default display mode (click to enter edit mode)
  // Use tempValue for display to show the most recent edited value, even if parent hasn't updated yet
  const displayValue = tempValue !== undefined && tempValue !== null ? tempValue : value;
  
  return (
    <div
      onClick={(e) => {
        // Stop event propagation to prevent parent click handlers from interfering
        e.stopPropagation()
        if (isEditMode && !disabled) {
          setEditing(true)
        }
      }}
      className={`w-full h-full px-1 py-1 rounded text-xs whitespace-nowrap overflow-hidden text-ellipsis flex items-center justify-start ${disabled ? "cursor-not-allowed opacity-60 bg-gray-50" : isEditMode ? "cursor-pointer hover:bg-gray-100" : "cursor-pointer opacity-75"
        }`}
      title={disabled ? "This field is auto-calculated and cannot be edited" : ""}
    >
      {type === "number" ? `${displayValue}${suffix ?? '%'}` : (
        type === "select" && Array.isArray(options) && options.length > 0
          ? (options.find(opt => String(opt.value) === String(displayValue))?.label ?? '')
          : displayValue
      )}
    </div>
  );
};

export default EditableCell
