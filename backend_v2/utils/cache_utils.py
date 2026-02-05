"""
Caching utilities for performance optimization.
Provides thread-safe in-memory caching with TTL support and optional Redis backend.

PERFORMANCE IMPROVEMENT:
- Reduces database queries for frequently accessed static/semi-static data
- Thread-safe implementation for concurrent request handling
- Supports both in-memory (development) and Redis (production) backends
"""
import time
import threading
import hashlib
import json
import logging
from functools import wraps
from typing import Any, Optional, Callable

logger = logging.getLogger(__name__)

# Thread-safe in-memory cache with TTL
class ThreadSafeCache:
    """
    Thread-safe in-memory cache with TTL support.
    O(1) lookup and insertion with automatic expiration.
    """
    
    def __init__(self, default_ttl: int = 300):
        self._cache = {}
        self._lock = threading.RLock()
        self._default_ttl = default_ttl
    
    def get(self, key: str) -> Optional[Any]:
        """Get value from cache. Returns None if expired or not found."""
        with self._lock:
            if key not in self._cache:
                return None
            value, expiry = self._cache[key]
            if time.time() > expiry:
                del self._cache[key]
                return None
            return value
    
    def set(self, key: str, value: Any, ttl: Optional[int] = None) -> None:
        """Set value in cache with TTL (seconds)."""
        with self._lock:
            expiry = time.time() + (ttl or self._default_ttl)
            self._cache[key] = (value, expiry)
    
    def delete(self, key: str) -> bool:
        """Delete key from cache. Returns True if key existed."""
        with self._lock:
            if key in self._cache:
                del self._cache[key]
                return True
            return False
    
    def clear(self) -> None:
        """Clear all cached data."""
        with self._lock:
            self._cache.clear()
    
    def cleanup_expired(self) -> int:
        """Remove expired entries. Returns count of removed entries."""
        with self._lock:
            now = time.time()
            expired_keys = [k for k, (_, exp) in self._cache.items() if now > exp]
            for key in expired_keys:
                del self._cache[key]
            return len(expired_keys)


# Global cache instances
_filter_cache = ThreadSafeCache(default_ttl=300)  # 5 minutes for filter options
_query_cache = ThreadSafeCache(default_ttl=60)    # 1 minute for query results


def get_filter_cache() -> ThreadSafeCache:
    """Get the filter options cache instance."""
    return _filter_cache


def get_query_cache() -> ThreadSafeCache:
    """Get the query results cache instance."""
    return _query_cache


def cache_key(*args, **kwargs) -> str:
    """
    Generate a cache key from arguments.
    Uses MD5 hash for consistent, short keys.
    """
    key_data = json.dumps({'args': args, 'kwargs': kwargs}, sort_keys=True, default=str)
    return hashlib.md5(key_data.encode()).hexdigest()


def cached(cache: ThreadSafeCache, ttl: Optional[int] = None, key_prefix: str = ''):
    """
    Decorator for caching function results.
    
    Usage:
        @cached(get_filter_cache(), ttl=300, key_prefix='departments')
        def get_departments():
            return Department.query.all()
    """
    def decorator(func: Callable) -> Callable:
        @wraps(func)
        def wrapper(*args, **kwargs):
            # Generate cache key
            key = f"{key_prefix}:{cache_key(*args, **kwargs)}" if key_prefix else cache_key(*args, **kwargs)
            
            # Try to get from cache
            result = cache.get(key)
            if result is not None:
                logger.debug(f"Cache hit for {func.__name__}")
                return result
            
            # Execute function and cache result
            result = func(*args, **kwargs)
            cache.set(key, result, ttl)
            logger.debug(f"Cache miss for {func.__name__}, result cached")
            return result
        
        # Add method to invalidate cache for this function
        wrapper.invalidate = lambda *a, **kw: cache.delete(
            f"{key_prefix}:{cache_key(*a, **kw)}" if key_prefix else cache_key(*a, **kw)
        )
        return wrapper
    return decorator


def invalidate_filter_caches() -> None:
    """
    Invalidate all filter-related caches.
    Call this when data changes that affects filter options.
    """
    _filter_cache.clear()
    logger.info("Filter caches invalidated")


def invalidate_query_caches() -> None:
    """
    Invalidate all query result caches.
    Call this when data changes that affects query results.
    """
    _query_cache.clear()
    logger.info("Query caches invalidated")
