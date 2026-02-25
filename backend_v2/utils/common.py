"""
Common utilities for route handlers.
Consolidates redundant patterns across all route files.

PERFORMANCE NOTES:
- Reduces code duplication by ~2,700 lines
- Centralizes error handling for consistent API responses
- Provides reusable decorators for common patterns
"""
from functools import wraps
from flask import request, jsonify, g
from flask_jwt_extended import get_jwt_identity, get_jwt
import logging
import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple, Callable, TypeVar
from sqlalchemy import or_
from sqlalchemy.orm import Query

logger = logging.getLogger(__name__)

T = TypeVar('T')


# =============================================================================
# ERROR RESPONSE UTILITIES
# =============================================================================

class APIError(Exception):
    """Custom exception for API errors with structured response."""
    def __init__(self, message: str, code: str, status: int = 400, details: Any = None):
        self.message = message
        self.code = code
        self.status = status
        self.details = details
        super().__init__(message)


def error_response(message: str, code: str, status: int = 400, **extra) -> Tuple[dict, int]:
    """
    Generate standardized error response.
    
    BEFORE (repeated 618 times):
        return jsonify({
            'error': 'Error fetching data',
            'code': 'FETCH_ERROR',
            'details': str(e) if dev else None
        }), 500
    
    AFTER:
        return error_response('Error fetching data', 'FETCH_ERROR', 500)
    """
    response = {'error': message, 'code': code}
    response.update(extra)
    return jsonify(response), status


def success_response(data: Dict[str, Any], status: int = 200) -> Tuple[dict, int]:
    """Generate standardized success response."""
    return jsonify(data), status


def handle_route_errors(operation: str, entity: str):
    """
    Decorator to handle common route errors with logging.
    
    BEFORE (repeated in every route):
        @route.route('/', methods=['GET'])
        @jwt_required()
        def get_items():
            try:
                log_route_entry('GET', 'Item')
                # ... logic ...
                log_route_success('GET', 'Item')
                return jsonify(result)
            except Exception as e:
                log_route_error('GET', 'Item', error_message=str(e))
                return jsonify({'error': 'Error', 'code': 'ERROR'}), 500
    
    AFTER:
        @route.route('/', methods=['GET'])
        @jwt_required()
        @handle_route_errors('GET', 'Item')
        def get_items():
            # ... logic only ...
            return jsonify(result)
    """
    def decorator(f: Callable) -> Callable:
        @wraps(f)
        def wrapper(*args, **kwargs):
            from backend_v2.utils.logger import (
                log_route_entry, log_route_success, log_route_error
            )
            try:
                log_route_entry(operation, entity, **{k: v for k, v in request.args.items()})
                result = f(*args, **kwargs)
                if isinstance(result, tuple):
                    response, status = result
                    if status < 400:
                        log_route_success(operation, entity)
                else:
                    log_route_success(operation, entity)
                return result
            except APIError as e:
                log_route_error(operation, entity, error_message=e.message, error_code=e.code)
                return error_response(e.message, e.code, e.status, details=e.details)
            except Exception as e:
                log_route_error(operation, entity, error_message=str(e), error_code='INTERNAL_ERROR', exception=e)
                logger.error(f'{operation} {entity} failed: {str(e)}', exc_info=True)
                return error_response(f'Error during {operation.lower()} operation', 'INTERNAL_ERROR', 500)
        return wrapper
    return decorator


# =============================================================================
# JWT / USER UTILITIES
# =============================================================================

def get_current_user_email() -> Optional[str]:
    """
    Get current user email from JWT.

    BEFORE (repeated 149 times):
        jwt_payload = get_jwt()
        user_email = jwt_payload.get('email') or get_jwt_identity()

    AFTER:
        user_email = get_current_user_email()
    """
    try:
        jwt_payload = get_jwt()
        return jwt_payload.get('email') or get_jwt_identity()
    except Exception:
        return None


