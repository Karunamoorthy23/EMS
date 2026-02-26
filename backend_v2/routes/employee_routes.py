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
from typing import Dict, List, Any, Optional, Set, Union
from sqlalchemy import or_, func, cast, Integer, and_, text
from sqlalchemy.orm import joinedload, selectinload, load_only

from backend_v2.models.models import (
    db, Employee, Department, Designation, Project, ProjectAllocation,
    EmployeeSkill, KRAAssignment, EmployeeHierarchy, EmployeeCertificate, 
    Goal
)
from backend_v2.middlewares.permission_middleware import require_permission
from backend_v2.services.audit_service import log_employee_action, log_bulk_import_action
from backend_v2.services.excel_service import process_excel_data, normalize_value
from backend_v2.services.morale_service import get_current_user_employee
from backend_v2.utils.cache_utils import get_filter_cache, invalidate_filter_caches
from backend_v2.utils.query_utils import (
    KeysetPaginator, OffsetPaginator,
    get_pagination_params
)
from backend_v2.utils.common import error_response

logger = logging.getLogger(__name__)
employee_bp = Blueprint('employees_v2', __name__)

# Cache instance for filter options
_cache = get_filter_cache()


# --- Helper Functions ---

def _parse_filter_set(filter_str: Optional[str]) -> Set[str]:
    """Parse comma-separated filter string into a set of values."""
    if not filter_str:
        return set()
    return {v.strip() for v in filter_str.split(',') if v.strip()}


def _resolve_department(dept_id: Optional[Union[int, str]], dept_name: Optional[str]) -> Optional[int]:
    """
    Resolve department ID from ID or Name, creating if necessary.
    Returns None if neither ID nor Name is provided.
    Raises ValueError if ID is invalid.
    """
    if dept_id:
        dept = Department.query.get(dept_id)
        if not dept:
            raise ValueError(f"Invalid department_id: {dept_id}")
        return dept.department_id
    
    if dept_name:
        name = dept_name.strip()
        # Case-insensitive lookup to prevent duplicates
        dept = Department.query.filter(
            func.lower(Department.department_name) == func.lower(name)
        ).first()
        
        if not dept:
            dept = Department(department_name=name)
            db.session.add(dept)
            db.session.flush()
        return dept.department_id
    
    return None


def _resolve_designation(desig_id: Optional[Union[int, str]], desig_name: Optional[str]) -> Optional[int]:
    """
    Resolve designation ID from ID or Name, creating if necessary.
    Returns None if neither ID nor Name is provided.
    Raises ValueError if ID is invalid.
    """
    if desig_id:
        desig = Designation.query.get(desig_id)
        if not desig:
            raise ValueError(f"Invalid designation_id: {desig_id}")
        return desig.designation_id
    
    if desig_name:
        name = desig_name.strip()
        desig = Designation.query.filter(
            func.lower(Designation.designation_name) == func.lower(name)
        ).first()
        
        if not desig:
            desig = Designation(designation_name=name)
            db.session.add(desig)
            db.session.flush()
        return desig.designation_id
    
    return None


def _find_manager_by_name(manager_name: str) -> Optional[Employee]:
    """Helper to find manager by name using multiple strategies."""
    if not manager_name:
        return None
        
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
        func.lower(func.concat(Employee.first_name, ' ', Employee.last_name)) == func.lower(manager_name)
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


def _resolve_manager(manager_id: Optional[Union[int, str]], manager_name: Optional[str]) -> Optional[int]:
    """
    Resolve manager ID from ID or Name.
    Raises ValueError if ID/Name is invalid or not found.
    """
    if manager_id:
        try:
            m_id = int(manager_id)
            manager = Employee.query.get(m_id)
            if not manager:
                raise ValueError("Invalid reporting_manager_id")
            return m_id
        except (ValueError, TypeError):
             raise ValueError("Invalid reporting_manager_id format")

    if manager_name:
        manager = _find_manager_by_name(manager_name.strip())
        if not manager:
             raise ValueError(f"Reporting manager '{manager_name}' not found")
        return manager.id
    
    return None


def _parse_date_field(date_val: Any) -> Optional[date]:
    """Parse date string to date object, returning None if empty."""
    if not date_val:
        return None
    if isinstance(date_val, (date, datetime)):
        return date_val if isinstance(date_val, date) else date_val.date()
    if isinstance(date_val, str) and date_val.strip():
        try:
            return datetime.strptime(date_val.strip(), '%Y-%m-%d').date()
        except ValueError:
            raise ValueError("Invalid date format. Use YYYY-MM-DD")
    return None


