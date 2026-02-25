"""
Employee service layer — extracted from employee_routes.py.

Provides pure DB/business logic functions that route handlers can call.
Routes become thin wrappers: parse request, call service, return response.

CRITICAL: All return values match the original shapes used by routes exactly.
No API contract changes.
"""
import logging
from datetime import date
from typing import Any, Dict, List, Optional, Set

from sqlalchemy import or_, func, cast, Integer, and_, text
from sqlalchemy.orm import joinedload, selectinload, load_only

from backend_v2.models.models import (
    db, Employee, Department, Designation, Project, ProjectAllocation,
    EmployeeSkill, KRAAssignment, EmployeeHierarchy, EmployeeCertificate,
    Goal
)
from backend_v2.services.audit_service import log_employee_action

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Internal helpers (same logic as the private helpers in employee_routes.py)
# ---------------------------------------------------------------------------

def _parse_filter_set(filter_str: Optional[str]) -> Set[str]:
    """Parse comma-separated filter string into a set of values."""
    if not filter_str:
        return set()
    return {v.strip() for v in filter_str.split(',') if v.strip()}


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


def _build_employee_list_query(include_inactive: bool = False):
    """Build optimized base query for employee list with eager loading."""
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
    """Apply filters to employee query."""
    if status_values := _parse_filter_set(filters.get('status')):
        query = query.filter(Employee.employee_status.in_(status_values))

    if parent_dept_values := _parse_filter_set(filters.get('parent_department')):
        query = query.filter(Employee.parent_department.in_(parent_dept_values))

    if location_values := _parse_filter_set(filters.get('location')):
        query = query.filter(Employee.city.in_(location_values))

    if dept_values := _parse_filter_set(filters.get('department')):
        query = query.join(Department).filter(Department.department_name.in_(dept_values))

    if desig_values := _parse_filter_set(filters.get('designation')):
        query = query.join(Designation).filter(Designation.designation_name.in_(desig_values))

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