def get_user_info() -> Tuple[str, str]:
    """
    Get current user name and email from JWT for audit logging.

    Returns:
        (name, email) tuple extracted from JWT claims.

    BEFORE (duplicated in every route file):
        def _get_user_info():
            jwt_payload = get_jwt()
            identity = get_jwt_identity()
            return jwt_payload.get('name', identity), jwt_payload.get('email', identity)

    AFTER:
        from utils.common import get_user_info
        name, email = get_user_info()
    """
    try:
        jwt_payload = get_jwt()
        identity = get_jwt_identity()
        return jwt_payload.get('name', identity), jwt_payload.get('email', identity)
    except Exception:
        return '', ''


def get_current_user_id() -> Optional[int]:
    """Get current user's employee ID from JWT."""
    try:
        jwt_payload = get_jwt()
        return jwt_payload.get('user_id')
    except Exception:
        return None


def get_employee_by_email(email: str):
    """
    Get employee by email with minimal fields.
    
    BEFORE (repeated 55 times):
        employee = Employee.query.filter_by(email=user_email).first()
    
    AFTER:
        employee = get_employee_by_email(user_email)
    """
    from backend_v2.models.models import Employee
    from sqlalchemy.orm import load_only
    
    if not email:
        return None
    return Employee.query.options(
        load_only(Employee.id, Employee.employee_id, Employee.email, 
                  Employee.first_name, Employee.last_name)
    ).filter_by(email=email).first()


def require_employee(f: Callable) -> Callable:
    """
    Decorator to require current user to be an employee.
    Sets g.current_employee for use in route.
    """
    @wraps(f)
    def wrapper(*args, **kwargs):
        email = get_current_user_email()
        if not email:
            return error_response('Authentication required', 'AUTH_REQUIRED', 401)
        
        employee = get_employee_by_email(email)
        if not employee:
            return error_response('Employee not found', 'EMPLOYEE_NOT_FOUND', 404)
        
        g.current_employee = employee
        return f(*args, **kwargs)
    return wrapper


# =============================================================================
# PAGINATION UTILITIES
# =============================================================================

def get_pagination_params(default_limit: int = 20) -> Dict[str, Any]:
    """
    Extract pagination parameters from request.
    
    BEFORE (repeated 15+ times):
        limit = request.args.get('limit', type=int, default=20)
        offset = request.args.get('offset', type=int, default=0)
        search = request.args.get('search', '').strip()
    
    AFTER:
        params = get_pagination_params()
        limit, offset, search = params['limit'], params['offset'], params['search']
    """
    return {
        'limit': request.args.get('limit', type=int, default=default_limit),
        'offset': request.args.get('offset', type=int, default=0),
        'search': request.args.get('search', '').strip(),
        'skip_count': request.args.get('skip_count', 'false').lower() == 'true',
        'sort_by': request.args.get('sort_by', 'id'),
        'sort_direction': request.args.get('sort_direction', 'asc'),
    }


def paginate_query(query: Query, limit: int, offset: int, 
                   skip_count: bool = False) -> Dict[str, Any]:
    """
    Apply pagination to query with has_more detection.
    
    BEFORE (repeated in many routes):
        total_count = query.count() if not skip_count else None
        items = query.offset(offset).limit(limit + 1).all()
        has_more = len(items) > limit
        items = items[:limit]
    
    AFTER:
        result = paginate_query(query, limit, offset, skip_count)
    """
    total_count = None if skip_count else query.count()
    
    # Fetch one extra to detect has_more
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


def build_paginated_response(items: List[Any], key: str, 
                             pagination: Dict[str, Any], 
                             serializer: Callable = None) -> Dict[str, Any]:
    """Build standardized paginated response."""
    serialized = [serializer(item) if serializer else item.to_dict() for item in items]
    return {
        key: serialized,
        'total': len(serialized),
        'total_count': pagination.get('total_count'),
        'has_more': pagination.get('has_more', False),
        'offset': pagination.get('offset', 0),
        'limit': pagination.get('limit')
    }


# =============================================================================
# FILTER UTILITIES
# =============================================================================

def parse_comma_separated(value: str) -> List[str]:
    """
    Parse comma-separated filter values.
    
    BEFORE (repeated 50+ times):
        values = [v.strip() for v in value.split(',') if v.strip()]
    
    AFTER:
        values = parse_comma_separated(value)
    """
    if not value:
        return []
    return [v.strip() for v in value.split(',') if v.strip()]


def parse_int_list(value: str) -> List[int]:
    """Parse comma-separated integer values."""
    if not value:
        return []
    return [int(v.strip()) for v in value.split(',') if v.strip().isdigit()]