def _build_employee_list_query(include_inactive: bool = False):
    """
    Build optimized base query for employee list with eager loading.
    """
    query = Employee.query.options(
        joinedload(Employee.department_rel).load_only(Department.department_name),
        joinedload(Employee.designation_rel).load_only(Designation.designation_name),
        joinedload(Employee.reporting_manager).load_only(Employee.first_name, Employee.last_name),
        selectinload(Employee.project_allocations).options(
            joinedload(ProjectAllocation.project).load_only(Project.name)
        )
    )
    
    if not include_inactive:
        query = query.filter(Employee.employee_status != 'Inactive')
    
    return query


def _apply_filters(query, filters: Dict[str, Any]):
    """
    Apply filters to employee query using guard clauses and set-based lookups.
    """
    # Simple column filters
    if status_values := _parse_filter_set(filters.get('status')):
        query = query.filter(Employee.employee_status.in_(status_values))
    
    if parent_dept_values := _parse_filter_set(filters.get('parent_department')):
        query = query.filter(Employee.parent_department.in_(parent_dept_values))
    
    if location_values := _parse_filter_set(filters.get('location')):
        query = query.filter(Employee.city.in_(location_values))
    
    # Relationship filters
    if dept_values := _parse_filter_set(filters.get('department')):
        query = query.join(Department).filter(Department.department_name.in_(dept_values))
            
    if desig_values := _parse_filter_set(filters.get('designation')):
        query = query.join(Designation).filter(Designation.designation_name.in_(desig_values))
    
    # Complex filters
    if exp_filter := filters.get('experience'):
        exp_conditions = list(_parse_experience_filter(exp_filter))
        if exp_conditions:
            query = query.filter(or_(*exp_conditions))
    
    if project_filter := filters.get('project'):
        project_names = _parse_filter_set(project_filter)
        if project_names:
            employee_ids_subq = db.session.query(ProjectAllocation.employee_id).join(
                Project, ProjectAllocation.project_id == Project.id
            ).filter(
                Project.name.in_(project_names),
                ProjectAllocation.status == 'Active'
            ).distinct().subquery()
            
            query = query.filter(Employee.id.in_(employee_ids_subq))
    
    return query


def _parse_experience_filter(exp_filter: str):
    """Generator to parse experience filter ranges."""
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
    """Apply search filter across multiple columns."""
    if not search_term:
        return query
    
    pattern = f'%{search_term}%'
    
    # Build search conditions - indexed columns first
    conditions = [
        Employee.employee_id.ilike(pattern),
        Employee.email.ilike(pattern),
        Employee.first_name.ilike(pattern),
        Employee.last_name.ilike(pattern),
        Employee.city.ilike(pattern),
        Employee.parent_department.ilike(pattern),
        # Full name search
        func.concat(
            func.coalesce(Employee.first_name, ''), ' ', func.coalesce(Employee.last_name, '')
        ).ilike(pattern)
    ]
    
    return query.filter(or_(*conditions))


def _apply_sorting(query, sort_by: str, sort_direction: str):
    """Apply sorting with natural sort for employee_id."""
    direction = 'desc' if sort_direction.lower() == 'desc' else 'asc'
    
    sort_map = {
        'name': lambda: func.concat(
            func.coalesce(Employee.first_name, ''), ' ', func.coalesce(Employee.last_name, '')
        ),
        'total_experience': lambda: Employee.total_experience,
        'parent_department': lambda: Employee.parent_department,
    }
    
    if sort_by == 'employee_id':
        # Natural sort for employee_id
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
    
    # Always add ID as secondary sort for consistency
    return query.order_by(Employee.id)