def _apply_search(query, search_term: str):
    """Apply search filter across multiple columns."""
    if not search_term:
        return query
    pattern = f'%{search_term}%'
    conditions = [
        Employee.employee_id.ilike(pattern),
        Employee.email.ilike(pattern),
        Employee.first_name.ilike(pattern),
        Employee.last_name.ilike(pattern),
        Employee.city.ilike(pattern),
        Employee.parent_department.ilike(pattern),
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
    return query.order_by(Employee.id)


def serialize_employee_list(employees) -> List[Dict[str, Any]]:
    """Serialize a list of employees using pre-loaded data."""
    result = []
    today = date.today()
    for emp in employees:
        dept = emp.department_rel
        desig = emp.designation_rel
        manager = emp.reporting_manager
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


# ---------------------------------------------------------------------------
# Public service functions
# ---------------------------------------------------------------------------

def get_employee_by_id(employee_id: int) -> Employee:
    """
    Fetch a single employee by primary key with all relationships.
    Raises 404 via get_or_404 if not found.
    """
    return Employee.query.options(
        joinedload(Employee.department_rel),
        joinedload(Employee.designation_rel),
        selectinload(Employee.reporting_manager),
        joinedload(Employee.role)
    ).get_or_404(employee_id)


def get_employees_list(
    filters: Dict[str, Any],
    search: str = '',
    sort_by: str = 'id',
    sort_direction: str = 'asc',
    offset: int = 0,
    limit: Optional[int] = None,
    skip_count: bool = False,
    cursor: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Return a dict compatible with the route response for GET /employees.
    Supports both keyset (cursor) and offset pagination.
    """
    from backend_v2.utils.query_utils import KeysetPaginator, OffsetPaginator

    page_size = limit or 20

    query = _build_employee_list_query()
    query = _apply_filters(query, filters)
    query = _apply_search(query, search)
    query = _apply_sorting(query, sort_by, sort_direction)

    if cursor:
        paginator = KeysetPaginator(Employee, 'id', page_size=page_size)
        result = paginator.paginate(query, cursor=cursor, include_count=not skip_count)
        return {
            'employees': serialize_employee_list(result.items),
            'total': len(result.items),
            'total_count': result.total_count,
            'has_more': result.has_more,
            'next_cursor': result.next_cursor,
        }

    paginator = OffsetPaginator(page_size=page_size)
    result = paginator.paginate(query, offset=offset, limit=limit, skip_count=skip_count)
    employees_data = serialize_employee_list(result['items'])
    return {
        'employees': employees_data,
        'total': len(employees_data),
        'total_count': result['total_count'] if result['total_count'] is not None else len(employees_data),
        'offset': offset,
        'limit': page_size,
        'has_more': result['has_more'],
    }


def get_filter_options() -> Dict[str, Any]:
    """Fetch distinct filter option values for departments, designations, locations, statuses."""
    def get_distinct(col):
        query = db.session.query(col).filter(col.isnot(None), col != '').distinct()
        return sorted([r[0] for r in query.all()], key=str.lower)

    return {
        'parent_departments': get_distinct(Employee.parent_department),
        'departments': sorted([d.department_name for d in Department.query.all()], key=str.lower),
        'locations': get_distinct(Employee.city),
        'designations': sorted([d.designation_name for d in Designation.query.all()], key=str.lower),
        'statuses': ['Active', 'Inactive', 'On Leave'],
        'experience_ranges': ['0-2', '2-5', '5-10', '10+']
    }


def get_minimal_employees() -> List[Dict[str, Any]]:
    """Return id+name+department only — for dropdowns."""
    employees = Employee.query.options(
        load_only(
            Employee.id, Employee.employee_id, Employee.email,
            Employee.first_name, Employee.last_name,
            Employee.parent_department, Employee.department_id
        ),
        joinedload(Employee.department_rel).load_only(Department.department_name),
        joinedload(Employee.designation_rel).load_only(Designation.designation_name)
    ).filter(Employee.employee_status != 'Inactive').all()

    return [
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


def create_employee(data: Dict[str, Any], user_name: str, user_email: str) -> Employee:
    """
    Validate, create, and persist a new Employee.
    Raises ValueError for validation failures.
    Raises Exception for DB errors (caller should rollback).
    """
    from backend_v2.routes.employee_routes import (
        _parse_date_field, _resolve_manager, _resolve_department, _resolve_designation
    )

    # Parse dates
    data['date_of_joining'] = _parse_date_field(data.get('date_of_joining'))
    data['date_of_exit'] = _parse_date_field(data.get('date_of_exit'))

    # Resolve relationships
    data['reporting_manager_id'] = _resolve_manager(data.get('reporting_manager_id'), data.pop('reporting_manager_name', None))
    data['department_id'] = _resolve_department(data.get('department_id'), data.pop('department', None))
    data['designation_id'] = _resolve_designation(data.get('designation_id'), data.pop('designation', None))

    data.setdefault('employee_status', 'Active')

    employee = Employee(**data)
    db.session.add(employee)
    db.session.commit()

    log_employee_action('CREATE', employee, new_values=employee.to_dict(),
                        user_name=user_name, user_email=user_email)
    return employee


def update_employee(employee_id: int, data: Dict[str, Any], user_name: str, user_email: str) -> Employee:
    """
    Partially update an existing Employee.
    Raises 404 if not found, ValueError for validation failures.
    """
    from backend_v2.routes.employee_routes import (
        _parse_date_field, _resolve_manager, _resolve_department, _resolve_designation
    )

    employee = Employee.query.get_or_404(employee_id)
    old_values = {k: getattr(employee, k) for k in data.keys() if hasattr(employee, k) and k != 'id'}

    # Resolve relationships if present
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

    for field, value in data.items():
        if hasattr(employee, field) and field != 'id':
            if value == '' and field in ['date_of_birth', 'date_of_joining', 'reporting_manager_id', 'department_id']:
                value = None
            setattr(employee, field, value)

    db.session.commit()
    log_employee_action('EDIT', employee, old_values=old_values, new_values=data,
                        user_name=user_name, user_email=user_email)
    return employee


def delete_employee(employee_id: int, user_name: str, user_email: str) -> Dict[str, Any]:
    """
    Delete an employee and all related records.
    Returns the deleted employee's data dict for response.
    Raises 404 if not found.
    """
    employee = Employee.query.get_or_404(employee_id)
    employee_data = employee.to_dict()

    def safe_delete_records(query, description):
        try:
            with db.session.begin_nested():
                records = query.all()
                for r in records:
                    db.session.delete(r)
        except Exception as e:
            logger.warning(f"Error deleting {description}: {e}")

    safe_delete_records(ProjectAllocation.query.filter_by(employee_id=employee_id), 'project allocations')
    safe_delete_records(EmployeeSkill.query.filter_by(emp_id=employee_id), 'skills')
    safe_delete_records(KRAAssignment.query.filter_by(employee_id=employee_id), 'KRAs')
    safe_delete_records(Goal.query.filter_by(employee_id=employee_id), 'goals')
    safe_delete_records(
        EmployeeHierarchy.query.filter(
            or_(EmployeeHierarchy.manager_id == employee_id, EmployeeHierarchy.employee_id == employee_id)
        ),
        'hierarchy'
    )
    safe_delete_records(EmployeeCertificate.query.filter_by(emp_id=employee_id), 'certificates')

    # Nullify references
    Project.query.filter_by(project_manager_id=employee_id).update({'project_manager_id': None})
    Employee.query.filter_by(project_manager_id=employee_id).update({'project_manager_id': None})
    Employee.query.filter_by(reporting_manager_id=employee_id).update({'reporting_manager_id': None})

    db.session.commit()

    try:
        db.session.delete(employee)
        db.session.commit()
    except Exception:
        db.session.rollback()
        db.session.execute(text('DELETE FROM employees WHERE id = :id'), {'id': employee_id})
        db.session.commit()

    log_employee_action('DELETE', None, old_values=employee_data,
                        user_name=user_name, user_email=user_email)
    return employee_data
