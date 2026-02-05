from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
from backend_v2.database.models import db, Practice
import logging
from backend_v2.utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)

practice_bp = Blueprint('practice', __name__, url_prefix='/api/practices')

@practice_bp.route('', methods=['GET'])
@jwt_required()
def get_practices():
    """Get all available practices"""
    try:
        log_route_entry('GET', 'Practice')
        practices = Practice.query.order_by(Practice.is_predefined.desc(), Practice.name.asc()).all()
        
        log_route_success('GET', 'Practice', total_count=len(practices))
        return jsonify({
            'practices': [practice.to_dict() for practice in practices]
        }), 200
        
    except Exception as e:
        log_route_error('GET', 'Practice', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching practices',
            'code': 'FETCH_ERROR'
        }), 500

@practice_bp.route('', methods=['POST'])
@jwt_required()
def create_practice():
    """Create a new custom practice"""
    try:
        log_route_entry('CREATE', 'Practice', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        if not data:
            log_route_error('CREATE', 'Practice', error_message='No data provided', error_code='NO_DATA')
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        practice_name = data.get('name', '').strip()
        if not practice_name:
            log_route_error('CREATE', 'Practice', error_message='Practice name is required', error_code='MISSING_NAME')
            return jsonify({
                'error': 'Practice name is required',
                'code': 'MISSING_NAME'
            }), 400
        
        # Check if practice already exists
        existing_practice = Practice.query.filter_by(name=practice_name).first()
        if existing_practice:
            log_route_warning('CREATE', 'Practice', warning_message=f'Practice already exists: {practice_name}', error_code='PRACTICE_EXISTS')
            return jsonify({
                'error': 'Practice already exists',
                'code': 'PRACTICE_EXISTS'
            }), 409
        
        # Create new practice
        practice = Practice(
            name=practice_name,
            is_predefined=False
        )
        
        db.session.add(practice)
        db.session.commit()
        
        log_route_success('CREATE', 'Practice', entity_id=practice.id, practice_name=practice_name)
        return jsonify({
            'message': 'Practice created successfully',
            'practice': practice.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'Practice', error_message=str(e), error_code='CREATE_ERROR', exception=e)
        return jsonify({
            'error': 'Error creating practice',
            'code': 'CREATE_ERROR'
        }), 500

@practice_bp.route('/<int:practice_id>', methods=['DELETE'])
@jwt_required()
def delete_practice(practice_id):
    """Delete a custom practice (only non-predefined practices can be deleted)"""
    try:
        log_route_entry('DELETE', 'Practice', entity_id=practice_id)
        practice = Practice.query.get(practice_id)
        
        if not practice:
            log_route_error('DELETE', 'Practice', error_message='Practice not found', error_code='PRACTICE_NOT_FOUND', entity_id=practice_id)
            return jsonify({
                'error': 'Practice not found',
                'code': 'PRACTICE_NOT_FOUND'
            }), 404
        
        if practice.is_predefined:
            log_route_warning('DELETE', 'Practice', warning_message='Cannot delete predefined practice', error_code='CANNOT_DELETE_PREDEFINED', entity_id=practice_id)
            return jsonify({
                'error': 'Cannot delete predefined practice',
                'code': 'CANNOT_DELETE_PREDEFINED'
            }), 400
        
        # Check if practice is being used by any projects
        from backend_v2.database.models import Project
        projects_using_practice = Project.query.filter_by(practice=practice.name).count()
        if projects_using_practice > 0:
            log_route_warning('DELETE', 'Practice', warning_message=f'Practice in use by {projects_using_practice} project(s)', error_code='PRACTICE_IN_USE', entity_id=practice_id)
            return jsonify({
                'error': f'Cannot delete practice. It is being used by {projects_using_practice} project(s)',
                'code': 'PRACTICE_IN_USE'
            }), 400
        
        practice_name = practice.name
        db.session.delete(practice)
        db.session.commit()
        
        log_route_success('DELETE', 'Practice', entity_id=practice_id, practice_name=practice_name)
        return jsonify({
            'message': 'Practice deleted successfully'
        }), 200
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'Practice', error_message=str(e), error_code='DELETE_ERROR', entity_id=practice_id, exception=e)
        return jsonify({
            'error': 'Error deleting practice',
            'code': 'DELETE_ERROR'
        }), 500