def _serialize_employee_list(employees) -> List[Dict[str, Any]]:
    """Serialize a list of employees using pre-loaded data."""
    result = []
    today = date.today()
    
    for emp in employees:
        dept = emp.department_rel
        desig = emp.designation_rel
        manager = emp.reporting_manager
        
        # Process active allocations
        current_projects = []
        for alloc in emp.project_allocations:
            if alloc.status == 'Active' and alloc.start_date <= today and (alloc.end_date is None or alloc.end_date >= today):
                current_projects.append({
                    'id': alloc.project_id,
                    'name': alloc.project.name if alloc.project else 'Unknown',
                    'allocation_percentage': alloc.allocation_percentage,
                    'role': alloc.role,
                    'status': alloc.status,
                    'start_date': alloc.start_date.isoformat() if alloc.start_date else None,
                    'end_date': alloc.end_date.isoformat() if alloc.end_date else None
                })
        
        result.append({
            'id': emp.id,
            'employee_id': emp.employee_id,
            'first_name': emp.first_name,
            'last_name': emp.last_name,
            'email': emp.email,
            'mobile_number': emp.mobile_number,
            'date_of_birth': emp.date_of_birth.isoformat() if emp.date_of_birth else None,
            'parent_department': emp.parent_department,
            'department': dept.department_name if dept else None,
            'department_id': emp.department_id,
            'designation': desig.designation_name if desig else None,
            'designation_id': emp.designation_id,
            'city': emp.city,
            'employee_status': emp.employee_status,
            'employment_type': emp.employment_type,
            'photo': emp.photo,
            'total_experience': float(emp.total_experience) if emp.total_experience else None,
            'current_experience': float(emp.current_experience) if emp.current_experience else None,
            'date_of_joining': emp.date_of_joining.isoformat() if emp.date_of_joining else None,
            'reporting_manager_id': emp.reporting_manager_id,
            'reporting_manager_name': f"{manager.first_name} {manager.last_name}".strip() if manager else None,
            'current_projects': current_projects
        })
    return result


# --- Routes ---

@employee_bp.route('', methods=['GET'])
@jwt_required()
def get_employees():
    """Get employees with optimized pagination, search, and filtering."""
    try:
        offset, limit, skip_count = get_pagination_params()
        search = request.args.get('search', '').strip()
        cursor = request.args.get('cursor')
        page_size = limit or 20
        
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
        
        query = _build_employee_list_query()
        query = _apply_filters(query, filters)
        query = _apply_search(query, search)
        query = _apply_sorting(query, sort_by, sort_direction)

        # Apply team_filter: direct-reports (my direct reports) or project-teams (employees in projects I manage)
        team_filter = request.args.get('team_filter')
        if team_filter in ('direct-reports', 'project-teams'):
            claims = get_jwt() or {}
            user_email = claims.get('email') or get_jwt_identity()
            if user_email:
                current_employee = get_current_user_employee(user_email)
                if current_employee:
                    if team_filter == 'direct-reports':
                        query = query.filter(Employee.reporting_manager_id == current_employee.id)
                    else:
                        projects = Project.query.filter_by(project_manager_id=current_employee.id).all()
                        project_ids = [p.id for p in projects]
                        if project_ids:
                            allocations = ProjectAllocation.query.filter(
                                ProjectAllocation.project_id.in_(project_ids),
                                ProjectAllocation.status == 'Active'
                            ).all()
                            employee_ids = list(set(a.employee_id for a in allocations if a.employee_id))
                            if employee_ids:
                                query = query.filter(Employee.id.in_(employee_ids))
                            else:
                                query = query.filter(Employee.id == -1)
                        else:
                            query = query.filter(Employee.id == -1)
                else:
                    query = query.filter(Employee.id == -1)
            else:
                query = query.filter(Employee.id == -1)

        if cursor:
            paginator = KeysetPaginator(Employee, 'id', page_size=page_size)
            result = paginator.paginate(query, cursor=cursor, include_count=not skip_count)
            
            return jsonify({
                'employees': _serialize_employee_list(result.items),
                'total': len(result.items),
                'total_count': result.total_count,
                'has_more': result.has_more,
                'next_cursor': result.next_cursor,
            })
        
        # When no limit/offset provided, return all employees (e.g. for utilization view)
        if limit is None and offset == 0:
            items = query.all()
            employees_data = _serialize_employee_list(items)
            return jsonify({
                'employees': employees_data,
                'total': len(employees_data),
                'total_count': len(employees_data),
            })
        
        paginator = OffsetPaginator(page_size=page_size)
        result = paginator.paginate(query, offset=offset, limit=limit, skip_count=skip_count)
        employees_data = _serialize_employee_list(result['items'])
        
        return jsonify({
            'employees': employees_data,
            'total': len(employees_data),
            'total_count': result['total_count'] if result['total_count'] is not None else len(employees_data),
            'offset': offset,
            'limit': page_size,
            'has_more': result['has_more']
        })
        
    except Exception as e:
        logger.error(f'Error fetching employees: {str(e)}', exc_info=True)
        return error_response('Error fetching employees', 'FETCH_ERROR', 500)