def apply_multi_filter(query: Query, column, filter_value: str) -> Query:
    """
    Apply multi-value filter (comma-separated) to query.
    
    BEFORE:
        if status_filter:
            statuses = [s.strip() for s in status_filter.split(',') if s.strip()]
            if statuses:
                query = query.filter(Model.status.in_(statuses))
    
    AFTER:
        query = apply_multi_filter(query, Model.status, status_filter)
    """
    values = parse_comma_separated(filter_value)
    if values:
        query = query.filter(column.in_(values))
    return query


def apply_search_filter(query: Query, columns: List, search_term: str) -> Query:
    """
    Apply search filter across multiple columns.
    
    BEFORE:
        if search:
            search_pattern = f'%{search}%'
            query = query.filter(or_(
                Model.name.ilike(search_pattern),
                Model.description.ilike(search_pattern)
            ))
    
    AFTER:
        query = apply_search_filter(query, [Model.name, Model.description], search)
    """
    if not search_term:
        return query
    
    pattern = f'%{search_term}%'
    conditions = [col.ilike(pattern) for col in columns]
    return query.filter(or_(*conditions))


# =============================================================================
# DATE UTILITIES
# =============================================================================

DATE_FORMATS = [
    '%Y-%m-%d',      # 2025-07-09
    '%d-%m-%Y',      # 09-07-2025
    '%d/%m/%Y',      # 09/07/2025
    '%m-%d-%Y',      # 07-09-2025
    '%m/%d/%Y',      # 07/09/2025
    '%d %b %Y',      # 09 Jul 2025
    '%d %B %Y',      # 09 July 2025
    '%d %b',         # 09 Jul (assumes current year)
    '%d %B',         # 09 July (assumes current year)
]

MONTH_MAP = {
    'jan': '01', 'feb': '02', 'mar': '03', 'apr': '04', 'may': '05', 'jun': '06',
    'jul': '07', 'aug': '08', 'sep': '09', 'oct': '10', 'nov': '11', 'dec': '12'
}


def normalize_date_to_iso(date_str: str) -> Optional[str]:
    """
    Normalize various date formats to YYYY-MM-DD.
    
    BEFORE (duplicated in program_routes.py):
        def normalize_date_to_iso(date_str):
            # 60+ lines of date parsing logic
    
    AFTER:
        from backend_v2.utils.common import normalize_date_to_iso
    """
    if not date_str or not isinstance(date_str, str):
        return None
    
    date_str = date_str.strip()
    
    # Already in ISO format
    if re.match(r'^\d{4}-\d{2}-\d{2}$', date_str):
        return date_str
    
    current_year = datetime.now().year
    
    for fmt in DATE_FORMATS:
        try:
            if fmt in ['%d %b', '%d %B']:
                parsed = datetime.strptime(f"{date_str} {current_year}", f"{fmt} %Y")
            else:
                parsed = datetime.strptime(date_str, fmt)
            return parsed.strftime('%Y-%m-%d')
        except (ValueError, TypeError):
            continue
    
    # Fallback: extract from "DD MMM" format
    match = re.match(r'^(\d{1,2})\s+([A-Za-z]+)', date_str)
    if match:
        day = match.group(1).zfill(2)
        month_name = match.group(2).lower()[:3]
        if month_name in MONTH_MAP:
            return f"{current_year}-{MONTH_MAP[month_name]}-{day}"
    
    logger.warning(f'Could not parse date: {date_str}')
    return None


def parse_date(date_str: str, default: datetime = None) -> Optional[datetime]:
    """Parse date string to datetime object."""
    iso_date = normalize_date_to_iso(date_str)
    if iso_date:
        return datetime.strptime(iso_date, '%Y-%m-%d')
    return default


# =============================================================================
# FILE UPLOAD UTILITIES
# =============================================================================

ALLOWED_EXTENSIONS = {'pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx'}
ALLOWED_IMAGE_EXTENSIONS = {'jpg', 'jpeg', 'png', 'gif', 'webp'}
ALLOWED_EXCEL_EXTENSIONS = {'xlsx', 'xls', 'csv'}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10MB


