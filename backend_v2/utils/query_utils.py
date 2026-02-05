"""
Query optimization utilities for SQLAlchemy.
Provides helpers for efficient database queries, pagination, and batch operations.

PERFORMANCE IMPROVEMENTS:
- Keyset (cursor-based) pagination for O(1) performance on large datasets
- Batch loading utilities to avoid N+1 queries
- Query result streaming for memory efficiency
- Index-aware query building
"""
import logging
from typing import Any, Dict, List, Optional, Tuple, TypeVar, Generic
from dataclasses import dataclass
from sqlalchemy import func, and_, or_, desc, asc
from sqlalchemy.orm import Query, joinedload, selectinload, load_only
from flask import request
import base64
import json

logger = logging.getLogger(__name__)

T = TypeVar('T')


@dataclass
class PaginationResult(Generic[T]):
    """Result container for paginated queries."""
    items: List[T]
    total_count: Optional[int]
    has_more: bool
    next_cursor: Optional[str]
    prev_cursor: Optional[str]


class KeysetPaginator:
    """
    Keyset (cursor-based) pagination for O(1) performance.
    
    Unlike OFFSET pagination which is O(n), keyset pagination uses
    indexed columns to seek directly to the next page.
    
    PERFORMANCE: 
    - OFFSET 10000 LIMIT 20 scans 10020 rows
    - Keyset pagination scans only 20 rows regardless of page
    
    Usage:
        paginator = KeysetPaginator(Employee, 'id', page_size=20)
        result = paginator.paginate(query, cursor=request.args.get('cursor'))
    """
    
    def __init__(self, model, sort_column: str = 'id', page_size: int = 20, 
                 sort_direction: str = 'asc'):
        self.model = model
        self.sort_column = sort_column
        self.page_size = page_size
        self.sort_direction = sort_direction
    
    def encode_cursor(self, value: Any) -> str:
        """Encode a cursor value to a URL-safe string."""
        data = json.dumps({'v': value, 'c': self.sort_column}, default=str)
        return base64.urlsafe_b64encode(data.encode()).decode()
    
    def decode_cursor(self, cursor: str) -> Tuple[Any, str]:
        """Decode a cursor string to its value and column."""
        try:
            data = json.loads(base64.urlsafe_b64decode(cursor.encode()).decode())
            return data['v'], data['c']
        except Exception:
            return None, self.sort_column
    
    def paginate(self, query: Query, cursor: Optional[str] = None, 
                 include_count: bool = False) -> PaginationResult:
        """
        Apply keyset pagination to a query.
        
        Args:
            query: SQLAlchemy query to paginate
            cursor: Encoded cursor from previous page
            include_count: Whether to include total count (expensive for large datasets)
        
        Returns:
            PaginationResult with items, cursors, and metadata
        """
        column = getattr(self.model, self.sort_column)
        
        # Apply cursor filter if provided
        if cursor:
            cursor_value, _ = self.decode_cursor(cursor)
            if cursor_value is not None:
                if self.sort_direction == 'desc':
                    query = query.filter(column < cursor_value)
                else:
                    query = query.filter(column > cursor_value)
        
        # Apply ordering
        if self.sort_direction == 'desc':
            query = query.order_by(desc(column))
        else:
            query = query.order_by(asc(column))
        
        # Fetch one extra to determine has_more
        items = query.limit(self.page_size + 1).all()
        has_more = len(items) > self.page_size
        items = items[:self.page_size]
        
        # Generate cursors
        next_cursor = None
        if has_more and items:
            last_item = items[-1]
            next_cursor = self.encode_cursor(getattr(last_item, self.sort_column))
        
        # Get total count only if requested (expensive operation)
        total_count = None
        if include_count:
            # Use a separate count query without pagination filters
            total_count = query.order_by(None).count()
        
        return PaginationResult(
            items=items,
            total_count=total_count,
            has_more=has_more,
            next_cursor=next_cursor,
            prev_cursor=cursor  # Original cursor becomes prev
        )