@employee_bp.route('/filter-options', methods=['GET'])
@jwt_required()
def get_employee_filter_options():
    """Get filter options with caching."""
    cache_key = 'employee_filter_options'
    cached_result = _cache.get(cache_key)
    if cached_result:
        return jsonify(cached_result)
    
    try:
        def get_distinct(model, col):
            query = db.session.query(col).filter(col.isnot(None), col != '').distinct()
            return sorted([r[0] for r in query.all()], key=str.lower)
        
        result = {
            'parent_departments': get_distinct(Employee, Employee.parent_department),
            'departments': sorted([d.department_name for d in Department.query.all()], key=str.lower),
            'locations': get_distinct(Employee, Employee.city),
            'designations': sorted([d.designation_name for d in Designation.query.all()], key=str.lower),
            'statuses': ['Active', 'Inactive', 'On Leave'],
            'experience_ranges': ['0-2', '2-5', '5-10', '10+']
        }
        
        _cache.set(cache_key, result, ttl=300)
        return jsonify(result)
        
    except Exception as e:
        logger.error(f'Error fetching filter options: {str(e)}', exc_info=True)
        return error_response('Error fetching filter options', 'FETCH_ERROR', 500)


@employee_bp.route('/minimal', methods=['GET'])
@jwt_required()
def get_employees_minimal():
    """Get minimal employee data for dropdowns."""
    cache_key = 'employees_minimal'
    cached_result = _cache.get(cache_key)
    if cached_result:
        return jsonify(cached_result)
    
    try:
        employees = Employee.query.options(
            load_only(
                Employee.id, Employee.employee_id, Employee.email,
                Employee.first_name, Employee.last_name,
                Employee.parent_department, Employee.department_id
            ),
            joinedload(Employee.department_rel).load_only(Department.department_name),
            joinedload(Employee.designation_rel).load_only(Designation.designation_name)
        ).filter(Employee.employee_status != 'Inactive').all()
        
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
        
        result = {'employees': employees_data, 'total': len(employees_data)}
        _cache.set(cache_key, result, ttl=300)
        return jsonify(result)
        
    except Exception as e:
        logger.error(f'Error fetching minimal employees: {str(e)}', exc_info=True)
        return error_response('Error fetching employees', 'FETCH_ERROR', 500)


@employee_bp.route('/utilization/weekly-average', methods=['GET'])
@jwt_required()
def get_weekly_average_utilization():
    """Get average utilization of all Active employees for the current week."""
    try:
        today = date.today()
        # Week start: Sunday (weekday 6 in Python, 0=Monday)
        days_since_sunday = (today.weekday() + 1) % 7
        week_start = today - timedelta(days=days_since_sunday)
        week_end = week_start + timedelta(days=6)
        calculated_till = min(today, week_end)

        active_employee_ids = [
            e.id for e in Employee.query.filter(Employee.employee_status == 'Active')
            .with_entities(Employee.id).all()
        ]

        if not active_employee_ids:
            return jsonify({
                'week_start': week_start.isoformat(),
                'week_end': week_end.isoformat(),
                'calculated_till': calculated_till.isoformat(),
                'avg_utilization': 0.0
            }), 200

        allocations = ProjectAllocation.query.filter(
            ProjectAllocation.employee_id.in_(active_employee_ids),
            ProjectAllocation.status == 'Active',
            ProjectAllocation.start_date <= calculated_till,
            or_(
                ProjectAllocation.end_date >= week_start,
                ProjectAllocation.end_date.is_(None)
            )
        ).with_entities(ProjectAllocation.employee_id, ProjectAllocation.allocation_percentage).all()

        employee_utilization = {}
        for emp_id, pct in allocations:
            employee_utilization[emp_id] = employee_utilization.get(emp_id, 0) + (pct or 0)

        total_utilization = sum(employee_utilization.get(eid, 0) for eid in active_employee_ids)
        avg_utilization = round(total_utilization / len(active_employee_ids), 1)

        return jsonify({
            'week_start': week_start.isoformat(),
            'week_end': week_end.isoformat(),
            'calculated_till': calculated_till.isoformat(),
            'avg_utilization': avg_utilization
        }), 200

    except Exception as e:
        logger.error(f'Error fetching utilization: {str(e)}', exc_info=True)
        return error_response('Failed to fetch weekly average utilization', 'FETCH_ERROR', 500)


@employee_bp.route('/<int:employee_id>', methods=['GET'])
@jwt_required()
def get_employee(employee_id: int):
    """Get single employee with all relationships."""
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
        return error_response('Employee not found', 'EMPLOYEE_NOT_FOUND', 404)


@employee_bp.route('/count', methods=['GET'])
@jwt_required()
def get_employees_count():
    try:
        count = Employee.query.count()
        return jsonify({'count': count}), 200
    except Exception as e:
        logger.error(f'Error fetching employee count: {str(e)}')
        return error_response('Error fetching count', 'FETCH_ERROR', 500)


