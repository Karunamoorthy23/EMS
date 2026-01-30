/**
 * Elastic APM RUM (Real User Monitoring) integration for React frontend.
 * @see https://www.elastic.co/docs/reference/apm/agents/rum-js/react-integration
 * @see https://www.elastic.co/docs/reference/apm/agents/rum-js/agent-api
 *
 * Sends user email, session in/out time, and action parameters to Elastic APM.
 */

import { init as initApmAgent } from '@elastic/apm-rum'

let apm = null

const isApmEnabled = () => {
  const serverUrl = import.meta.env.VITE_ELASTIC_APM_SERVER_URL
  return Boolean(serverUrl && typeof serverUrl === 'string' && serverUrl.trim())
}

/**
 * Initialize the Elastic APM RUM agent. Call once before rendering the app (e.g. in main.jsx).
 * Only initializes when VITE_ELASTIC_APM_SERVER_URL is set.
 * @returns {Object|null} The APM agent instance or null if disabled
 */
export function initApm() {
  if (apm !== null) return apm
  if (!isApmEnabled()) return null

  const serverUrl = import.meta.env.VITE_ELASTIC_APM_SERVER_URL?.trim()
  const serviceName =
    import.meta.env.VITE_ELASTIC_APM_SERVICE_NAME?.trim() || 'employee-management-frontend'
  const serviceVersion = import.meta.env.VITE_ELASTIC_APM_SERVICE_VERSION?.trim() || undefined
  const env = import.meta.env.MODE || 'development'

  apm = initApmAgent({
    serviceName,
    serverUrl,
    ...(serviceVersion && { serviceVersion }),
    environment: env,
    active: true,
  })

  return apm
}

/**
 * Get the APM agent instance. Returns null if APM was not initialized.
 * @returns {Object|null}
 */
export function getApm() {
  return apm
}

/**
 * Set user context (user id, username, email). Call after login.
 * @param {Object} user - User object from auth
 * @param {string} [user.id] - User ID
 * @param {string} [user.email] - User email (sent to Elastic as context.user.email)
 * @param {string} [user.name] - User display name (used as username)
 */
export function setUserContext(user) {
  if (!apm || !user) return
  apm.setUserContext({
    id: user.id || undefined,
    username: user.name || user.email || undefined,
    email: user.email || undefined,
  })
}

/**
 * Clear user context. Call on logout.
 */
export function clearUserContext() {
  if (!apm) return
  apm.setUserContext({})
}

/**
 * Set session in/out time and other session-related custom context.
 * Stored under context.custom in Elasticsearch.
 * @param {Object} session - Session context
 * @param {number|string} [session.loginTime] - Session start (in time), e.g. Date.now() or ISO string
 * @param {number|string} [session.logoutTime] - Session end (out time)
 * @param {string} [session.loginMethod] - e.g. 'google_sso', 'email_password', 'demo'
 */
export function setSessionContext(session) {
  if (!apm || !session) return
  const payload = {}
  if (session.loginTime != null) {
    payload.sessionLoginTime =
      typeof session.loginTime === 'number'
        ? new Date(session.loginTime).toISOString()
        : String(session.loginTime)
  }
  if (session.logoutTime != null) {
    payload.sessionLogoutTime =
      typeof session.logoutTime === 'number'
        ? new Date(session.logoutTime).toISOString()
        : String(session.logoutTime)
  }
  if (session.loginMethod != null) payload.loginMethod = String(session.loginMethod)
  if (Object.keys(payload).length === 0) return
  apm.setCustomContext(payload)
}

/**
 * Add action parameters as labels (indexed and searchable in Elasticsearch).
 * Label values must be string, boolean, or number.
 * @param {Object} labels - Key-value pairs, e.g. { action: 'view_employee', page: 'directory' }
 */
export function addActionLabels(labels) {
  if (!apm || !labels || typeof labels !== 'object') return
  const safe = {}
  for (const [key, value] of Object.entries(labels)) {
    if (value === undefined || value === null) continue
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      safe[key] = value
    } else {
      safe[key] = String(value)
    }
  }
  if (Object.keys(safe).length > 0) apm.addLabels(safe)
}

/**
 * Add custom context for debugging (any JSON-serializable data).
 * Stored under context.custom; not indexed like labels.
 * @param {Object} context - Custom context object
 */
export function setCustomContext(context) {
  if (!apm || !context || typeof context !== 'object') return
  apm.setCustomContext(context)
}

/**
 * Capture a manual error and send to APM.
 * @param {Error} error - Error instance
 * @param {Object} [options] - Optional labels for the error
 */
export function captureError(error, options = {}) {
  if (!apm) return
  apm.captureError(error, options)
}

export default {
  initApm,
  getApm,
  setUserContext,
  clearUserContext,
  setSessionContext,
  addActionLabels,
  setCustomContext,
  captureError,
  isApmEnabled,
}