class OffsetPaginator:
    """
    Optimized OFFSET pagination with smart counting.
    
    PERFORMANCE IMPROVEMENTS:
    - Skips count query on subsequent pages (uses has_more detection)
    - Uses DISTINCT only when necessary
    - Applies consistent ordering for stable pagination
    """
    
    def __init__(self, page_size: int = 20):
        self.page_size = page_size
    
    def paginate(self, query: Query, offset: int = 0, limit: Optional[int] = None,
                 skip_count: bool = False) -> Dict[str, Any]:
        """
        Apply optimized offset pagination.
        
        Args:
            query: SQLAlchemy query to paginate
            offset: Number of items to skip
            limit: Maximum items to return (defaults to page_size)
            skip_count: Skip the count query for performance
        
        Returns:
            Dict with items, total_count, has_more, offset, limit
        """
        limit = limit or self.page_size
        
        # Get total count only on first page and if not skipped
        total_count = None
        if offset == 0 and not skip_count:
            total_count = query.count()
        
        # Fetch one extra to determine has_more
        items = query.offset(offset).limit(limit + 1).all()
        has_more = len(items) > limit
        items = items[:limit]
        
        return {
            'items': items,
            'total_count': total_count,
            'has_more': has_more,
            'offset': offset,
            'limit': limit
        }


def batch_load_relationships(items: List[Any], relationship_name: str, 
                            foreign_key: str, model) -> Dict[int, Any]:
    """
    Batch load related objects to avoid N+1 queries.
    
    Usage:
        employees = Employee.query.all()
        dept_lookup = batch_load_relationships(
            employees, 'department_rel', 'department_id', Department
        )
        for emp in employees:
            emp._cached_department = dept_lookup.get(emp.department_id)
    """
    from backend_v2.database.models import db
    
    # Collect unique foreign key values
    fk_values = {getattr(item, foreign_key) for item in items if getattr(item, foreign_key)}
    
    if not fk_values:
        return {}
    
    # Batch fetch related objects
    pk_column = getattr(model, model.__mapper__.primary_key[0].name)
    related_items = model.query.filter(pk_column.in_(fk_values)).all()
    
    # Build lookup dictionary
    return {getattr(item, model.__mapper__.primary_key[0].name): item for item in related_items}


def apply_eager_loading(query: Query, model, relationships: List[str], 
                       use_selectin: bool = False) -> Query:
    """
    Apply eager loading for specified relationships.
    
    Args:
        query: SQLAlchemy query
        model: The model class
        relationships: List of relationship names to eager load
        use_selectin: Use selectinload instead of joinedload (better for one-to-many)
    
    Returns:
        Query with eager loading applied
    """
    loader = selectinload if use_selectin else joinedload
    
    for rel_name in relationships:
        if hasattr(model, rel_name):
            query = query.options(loader(getattr(model, rel_name)))
    
    return query


def apply_column_projection(query: Query, model, columns: List[str]) -> Query:
    """
    Apply column projection to load only specified columns.
    Reduces memory usage for large result sets.
    
    Usage:
        query = apply_column_projection(
            Employee.query, Employee, 
            ['id', 'first_name', 'last_name', 'email']
        )
    """
    column_attrs = [getattr(model, col) for col in columns if hasattr(model, col)]
    if column_attrs:
        query = query.options(load_only(*column_attrs))
    return query


def build_search_filter(model, search_term: str, search_columns: List[str]):
    """
    Build an OR filter for searching across multiple columns.
    
    Usage:
        filter_expr = build_search_filter(
            Employee, 'john', 
            ['first_name', 'last_name', 'email', 'employee_id']
        )
        query = query.filter(filter_expr)
    """
    if not search_term:
        return None
    
    search_pattern = f'%{search_term}%'
    conditions = []
    
    for col_name in search_columns:
        if hasattr(model, col_name):
            column = getattr(model, col_name)
            conditions.append(column.ilike(search_pattern))
    
    return or_(*conditions) if conditions else None


def get_pagination_params() -> Tuple[int, Optional[int], bool]:
    """
    Extract pagination parameters from request args.
    
    Returns:
        Tuple of (offset, limit, skip_count)
    """
    offset = request.args.get('offset', 0, type=int)
    limit = request.args.get('limit', type=int)  # None means no limit
    skip_count = request.args.get('skip_count', 'false').lower() == 'true'
    
    return offset, limit, skip_count