@employee_bp.route('/roles', methods=['GET'])
@jwt_required()
def get_employee_roles():
    cache_key = 'employee_roles'
    cached_result = _cache.get(cache_key)
    if cached_result:
        return jsonify(cached_result)
    
    try:
        roles = sorted([d.designation_name for d in Designation.query.all() if d.designation_name], key=str.lower)
        result = {'roles': roles, 'total': len(roles)}
        _cache.set(cache_key, result, ttl=300)
        return jsonify(result)
    except Exception as e:
        logger.error(f'Error fetching employee roles: {str(e)}', exc_info=True)
        return error_response('Error fetching employee roles', 'FETCH_ERROR', 500)


@employee_bp.route('/brief', methods=['GET'])
@jwt_required()
def get_employees_brief():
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
        return jsonify({'employees': employees_data, 'total': len(employees_data)})
    except Exception as e:
        logger.error(f'Error fetching brief employees: {str(e)}', exc_info=True)
        return error_response('Error fetching employees', 'FETCH_ERROR', 500)


@employee_bp.route('/filter-cascading', methods=['GET'])
@jwt_required()
def get_filter_cascading():
    cache_key = 'filter_cascading'
    cached_result = _cache.get(cache_key)
    if cached_result:
        return jsonify(cached_result)
    
    try:
        parent_dept_departments = {}
        parent_dept_roles = {}
        dept_roles = {}
        
        # Populate dept_roles
        all_query = db.session.query(Department.department_name, Designation.designation_name)\
            .select_from(Employee)\
            .outerjoin(Department, Employee.department_id == Department.department_id)\
            .outerjoin(Designation, Employee.designation_id == Designation.designation_id)\
            .distinct().all()
        
        for dept_name, role_name in all_query:
            if dept_name:
                dept_roles.setdefault(dept_name, set()).add(role_name) if role_name else None

        # Populate parent mappings
        parent_query = db.session.query(
            Employee.parent_department, Department.department_name, Designation.designation_name
        ).outerjoin(Department, Employee.department_id == Department.department_id)\
         .outerjoin(Designation, Employee.designation_id == Designation.designation_id)\
         .filter(Employee.parent_department.isnot(None), Employee.parent_department != '').distinct().all()
        
        for parent_dept, dept_name, role_name in parent_query:
            if not parent_dept:
                continue
            if dept_name:
                parent_dept_departments.setdefault(parent_dept, set()).add(dept_name)
            if role_name:
                parent_dept_roles.setdefault(parent_dept, set()).add(role_name)
        
        result = {
            'parent_department_departments': {k: sorted(list(v), key=str.lower) for k, v in parent_dept_departments.items()},
            'parent_department_roles': {k: sorted(list(v), key=str.lower) for k, v in parent_dept_roles.items()},
            'department_roles': {k: sorted(list(v), key=str.lower) for k, v in dept_roles.items()}
        }
        _cache.set(cache_key, result, ttl=300)
        return jsonify(result)
        
    except Exception as e:
        logger.error(f'Error fetching filter cascading: {str(e)}', exc_info=True)
        return error_response('Error fetching filter cascading', 'FETCH_ERROR', 500)


@employee_bp.route('/locations', methods=['GET'])
@jwt_required()
def get_work_locations():
    cache_key = 'work_locations'
    cached_result = _cache.get(cache_key)
    if cached_result:
        return jsonify(cached_result)
    
    try:
        locations = db.session.query(Employee.city).filter(Employee.city.isnot(None), Employee.city != '').distinct().all()
        if not locations:
            locations = db.session.query(Employee.work_location_state).filter(
                Employee.work_location_state.isnot(None), Employee.work_location_state != ''
            ).distinct().all()
            
        location_list = sorted([loc[0] for loc in locations if loc[0]], key=str.lower)
        result = {'locations': location_list, 'total': len(location_list)}
        
        _cache.set(cache_key, result, ttl=300)
        return jsonify(result)
        
    except Exception as e:
        logger.error(f'Error fetching locations: {str(e)}', exc_info=True)
        return error_response('Error fetching locations', 'FETCH_ERROR', 500)


