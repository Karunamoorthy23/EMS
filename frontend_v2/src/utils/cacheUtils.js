/**
 * Centralized caching utilities
 * Provides in-memory caching with TTL for various data types
 */

const CACHE_TTL = 5 * 60 * 1000; // 5 minutes default TTL

/**
 * Generic cache manager class
 */
class CacheManager {
  constructor(ttl = CACHE_TTL) {
    this.cache = new Map();
    this.ttl = ttl;
  }

  /**
   * Generate cache key from parameters
   * @param {Object} params - Parameters to create key from
   * @returns {string} - Cache key
   */
  generateKey(params) {
    return JSON.stringify(params);
  }

  /**
   * Get cached data if still valid
   * @param {string} key - Cache key
   * @returns {any|null} - Cached data or null if expired/missing
   */
  get(key) {
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.timestamp < this.ttl) {
      return cached.data;
    }
    return null;
  }

  /**
   * Set data in cache
   * @param {string} key - Cache key
   * @param {any} data - Data to cache
   */
  set(key, data) {
    this.cache.set(key, {
      data,
      timestamp: Date.now()
    });
  }

  /**
   * Invalidate specific cache entry
   * @param {string} key - Cache key to invalidate
   */
  invalidate(key) {
    this.cache.delete(key);
  }

  /**
   * Invalidate all cache entries
   */
  invalidateAll() {
    this.cache.clear();
  }

  /**
   * Invalidate cache entries matching a pattern
   * @param {Function} matcher - Function to test keys
   */
  invalidateMatching(matcher) {
    for (const [key] of this.cache) {
      if (matcher(key)) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Get cache size
   * @returns {number} - Number of cached entries
   */
  size() {
    return this.cache.size;
  }
}

// Employee cache instance
export const employeeCache = new CacheManager();

/**
 * Generate employee cache key
 * @param {number} offset - Pagination offset
 * @param {number} limit - Page size
 * @param {string} search - Search term
 * @param {Object} filters - Filter object
 * @returns {string} - Cache key
 */
export const generateEmployeeCacheKey = (offset, limit, search, filters) => {
  return employeeCache.generateKey({ offset, limit, search, filters });
};

/**
 * Generate base cache key (without offset) for accumulated data
 * @param {string} search - Search term
 * @param {Object} filters - Filter object
 * @param {string} teamFilter - Team filter
 * @returns {string} - Base cache key
 */
export const generateBaseCacheKey = (search, filters, teamFilter) => {
  return employeeCache.generateKey({ type: 'base', search, filters, teamFilter });
};

/**
 * Get accumulated cache data
 * @param {string} baseKey - Base cache key
 * @returns {Object|null} - Accumulated cache data
 */
export const getAccumulatedCache = (baseKey) => {
  const accumulatedKey = `accumulated_${baseKey}`;
  return employeeCache.get(accumulatedKey);
};

/**
 * Set accumulated cache data
 * @param {string} baseKey - Base cache key
 * @param {Array} allEmployees - All loaded employees
 * @param {boolean} hasMore - Has more data flag
 * @param {number} totalCount - Total count
 * @param {number} currentOffset - Current offset
 */
export const setAccumulatedCache = (baseKey, allEmployees, hasMore, totalCount, currentOffset) => {
  const accumulatedKey = `accumulated_${baseKey}`;
  employeeCache.set(accumulatedKey, {
    employees: allEmployees,
    hasMore,
    totalCount,
    offset: currentOffset
  });
};

/**
 * Invalidate employee cache by filters
 * @param {string} search - Search term
 * @param {Object} filters - Filter object
 */
export const invalidateEmployeeCacheByFilters = (search, filters) => {
  const filterStr = JSON.stringify(filters || {});
  employeeCache.invalidateMatching(key => {
    return key.includes(filterStr) || key.includes(search || '');
  });
};

/**
 * Invalidate all employee cache
 */
export const invalidateEmployeeCache = () => {
  employeeCache.invalidateAll();
};

// Projects cache instance
export const projectsCache = new CacheManager();

// General purpose cache
export const generalCache = new CacheManager();

export default {
  CacheManager,
  employeeCache,
  projectsCache,
  generalCache,
  generateEmployeeCacheKey,
  generateBaseCacheKey,
  getAccumulatedCache,
  setAccumulatedCache,
  invalidateEmployeeCacheByFilters,
  invalidateEmployeeCache
};
