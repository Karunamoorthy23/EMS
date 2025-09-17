"""
Employee skill management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
import logging
from database.models import db, EmployeeSkill, Employee, Skill
from datetime import datetime

logger = logging.getLogger(__name__)
employee_skill_bp = Blueprint('employee_skills', __name__)

@employee_skill_bp.route('', methods=['GET'])
@jwt_required()
def get_employee_skills():
    """Get all employee skills with optional filtering"""
    try:
        # Query parameters for filtering
        employee_id = request.args.get('employee_id')
        skill_id = request.args.get('skill_id')
        proficiency_level = request.args.get('proficiency_level')
        certified = request.args.get('certified')
        
        query = EmployeeSkill.query
        
        if employee_id:
            query = query.filter(EmployeeSkill.emp_id == employee_id)
        if skill_id:
            query = query.filter(EmployeeSkill.skill_id == skill_id)
        if proficiency_level:
            query = query.filter(EmployeeSkill.proficiency_level == proficiency_level)
        if certified is not None:
            query = query.filter(EmployeeSkill.certified == (certified.lower() == 'true'))
        
        employee_skills = query.order_by(EmployeeSkill.emp_id, EmployeeSkill.skill_id).all()
        
        # Include related data for each employee skill
        employee_skills_with_details = []
        for emp_skill in employee_skills:
            emp_skill_dict = emp_skill.to_dict()
            emp_skill_dict.update({
                'employee_name': f"{emp_skill.employee.first_name} {emp_skill.employee.last_name}" if emp_skill.employee else "Unknown",
                'employee_employee_id': emp_skill.employee.employee_id if emp_skill.employee else "Unknown",
                'skill_name': emp_skill.skill.skill_name if emp_skill.skill else "Unknown",
                'skill_category': emp_skill.skill.skill_category if emp_skill.skill else "Unknown"
            })
            employee_skills_with_details.append(emp_skill_dict)
        
        return jsonify({
            'employee_skills': employee_skills_with_details,
            'total': len(employee_skills)
        })
    except Exception as e:
        logger.error(f'Error fetching employee skills: {str(e)}')
        return jsonify({
            'error': 'Error fetching employee skills',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_skill_bp.route('/<int:employee_skill_id>', methods=['GET'])
@jwt_required()
def get_employee_skill(employee_skill_id):
    """Get a specific employee skill"""
    try:
        employee_skill = EmployeeSkill.query.get_or_404(employee_skill_id)
        emp_skill_dict = employee_skill.to_dict()
        emp_skill_dict.update({
            'employee_name': f"{employee_skill.employee.first_name} {employee_skill.employee.last_name}" if employee_skill.employee else "Unknown",
            'employee_employee_id': employee_skill.employee.employee_id if employee_skill.employee else "Unknown",
            'skill_name': employee_skill.skill.skill_name if employee_skill.skill else "Unknown",
            'skill_category': employee_skill.skill.skill_category if employee_skill.skill else "Unknown"
        })
        
        return jsonify({'employee_skill': emp_skill_dict})
    except Exception as e:
        logger.error(f'Error fetching employee skill {employee_skill_id}: {str(e)}')
        return jsonify({
            'error': 'Employee skill not found',
            'code': 'EMPLOYEE_SKILL_NOT_FOUND',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 404

@employee_skill_bp.route('', methods=['POST'])
@jwt_required()
def create_employee_skill():
    """Create a new employee skill"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate required fields
        required_fields = ['emp_id', 'skill_id', 'proficiency_level']
        for field in required_fields:
            if not data.get(field):
                return jsonify({
                    'error': f'{field} is required',
                    'code': 'MISSING_FIELD'
                }), 400
        
        # Validate proficiency level
        valid_levels = ['Beginner', 'Intermediate', 'Advanced', 'Expert']
        if data['proficiency_level'] not in valid_levels:
            return jsonify({
                'error': f'proficiency_level must be one of: {", ".join(valid_levels)}',
                'code': 'INVALID_PROFICIENCY_LEVEL'
            }), 400
        
        # Check if employee and skill exist
        employee = Employee.query.get(data['emp_id'])
        if not employee:
            return jsonify({
                'error': 'Employee not found',
                'code': 'EMPLOYEE_NOT_FOUND'
            }), 404
        
        skill = Skill.query.get(data['skill_id'])
        if not skill:
            return jsonify({
                'error': 'Skill not found',
                'code': 'SKILL_NOT_FOUND'
            }), 404
        
        # Check for duplicate employee skill
        existing_emp_skill = EmployeeSkill.query.filter_by(
            emp_id=data['emp_id'],
            skill_id=data['skill_id']
        ).first()
        
        if existing_emp_skill:
            return jsonify({
                'error': 'Employee already has this skill',
                'code': 'DUPLICATE_EMPLOYEE_SKILL'
            }), 400
        
        # Parse dates if provided
        certification_date = None
        expiry_date = None
        last_assessed = None
        
        if data.get('certification_date'):
            certification_date = datetime.strptime(data['certification_date'], '%Y-%m-%d').date()
        if data.get('expiry_date'):
            expiry_date = datetime.strptime(data['expiry_date'], '%Y-%m-%d').date()
        if data.get('last_assessed'):
            last_assessed = datetime.strptime(data['last_assessed'], '%Y-%m-%d').date()
        
        # Create employee skill
        employee_skill = EmployeeSkill(
            emp_id=data['emp_id'],
            skill_id=data['skill_id'],
            proficiency_level=data['proficiency_level'],
            certified=data.get('certified', False),
            certification_name=data.get('certification_name'),
            certification_date=certification_date,
            expiry_date=expiry_date,
            last_assessed=last_assessed
        )
        
        db.session.add(employee_skill)
        db.session.commit()
        
        # Include related data for the response
        emp_skill_dict = employee_skill.to_dict()
        emp_skill_dict.update({
            'employee_name': f"{employee_skill.employee.first_name} {employee_skill.employee.last_name}" if employee_skill.employee else "Unknown",
            'employee_employee_id': employee_skill.employee.employee_id if employee_skill.employee else "Unknown",
            'skill_name': employee_skill.skill.skill_name if employee_skill.skill else "Unknown",
            'skill_category': employee_skill.skill.skill_category if employee_skill.skill else "Unknown"
        })
        
        logger.info(f'Employee skill {employee_skill.employee_skill_id} created successfully')
        
        return jsonify({
            'message': 'Employee skill created successfully',
            'employee_skill': emp_skill_dict
        }), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error creating employee skill: {str(e)}')
        return jsonify({
            'error': 'Error creating employee skill',
            'code': 'CREATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_skill_bp.route('/<int:employee_skill_id>', methods=['PUT'])
@jwt_required()
def update_employee_skill(employee_skill_id):
    """Update an employee skill"""
    try:
        employee_skill = EmployeeSkill.query.get_or_404(employee_skill_id)
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate proficiency level if provided
        if 'proficiency_level' in data:
            valid_levels = ['Beginner', 'Intermediate', 'Advanced', 'Expert']
            if data['proficiency_level'] not in valid_levels:
                return jsonify({
                    'error': f'proficiency_level must be one of: {", ".join(valid_levels)}',
                    'code': 'INVALID_PROFICIENCY_LEVEL'
                }), 400
        
        # Update employee skill fields
        for field, value in data.items():
            if hasattr(employee_skill, field) and field != 'employee_skill_id':
                if field in ['certification_date', 'expiry_date', 'last_assessed'] and value and value.strip():
                    setattr(employee_skill, field, datetime.strptime(value, '%Y-%m-%d').date())
                elif field in ['certification_date', 'expiry_date', 'last_assessed'] and not value:
                    setattr(employee_skill, field, None)
                else:
                    setattr(employee_skill, field, value)
        
        db.session.commit()
        
        # Include related data for the response
        emp_skill_dict = employee_skill.to_dict()
        emp_skill_dict.update({
            'employee_name': f"{employee_skill.employee.first_name} {employee_skill.employee.last_name}" if employee_skill.employee else "Unknown",
            'employee_employee_id': employee_skill.employee.employee_id if employee_skill.employee else "Unknown",
            'skill_name': employee_skill.skill.skill_name if employee_skill.skill else "Unknown",
            'skill_category': employee_skill.skill.skill_category if employee_skill.skill else "Unknown"
        })
        
        logger.info(f'Employee skill {employee_skill_id} updated successfully')
        
        return jsonify({
            'message': 'Employee skill updated successfully',
            'employee_skill': emp_skill_dict
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating employee skill {employee_skill_id}: {str(e)}')
        return jsonify({
            'error': 'Error updating employee skill',
            'code': 'UPDATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_skill_bp.route('/<int:employee_skill_id>', methods=['DELETE'])
@jwt_required()
def delete_employee_skill(employee_skill_id):
    """Delete an employee skill"""
    try:
        employee_skill = EmployeeSkill.query.get_or_404(employee_skill_id)
        
        # Store employee skill info for logging
        employee_name = f"{employee_skill.employee.first_name} {employee_skill.employee.last_name}" if employee_skill.employee else "Unknown"
        skill_name = employee_skill.skill.skill_name if employee_skill.skill else "Unknown"
        
        db.session.delete(employee_skill)
        db.session.commit()
        
        logger.info(f'Employee skill {employee_skill_id} ({employee_name} -> {skill_name}) deleted successfully')
        
        return jsonify({
            'message': 'Employee skill deleted successfully',
            'deleted_employee_skill_id': employee_skill_id
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error deleting employee skill {employee_skill_id}: {str(e)}')
        return jsonify({
            'error': 'Error deleting employee skill',
            'code': 'DELETE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_skill_bp.route('/employee/<int:employee_id>', methods=['GET'])
@jwt_required()
def get_employee_skills_by_employee(employee_id):
    """Get all skills for a specific employee"""
    try:
        employee = Employee.query.get_or_404(employee_id)
        employee_skills = EmployeeSkill.query.filter_by(emp_id=employee_id).all()
        
        # Include related data
        skills_with_details = []
        for emp_skill in employee_skills:
            emp_skill_dict = emp_skill.to_dict()
            emp_skill_dict.update({
                'skill_name': emp_skill.skill.skill_name if emp_skill.skill else "Unknown",
                'skill_category': emp_skill.skill.skill_category if emp_skill.skill else "Unknown"
            })
            skills_with_details.append(emp_skill_dict)
        
        return jsonify({
            'employee_id': employee_id,
            'employee_name': f"{employee.first_name} {employee.last_name}",
            'employee_skills': skills_with_details,
            'total_skills': len(employee_skills)
        })
    except Exception as e:
        logger.error(f'Error fetching employee skills for employee {employee_id}: {str(e)}')
        return jsonify({
            'error': 'Error fetching employee skills',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_skill_bp.route('/proficiency-levels', methods=['GET'])
@jwt_required()
def get_proficiency_levels():
    """Get available proficiency levels"""
    try:
        levels = ['Beginner', 'Intermediate', 'Advanced', 'Expert']
        
        return jsonify({
            'proficiency_levels': levels,
            'total': len(levels)
        })
    except Exception as e:
        logger.error(f'Error fetching proficiency levels: {str(e)}')
        return jsonify({
            'error': 'Error fetching proficiency levels',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500