@employee_bp.route('', methods=['POST'])
@jwt_required()
@require_permission('workforce-employees-add')
def create_employee():
    """Create a new employee with optimized validation."""
    try:
        data = request.get_json()
        if not data:
            return error_response('No data provided', 'NO_DATA', 400)

        # Validation
        for field in ['first_name', 'last_name', 'email', 'employee_id']:
            if not data.get(field):
                return error_response(f'{field} is required', 'MISSING_FIELD', 400)

        if Employee.query.filter(or_(Employee.email == data['email'], Employee.employee_id == data['employee_id'])).first():
            return error_response('Employee already exists', 'DUPLICATE_EMPLOYEE', 400)

        # Parse Dates
        try:
            data['date_of_joining'] = _parse_date_field(data.get('date_of_joining'))
            data['date_of_exit'] = _parse_date_field(data.get('date_of_exit'))
        except ValueError as e:
            return error_response(str(e), 'INVALID_DATE_FORMAT', 400)

        # Resolve Relationships
        try:
            data['reporting_manager_id'] = _resolve_manager(data.get('reporting_manager_id'), data.pop('reporting_manager_name', None))
            data['department_id'] = _resolve_department(data.get('department_id'), data.pop('department', None))
            data['designation_id'] = _resolve_designation(data.get('designation_id'), data.pop('designation', None))
        except ValueError as e:
            return error_response(str(e), 'VALIDATION_ERROR', 400)

        data.setdefault('employee_status', 'Active')
        
        employee = Employee(**data)
        db.session.add(employee)
        db.session.commit()
        
        # Audit
        jwt_data = get_jwt()
        log_employee_action('CREATE', employee, new_values=employee.to_dict(), 
                          user_name=jwt_data.get('name', get_jwt_identity()), user_email=jwt_data.get('email', get_jwt_identity()))
        invalidate_filter_caches()
        
        return jsonify({'message': 'Employee created successfully', 'employee': employee.to_dict()}), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error creating employee: {str(e)}', exc_info=True)
        return error_response('Error creating employee', 'CREATE_ERROR', 500, details=str(e))


@employee_bp.route('/<int:employee_id>', methods=['PUT'])
@jwt_required()
@require_permission('workforce-employees-edit')
def update_employee(employee_id: int):
    """Update employee with optimized validation."""
    try:
        employee = Employee.query.get_or_404(employee_id)
        data = request.get_json()
        if not data:
            return error_response('No data provided', 'NO_DATA', 400)
        
        old_values = {k: getattr(employee, k) for k in data.keys() if hasattr(employee, k) and k != 'id'}
        
        # Resolve Relationships
        try:
            if 'department' in data or 'department_id' in data:
                 data['department_id'] = _resolve_department(data.get('department_id'), data.pop('department', None))
            if 'designation' in data or 'designation_id' in data:
                 data['designation_id'] = _resolve_designation(data.get('designation_id'), data.pop('designation', None))
            if 'reporting_manager_name' in data or 'reporting_manager_id' in data:
                 data['reporting_manager_id'] = _resolve_manager(data.get('reporting_manager_id'), data.pop('reporting_manager_name', None))
            
            if 'date_of_joining' in data:
                 data['date_of_joining'] = _parse_date_field(data.get('date_of_joining'))
            if 'date_of_exit' in data:
                 data['date_of_exit'] = _parse_date_field(data.get('date_of_exit'))

        except ValueError as e:
            return error_response(str(e), 'VALIDATION_ERROR', 400)

        # Update Fields
        for field, value in data.items():
            if hasattr(employee, field) and field != 'id':
                if value == '' and field in ['date_of_birth', 'date_of_joining', 'reporting_manager_id', 'department_id']:
                    value = None
                setattr(employee, field, value)
        
        db.session.commit()
        
        # Audit
        jwt_data = get_jwt()
        log_employee_action('EDIT', employee, old_values=old_values, new_values=data, 
                          user_name=jwt_data.get('name', get_jwt_identity()), user_email=jwt_data.get('email', get_jwt_identity()))
        invalidate_filter_caches()
        
        return jsonify({'message': 'Employee updated successfully', 'employee': employee.to_dict()})
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating employee: {str(e)}', exc_info=True)
        return error_response('Error updating employee', 'UPDATE_ERROR', 500, details=str(e))