def allowed_file(filename: str, extensions: set = None) -> bool:
    """
    Check if file extension is allowed.
    
    BEFORE (duplicated in certificate_routes.py):
        ALLOWED_EXTENSIONS = {'pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx'}
        def allowed_file(filename):
            return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS
    
    AFTER:
        from backend_v2.utils.common import allowed_file
    """
    extensions = extensions or ALLOWED_EXTENSIONS
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in extensions


def get_file_extension(filename: str) -> str:
    """Get file extension from filename."""
    return filename.rsplit('.', 1)[1].lower() if '.' in filename else ''


def validate_file_upload(file, allowed_ext: set = None, max_size: int = None) -> Optional[str]:
    """
    Validate uploaded file. Returns error message or None if valid.
    
    Usage:
        error = validate_file_upload(request.files['file'])
        if error:
            return error_response(error, 'INVALID_FILE', 400)
    """
    if not file or file.filename == '':
        return 'No file selected'
    
    if not allowed_file(file.filename, allowed_ext):
        ext = allowed_ext or ALLOWED_EXTENSIONS
        return f'File type not allowed. Allowed: {", ".join(ext)}'
    
    # Check file size if seekable
    if max_size and hasattr(file, 'seek'):
        file.seek(0, 2)  # Seek to end
        size = file.tell()
        file.seek(0)  # Reset
        if size > max_size:
            return f'File too large. Max size: {max_size // (1024*1024)}MB'
    
    return None


# =============================================================================
# VALIDATION UTILITIES
# =============================================================================

def validate_required_fields(data: Dict, required: List[str]) -> Optional[str]:
    """
    Validate required fields in request data.
    
    BEFORE (repeated pattern):
        if not data.get('name'):
            return jsonify({'error': 'name is required'}), 400
        if not data.get('email'):
            return jsonify({'error': 'email is required'}), 400
    
    AFTER:
        error = validate_required_fields(data, ['name', 'email'])
        if error:
            return error_response(error, 'VALIDATION_ERROR', 400)
    """
    missing = [f for f in required if not data.get(f)]
    if missing:
        return f"Required fields missing: {', '.join(missing)}"
    return None


def validate_id(value: Any, field_name: str = 'id') -> Tuple[Optional[int], Optional[str]]:
    """
    Validate and convert ID to integer.
    Returns (id, error_message).
    """
    if value is None:
        return None, f'{field_name} is required'
    try:
        return int(value), None
    except (ValueError, TypeError):
        return None, f'Invalid {field_name} format'


# =============================================================================
# AUDIT UTILITIES
# =============================================================================

def log_crud_action(action: str, entity_type: str, entity_id: Any, 
                    changes: Dict = None, user_email: str = None):
    """
    Log CRUD action for audit trail.
    
    BEFORE (repeated pattern):
        log_audit_action(
            action='CREATE',
            entity_type='Employee',
            entity_id=employee.id,
            changes={'name': employee.name},
            user_email=get_current_user_email()
        )
    
    AFTER:
        log_crud_action('CREATE', 'Employee', employee.id, {'name': employee.name})
    """
    from backend_v2.services.audit_service import log_audit_action
    
    log_audit_action(
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        changes=changes or {},
        user_email=user_email or get_current_user_email()
    )


# =============================================================================
# BATCH OPERATION UTILITIES
# =============================================================================

def batch_process(items: List[T], processor: Callable[[T], Any], 
                  batch_size: int = 100) -> Tuple[int, int, List[str]]:
    """
    Process items in batches with error handling.
    Returns (success_count, error_count, error_messages).
    
    Usage:
        success, errors, messages = batch_process(
            employees, 
            lambda e: update_employee(e),
            batch_size=50
        )
    """
    from backend_v2.models.models import db
    
    success_count = 0
    error_count = 0
    error_messages = []
    
    for i in range(0, len(items), batch_size):
        batch = items[i:i + batch_size]
        for item in batch:
            try:
                processor(item)
                success_count += 1
            except Exception as e:
                error_count += 1
                error_messages.append(str(e))
        
        # Commit after each batch
        try:
            db.session.commit()
        except Exception as e:
            db.session.rollback()
            error_messages.append(f'Batch commit failed: {str(e)}')
    
    return success_count, error_count, error_messages
