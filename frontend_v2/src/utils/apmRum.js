/**
 * Elastic APM RUM (Real User Monitoring) integration for React frontend
 * Optimized with lazy initialization and proper cleanup
 * @see https://www.elastic.co/docs/reference/apm/agents/rum-js/react-integration
 */

let apm = null;
let isInitialized = false;

/**
 * Check if APM is enabled via environment variables
 * @returns {boolean} - True if APM should be enabled
 */
const isApmEnabled = () => {
  const serverUrl = import.meta.env.VITE_ELASTIC_APM_SERVER_URL;
  return Boolean(serverUrl && typeof serverUrl === 'string' && serverUrl.trim());
};

/**
 * Initialize the Elastic APM RUM agent
 * Only initializes once and only when VITE_ELASTIC_APM_SERVER_URL is set
 * @returns {Object|null} The APM agent instance or null if disabled
 */
export const initApm = () => {
  if (isInitialized) return apm;
  if (!isApmEnabled()) return null;

  try {
    // Dynamic import to avoid loading APM when not needed
    import('@elastic/apm-rum').then(({ init }) => {
      const serverUrl = import.meta.env.VITE_ELASTIC_APM_SERVER_URL?.trim();
      const serviceName = import.meta.env.VITE_ELASTIC_APM_SERVICE_NAME?.trim() || 'employee-management-frontend';
      const serviceVersion = import.meta.env.VITE_ELASTIC_APM_SERVICE_VERSION?.trim();
      const env = import.meta.env.MODE || 'development';

      apm = init({
        serviceName,
        serverUrl,
        ...(serviceVersion && { serviceVersion }),
        environment: env,
        active: true,
      });

      isInitialized = true;
    }).catch(error => {
      console.error('Failed to initialize APM:', error);
    });
  } catch (error) {
    console.error('Error loading APM module:', error);
  }

  return apm;
};

/**
 * Get the APM agent instance
 * @returns {Object|null} APM instance or null
 */
export const getApm = () => apm;

/**
 * Set user context (user id, username, email)
 * @param {Object} user - User object from auth
 */
export const setUserContext = (user) => {
  if (!apm || !user) return;
  apm.setUserContext({
    id: user.id || undefined,
    username: user.name || user.email || undefined,
    email: user.email || undefined,
  });
};

/**
 * Clear user context on logout
 */
export const clearUserContext = () => {
  if (!apm) return;
  apm.setUserContext({});
};

/**
 * Set session context (login/logout times, method)
 * @param {Object} session - Session context
 */
export const setSessionContext = (session) => {
  if (!apm || !session) return;
  
  const payload = {};
  if (session.loginTime != null) {
    payload.sessionLoginTime = typeof session.loginTime === 'number'
      ? new Date(session.loginTime).toISOString()
      : String(session.loginTime);
  }
  if (session.logoutTime != null) {
    payload.sessionLogoutTime = typeof session.logoutTime === 'number'
      ? new Date(session.logoutTime).toISOString()
      : String(session.logoutTime);
  }
  if (session.loginMethod != null) {
    payload.loginMethod = String(session.loginMethod);
  }
  
  if (Object.keys(payload).length > 0) {
    apm.setCustomContext(payload);
  }
};

/**
 * Add action parameters as labels (indexed and searchable)
 * @param {Object} labels - Key-value pairs
 */
export const addActionLabels = (labels) => {
  if (!apm || !labels || typeof labels !== 'object') return;
  
  const safe = {};
  for (const [key, value] of Object.entries(labels)) {
    if (value === undefined || value === null) continue;
    safe[key] = typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
      ? value
      : String(value);
  }
  
  if (Object.keys(safe).length > 0) {
    apm.addLabels(safe);
  }
};

/**
 * Add custom context for debugging
 * @param {Object} context - Custom context object
 */
export const setCustomContext = (context) => {
  if (!apm || !context || typeof context !== 'object') return;
  apm.setCustomContext(context);
};

/**
 * Capture a manual error and send to APM
 * @param {Error} error - Error instance
 * @param {Object} options - Optional labels for the error
 */
export const captureError = (error, options = {}) => {
  if (!apm) return;
  apm.captureError(error, options);
};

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
};