@employee_bp.route('/<int:employee_id>', methods=['DELETE'])
@jwt_required()
@require_permission('workforce-employees-delete')
def delete_employee(employee_id: int):
    """Delete employee and related records using safe delete helpers."""
    try:
        employee = Employee.query.get_or_404(employee_id)
        employee_data = employee.to_dict()
        
        def safe_delete_records(query, description):
            """Execute bulk delete with safe commit."""
            try:
                with db.session.begin_nested():
                    # Fetch all first to properly cascade if needed by ORM, or just delete
                    # Using fetch + delete to ensure ORM events trigger if any, though bulk delete is faster
                    # For safety in this existing codebase, we stick to fetching.
                    records = query.all()
                    for r in records:
                        db.session.delete(r)
            except Exception as e:
                logger.warning(f"Error deleting {description}: {e}")

        # Delete related
        safe_delete_records(ProjectAllocation.query.filter_by(employee_id=employee_id), 'project allocations')
        safe_delete_records(EmployeeSkill.query.filter_by(emp_id=employee_id), 'skills')
        safe_delete_records(KRAAssignment.query.filter_by(employee_id=employee_id), 'KRAs')
        safe_delete_records(Goal.query.filter_by(employee_id=employee_id), 'goals')
        safe_delete_records(EmployeeHierarchy.query.filter(or_(EmployeeHierarchy.manager_id == employee_id, EmployeeHierarchy.employee_id == employee_id)), 'hierarchy')
        safe_delete_records(EmployeeCertificate.query.filter_by(emp_id=employee_id), 'certificates')
        
        # Nullify references
        Project.query.filter_by(project_manager_id=employee_id).update({'project_manager_id': None})
        Employee.query.filter_by(project_manager_id=employee_id).update({'project_manager_id': None})
        Employee.query.filter_by(reporting_manager_id=employee_id).update({'reporting_manager_id': None})
        
        db.session.commit()

        # Delete Employee
        try:
            db.session.delete(employee)
            db.session.commit()
        except Exception:
            db.session.rollback()
            # Fallback to raw SQL if ORM stuck
            db.session.execute(text('DELETE FROM employees WHERE id = :id'), {'id': employee_id})
            db.session.commit()
            
        # Audit
        jwt_data = get_jwt()
        log_employee_action('DELETE', None, old_values=employee_data, 
                          user_name=jwt_data.get('name', get_jwt_identity()), user_email=jwt_data.get('email', get_jwt_identity()))
        invalidate_filter_caches()
        
        return jsonify({'message': 'Employee deleted successfully', 'deleted_employee_id': employee_id})
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error deleting employee: {str(e)}', exc_info=True)
        return error_response('Error deleting employee', 'DELETE_ERROR', 500, details=str(e))


# --- Bulk Import Logic ---

def _compare_employee_data(existing: Employee, import_data: Dict) -> List[Dict]:
    """Compare existing employee with import data."""
    differences = []
    fields = ['first_name', 'last_name', 'email', 'mobile_number', 'designation',
              'parent_department', 'department', 'city', 'employment_type']
    
    for field in fields:
        existing_value = getattr(existing, field, None)
        import_value = import_data.get(field)
        if existing_value != import_value and import_value is not None:
            differences.append({'field': field, 'existing_value': existing_value, 'import_value': import_value})
    return differences


def _analyze_employee_data(processed_data: List[Dict]) -> Dict:
    """Analyze employee data for duplicates and new entries."""
    new_employees, potential_duplicates, perfect_matches = [], [], []
    
    # Batch fetch existing
    employee_ids = {emp.get('employee_id') for emp in processed_data if emp.get('employee_id')}
    emails = {emp.get('email') for emp in processed_data if emp.get('email')}
    
    existing_map = {}
    if employee_ids:
        existing_map.update({e.employee_id: e for e in Employee.query.filter(Employee.employee_id.in_(employee_ids)).all()})
    if emails:
        existing_map.update({e.email: e for e in Employee.query.filter(Employee.email.in_(emails)).all()})
        
    for data in processed_data:
        emp_id, email = data.get('employee_id'), data.get('email')
        existing = existing_map.get(emp_id) or existing_map.get(email)
        
        key = emp_id or email
        if existing:
            diffs = _compare_employee_data(existing, data)
            if diffs:
                potential_duplicates.append({'existing_employee': existing.to_dict(), 'import_data': data, 'differences': diffs, 'key': key})
            else:
                perfect_matches.append({'employee': existing.to_dict(), 'key': key})
        else:
            new_employees.append({'employee_data': data, 'key': key})
            
    return {
        'new_employees': new_employees,
        'potential_duplicates': potential_duplicates,
        'perfect_matches': perfect_matches,
        'total_processed': len(processed_data),
        'new_count': len(new_employees),
        'duplicate_count': len(potential_duplicates),
        'perfect_match_count': len(perfect_matches)
    }


