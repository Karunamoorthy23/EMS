"""
Optimized route modules for backend_v2.

All routes in this package include the following performance optimizations:
- Eager loading with joinedload/selectinload to eliminate N+1 queries
- Keyset (cursor-based) pagination for O(1) page navigation
- Thread-safe caching for filter options and static data
- Guard clauses to reduce cyclomatic complexity
- Set-based lookups instead of list iterations
- Batch operations for bulk imports/updates
"""
from .employee_routes import employee_bp
from .customer_routes import customer_bp
from .project_routes import project_bp
from .goal_routes import goal_bp
from .kra_assignment_routes import kra_assignment_bp

__all__ = [
    'employee_bp',
    'customer_bp', 
    'project_bp',
    'goal_bp',
    'kra_assignment_bp'
]
