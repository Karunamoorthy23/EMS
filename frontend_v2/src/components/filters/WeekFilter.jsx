/**
 * Week Filter Component
 * Extracted from Projects.jsx for reusability
 * Provides week-based filtering with date range selection
 */

import { useEffect } from 'react';
import { MultiSelect } from '../common/MultiSelect'

const WeekFilter = ({ selectedWeeks, onWeekChange, currentDate, viewType = 'month' }) => {
  // Helper function to get week number of the year (ISO week calculation)
  const getWeekNumber = (date) => {
    const d = new Date(date);
    const dayOfWeek = d.getDay() || 7;
    d.setDate(d.getDate() + 4 - dayOfWeek);
    const yearStart = new Date(d.getFullYear(), 0, 1);
    const weekNumber = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    return weekNumber;
  };

  // Generate week options based on view type and current date
  const generateWeekOptions = () => {
    const options = [];
    
    const today = new Date(currentDate);
    let month1Start, month1End, month2Start, month2End;
    
    if (viewType === 'quarter') {
      // For quarter view, show 3 months
      month1Start = new Date(today.getFullYear(), today.getMonth(), 1);
      month1End = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      month2Start = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      month2End = new Date(today.getFullYear(), today.getMonth() + 3, 0);
    } else {
      // For month view, show 2 months
      month1Start = new Date(today.getFullYear(), today.getMonth(), 1);
      month1End = new Date(today.getFullYear(), today.getMonth() + 1, 0);
      month2Start = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      month2End = new Date(today.getFullYear(), today.getMonth() + 2, 0);
    }
    
    // Generate all weeks for the period
    const allWeeks = [];
    const firstWeekStart = new Date(month1Start);
    firstWeekStart.setDate(1);
    // Adjust to start of week (Sunday)
    firstWeekStart.setDate(firstWeekStart.getDate() - firstWeekStart.getDay());
    
    let weekStart = new Date(firstWeekStart);
    
    while (weekStart <= month2End) {
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);
      
      // Only include weeks that overlap with either month
      if (weekStart <= month2End && weekEnd >= month1Start) {
        const weekNumber = getWeekNumber(weekStart);
        
        allWeeks.push({
          start: new Date(weekStart),
          end: new Date(weekEnd),
          label: `Week ${weekNumber} (${weekStart.getDate()}-${weekEnd.getDate()})`,
          value: { start: new Date(weekStart), end: new Date(weekEnd), label: `Week ${weekNumber}` }
        });
      }

      // Reassign so loop variable is visibly updated (satisfies SonarQube loop condition rule)
      weekStart = new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000);
    }
    
    // Add week options to the list
    allWeeks.forEach(week => {
      options.push({
        value: week.value,
        label: week.label
      });
    });
    
    return options;
  };

  const weekOptions = generateWeekOptions();
  
  // Check if any selected weeks are no longer in the current week options
  // If so, remove them automatically
  useEffect(() => {
    if (selectedWeeks && selectedWeeks.length > 0) {
      const validWeeks = selectedWeeks.filter(selectedWeek => {
        return weekOptions.some(option => {
          if (!option.value || !option.value.start || !option.value.end || !selectedWeek.start || !selectedWeek.end) {
            return false;
          }
          
          const weekStart = selectedWeek.start instanceof Date ? selectedWeek.start : new Date(selectedWeek.start);
          const weekEnd = selectedWeek.end instanceof Date ? selectedWeek.end : new Date(selectedWeek.end);
          
          // Normalize dates to start of day for comparison
          const optionStart = new Date(option.value.start);
          optionStart.setHours(0, 0, 0, 0);
          const optionEnd = new Date(option.value.end);
          optionEnd.setHours(23, 59, 59, 999);
          
          const weekStartNormalized = new Date(weekStart);
          weekStartNormalized.setHours(0, 0, 0, 0);
          const weekEndNormalized = new Date(weekEnd);
          weekEndNormalized.setHours(23, 59, 59, 999);
          
          return optionStart.getTime() === weekStartNormalized.getTime() && 
                 optionEnd.getTime() === weekEndNormalized.getTime();
        });
      });
      
      if (validWeeks.length !== selectedWeeks.length) {
        onWeekChange(validWeeks);
      }
    }
  }, [currentDate, viewType]);
  
  // Convert selected weeks to values for MultiSelect
  const selectedValues = selectedWeeks ? selectedWeeks.map(week => {
    const matchingOption = weekOptions.find(option => {
      if (!option.value || !option.value.start || !option.value.end || !week.start || !week.end) {
        return false;
      }
      
      const weekStart = week.start instanceof Date ? week.start : new Date(week.start);
      const weekEnd = week.end instanceof Date ? week.end : new Date(week.end);
      
      // Normalize dates
      const optionStart = new Date(option.value.start);
      optionStart.setHours(0, 0, 0, 0);
      const optionEnd = new Date(option.value.end);
      optionEnd.setHours(23, 59, 59, 999);
      
      const weekStartNormalized = new Date(weekStart);
      weekStartNormalized.setHours(0, 0, 0, 0);
      const weekEndNormalized = new Date(weekEnd);
      weekEndNormalized.setHours(23, 59, 59, 999);
      
      return optionStart.getTime() === weekStartNormalized.getTime() && 
             optionEnd.getTime() === weekEndNormalized.getTime();
    });
    return matchingOption ? matchingOption.value : week;
  }) : [];

  // Handle selection change - convert values back to week objects
  const handleWeekSelectionChange = (selectedValues) => {
    const selectedWeeks = selectedValues.map(value => {
      if (value && value.start && value.end) {
        return value;
      }
      const matchingOption = weekOptions.find(option => option.value === value);
      return matchingOption ? matchingOption.value : value;
    });
    onWeekChange(selectedWeeks);
  };

  return (
    <MultiSelect
      label="Week Filter"
      options={weekOptions}
      selectedValues={selectedValues}
      onSelectionChange={handleWeekSelectionChange}
      placeholder="All weeks"
      searchPlaceholder="Filter weeks..."
    />
  );
};

export default WeekFilter;