def _process_import(processed_data: List[Dict], decisions: Dict) -> tuple:
    """Process import with batch operations."""
    imported_count, updated_count, skipped_count = 0, 0, 0
    import_errors, employees_to_create = [], []
    
    # Pre-fetch existing
    employee_ids = {emp.get('employee_id') for emp in processed_data if emp.get('employee_id')}
    emails = {emp.get('email') for emp in processed_data if emp.get('email')}
    existing_map = {}
    
    if employee_ids:
        existing_map.update({e.employee_id: e for e in Employee.query.filter(Employee.employee_id.in_(employee_ids)).all()})
    if emails:
        existing_map.update({e.email: e for e in Employee.query.filter(Employee.email.in_(emails)).all()})
    
    for data in processed_data:
        emp_id, email = data.get('employee_id'), data.get('email')
        existing = existing_map.get(emp_id) or existing_map.get(email)
        key = f"{emp_id or email}"
        
        decision = decisions.get(key, 'skip' if existing else 'create')
        
        if existing and decision == 'update':
            for k, v in data.items():
                if hasattr(existing, k) and k != 'id':
                    setattr(existing, k, normalize_value(v, k))
            updated_count += 1
        elif (existing and decision == 'create_separate') or (not existing and decision == 'create'):
            if decision == 'create_separate':
                data['employee_id'] = f"{emp_id}_import_{len(employees_to_create)+1}"
            employees_to_create.append(data)
            imported_count += 1
        else:
            skipped_count += 1
            
    # Batch insert
    if employees_to_create:
        try:
            db.session.bulk_insert_mappings(Employee, employees_to_create)
            db.session.commit()
        except Exception as e:
            db.session.rollback()
            import_errors.append(f"Batch insert error: {str(e)}")
            # Fallback to individual
            for emp_data in employees_to_create:
                try:
                    db.session.add(Employee(**emp_data))
                    db.session.commit()
                except Exception as ie:
                    db.session.rollback()
                    import_errors.append(f"Error importing {emp_data.get('employee_id')}: {str(ie)}")

    try:
        db.session.commit() # Commit updates
    except Exception as e:
        db.session.rollback()
        import_errors.append(f"Update commit error: {str(e)}")

    return imported_count, updated_count, skipped_count, import_errors


def _clean_data_for_json(data):
    """Recursively remove NaNs from data."""
    import math
    if isinstance(data, dict):
        return {k: _clean_data_for_json(v) for k, v in data.items()}
    elif isinstance(data, list):
        return [_clean_data_for_json(i) for i in data]
    elif isinstance(data, float) and math.isnan(data):
        return None
    return data


@employee_bp.route('/bulk-import', methods=['POST'])
@jwt_required()
@require_permission('workforce-import')
def bulk_import_employees():
    """Bulk import employees from Excel file."""
    try:
        analyze_only = request.args.get('analyze', 'false').lower() == 'true'
        if 'file' not in request.files:
            return error_response('No file provided', 'NO_FILE', 400)

        file = request.files['file']
        if not file.filename.lower().endswith(('.xlsx', '.xls')):
            return error_response('Only Excel files supported', 'INVALID_FILE_TYPE', 400)

        try:
            engine = 'xlrd' if file.filename.lower().endswith('.xls') else 'openpyxl'
            df = pd.read_excel(file, engine=engine)
        except Exception as e:
            return error_response(f'Error reading Excel: {str(e)}', 'FILE_READ_ERROR', 400)

        if df.empty:
            return error_response('Excel file is empty', 'EMPTY_FILE', 400)

        processed_data, validation_errors = process_excel_data(df)
        if validation_errors:
            return error_response('Validation errors', 'VALIDATION_ERRORS', 400, details=validation_errors)
        if not processed_data:
            return error_response('No valid data found', 'NO_VALID_DATA', 400)
            
        analysis_result = _analyze_employee_data(processed_data)
        if analyze_only:
            return jsonify(_clean_data_for_json(analysis_result))
            
        import_decisions = {}
        if 'decisions' in request.form:
            import json
            import_decisions = json.loads(request.form['decisions'])
            
        stats = _process_import(processed_data, import_decisions)
        
        jwt_data = get_jwt()
        log_bulk_import_action('Employee', len(processed_data), *stats[:3], 
                             user_name=jwt_data.get('name', get_jwt_identity()), user_email=jwt_data.get('email', get_jwt_identity()))
        invalidate_filter_caches()
        
        return jsonify({
            'message': 'Bulk import completed',
            'imported_count': stats[0], 'updated_count': stats[1], 'skipped_count': stats[2],
            'total_processed': len(processed_data), 'errors': stats[3] or None
        })
        
    except Exception as e:
        logger.error(f'Error in bulk import: {str(e)}', exc_info=True)
        return error_response('Error during bulk import', 'BULK_IMPORT_ERROR', 500, details=str(e))
