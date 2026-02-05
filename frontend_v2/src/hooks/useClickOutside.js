/**
 * Custom hook for handling click outside events
 * Reusable across components that need dropdown/modal close on outside click
 */

import { useEffect, useRef } from 'react'

/**
 * Hook to detect clicks outside of a referenced element
 * @param {Function} callback - Function to call when click outside is detected
 * @param {boolean} enabled - Whether the hook is active (default: true)
 * @returns {React.RefObject} - Ref to attach to the element
 */
export const useClickOutside = (callback, enabled = true) => {
  const ref = useRef(null)

  useEffect(() => {
    if (!enabled) return

    const handleClickOutside = (event) => {
      if (ref.current && !ref.current.contains(event.target)) {
        callback()
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [callback, enabled])

  return ref
}

export default useClickOutside
