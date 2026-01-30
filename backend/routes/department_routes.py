"""
Department management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
import logging
import time
from database.models import db, Department
from utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)
department_bp = Blueprint('departments', __name__)

# Simple in-memory cache for filter options (5 minute TTL)
_filter_cache = {}
_cache_ttl = 5 * 60  # 5 minutes in seconds

@department_bp.route('', methods=['GET'])
@jwt_required()
def get_departments():
    """Get all departments"""
    try:
        # Check if minimal data is requested (for filter dropdowns)
        minimal = request.args.get('minimal', 'false').lower() == 'true'
        
        if minimal:
            # Check cache first (5 minute TTL)
            cache_key = 'departments_minimal'
            if cache_key in _filter_cache:
                cached_data, cached_time = _filter_cache[cache_key]
                if time.time() - cached_time < _cache_ttl:
                    logger.info('Returning cached departments (minimal mode)')
                    return jsonify(cached_data)
            
            # Return only department names as a simple list for fast filter loading
            departments = db.session.query(Department.department_name).order_by(Department.department_name.asc()).all()
            department_list = [dept[0] for dept in departments if dept[0]]
            
            result = {
                'departments': department_list,
                'total': len(department_list)
            }
            
            # Cache the result
            _filter_cache[cache_key] = (result, time.time())
            
            logger.info(f'Fetched {len(department_list)} departments (minimal mode) successfully')
            return jsonify(result)
        else:
            # Return full department data
            departments = Department.query.all()
            logger.info(f'Fetched {len(departments)} departments (full mode) successfully')
            return jsonify({
                'departments': [department.to_dict() for department in departments],
                'total': len(departments)
            })
    except Exception as e:
        import traceback
        error_trace = traceback.format_exc()
        logger.error(f'Error fetching departments: {str(e)}')
        logger.error(f'Traceback: {error_trace}')
        log_route_entry('GET', 'Department')
        departments = Department.query.all()
        
        log_route_success('GET', 'Department', total_count=len(departments))
        return jsonify({
            'departments': [department.to_dict() for department in departments],
            'total': len(departments)
        })
    except Exception as e:
        log_route_error('GET', 'Department', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching departments',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@department_bp.route('', methods=['POST'])
@jwt_required()
def create_department():
    """Create a new department"""
    try:
        log_route_entry('CREATE', 'Department', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        if not data:
            log_route_error('CREATE', 'Department', error_message='No data provided', error_code='NO_DATA')
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate required fields
        if not data.get('department_name'):
            log_route_error('CREATE', 'Department', error_message='department_name is required', error_code='MISSING_FIELD')
            return jsonify({
                'error': 'department_name is required',
                'code': 'MISSING_FIELD'
            }), 400
        
        # Check if department already exists
        existing_department = Department.query.filter_by(
            department_name=data['department_name']
        ).first()
        
        if existing_department:
            log_route_warning('CREATE', 'Department', warning_message=f'Department already exists: {data["department_name"]}', error_code='DUPLICATE_DEPARTMENT')
            return jsonify({
                'error': 'Department with this name already exists',
                'code': 'DUPLICATE_DEPARTMENT'
            }), 400
        
        # Create new department
        department = Department(department_name=data['department_name'])
        db.session.add(department)
        db.session.commit()
        
        log_route_success('CREATE', 'Department', entity_id=department.department_id, department_name=department.department_name)
        return jsonify({
            'message': 'Department created successfully',
            'department': department.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'Department', error_message=str(e), error_code='CREATE_ERROR', exception=e)
        return jsonify({
            'error': 'Error creating department',
            'code': 'CREATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@department_bp.route('/<int:department_id>', methods=['PUT'])
@jwt_required()
def update_department(department_id):
    """Update a department"""
    try:
        log_route_entry('UPDATE', 'Department', entity_id=department_id, **request.get_json() if request.get_json() else {})
        department = Department.query.get_or_404(department_id)
        data = request.get_json()
        
        if not data:
            log_route_error('UPDATE', 'Department', error_message='No data provided', error_code='NO_DATA', entity_id=department_id)
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Update department fields
        if 'department_name' in data:
            # Check if new name already exists
            existing_department = Department.query.filter(
                Department.department_name == data['department_name'],
                Department.department_id != department_id
            ).first()
            
            if existing_department:
                log_route_warning('UPDATE', 'Department', warning_message=f'Department name already exists: {data["department_name"]}', error_code='DUPLICATE_DEPARTMENT', entity_id=department_id)
                return jsonify({
                    'error': 'Department with this name already exists',
                    'code': 'DUPLICATE_DEPARTMENT'
                }), 400
            
            department.department_name = data['department_name']
        
        db.session.commit()
        log_route_success('UPDATE', 'Department', entity_id=department_id, department_name=department.department_name)
        
        return jsonify({
            'message': 'Department updated successfully',
            'department': department.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        log_route_error('UPDATE', 'Department', error_message=str(e), error_code='UPDATE_ERROR', entity_id=department_id, exception=e)
        return jsonify({
            'error': 'Error updating department',
            'code': 'UPDATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@department_bp.route('/<int:department_id>', methods=['DELETE'])
@jwt_required()
def delete_department(department_id):
    """Delete a department"""
    try:
        log_route_entry('DELETE', 'Department', entity_id=department_id)
        department = Department.query.get_or_404(department_id)
        
        # Store department info for logging
        department_name = department.department_name
        
        db.session.delete(department)
        db.session.commit()
        
        log_route_success('DELETE', 'Department', entity_id=department_id, department_name=department_name)
        return jsonify({
            'message': 'Department deleted successfully',
            'deleted_department_id': department_id
        })
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'Department', error_message=str(e), error_code='DELETE_ERROR', entity_id=department_id, exception=e)
        return jsonify({
            'error': 'Error deleting department',
            'code': 'DELETE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500




