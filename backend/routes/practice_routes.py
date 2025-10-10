from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
from database.models import db, Practice
import logging

logger = logging.getLogger(__name__)

practice_bp = Blueprint('practice', __name__, url_prefix='/api/practices')

@practice_bp.route('', methods=['GET'])
@jwt_required()
def get_practices():
    """Get all available practices"""
    try:
        practices = Practice.query.order_by(Practice.is_predefined.desc(), Practice.name.asc()).all()
        
        return jsonify({
            'practices': [practice.to_dict() for practice in practices]
        }), 200
        
    except Exception as e:
        logger.error(f'Error fetching practices: {str(e)}')
        return jsonify({
            'error': 'Error fetching practices',
            'code': 'FETCH_ERROR'
        }), 500

@practice_bp.route('', methods=['POST'])
@jwt_required()
def create_practice():
    """Create a new custom practice"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        practice_name = data.get('name', '').strip()
        if not practice_name:
            return jsonify({
                'error': 'Practice name is required',
                'code': 'MISSING_NAME'
            }), 400
        
        # Check if practice already exists
        existing_practice = Practice.query.filter_by(name=practice_name).first()
        if existing_practice:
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
        
        logger.info(f'Practice "{practice_name}" created successfully')
        
        return jsonify({
            'message': 'Practice created successfully',
            'practice': practice.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error creating practice: {str(e)}')
        return jsonify({
            'error': 'Error creating practice',
            'code': 'CREATE_ERROR'
        }), 500

@practice_bp.route('/<int:practice_id>', methods=['DELETE'])
@jwt_required()
def delete_practice(practice_id):
    """Delete a custom practice (only non-predefined practices can be deleted)"""
    try:
        practice = Practice.query.get(practice_id)
        
        if not practice:
            return jsonify({
                'error': 'Practice not found',
                'code': 'PRACTICE_NOT_FOUND'
            }), 404
        
        if practice.is_predefined:
            return jsonify({
                'error': 'Cannot delete predefined practice',
                'code': 'CANNOT_DELETE_PREDEFINED'
            }), 400
        
        # Check if practice is being used by any projects
        from database.models import Project
        projects_using_practice = Project.query.filter_by(practice=practice.name).count()
        if projects_using_practice > 0:
            return jsonify({
                'error': f'Cannot delete practice. It is being used by {projects_using_practice} project(s)',
                'code': 'PRACTICE_IN_USE'
            }), 400
        
        db.session.delete(practice)
        db.session.commit()
        
        logger.info(f'Practice "{practice.name}" deleted successfully')
        
        return jsonify({
            'message': 'Practice deleted successfully'
        }), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error deleting practice: {str(e)}')
        return jsonify({
            'error': 'Error deleting practice',
            'code': 'DELETE_ERROR'
        }), 500
