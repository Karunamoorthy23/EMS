"""
Department management routes - REFACTORED with common utilities
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
import logging
import time
from backend_v2.database.models import db, Department
from backend_v2.utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning
from backend_v2.utils.common import handle_route_errors, APIError, validate_required_fields

logger = logging.getLogger(__name__)
department_bp = Blueprint('departments', __name__)

# Simple in-memory cache for filter options (5 minute TTL)
_filter_cache = {}
_cache_ttl = 300  # 5 minutes


@department_bp.route('', methods=['GET'])
@jwt_required()
@handle_route_errors('GET', 'Department')
def get_departments():
    """Get all departments."""
    minimal = request.args.get('minimal', 'false').lower() == 'true'
    
    if minimal:
        cache_key = 'departments_minimal'
        if cache_key in _filter_cache:
            cached_data, cached_time = _filter_cache[cache_key]
            if time.time() - cached_time < _cache_ttl:
                return jsonify(cached_data)
        
        departments = db.session.query(Department.department_name).order_by(Department.department_name.asc()).all()
        result = {'departments': [d[0] for d in departments if d[0]], 'total': len(departments)}
        _filter_cache[cache_key] = (result, time.time())
        return jsonify(result)
    
    departments = Department.query.all()
    return jsonify({'departments': [d.to_dict() for d in departments], 'total': len(departments)})


@department_bp.route('', methods=['POST'])
@jwt_required()
@handle_route_errors('CREATE', 'Department')
def create_department():
    """Create a new department."""
    data = request.get_json()
    if not data:
        raise APIError('No data provided', 'NO_DATA', 400)
    
    error = validate_required_fields(data, ['department_name'])
    if error:
        raise APIError(error, 'MISSING_FIELD', 400)
    
    if Department.query.filter_by(department_name=data['department_name']).first():
        raise APIError('Department with this name already exists', 'DUPLICATE_DEPARTMENT', 400)
    
    department = Department(department_name=data['department_name'])
    db.session.add(department)
    db.session.commit()
    
    return jsonify({'message': 'Department created successfully', 'department': department.to_dict()}), 201


@department_bp.route('/<int:department_id>', methods=['PUT'])
@jwt_required()
@handle_route_errors('UPDATE', 'Department')
def update_department(department_id):
    """Update a department."""
    department = Department.query.get_or_404(department_id)
    data = request.get_json()
    if not data:
        raise APIError('No data provided', 'NO_DATA', 400)
    
    if 'department_name' in data:
        existing = Department.query.filter(
            Department.department_name == data['department_name'],
            Department.department_id != department_id
        ).first()
        if existing:
            raise APIError('Department with this name already exists', 'DUPLICATE_DEPARTMENT', 400)
        department.department_name = data['department_name']
    
    db.session.commit()
    return jsonify({'message': 'Department updated successfully', 'department': department.to_dict()})


@department_bp.route('/<int:department_id>', methods=['DELETE'])
@jwt_required()
@handle_route_errors('DELETE', 'Department')
def delete_department(department_id):
    """Delete a department."""
    department = Department.query.get_or_404(department_id)
    db.session.delete(department)
    db.session.commit()
    return jsonify({'message': 'Department deleted successfully', 'deleted_department_id': department_id})




