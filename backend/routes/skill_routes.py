"""
Skill management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from database.models import db, Skill, EmployeeSkill, Employee
from utils.audit_utils import log_audit_action
from middlewares.permission_middleware import require_permission

logger = logging.getLogger(__name__)
skill_bp = Blueprint('skills', __name__)

@skill_bp.route('', methods=['GET'])
@jwt_required()
def get_skills():
    """Get all skills with optional filtering"""
    try:
        # Query parameters for filtering
        category = request.args.get('category')
        
        # Use more efficient query with limit to prevent large datasets
        query = Skill.query
        
        if category:
            query = query.filter(Skill.skill_category == category)
        
        # Add limit to prevent timeout with very large datasets
        skills = query.order_by(Skill.skill_name).limit(1000).all()
        
        return jsonify({
            'skills': [skill.to_dict() for skill in skills],
            'total': len(skills)
        })
    except Exception as e:
        logger.error(f'Error fetching skills: {str(e)}')
        return jsonify({
            'error': 'Error fetching skills',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@skill_bp.route('', methods=['POST'])
@jwt_required()
@require_permission('skill-add')
def create_skill():
    """Create a new skill"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate required fields
        required_fields = ['skill_name', 'skill_category']
        for field in required_fields:
            if not data.get(field):
                return jsonify({
                    'error': f'{field} is required',
                    'code': 'MISSING_FIELD'
                }), 400
        
        # Validate skill category
        valid_categories = ['Hard Skill', 'Soft Skill']
        if data['skill_category'] not in valid_categories:
            return jsonify({
                'error': f'skill_category must be one of: {", ".join(valid_categories)}',
                'code': 'INVALID_CATEGORY'
            }), 400
        
        # Check if skill already exists
        existing_skill = Skill.query.filter_by(
            skill_name=data['skill_name'],
            skill_category=data['skill_category']
        ).first()
        
        if existing_skill:
            return jsonify({
                'error': 'Skill with this name and category already exists',
                'code': 'DUPLICATE_SKILL'
            }), 400
        
        # Create new skill
        skill = Skill(
            skill_name=data['skill_name'],
            skill_category=data['skill_category'],
            parent_skill=data.get('parent_skill', '')
        )
        db.session.add(skill)
        db.session.commit()
        
        logger.info(f'Skill {skill.skill_name} created successfully')
        
        # Log skill creation
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for SKILL CREATE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for SKILL CREATE: {jwt_payload}")
        logger.info(f"Logging skill creation for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Skill Management",
                action_performed="CREATE",
                entity_id=skill.skill_id,
                entity_name=skill.skill_name,
                new_values=skill.to_dict(),
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        return jsonify({
            'message': 'Skill created successfully',
            'skill': skill.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error creating skill: {str(e)}')
        return jsonify({
            'error': 'Error creating skill',
            'code': 'CREATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@skill_bp.route('/<int:skill_id>', methods=['PUT'])
@jwt_required()
@require_permission('skill-edit')
def update_skill(skill_id):
    """Update a skill"""
    try:
        skill = Skill.query.get_or_404(skill_id)
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Store old values for audit logging
        old_values = skill.to_dict()
        
        # Validate skill category if provided
        if 'skill_category' in data:
            valid_categories = ['Hard Skill', 'Soft Skill']
            if data['skill_category'] not in valid_categories:
                return jsonify({
                    'error': f'skill_category must be one of: {", ".join(valid_categories)}',
                    'code': 'INVALID_CATEGORY'
                }), 400
        
        # Check for duplicate if name or category is being changed
        if 'skill_name' in data or 'skill_category' in data:
            existing_skill = Skill.query.filter(
                Skill.skill_name == data.get('skill_name', skill.skill_name),
                Skill.skill_category == data.get('skill_category', skill.skill_category),
                Skill.skill_id != skill_id
            ).first()
            
            if existing_skill:
                return jsonify({
                    'error': 'Skill with this name and category already exists',
                    'code': 'DUPLICATE_SKILL'
                }), 400
        
        # Update skill fields
        for field, value in data.items():
            if hasattr(skill, field) and field != 'skill_id':
                setattr(skill, field, value)
        
        db.session.commit()
        logger.info(f'Skill {skill_id} updated successfully')
        
        # Log skill update
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for SKILL EDIT: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for SKILL EDIT: {jwt_payload}")
        logger.info(f"Logging skill edit for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Skill Management",
                action_performed="EDIT",
                entity_id=skill.skill_id,
                entity_name=skill.skill_name,
                old_values=old_values,
                new_values=data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        return jsonify({
            'message': 'Skill updated successfully',
            'skill': skill.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating skill {skill_id}: {str(e)}')
        return jsonify({
            'error': 'Error updating skill',
            'code': 'UPDATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@skill_bp.route('/<int:skill_id>', methods=['DELETE'])
@jwt_required()
@require_permission('skill-delete')
def delete_skill(skill_id):
    """Delete a skill"""
    try:
        skill = Skill.query.get_or_404(skill_id)
        
        # Store skill info for logging
        skill_name = skill.skill_name
        skill_data = skill.to_dict()  # Capture data before deletion
        
        # Check if skill has any employee skills associated
        employee_skills_count = EmployeeSkill.query.filter_by(skill_id=skill_id).count()
        logger.info(f'Found {employee_skills_count} employee skills associated with skill {skill_id}')
        
        # If skill is allocated to employees, return a specific error
        if employee_skills_count > 0:
            return jsonify({
                'error': f'Cannot delete skill "{skill_name}" because it is allocated to {employee_skills_count} employee(s). Please remove the skill from all employees first.',
                'code': 'SKILL_ALLOCATED_TO_EMPLOYEES',
                'allocated_count': employee_skills_count,
                'skill_name': skill_name
            }), 400
        
        # Delete the skill - this should cascade to employee_skills due to foreign key constraint
        db.session.delete(skill)
        db.session.commit()
        
        logger.info(f'Skill {skill_id} ({skill_name}) deleted successfully')
        
        # Log skill deletion
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for SKILL DELETE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for SKILL DELETE: {jwt_payload}")
        logger.info(f"Logging skill deletion for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Skill Management",
                action_performed="DELETE",
                entity_id=skill_id,
                entity_name=skill_name,
                old_values=skill_data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        return jsonify({
            'message': 'Skill deleted successfully',
            'deleted_skill_id': skill_id
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error deleting skill {skill_id}: {str(e)}')
        logger.error(f'Error type: {type(e).__name__}')
        logger.error(f'Error details: {str(e)}')
        return jsonify({
            'error': 'Error deleting skill',
            'code': 'DELETE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@skill_bp.route('/categories', methods=['GET'])
@jwt_required()
def get_skill_categories():
    """Get unique skill categories"""
    try:
        categories = db.session.query(Skill.skill_category).distinct().all()
        category_list = [category[0] for category in categories]
        
        return jsonify({
            'categories': category_list,
            'total': len(category_list)
        })
    except Exception as e:
        logger.error(f'Error fetching skill categories: {str(e)}')
        return jsonify({
            'error': 'Error fetching skill categories',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@skill_bp.route('/parent-categories', methods=['GET'])
@jwt_required()
def get_parent_skill_categories():
    """Get unique parent skill categories dynamically"""
    try:
        # Get all unique parent_skill values that are not null or empty
        parent_categories = db.session.query(Skill.parent_skill).filter(
            Skill.parent_skill.isnot(None),
            Skill.parent_skill != ''
        ).distinct().all()
        
        parent_list = [category[0] for category in parent_categories if category[0]]
        
        # Add predefined categories that should always be available
        predefined_categories = [
            'Web Development', 'Backend Development', 'Mobile Development', 
            'Database Management', 'Elastic', 'Networking', 'Security', 
            'Cloud Technologies', 'AI/ML', 'Data Engineering', 'Data Visualization', 
            'Soft Skills', 'Game Development', 'Blockchain', 'Cybersecurity'
        ]
        
        # Combine and deduplicate
        all_categories = list(set(predefined_categories + parent_list))
        all_categories.sort()  # Sort alphabetically
        
        return jsonify({
            'parent_categories': all_categories,
            'total': len(all_categories)
        })
    except Exception as e:
        logger.error(f'Error fetching parent skill categories: {str(e)}')
        return jsonify({
            'error': 'Error fetching parent skill categories',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500




