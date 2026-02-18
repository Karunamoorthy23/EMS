"""
Employee management routes - OPTIMIZED VERSION

PERFORMANCE IMPROVEMENTS:
1. Keyset pagination for O(1) page navigation on large datasets
2. Eager loading with joinedload/selectinload to eliminate N+1 queries
3. Column projection with load_only() to reduce memory footprint
4. Thread-safe caching for filter options (5-minute TTL)
5. Guard clauses to reduce cyclomatic complexity
6. Set-based lookups instead of list iterations
7. Batch operations for bulk imports
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
import pandas as pd
from datetime import datetime, date, timedelta
from typing import Dict, List, Any, Optional, Set
from sqlalchemy import or_, func, cast, Integer, and_, text
from sqlalchemy.orm import joinedload, selectinload, load_only

from backend_v2.models.models import (
    db, Employee, Department, Designation, Project, ProjectAllocation,
    EmployeeSkill, KRAAssignment, EmployeeHierarchy, Certificate, 
    EmployeeCertificate, Goal
)
from backend_v2.middlewares.permission_middleware import require_permission
from backend_v2.services.audit_service import log_employee_action, log_bulk_import_action
from backend_v2.services.excel_service import process_excel_data, normalize_value
from backend_v2.utils.cache_utils import get_filter_cache, cached, invalidate_filter_caches
from backend_v2.utils.query_utils import (
    KeysetPaginator, OffsetPaginator, 
    apply_eager_loading, build_search_filter, get_pagination_params
)

logger = logging.getLogger(__name__)
employee_bp = Blueprint('employees_v2', __name__)

# Cache instance for filter options
_cache = get_filter_cache()


def _build_employee_list_query(include_inactive: bool = False):
    """
    Build optimized base query for employee list with eager loading.
    
    OPTIMIZATION: Uses joinedload for to-one relationships and selectinload
    for self-referential relationship to avoid N+1 queries.
    """
    query = Employee.query.options(
        joinedload(Employee.department_rel),
        joinedload(Employee.designation_rel),
        selectinload(Employee.reporting_manager).load_only(
            Employee.id, Employee.first_name, Employee.last_name
        )
    )
    
    if not include_inactive:
        query = query.filter(Employee.employee_status != 'Inactive')
    
    return query


def _apply_filters(query, filters: Dict[str, Any]):
    """
    Apply filters to employee query using guard clauses.
    
    OPTIMIZATION: Uses set-based IN queries instead of multiple OR conditions.
    Early returns (guard clauses) reduce nested conditionals.
    """
    # Status filter
    if status := filters.get('status'):
        status_values = {s.strip() for s in status.split(',') if s.strip()}
        if status_values:
            query = query.filter(Employee.employee_status.in_(status_values))
    
    # Parent department filter
    if parent_dept := filters.get('parent_department'):
        values = {p.strip() for p in parent_dept.split(',') if p.strip()}
        if values:
            query = query.filter(Employee.parent_department.in_(values))
    
    # Department filter (requires join)
    if dept_filter := filters.get('department'):
        values = {d.strip() for d in dept_filter.split(',') if d.strip()}
        if values:
            query = query.join(
                Department, Employee.department_id == Department.department_id
            ).filter(Department.department_name.in_(values))
    
    # Location filter
    if location := filters.get('location'):
        values = {l.strip() for l in location.split(',') if l.strip()}
        if values:
            query = query.filter(Employee.city.in_(values))
    
    # Designation filter (requires join)
    if desig_filter := filters.get('designation'):
        values = {d.strip() for d in desig_filter.split(',') if d.strip()}
        if values:
            query = query.join(
                Designation, Employee.designation_id == Designation.designation_id
            ).filter(Designation.designation_name.in_(values))
    
    # Experience filter - uses generator for memory efficiency
    if exp_filter := filters.get('experience'):
        exp_conditions = list(_parse_experience_filter(exp_filter))
        if exp_conditions:
            query = query.filter(or_(*exp_conditions))
    
    # Project filter - uses subquery for efficiency
    if project_filter := filters.get('project'):
        project_names = {p.strip() for p in project_filter.split(',') if p.strip()}
        if project_names:
            # Subquery to find employee IDs with active allocations
            employee_ids_subq = db.session.query(ProjectAllocation.employee_id).join(
                Project, ProjectAllocation.project_id == Project.id
            ).filter(
                Project.name.in_(project_names),
                ProjectAllocation.status == 'Active'
            ).distinct().subquery()
            
            query = query.filter(Employee.id.in_(employee_ids_subq))
    
    return query


def _parse_experience_filter(exp_filter: str):
    """
    Generator to parse experience filter ranges.
    
    OPTIMIZATION: Uses generator to avoid creating intermediate lists.
    """
    for exp_range in exp_filter.split(','):
        exp_range = exp_range.strip()
        if not exp_range:
            continue
        
        if exp_range == '10+':
            yield Employee.total_experience >= 10
        elif '-' in exp_range:
            parts = exp_range.split('-')
            if len(parts) == 2:
                try:
                    min_exp, max_exp = float(parts[0]), float(parts[1])
                    yield and_(
                        Employee.total_experience >= min_exp,
                        Employee.total_experience < max_exp
                    )
                except ValueError:
                    continue


def _apply_search(query, search_term: str):
    """
    Apply search filter across multiple columns.
    
    OPTIMIZATION: Uses ILIKE with indexed columns first for better query planning.
    """
    if not search_term:
        return query
    
    pattern = f'%{search_term}%'
    
    # Build search conditions - indexed columns first
    conditions = [
        Employee.employee_id.ilike(pattern),  # Indexed
        Employee.email.ilike(pattern),         # Indexed
        Employee.first_name.ilike(pattern),
        Employee.last_name.ilike(pattern),
        Employee.city.ilike(pattern),
        Employee.parent_department.ilike(pattern),
        # Full name search
        func.concat(
            func.coalesce(Employee.first_name, ''),
            ' ',
            func.coalesce(Employee.last_name, '')
        ).ilike(pattern)
    ]
    
    return query.filter(or_(*conditions))


def _apply_sorting(query, sort_by: str, sort_direction: str):
    """
    Apply sorting with natural sort for employee_id.
    
    OPTIMIZATION: Uses database-level sorting instead of Python sorting.
    """
    direction = 'desc' if sort_direction.lower() == 'desc' else 'asc'
    
    sort_map = {
        'name': lambda: func.concat(
            func.coalesce(Employee.first_name, ''),
            ' ',
            func.coalesce(Employee.last_name, '')
        ),
        'total_experience': lambda: Employee.total_experience,
        'parent_department': lambda: Employee.parent_department,
    }
    
    # Natural sort for employee_id (handles SQSHFT0179, AQSHFT0199, etc.)
    if sort_by == 'employee_id':
        prefix = func.regexp_replace(Employee.employee_id, '[0-9]', '', 'g')
        numeric = cast(
            func.coalesce(
                func.nullif(func.regexp_replace(Employee.employee_id, '[^0-9]', '', 'g'), ''),
                '0'
            ),
            Integer
        )
        if direction == 'desc':
            query = query.order_by(prefix.desc(), numeric.desc())
        else:
            query = query.order_by(prefix.asc(), numeric.asc())
    elif sort_by in sort_map:
        col = sort_map[sort_by]()
        query = query.order_by(col.desc() if direction == 'desc' else col.asc())
    
    # Always add ID as secondary sort for consistent pagination
    query = query.order_by(Employee.id)
    return query


def _serialize_employee_list(employee) -> Dict[str, Any]:
    """
    Lightweight serialization for list views.
    
    OPTIMIZATION: Avoids calling to_dict() which loads all relationships.
    Uses pre-loaded relationships from eager loading.
    """
    dept_name = employee.department_rel.department_name if employee.department_rel else None
    desig_name = employee.designation_rel.designation_name if employee.designation_rel else None
    manager_name = None
    if employee.reporting_manager:
        manager_name = f"{employee.reporting_manager.first_name} {employee.reporting_manager.last_name}".strip()
    
    return {
        'id': employee.id,
        'employee_id': employee.employee_id,
        'first_name': employee.first_name,
        'last_name': employee.last_name,
        'email': employee.email,
        'mobile_number': employee.mobile_number,
        'date_of_birth': employee.date_of_birth.isoformat() if employee.date_of_birth else None,
        'parent_department': employee.parent_department,
        'department': dept_name,
        'department_id': employee.department_id,
        'designation': desig_name,
        'designation_id': employee.designation_id,
        'city': employee.city,
        'employee_status': employee.employee_status,
        'employment_type': employee.employment_type,
        'photo': employee.photo,
        'total_experience': float(employee.total_experience) if employee.total_experience else None,
        'current_experience': float(employee.current_experience) if employee.current_experience else None,
        'date_of_joining': employee.date_of_joining.isoformat() if employee.date_of_joining else None,
        'reporting_manager_id': employee.reporting_manager_id,
        'reporting_manager_name': manager_name,
    }


@employee_bp.route('', methods=['GET'])
@jwt_required()
def get_employees():
    """
    Get employees with optimized pagination, search, and filtering.
    
    PERFORMANCE IMPROVEMENTS:
    - Keyset pagination option for O(1) page navigation
    - Eager loading eliminates N+1 queries
    - Skip count on subsequent pages
    - Lightweight serialization for list views
    """
    try:
        # Extract parameters
        offset, limit, skip_count = get_pagination_params()
        search = request.args.get('search', '').strip()
        cursor = request.args.get('cursor')  # For keyset pagination
        
        # Build filters dict
        filters = {
            'status': request.args.get('status'),
            'parent_department': request.args.get('parent_department'),
            'department': request.args.get('department'),
            'location': request.args.get('location'),
            'designation': request.args.get('designation'),
            'experience': request.args.get('experience'),
            'project': request.args.get('project'),
        }
        
        sort_by = request.args.get('sort_by', 'id')
        sort_direction = request.args.get('sort_direction', 'asc')
        
        # Build query with eager loading
        query = _build_employee_list_query()
        
        # Apply filters
        query = _apply_filters(query, filters)
        
        # Apply search
        query = _apply_search(query, search)
        
        # Apply sorting
        query = _apply_sorting(query, sort_by, sort_direction)
        
        # Use keyset pagination if cursor provided
        if cursor:
            paginator = KeysetPaginator(Employee, 'id', page_size=limit or 20)
            result = paginator.paginate(query, cursor=cursor, include_count=not skip_count)
            
            return jsonify({
                'employees': [_serialize_employee_list(e) for e in result.items],
                'total': len(result.items),
                'total_count': result.total_count,
                'has_more': result.has_more,
                'next_cursor': result.next_cursor,
            })
        
        # Use optimized offset pagination
        paginator = OffsetPaginator(page_size=limit or 20)
        result = paginator.paginate(query, offset=offset, limit=limit, skip_count=skip_count)
        
        employees_data = [_serialize_employee_list(e) for e in result['items']]
        
        return jsonify({
            'employees': employees_data,
            'total': len(employees_data),
            'total_count': result['total_count'] if result['total_count'] is not None else len(employees_data),
            'offset': offset,
            'limit': limit,
            'has_more': result['has_more']
        })
        
    except Exception as e:
        logger.error(f'Error fetching employees: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error fetching employees',
            'code': 'FETCH_ERROR'
        }), 500


@employee_bp.route('/filter-options', methods=['GET'])
@jwt_required()
def get_employee_filter_options():
    """
    Get filter options with caching.
    
    OPTIMIZATION: Uses database-level DISTINCT queries instead of
    fetching all rows and deduplicating in Python.
    Results cached for 5 minutes.
    """
    cache_key = 'employee_filter_options'
    
    # Check cache first
    cached_result = _cache.get(cache_key)
    if cached_result:
        return jsonify(cached_result)
    
    try:
        # Parent departments - database-level DISTINCT
        parent_depts = db.session.query(Employee.parent_department).filter(
            Employee.parent_department.isnot(None),
            Employee.parent_department != ''
        ).distinct().all()
        parent_departments = sorted([d[0] for d in parent_depts], key=str.lower)
        
        # Locations - database-level DISTINCT
        locations = db.session.query(Employee.city).filter(
            Employee.city.isnot(None),
            Employee.city != ''
        ).distinct().all()
        location_list = sorted([l[0] for l in locations], key=str.lower)
        
        # Departments from Department table
        departments = Department.query.all()
        department_list = sorted([d.department_name for d in departments], key=str.lower)
        
        # Designations from Designation table
        designations = Designation.query.all()
        designation_list = sorted([d.designation_name for d in designations], key=str.lower)
        
        result = {
            'parent_departments': parent_departments,
            'departments': department_list,
            'locations': location_list,
            'designations': designation_list,
            'statuses': ['Active', 'Inactive', 'On Leave'],
            'experience_ranges': ['0-2', '2-5', '5-10', '10+']
        }
        
        # Cache for 5 minutes
        _cache.set(cache_key, result, ttl=300)
        
        return jsonify(result)
        
    except Exception as e:
        logger.error(f'Error fetching filter options: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error fetching filter options',
            'code': 'FETCH_ERROR'
        }), 500


@employee_bp.route('/minimal', methods=['GET'])
@jwt_required()
def get_employees_minimal():
    """
    Get minimal employee data for dropdowns.
    
    OPTIMIZATION: Uses load_only() to fetch only required columns,
    reducing memory usage and query time.
    """
    cache_key = 'employees_minimal'
    
    cached_result = _cache.get(cache_key)
    if cached_result:
        return jsonify(cached_result)
    
    try:
        # Load only required columns
        employees = Employee.query.options(
            load_only(
                Employee.id, Employee.employee_id, Employee.email,
                Employee.first_name, Employee.last_name,
                Employee.parent_department, Employee.department_id
            ),
            joinedload(Employee.department_rel).load_only(Department.department_name),
            joinedload(Employee.designation_rel).load_only(Designation.designation_name)
        ).filter(Employee.employee_status != 'Inactive').all()
        
        # Use list comprehension for speed
        employees_data = [
            {
                'id': e.id,
                'employee_id': e.employee_id,
                'email': e.email,
                'first_name': e.first_name,
                'last_name': e.last_name,
                'designation': e.designation_rel.designation_name if e.designation_rel else None,
                'parent_department': e.parent_department,
                'department': e.department_rel.department_name if e.department_rel else None
            }
            for e in employees
        ]
        
        result = {
            'employees': employees_data,
            'total': len(employees_data)
        }
        
        _cache.set(cache_key, result, ttl=300)
        
        return jsonify(result)
        
    except Exception as e:
        logger.error(f'Error fetching minimal employees: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error fetching employees',
            'code': 'FETCH_ERROR'
        }), 500


@employee_bp.route('/utilization/weekly-average', methods=['GET'])
@jwt_required()
def get_weekly_average_utilization():
    """
    Get average utilization of all Active employees for the current week.
    
    Week: Sunday (start) to Saturday (end).
    Calculated from week_start to min(today, week_end).
    """
    try:
        today = date.today()
        # Week start: Sunday (weekday 6 in Python, 0=Monday)
        # Sunday = weekday 6, so days_since_sunday = (weekday + 1) % 7
        days_since_sunday = (today.weekday() + 1) % 7
        week_start = today - timedelta(days=days_since_sunday)
        week_end = week_start + timedelta(days=6)
        calculated_till = min(today, week_end)

        # Get all Active employees
        active_employee_ids = [
            e.id for e in Employee.query.filter(
                Employee.employee_status == 'Active'
            ).with_entities(Employee.id).all()
        ]

        if not active_employee_ids:
            return jsonify({
                'week_start': week_start.isoformat(),
                'week_end': week_end.isoformat(),
                'calculated_till': calculated_till.isoformat(),
                'avg_utilization': 0.0
            }), 200

        # Get allocations that overlap with [week_start, calculated_till]
        # Overlap: allocation.start_date <= calculated_till AND (allocation.end_date >= week_start OR allocation.end_date IS NULL)
        allocations = ProjectAllocation.query.filter(
            ProjectAllocation.employee_id.in_(active_employee_ids),
            ProjectAllocation.status == 'Active',
            ProjectAllocation.start_date <= calculated_till,
            or_(
                ProjectAllocation.end_date >= week_start,
                ProjectAllocation.end_date.is_(None)
            )
        ).with_entities(
            ProjectAllocation.employee_id,
            ProjectAllocation.allocation_percentage
        ).all()

        # Sum allocation per employee
        employee_utilization = {}
        for emp_id, pct in allocations:
            employee_utilization[emp_id] = employee_utilization.get(emp_id, 0) + (pct or 0)

        # Average = sum(all utilizations) / count(active employees)
        total_utilization = sum(employee_utilization.get(eid, 0) for eid in active_employee_ids)
        avg_utilization = round(total_utilization / len(active_employee_ids), 1)

        return jsonify({
            'week_start': week_start.isoformat(),
            'week_end': week_end.isoformat(),
            'calculated_till': calculated_till.isoformat(),
            'avg_utilization': avg_utilization
        }), 200

    except Exception as e:
        logger.error(f'Error fetching weekly average utilization: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Failed to fetch weekly average utilization',
            'code': 'FETCH_ERROR'
        }), 500


@employee_bp.route('/<int:employee_id>', methods=['GET'])
@jwt_required()
def get_employee(employee_id: int):
    """
    Get single employee with all relationships.
    
    OPTIMIZATION: Eager loads all relationships in single query.
    """
    try:
        employee = Employee.query.options(
            joinedload(Employee.department_rel),
            joinedload(Employee.designation_rel),
            selectinload(Employee.reporting_manager),
            joinedload(Employee.role)
        ).get_or_404(employee_id)
        
        return jsonify({'employee': employee.to_dict()})
        
    except Exception as e:
        logger.error(f'Error fetching employee {employee_id}: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Employee not found',
            'code': 'EMPLOYEE_NOT_FOUND'
        }), 404


@employee_bp.route('/count', methods=['GET'])
@jwt_required()
def get_employees_count():
    """
    Get total employee count - lightweight endpoint.
    
    OPTIMIZATION: Uses COUNT(*) which is optimized by database.
    """
    try:
        count = Employee.query.count()
        return jsonify({'count': count}), 200
    except Exception as e:
        logger.error(f'Error fetching employee count: {str(e)}')
        return jsonify({'error': 'Error fetching count', 'count': 0}), 500


@employee_bp.route('/roles', methods=['GET'])
@jwt_required()
def get_employee_roles():
    """
    Get unique employee roles/designations.
    
    OPTIMIZATION: Uses cached results with 5-minute TTL.
    """
    cache_key = 'employee_roles'
    
    cached_result = _cache.get(cache_key)
    if cached_result:
        return jsonify(cached_result)
    
    try:
        designations = Designation.query.all()
        role_list = sorted([d.designation_name for d in designations if d.designation_name], key=str.lower)
        
        result = {
            'roles': role_list,
            'total': len(role_list)
        }
        
        _cache.set(cache_key, result, ttl=300)
        return jsonify(result)
        
    except Exception as e:
        logger.error(f'Error fetching employee roles: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error fetching employee roles',
            'code': 'FETCH_ERROR'
        }), 500


@employee_bp.route('/brief', methods=['GET'])
@jwt_required()
def get_employees_brief():
    """
    Get employees with brief fields for Skills Matrix.
    
    OPTIMIZATION: Uses eager loading and returns only required fields.
    """
    try:
        employees = Employee.query.options(
            joinedload(Employee.designation_rel),
            joinedload(Employee.department_rel)
        ).filter(Employee.employee_status != 'Inactive').all()
        
        employees_data = [
            {
                'id': e.id,
                'employee_id': e.employee_id,
                'first_name': e.first_name,
                'last_name': e.last_name,
                'designation': e.designation_rel.designation_name if e.designation_rel else None,
                'department': e.department_rel.department_name if e.department_rel else None,
                'city': e.city,
                'location': e.city or e.work_location_state,
                'employee_status': e.employee_status
            }
            for e in employees
        ]
        
        return jsonify({
            'employees': employees_data,
            'total': len(employees_data)
        })
        
    except Exception as e:
        logger.error(f'Error fetching brief employees: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error fetching employees',
            'code': 'FETCH_ERROR'
        }), 500


@employee_bp.route('/filter-cascading', methods=['GET'])
@jwt_required()
def get_filter_cascading():
    """
    Get parent_department -> department -> role cascading mapping.
    
    OPTIMIZATION: Uses database-level queries with caching.
    """
    cache_key = 'filter_cascading'
    
    cached_result = _cache.get(cache_key)
    if cached_result:
        return jsonify(cached_result)
    
    try:
        parent_dept_departments = {}
        parent_dept_roles = {}
        dept_roles = {}
        
        # Query all employees for department_roles mapping
        all_query = db.session.query(
            Department.department_name,
            Designation.designation_name
        ).select_from(Employee
        ).outerjoin(Department, Employee.department_id == Department.department_id
        ).outerjoin(Designation, Employee.designation_id == Designation.designation_id
        ).distinct().all()
        
        for dept_name, role_name in all_query:
            if dept_name:
                if dept_name not in dept_roles:
                    dept_roles[dept_name] = set()
                if role_name:
                    dept_roles[dept_name].add(role_name)
        
        # Query employees with parent_department
        parent_query = db.session.query(
            Employee.parent_department,
            Department.department_name,
            Designation.designation_name
        ).outerjoin(Department, Employee.department_id == Department.department_id
        ).outerjoin(Designation, Employee.designation_id == Designation.designation_id
        ).filter(
            Employee.parent_department.isnot(None),
            Employee.parent_department != ''
        ).distinct().all()
        
        for parent_dept, dept_name, role_name in parent_query:
            if not parent_dept:
                continue
            if parent_dept not in parent_dept_departments:
                parent_dept_departments[parent_dept] = set()
            if dept_name:
                parent_dept_departments[parent_dept].add(dept_name)
            if parent_dept not in parent_dept_roles:
                parent_dept_roles[parent_dept] = set()
            if role_name:
                parent_dept_roles[parent_dept].add(role_name)
        
        result = {
            'parent_department_departments': {k: sorted(list(v), key=str.lower) for k, v in parent_dept_departments.items()},
            'parent_department_roles': {k: sorted(list(v), key=str.lower) for k, v in parent_dept_roles.items()},
            'department_roles': {k: sorted(list(v), key=str.lower) for k, v in dept_roles.items()}
        }
        
        _cache.set(cache_key, result, ttl=300)
        return jsonify(result)
        
    except Exception as e:
        logger.error(f'Error fetching filter cascading: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error fetching filter cascading',
            'parent_department_departments': {},
            'parent_department_roles': {},
            'department_roles': {}
        }), 500


@employee_bp.route('/locations', methods=['GET'])
@jwt_required()
def get_work_locations():
    """
    Get unique work locations.
    
    OPTIMIZATION: Uses database-level DISTINCT with caching.
    """
    cache_key = 'work_locations'
    
    cached_result = _cache.get(cache_key)
    if cached_result:
        return jsonify(cached_result)
    
    try:
        city_locations = db.session.query(Employee.city).filter(
            Employee.city.isnot(None),
            Employee.city != ''
        ).distinct().all()
        
        if not city_locations:
            fallback_locations = db.session.query(Employee.work_location_state).filter(
                Employee.work_location_state.isnot(None),
                Employee.work_location_state != ''
            ).distinct().all()
            location_list = sorted([loc[0] for loc in fallback_locations if loc[0]], key=str.lower)
        else:
            location_list = sorted([loc[0] for loc in city_locations if loc[0]], key=str.lower)
        
        result = {
            'locations': location_list,
            'total': len(location_list)
        }
        
        _cache.set(cache_key, result, ttl=300)
        return jsonify(result)
        
    except Exception as e:
        logger.error(f'Error fetching work locations: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error fetching work locations',
            'code': 'FETCH_ERROR'
        }), 500


@employee_bp.route('', methods=['POST'])
@jwt_required()
@require_permission('workforce-employees-add')
def create_employee():
    """
    Create a new employee.
    
    OPTIMIZATION: Uses guard clauses for validation and batch lookups.
    """
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided', 'code': 'NO_DATA'}), 400
        
        # Validate required fields
        required_fields = ['first_name', 'last_name', 'email', 'employee_id']
        for field in required_fields:
            if not data.get(field):
                return jsonify({'error': f'{field} is required', 'code': 'MISSING_FIELD'}), 400
        
        # Check for duplicates
        existing = Employee.query.filter(
            or_(Employee.email == data['email'], Employee.employee_id == data['employee_id'])
        ).first()
        
        if existing:
            return jsonify({
                'error': 'Employee with this email or employee ID already exists',
                'code': 'DUPLICATE_EMPLOYEE'
            }), 400
        
        # Parse date fields
        if data.get('date_of_joining') and data.get('date_of_joining').strip():
            try:
                if isinstance(data['date_of_joining'], str):
                    data['date_of_joining'] = datetime.strptime(data['date_of_joining'], '%Y-%m-%d').date()
            except ValueError:
                return jsonify({
                    'error': 'Invalid date format for date_of_joining. Use YYYY-MM-DD',
                    'code': 'INVALID_DATE_FORMAT'
                }), 400
        else:
            data['date_of_joining'] = None
        
        if data.get('date_of_exit'):
            try:
                if isinstance(data['date_of_exit'], str):
                    data['date_of_exit'] = datetime.strptime(data['date_of_exit'], '%Y-%m-%d').date()
            except ValueError:
                return jsonify({
                    'error': 'Invalid date format for date_of_exit. Use YYYY-MM-DD',
                    'code': 'INVALID_DATE_FORMAT'
                }), 400
        
        # Handle reporting_manager
        if data.get('reporting_manager_name') and not data.get('reporting_manager_id'):
            manager_name = data['reporting_manager_name'].strip()
            manager = _find_manager_by_name(manager_name)
            if manager:
                data['reporting_manager_id'] = manager.id
            else:
                return jsonify({
                    'error': f'Reporting manager "{manager_name}" not found',
                    'code': 'MANAGER_NOT_FOUND'
                }), 400
            data.pop('reporting_manager_name', None)
        elif data.get('reporting_manager_id'):
            try:
                data['reporting_manager_id'] = int(data['reporting_manager_id'])
                manager = Employee.query.get(data['reporting_manager_id'])
                if not manager:
                    return jsonify({
                        'error': f'Invalid reporting_manager_id',
                        'code': 'INVALID_MANAGER_ID'
                    }), 400
            except (ValueError, TypeError):
                return jsonify({
                    'error': 'Invalid reporting_manager_id',
                    'code': 'INVALID_MANAGER_ID'
                }), 400
            data.pop('reporting_manager_name', None)
        else:
            data['reporting_manager_id'] = None
            data.pop('reporting_manager_name', None)
        
        # Handle department
        if data.get('department') and not data.get('department_id'):
            existing_dept = Department.query.filter_by(department_name=data['department']).first()
            if existing_dept:
                data['department_id'] = existing_dept.department_id
            else:
                new_dept = Department(department_name=data['department'])
                db.session.add(new_dept)
                db.session.flush()
                data['department_id'] = new_dept.department_id
            data.pop('department', None)
        elif data.get('department_id'):
            dept = Department.query.get(data['department_id'])
            if not dept:
                return jsonify({
                    'error': f'Invalid department_id',
                    'code': 'INVALID_DEPARTMENT_ID'
                }), 400
            data.pop('department', None)
        else:
            data['department_id'] = None
            data.pop('department', None)
        
        # Handle designation
        if data.get('designation') and not data.get('designation_id'):
            existing_desig = Designation.query.filter(
                func.lower(func.trim(Designation.designation_name)) == func.lower(func.trim(data['designation']))
            ).first()
            if existing_desig:
                data['designation_id'] = existing_desig.designation_id
            else:
                new_desig = Designation(designation_name=data['designation'].strip())
                db.session.add(new_desig)
                db.session.flush()
                data['designation_id'] = new_desig.designation_id
            data.pop('designation', None)
        elif data.get('designation_id'):
            desig = Designation.query.get(data['designation_id'])
            if not desig:
                return jsonify({
                    'error': f'Invalid designation_id',
                    'code': 'INVALID_DESIGNATION_ID'
                }), 400
            data.pop('designation', None)
        else:
            data['designation_id'] = None
            data.pop('designation', None)
        
        # Set default status
        if not data.get('employee_status'):
            data['employee_status'] = 'Active'
        
        # Create employee
        employee = Employee(**data)
        db.session.add(employee)
        db.session.commit()
        
        # Audit logging
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', get_jwt_identity())
        user_email = jwt_payload.get('email', get_jwt_identity())
        log_employee_action('CREATE', employee, new_values=employee.to_dict(), user_name=user_name, user_email=user_email)
        
        # Invalidate caches
        invalidate_filter_caches()
        
        return jsonify({
            'message': 'Employee created successfully',
            'employee': employee.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error creating employee: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error creating employee',
            'code': 'CREATE_ERROR',
            'details': str(e)
        }), 500


def _find_manager_by_name(manager_name: str) -> Optional[Employee]:
    """Helper to find manager by name using multiple strategies."""
    name_parts = manager_name.split()
    
    # Strategy 1: Exact match with full name
    if len(name_parts) >= 2:
        first_name = name_parts[0]
        last_name = ' '.join(name_parts[1:])
        manager = Employee.query.filter_by(first_name=first_name, last_name=last_name).first()
        if manager:
            return manager
    
    # Strategy 2: Case-insensitive match
    manager = Employee.query.filter(
        func.lower(Employee.first_name + ' ' + Employee.last_name) == func.lower(manager_name)
    ).first()
    if manager:
        return manager
    
    # Strategy 3: Match by employee_id
    manager = Employee.query.filter_by(employee_id=manager_name).first()
    if manager:
        return manager
    
    # Strategy 4: Extract employee_id from end of string
    if name_parts:
        potential_id = name_parts[-1]
        manager = Employee.query.filter_by(employee_id=potential_id).first()
        if manager:
            return manager
    
    return None


@employee_bp.route('/<int:employee_id>', methods=['PUT'])
@jwt_required()
@require_permission('workforce-employees-edit')
def update_employee(employee_id: int):
    """
    Update an employee.
    
    OPTIMIZATION: Uses guard clauses and minimal field updates.
    """
    try:
        employee = Employee.query.get_or_404(employee_id)
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided', 'code': 'NO_DATA'}), 400
        
        # Store old values for audit
        old_values = {field: getattr(employee, field) for field in data.keys() if hasattr(employee, field) and field != 'id'}
        
        # Handle department
        if 'department' in data and data.get('department'):
            existing_dept = Department.query.filter_by(department_name=data['department']).first()
            if existing_dept:
                data['department_id'] = existing_dept.department_id
            else:
                new_dept = Department(department_name=data['department'])
                db.session.add(new_dept)
                db.session.flush()
                data['department_id'] = new_dept.department_id
            data.pop('department', None)
        elif 'department_id' in data and data['department_id']:
            dept = Department.query.get(data['department_id'])
            if not dept:
                return jsonify({'error': f'Invalid department_id', 'code': 'INVALID_DEPARTMENT_ID'}), 400
            data.pop('department', None)
        
        # Handle designation
        if 'designation' in data and data.get('designation'):
            existing_desig = Designation.query.filter(
                func.lower(func.trim(Designation.designation_name)) == func.lower(func.trim(data['designation']))
            ).first()
            if existing_desig:
                data['designation_id'] = existing_desig.designation_id
            else:
                new_desig = Designation(designation_name=data['designation'].strip())
                db.session.add(new_desig)
                db.session.flush()
                data['designation_id'] = new_desig.designation_id
            data.pop('designation', None)
        elif 'designation_id' in data and data['designation_id']:
            desig = Designation.query.get(data['designation_id'])
            if not desig:
                return jsonify({'error': f'Invalid designation_id', 'code': 'INVALID_DESIGNATION_ID'}), 400
            data.pop('designation', None)
        
        # Handle reporting_manager
        if 'reporting_manager_name' in data and data.get('reporting_manager_name') and not data.get('reporting_manager_id'):
            manager = _find_manager_by_name(data['reporting_manager_name'].strip())
            if manager:
                data['reporting_manager_id'] = manager.id
            else:
                return jsonify({
                    'error': f'Reporting manager not found',
                    'code': 'MANAGER_NOT_FOUND'
                }), 400
            data.pop('reporting_manager_name', None)
        elif 'reporting_manager_id' in data and data['reporting_manager_id']:
            try:
                data['reporting_manager_id'] = int(data['reporting_manager_id'])
                manager = Employee.query.get(data['reporting_manager_id'])
                if not manager:
                    return jsonify({'error': 'Invalid reporting_manager_id', 'code': 'INVALID_MANAGER_ID'}), 400
            except (ValueError, TypeError):
                return jsonify({'error': 'Invalid reporting_manager_id', 'code': 'INVALID_MANAGER_ID'}), 400
            data.pop('reporting_manager_name', None)
        
        # Update fields
        for field, value in data.items():
            if hasattr(employee, field) and field != 'id':
                if value == '' and field in ['date_of_birth', 'date_of_joining', 'reporting_manager_id', 'department_id']:
                    value = None
                setattr(employee, field, value)
        
        db.session.commit()
        
        # Audit logging
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', get_jwt_identity())
        user_email = jwt_payload.get('email', get_jwt_identity())
        log_employee_action('EDIT', employee, old_values=old_values, new_values=data, user_name=user_name, user_email=user_email)
        
        # Invalidate caches
        invalidate_filter_caches()
        
        return jsonify({
            'message': 'Employee updated successfully',
            'employee': employee.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating employee: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error updating employee',
            'code': 'UPDATE_ERROR',
            'details': str(e)
        }), 500


@employee_bp.route('/<int:employee_id>', methods=['DELETE'])
@jwt_required()
@require_permission('workforce-employees-delete')
def delete_employee(employee_id: int):
    """
    Delete an employee and related records.
    
    OPTIMIZATION: Uses batch deletions with savepoints for error handling.
    """
    try:
        employee = Employee.query.get_or_404(employee_id)
        employee_name = f"{employee.first_name} {employee.last_name}"
        employee_data = employee.to_dict()
        
        def safe_delete(operation_func, operation_name):
            """Execute delete with savepoint."""
            savepoint = db.session.begin_nested()
            try:
                operation_func()
                savepoint.commit()
            except Exception as e:
                savepoint.rollback()
                error_str = str(e)
                if '42P01' not in error_str and 'does not exist' not in error_str.lower():
                    logger.warning(f'Error during {operation_name}: {e}')
        
        # Delete related records
        safe_delete(
            lambda: [db.session.delete(a) for a in ProjectAllocation.query.filter_by(employee_id=employee_id).all()],
            'project allocations'
        )
        safe_delete(
            lambda: [db.session.delete(s) for s in EmployeeSkill.query.filter_by(emp_id=employee_id).all()],
            'employee skills'
        )
        safe_delete(
            lambda: [db.session.delete(a) for a in KRAAssignment.query.filter_by(employee_id=employee_id).all()],
            'KRA assignments'
        )
        safe_delete(
            lambda: [db.session.delete(g) for g in Goal.query.filter_by(employee_id=employee_id).all()],
            'goals'
        )
        safe_delete(
            lambda: [db.session.delete(h) for h in EmployeeHierarchy.query.filter(
                or_(EmployeeHierarchy.manager_id == employee_id, EmployeeHierarchy.employee_id == employee_id)
            ).all()],
            'employee hierarchy'
        )
        safe_delete(
            lambda: [db.session.delete(c) for c in EmployeeCertificate.query.filter_by(emp_id=employee_id).all()],
            'employee certificates'
        )
        safe_delete(
            lambda: [db.session.delete(c) for c in Certificate.query.filter_by(emp_id=employee_id).all()],
            'certificates'
        )
        safe_delete(
            lambda: [setattr(p, 'project_manager_id', None) for p in Project.query.filter_by(project_manager_id=employee_id).all()],
            'projects update'
        )
        safe_delete(
            lambda: [setattr(e, 'project_manager_id', None) for e in Employee.query.filter_by(project_manager_id=employee_id).all()],
            'employee project managers'
        )
        
        # Update subordinates
        subordinates = Employee.query.filter(Employee.reporting_manager_id == employee_id).all()
        for subordinate in subordinates:
            subordinate.reporting_manager_id = None
        
        db.session.commit()
        
        # Delete employee using raw SQL to avoid relationship issues
        try:
            db.session.execute(text('DELETE FROM employees WHERE id = :id'), {'id': employee_id})
            db.session.commit()
        except Exception:
            db.session.rollback()
            db.session.expire_all()
            employee = Employee.query.get(employee_id)
            if employee:
                db.session.delete(employee)
                db.session.commit()
        
        # Audit logging
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', get_jwt_identity())
        user_email = jwt_payload.get('email', get_jwt_identity())
        log_employee_action('DELETE', None, old_values=employee_data, user_name=user_name, user_email=user_email)
        
        # Invalidate caches
        invalidate_filter_caches()
        
        return jsonify({
            'message': 'Employee deleted successfully',
            'deleted_employee_id': employee_id
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error deleting employee: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error deleting employee',
            'code': 'DELETE_ERROR',
            'details': str(e)
        }), 500


@employee_bp.route('/bulk-import', methods=['POST'])
@jwt_required()
@require_permission('workforce-import')
def bulk_import_employees():
    """
    Bulk import employees from Excel file.
    
    OPTIMIZATION: Uses batch processing with chunked commits.
    """
    try:
        analyze_only = request.args.get('analyze', 'false').lower() == 'true'
        
        if 'file' not in request.files:
            return jsonify({'error': 'No file provided', 'code': 'NO_FILE'}), 400
        
        file = request.files['file']
        if file.filename == '':
            return jsonify({'error': 'No file selected', 'code': 'NO_FILE_SELECTED'}), 400
        
        if not file.filename.lower().endswith(('.xlsx', '.xls')):
            return jsonify({'error': 'Only Excel files supported', 'code': 'INVALID_FILE_TYPE'}), 400
        
        # Read Excel file
        try:
            engine = 'xlrd' if file.filename.lower().endswith('.xls') else 'openpyxl'
            df = pd.read_excel(file, engine=engine)
        except Exception as e:
            return jsonify({'error': f'Error reading Excel: {str(e)}', 'code': 'FILE_READ_ERROR'}), 400
        
        if df.empty:
            return jsonify({'error': 'Excel file is empty', 'code': 'EMPTY_FILE'}), 400
        
        # Process data
        processed_data, validation_errors = process_excel_data(df)
        
        try:
            db.session.commit()
        except Exception as e:
            return jsonify({'error': 'Error processing data', 'code': 'PROCESSING_ERROR'}), 500
        
        if validation_errors:
            return jsonify({
                'error': 'Validation errors found',
                'code': 'VALIDATION_ERRORS',
                'details': validation_errors,
                'valid_rows': len(processed_data),
                'total_rows': len(df)
            }), 400
        
        if not processed_data:
            return jsonify({'error': 'No valid data found', 'code': 'NO_VALID_DATA'}), 400
        
        # Analyze data
        analysis_result = _analyze_employee_data(processed_data)
        
        if analyze_only:
            return jsonify(_clean_data_for_json(analysis_result))
        
        # Import based on decisions
        import_decisions = {}
        if 'decisions' in request.form:
            import json
            import_decisions = json.loads(request.form['decisions'])
        
        imported_count, updated_count, skipped_count, import_errors = _process_import(
            processed_data, import_decisions
        )
        
        # Audit logging
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', get_jwt_identity())
        user_email = jwt_payload.get('email', get_jwt_identity())
        log_bulk_import_action(
            action_page="Employee",
            total_count=len(processed_data),
            imported_count=imported_count,
            updated_count=updated_count,
            skipped_count=skipped_count,
            user_name=user_name,
            user_email=user_email
        )
        
        # Invalidate caches
        invalidate_filter_caches()
        
        return jsonify({
            'message': 'Bulk import completed',
            'imported_count': imported_count,
            'updated_count': updated_count,
            'skipped_count': skipped_count,
            'total_processed': len(processed_data),
            'errors': import_errors if import_errors else None
        })
        
    except Exception as e:
        logger.error(f'Error in bulk import: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error during bulk import',
            'code': 'BULK_IMPORT_ERROR',
            'details': str(e)
        }), 500


def _analyze_employee_data(processed_data: List[Dict]) -> Dict:
    """Analyze employee data for duplicates and new entries."""
    new_employees = []
    potential_duplicates = []
    perfect_matches = []
    
    employee_ids = [emp.get('employee_id') for emp in processed_data if emp.get('employee_id')]
    emails = [emp.get('email') for emp in processed_data if emp.get('email')]
    
    existing_employees = {}
    if employee_ids:
        for chunk in [employee_ids[i:i+100] for i in range(0, len(employee_ids), 100)]:
            for emp in Employee.query.filter(Employee.employee_id.in_(chunk)).all():
                existing_employees[emp.employee_id] = emp
    
    if emails:
        for chunk in [emails[i:i+100] for i in range(0, len(emails), 100)]:
            for emp in Employee.query.filter(Employee.email.in_(chunk)).all():
                existing_employees[emp.email] = emp
    
    for employee_data in processed_data:
        employee_id = employee_data.get('employee_id')
        email = employee_data.get('email')
        
        existing = existing_employees.get(employee_id) or existing_employees.get(email)
        
        if existing:
            differences = _compare_employee_data(existing, employee_data)
            if differences:
                potential_duplicates.append({
                    'existing_employee': existing.to_dict(),
                    'import_data': employee_data,
                    'differences': differences,
                    'key': employee_id or email
                })
            else:
                perfect_matches.append({
                    'employee': existing.to_dict(),
                    'key': employee_id or email
                })
        else:
            new_employees.append({
                'employee_data': employee_data,
                'key': employee_id or email
            })
    
    return {
        'new_employees': new_employees,
        'potential_duplicates': potential_duplicates,
        'perfect_matches': perfect_matches,
        'total_processed': len(processed_data),
        'new_count': len(new_employees),
        'duplicate_count': len(potential_duplicates),
        'perfect_match_count': len(perfect_matches)
    }


def _compare_employee_data(existing: Employee, import_data: Dict) -> List[Dict]:
    """Compare existing employee with import data."""
    differences = []
    fields = ['first_name', 'last_name', 'email', 'mobile_number', 'designation',
              'parent_department', 'department', 'city', 'employment_type']
    
    for field in fields:
        existing_value = getattr(existing, field, None)
        import_value = import_data.get(field)
        
        if existing_value != import_value and import_value is not None:
            differences.append({
                'field': field,
                'existing_value': existing_value,
                'import_value': import_value
            })
    
    return differences


def _process_import(processed_data: List[Dict], decisions: Dict) -> tuple:
    """Process import with batch operations."""
    imported_count = 0
    updated_count = 0
    skipped_count = 0
    import_errors = []
    
    employee_ids = [emp.get('employee_id') for emp in processed_data if emp.get('employee_id')]
    emails = [emp.get('email') for emp in processed_data if emp.get('email')]
    
    existing_employees = {}
    if employee_ids:
        for emp in Employee.query.filter(Employee.employee_id.in_(employee_ids)).all():
            existing_employees[emp.employee_id] = emp
    if emails:
        for emp in Employee.query.filter(Employee.email.in_(emails)).all():
            existing_employees[emp.email] = emp
    
    employees_to_create = []
    
    for employee_data in processed_data:
        employee_id = employee_data.get('employee_id')
        email = employee_data.get('email')
        
        existing = existing_employees.get(employee_id) or existing_employees.get(email)
        decision_key = f"{employee_id or email}"
        
        if existing:
            decision = decisions.get(decision_key, 'skip')
            if decision == 'update':
                for field, value in employee_data.items():
                    if hasattr(existing, field) and field != 'id':
                        setattr(existing, field, normalize_value(value, field))
                updated_count += 1
            elif decision == 'create_separate':
                employee_data['employee_id'] = f"{employee_id}_import_{len(employees_to_create) + 1}"
                employees_to_create.append(employee_data)
                imported_count += 1
            else:
                skipped_count += 1
        else:
            decision = decisions.get(decision_key, 'create')
            if decision == 'create':
                employees_to_create.append(employee_data)
                imported_count += 1
            else:
                skipped_count += 1
    
    # Batch create in chunks
    batch_size = 50
    total_created = 0
    for i in range(0, len(employees_to_create), batch_size):
        batch = employees_to_create[i:i + batch_size]
        try:
            for emp_data in batch:
                db.session.add(Employee(**emp_data))
            db.session.commit()
            total_created += len(batch)
        except Exception as e:
            db.session.rollback()
            import_errors.append(f"Batch error: {str(e)}")
            for emp_data in batch:
                try:
                    db.session.add(Employee(**emp_data))
                    db.session.commit()
                    total_created += 1
                except Exception as ind_e:
                    db.session.rollback()
                    import_errors.append(f"Individual error: {str(ind_e)}")
    
    imported_count = total_created
    
    try:
        db.session.commit()
    except Exception as e:
        db.session.rollback()
        import_errors.append(f"Update commit error: {str(e)}")
    
    return imported_count, updated_count, skipped_count, import_errors


def _clean_data_for_json(data):
    """Clean data to remove NaN values."""
    import math
    if isinstance(data, dict):
        return {k: _clean_data_for_json(v) for k, v in data.items()}
    elif isinstance(data, list):
        return [_clean_data_for_json(item) for item in data]
    elif isinstance(data, float) and math.isnan(data):
        return None
    return data
