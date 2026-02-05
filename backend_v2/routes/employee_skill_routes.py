"""
Employee skill management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from backend_v2.database.models import db, EmployeeSkill, Employee, Skill, User
from backend_v2.utils.error_utils import create_error_response, log_error_with_context, is_development_mode
from backend_v2.utils.audit_utils import log_audit_action
from backend_v2.utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning
from datetime import datetime

logger = logging.getLogger(__name__)
employee_skill_bp = Blueprint('employee_skills', __name__)

@employee_skill_bp.route('/test-db', methods=['GET'])
def test_db():
    """Test database connection without authentication"""
    try:
        log_route_entry('GET', 'EmployeeSkillTest')
        users = User.query.all()
        employees = Employee.query.limit(5).all()
        skills = Skill.query.limit(5).all()
        log_route_success('GET', 'EmployeeSkillTest', user_count=len(users), employee_count=len(employees), skill_count=len(skills))
        return jsonify({
            'message': 'Database test successful',
            'user_count': len(users),
            'users': [{'email': u.email, 'role': u.role, 'name': u.name} for u in users],
            'sample_employees': [{'id': e.id, 'name': f'{e.first_name} {e.last_name}', 'email': e.email} for e in employees],
            'sample_skills': [{'id': s.skill_id, 'name': s.skill_name, 'category': s.skill_category} for s in skills]
        })
    except Exception as e:
        log_route_error('GET', 'EmployeeSkillTest', error_message=str(e), exception=e)
        return jsonify({
            'error': 'DB test failed',
            'details': str(e)
        }), 500

@employee_skill_bp.route('/test-auth', methods=['GET'])
@jwt_required()
def test_auth():
    """Test authentication endpoint"""
    try:
        log_route_entry('GET', 'EmployeeSkillTestAuth')
        current_user_email = get_jwt_identity()
        current_user = User.query.filter_by(email=current_user_email).first()
        log_route_success('GET', 'EmployeeSkillTestAuth', user_found=current_user is not None)
        return jsonify({
            'message': 'Authentication test successful',
            'user_email': current_user_email,
            'user_found': current_user is not None,
            'user_role': current_user.role if current_user else 'None',
            'user_name': current_user.name if current_user else 'None'
        })
    except Exception as e:
        log_route_error('GET', 'EmployeeSkillTestAuth', error_message=str(e), exception=e)
        return jsonify({
            'error': 'Auth test failed',
            'details': str(e)
        }), 500

@employee_skill_bp.route('/test-no-auth', methods=['GET'])
def test_employee_skills_no_auth():
    """Test employee skills endpoint without authentication for debugging"""
    try:
        log_route_entry('GET', 'EmployeeSkillTestNoAuth')
        # Get all employee skills with related data
        employee_skills = db.session.query(EmployeeSkill).join(Employee).join(Skill).all()
        
        skills_data = []
        for es in employee_skills:
            try:
                skill_data = es.to_dict()
                skills_data.append(skill_data)
            except Exception as e:
                logger.warning(f'Error serializing employee skill {es.employee_skill_id}: {str(e)}')
                # Create a basic dict without the problematic field
                skill_data = {
                    'employee_skill_id': es.employee_skill_id,
                    'emp_id': es.emp_id,
                    'skill_id': es.skill_id,
                    'proficiency_level': es.proficiency_level,
                    'certified': es.certified,
                    'certification_name': es.certification_name,
                    'certification_date': es.certification_date.isoformat() if es.certification_date else None,
                    'start_date': None,  # Set to None if field doesn't exist
                    'expiry_date': es.expiry_date.isoformat() if es.expiry_date else None,
                    'last_assessed': es.last_assessed.strftime('%Y-%m') if es.last_assessed else None
                }
                skills_data.append(skill_data)
        
        log_route_success('GET', 'EmployeeSkillTestNoAuth', total_count=len(skills_data))
        return jsonify({
            'message': 'Employee skills test successful',
            'count': len(skills_data),
            'data': skills_data[:10]  # Return first 10 for testing
        })
    except Exception as e:
        log_route_error('GET', 'EmployeeSkillTestNoAuth', error_message=str(e), exception=e)
        return jsonify({
            'error': 'Employee skills test failed',
            'details': str(e)
        }), 500

@employee_skill_bp.route('', methods=['GET'])
@jwt_required()
def get_employee_skills():
    """Get all employee skills with optional filtering"""
    try:
        log_route_entry('GET', 'EmployeeSkill', **{k: v for k, v in request.args.items()})
        # Query parameters for filtering
        employee_id = request.args.get('employee_id')
        skill_id = request.args.get('skill_id')
        proficiency_level = request.args.get('proficiency_level')
        certified = request.args.get('certified')
        
        # Use joins to avoid N+1 query problem
        query = db.session.query(EmployeeSkill, Employee, Skill).join(
            Employee, EmployeeSkill.emp_id == Employee.id
        ).join(
            Skill, EmployeeSkill.skill_id == Skill.skill_id
        )
        
        if employee_id:
            # Convert string to integer for proper comparison
            try:
                employee_id_int = int(employee_id)
                query = query.filter(EmployeeSkill.emp_id == employee_id_int)
            except (ValueError, TypeError):
                log_route_error('GET', 'EmployeeSkill', error_message='Invalid employee_id format', error_code='INVALID_EMPLOYEE_ID')
                return jsonify({
                    'error': 'Invalid employee_id format',
                    'code': 'INVALID_EMPLOYEE_ID'
                }), 400
        if skill_id:
            query = query.filter(EmployeeSkill.skill_id == skill_id)
        if proficiency_level:
            query = query.filter(EmployeeSkill.proficiency_level == proficiency_level)
        if certified is not None:
            query = query.filter(EmployeeSkill.certified == (certified.lower() == 'true'))
        
        # Add limit to prevent timeout with very large datasets
        results = query.order_by(EmployeeSkill.emp_id, EmployeeSkill.skill_id).limit(5000).all()
        
        # Build response data efficiently
        employee_skills_with_details = []
        for emp_skill, employee, skill in results:
            emp_skill_dict = emp_skill.to_dict()
            emp_skill_dict.update({
                'employee_name': f"{employee.first_name} {employee.last_name}",
                'employee_employee_id': employee.employee_id,
                'skill_name': skill.skill_name,
                'skill_category': skill.skill_category
            })
            employee_skills_with_details.append(emp_skill_dict)
        
        log_route_success('GET', 'EmployeeSkill', total_count=len(employee_skills_with_details))
        return jsonify({
            'employee_skills': employee_skills_with_details,
            'total': len(employee_skills_with_details)
        })
    except Exception as e:
        log_route_error('GET', 'EmployeeSkill', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        log_error_with_context(e, "fetching employee skills")
        error_response = create_error_response(
            'Unable to fetch employee skills',
            'FETCH_ERROR',
            exception=e,
            include_details=True
        )
        return jsonify(error_response), 500

@employee_skill_bp.route('/<int:employee_skill_id>', methods=['GET'])
@jwt_required()
def get_employee_skill(employee_skill_id):
    """Get a specific employee skill"""
    try:
        log_route_entry('GET', 'EmployeeSkill', entity_id=employee_skill_id)
        employee_skill = EmployeeSkill.query.get_or_404(employee_skill_id)
        emp_skill_dict = employee_skill.to_dict()
        emp_skill_dict.update({
            'employee_name': f"{employee_skill.employee.first_name} {employee_skill.employee.last_name}" if employee_skill.employee else "Unknown",
            'employee_employee_id': employee_skill.employee.employee_id if employee_skill.employee else "Unknown",
            'skill_name': employee_skill.skill.skill_name if employee_skill.skill else "Unknown",
            'skill_category': employee_skill.skill.skill_category if employee_skill.skill else "Unknown"
        })
        
        log_route_success('GET', 'EmployeeSkill', entity_id=employee_skill_id)
        return jsonify({'employee_skill': emp_skill_dict})
    except Exception as e:
        log_route_error('GET', 'EmployeeSkill', error_message=str(e), error_code='EMPLOYEE_SKILL_NOT_FOUND', entity_id=employee_skill_id, exception=e)
        log_error_with_context(e, f"fetching employee skill {employee_skill_id}")
        error_response = create_error_response(
            'Employee skill not found',
            'EMPLOYEE_SKILL_NOT_FOUND',
            exception=e,
            include_details=True
        )
        return jsonify(error_response), 404

@employee_skill_bp.route('/test-create', methods=['POST'])
def test_create_employee_skill():
    """Test employee skill creation without authentication"""
    try:
        log_route_entry('CREATE', 'EmployeeSkillTest', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        logger.info(f'Test create - Received data: {data}')
        
        if not data:
            log_route_error('CREATE', 'EmployeeSkillTest', error_message='No data provided', error_code='NO_DATA')
            return jsonify({'error': 'No data provided'}), 400
        
        # Validate required fields
        required_fields = ['emp_id', 'skill_id', 'proficiency_level']
        for field in required_fields:
            if field not in data:
                log_route_error('CREATE', 'EmployeeSkillTest', error_message=f'Missing required field: {field}', error_code='MISSING_FIELD')
                return jsonify({'error': f'Missing required field: {field}'}), 400
        
        # Check if employee exists
        employee = Employee.query.get(data['emp_id'])
        if not employee:
            log_route_error('CREATE', 'EmployeeSkillTest', error_message=f'Employee with ID {data["emp_id"]} not found', error_code='EMPLOYEE_NOT_FOUND')
            return jsonify({
                'error': f'Employee with ID {data["emp_id"]} not found',
                'available_employees': [{'id': e.id, 'name': f'{e.first_name} {e.last_name}'} for e in Employee.query.limit(5).all()]
            }), 400
        
        # Check if skill exists
        skill = Skill.query.get(data['skill_id'])
        if not skill:
            log_route_error('CREATE', 'EmployeeSkillTest', error_message=f'Skill with ID {data["skill_id"]} not found', error_code='SKILL_NOT_FOUND')
            return jsonify({
                'error': f'Skill with ID {data["skill_id"]} not found',
                'available_skills': [{'id': s.skill_id, 'name': s.skill_name} for s in Skill.query.limit(5).all()]
            }), 400
        
        # Create employee skill
        employee_skill = EmployeeSkill(
            emp_id=data['emp_id'],
            skill_id=data['skill_id'],
            proficiency_level=data['proficiency_level'],
            certified=data.get('certified', False),
            certification_name=data.get('certification_name'),
            last_assessed=data.get('last_assessed')
        )
        
        db.session.add(employee_skill)
        db.session.commit()
        
        log_route_success('CREATE', 'EmployeeSkillTest', entity_id=employee_skill.employee_skill_id, emp_id=data['emp_id'], skill_id=data['skill_id'])
        return jsonify({
            'message': 'Test employee skill created successfully',
            'employee_skill': employee_skill.to_dict()
        })
        
    except Exception as e:
        log_route_error('CREATE', 'EmployeeSkillTest', error_message=str(e), error_code='CREATE_ERROR', exception=e)
        db.session.rollback()
        return jsonify({
            'error': 'Test create failed',
            'details': str(e)
        }), 500

@employee_skill_bp.route('', methods=['POST'])
@jwt_required()
def create_employee_skill():
    """Create a new employee skill"""
    try:
        log_route_entry('CREATE', 'EmployeeSkill', **request.get_json() if request.get_json() else {})
        # Check user permissions
        current_user_email = get_jwt_identity()
        logger.info(f'JWT Identity received: {current_user_email}')
        logger.info(f'Type of JWT Identity: {type(current_user_email)}')
        
        # Check if it's a Google user ID instead of email
        if current_user_email and not '@' in str(current_user_email):
            logger.warning(f'Received Google user ID instead of email: {current_user_email}')
            # Try to find user by google_id instead
            current_user = User.query.filter_by(google_id=current_user_email).first()
            if current_user:
                logger.info(f'Found user by Google ID: {current_user.email}')
            else:
                logger.error(f'No user found with Google ID: {current_user_email}')
                # Try to create a temporary user for this Google ID
                logger.info(f'Creating temporary user for Google ID: {current_user_email}')
                current_user = User(
                    email=f'google_{current_user_email}@squareshift.co',
                    name=f'Google User {current_user_email}',
                    google_id=current_user_email,
                    role='user'
                )
                db.session.add(current_user)
                db.session.commit()
                logger.info(f'Created temporary user: {current_user.email}')
        else:
            current_user = User.query.filter_by(email=current_user_email).first()
            logger.info(f'Found user by email: {current_user.email if current_user else "None"}')
        
        logger.info(f'Current user: {current_user.email if current_user else "None"}, Role: {current_user.role if current_user else "None"}')
        
        # For now, allow all authenticated users to create employee skills
        # TODO: Implement proper role-based permissions
        if not current_user:
            log_route_error('CREATE', 'EmployeeSkill', error_message='User not found', error_code='USER_NOT_FOUND')
            return jsonify({
                'error': 'User not found',
                'code': 'USER_NOT_FOUND',
                'user_email': current_user_email
            }), 403
        
        data = request.get_json()
        logger.info(f'Received employee skill data: {data}')
        
        if not data:
            log_route_error('CREATE', 'EmployeeSkill', error_message='No data provided', error_code='NO_DATA')
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate required fields
        required_fields = ['emp_id', 'skill_id', 'proficiency_level']
        for field in required_fields:
            if not data.get(field):
                log_route_error('CREATE', 'EmployeeSkill', error_message=f'Missing required field: {field}', error_code='MISSING_FIELD')
                return jsonify({
                    'error': f'{field} is required',
                    'code': 'MISSING_FIELD'
                }), 400
        
        # Validate proficiency level
        valid_levels = ['Beginner', 'Intermediate', 'Advanced', 'Expert']
        if data['proficiency_level'] not in valid_levels:
            log_route_error('CREATE', 'EmployeeSkill', error_message=f'Invalid proficiency level: {data["proficiency_level"]}', error_code='INVALID_PROFICIENCY_LEVEL')
            return jsonify({
                'error': f'proficiency_level must be one of: {", ".join(valid_levels)}',
                'code': 'INVALID_PROFICIENCY_LEVEL'
            }), 400
        
        # Check if employee and skill exist
        employee = Employee.query.get(data['emp_id'])
        logger.info(f'Employee lookup for ID {data["emp_id"]}: {employee.first_name if employee else "Not found"}')
        if not employee:
            log_route_error('CREATE', 'EmployeeSkill', error_message=f'Employee with ID {data["emp_id"]} not found', error_code='EMPLOYEE_NOT_FOUND')
            return jsonify({
                'error': f'Employee with ID {data["emp_id"]} not found',
                'code': 'EMPLOYEE_NOT_FOUND',
                'available_employees': [{'id': e.id, 'name': f'{e.first_name} {e.last_name}'} for e in Employee.query.limit(5).all()]
            }), 400
        
        skill = Skill.query.get(data['skill_id'])
        logger.info(f'Skill lookup for ID {data["skill_id"]}: {skill.skill_name if skill else "Not found"}')
        if not skill:
            log_route_error('CREATE', 'EmployeeSkill', error_message=f'Skill with ID {data["skill_id"]} not found', error_code='SKILL_NOT_FOUND')
            return jsonify({
                'error': f'Skill with ID {data["skill_id"]} not found',
                'code': 'SKILL_NOT_FOUND',
                'available_skills': [{'id': s.skill_id, 'name': s.skill_name} for s in Skill.query.limit(5).all()]
            }), 400
        
        # Check for duplicate employee skill
        existing_emp_skill = EmployeeSkill.query.filter_by(
            emp_id=data['emp_id'],
            skill_id=data['skill_id']
        ).first()
        logger.info(f'Duplicate check: {existing_emp_skill.employee_skill_id if existing_emp_skill else "No duplicate found"}')
        
        if existing_emp_skill:
            log_route_warning('CREATE', 'EmployeeSkill', warning_message='Employee already has this skill', error_code='DUPLICATE_EMPLOYEE_SKILL')
            return jsonify({
                'error': 'Employee already has this skill',
                'code': 'DUPLICATE_EMPLOYEE_SKILL'
            }), 400
        
        # Parse dates if provided
        certification_date = None
        start_date = None
        expiry_date = None
        last_assessed = None
        
        if data.get('certification_date'):
            certification_date = datetime.strptime(data['certification_date'], '%Y-%m-%d').date()
        if data.get('start_date'):
            try:
                start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
            except (ValueError, TypeError):
                start_date = None
        if data.get('expiry_date'):
            expiry_date = datetime.strptime(data['expiry_date'], '%Y-%m-%d').date()
        if data.get('last_assessed'):
            # Handle both YYYY-MM-DD and YYYY-MM formats
            last_assessed_str = data['last_assessed'].strip()
            if len(last_assessed_str) == 7 and last_assessed_str.count('-') == 1:
                # YYYY-MM format - convert to YYYY-MM-01 (first day of month)
                last_assessed = datetime.strptime(last_assessed_str + '-01', '%Y-%m-%d').date()
            else:
                # YYYY-MM-DD format
                last_assessed = datetime.strptime(last_assessed_str, '%Y-%m-%d').date()
        
        # Create employee skill
        employee_skill_data = {
            'emp_id': data['emp_id'],
            'skill_id': data['skill_id'],
            'proficiency_level': data['proficiency_level'],
            'certified': data.get('certified', False),
            'certification_name': data.get('certification_name'),
            'certification_date': certification_date,
            'expiry_date': expiry_date,
            'last_assessed': last_assessed,
            'description_note': data.get('description_note')
        }
        
        # Only add start_date if it's available (after migration)
        if start_date is not None:
            employee_skill_data['start_date'] = start_date
            
        employee_skill = EmployeeSkill(**employee_skill_data)
        
        logger.info(f'Creating employee skill: emp_id={data["emp_id"]}, skill_id={data["skill_id"]}, level={data["proficiency_level"]}')
        db.session.add(employee_skill)
        db.session.commit()
        logger.info(f'Employee skill created with ID: {employee_skill.employee_skill_id}')

        # Include related data for the response
        emp_skill_dict = employee_skill.to_dict()
        emp_skill_dict.update({
            'employee_name': f"{employee_skill.employee.first_name} {employee_skill.employee.last_name}" if employee_skill.employee else "Unknown",
            'employee_employee_id': employee_skill.employee.employee_id if employee_skill.employee else "Unknown",
            'skill_name': employee_skill.skill.skill_name if employee_skill.skill else "Unknown",
            'skill_category': employee_skill.skill.skill_category if employee_skill.skill else "Unknown"
        })
        
        # Log audit trail
        logger.info(f'Employee skill {employee_skill.employee_skill_id} created by user {current_user.name} ({current_user.email}). '
                   f'Employee: {employee_skill.employee.first_name} {employee_skill.employee.last_name}, '
                   f'Skill: {employee_skill.skill.skill_name}, '
                   f'Level: {employee_skill.proficiency_level}')
        
        # Log audit action
        try:
            # Get user info from JWT payload for better accuracy
            jwt_payload = get_jwt()
            logger.info(f"JWT payload for audit logging: {jwt_payload}")
            user_name = jwt_payload.get('name', current_user.name)
            user_email = jwt_payload.get('email', current_user.email)
            logger.info(f"Extracted user info: name='{user_name}', email='{user_email}'")
            
            # If we still have generic Google user info, try to get real user info from database
            if user_name.startswith('Google User') or user_email.startswith('google_'):
                # Try to find a real user with this Google ID
                real_user = User.query.filter_by(google_id=current_user_email).first()
                if real_user and real_user.name != f'Google User {current_user_email}':
                    user_name = real_user.name
                    user_email = real_user.email
                    logger.info(f"Found real user info: {user_name} ({user_email})")
                else:
                    # If no real user found, use a more descriptive name
                    user_name = f"Google User ({current_user_email})"
                    user_email = f"google_{current_user_email}@squareshift.co"
            
            log_audit_action(
                action_page="Skills",
                action_performed="CREATE",
                entity_id=employee_skill.employee_skill_id,
                entity_name=f"{employee_skill.employee.first_name} {employee_skill.employee.last_name} -> {employee_skill.skill.skill_name}",
                new_values=emp_skill_dict,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('CREATE', 'EmployeeSkill', entity_id=employee_skill.employee_skill_id, emp_id=data['emp_id'], skill_id=data['skill_id'])
        return jsonify({
            'message': 'Employee skill created successfully',
            'employee_skill': emp_skill_dict
        }), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'EmployeeSkill', error_message=str(e), error_code='CREATE_ERROR', exception=e)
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
        log_route_entry('UPDATE', 'EmployeeSkill', entity_id=employee_skill_id, **request.get_json() if request.get_json() else {})
        # Check user permissions
        current_user_email = get_jwt_identity()
        logger.info(f'JWT Identity received: {current_user_email}')
        logger.info(f'Type of JWT Identity: {type(current_user_email)}')
        
        # Check if it's a Google user ID instead of email
        if current_user_email and not '@' in str(current_user_email):
            logger.warning(f'Received Google user ID instead of email: {current_user_email}')
            # Try to find user by google_id instead
            current_user = User.query.filter_by(google_id=current_user_email).first()
            if current_user:
                logger.info(f'Found user by Google ID: {current_user.email}')
            else:
                logger.error(f'No user found with Google ID: {current_user_email}')
                # Try to create a temporary user for this Google ID
                logger.info(f'Creating temporary user for Google ID: {current_user_email}')
                current_user = User(
                    email=f'google_{current_user_email}@squareshift.co',
                    name=f'Google User {current_user_email}',
                    google_id=current_user_email,
                    role='user'
                )
                db.session.add(current_user)
                db.session.commit()
                logger.info(f'Created temporary user: {current_user.email}')
        else:
            current_user = User.query.filter_by(email=current_user_email).first()
            logger.info(f'Found user by email: {current_user.email if current_user else "None"}')
        
        logger.info(f'Current user: {current_user.email if current_user else "None"}, Role: {current_user.role if current_user else "None"}')
        
        # For now, allow all authenticated users to update employee skills
        # TODO: Implement proper role-based permissions
        if not current_user:
            log_route_error('UPDATE', 'EmployeeSkill', error_message='User not found', error_code='USER_NOT_FOUND', entity_id=employee_skill_id)
            return jsonify({
                'error': 'User not found',
                'code': 'USER_NOT_FOUND',
                'user_email': current_user_email
            }), 403
        
        employee_skill = EmployeeSkill.query.get_or_404(employee_skill_id)
        data = request.get_json()
        
        # Store old values for audit logging
        old_values = employee_skill.to_dict()
        
        if not data:
            log_route_error('UPDATE', 'EmployeeSkill', error_message='No data provided', error_code='NO_DATA', entity_id=employee_skill_id)
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate proficiency level if provided
        if 'proficiency_level' in data:
            valid_levels = ['Beginner', 'Intermediate', 'Advanced', 'Expert']
            if data['proficiency_level'] not in valid_levels:
                log_route_error('UPDATE', 'EmployeeSkill', error_message=f'Invalid proficiency level: {data["proficiency_level"]}', error_code='INVALID_PROFICIENCY_LEVEL', entity_id=employee_skill_id)
                return jsonify({
                    'error': f'proficiency_level must be one of: {", ".join(valid_levels)}',
                    'code': 'INVALID_PROFICIENCY_LEVEL'
                }), 400
        
        # Update employee skill fields
        for field, value in data.items():
            if hasattr(employee_skill, field) and field != 'employee_skill_id':
                if field == 'last_assessed' and value and value.strip():
                    # Handle both YYYY-MM-DD and YYYY-MM formats
                    last_assessed_str = value.strip()
                    if len(last_assessed_str) == 7 and last_assessed_str.count('-') == 1:
                        # YYYY-MM format - convert to YYYY-MM-01 (first day of month)
                        setattr(employee_skill, field, datetime.strptime(last_assessed_str + '-01', '%Y-%m-%d').date())
                    else:
                        # YYYY-MM-DD format
                        setattr(employee_skill, field, datetime.strptime(last_assessed_str, '%Y-%m-%d').date())
                elif field in ['certification_date', 'start_date', 'expiry_date'] and value and value.strip():
                    setattr(employee_skill, field, datetime.strptime(value, '%Y-%m-%d').date())
                elif field in ['certification_date', 'start_date', 'expiry_date', 'last_assessed'] and not value:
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
        
        # Log audit trail
        logger.info(f'Employee skill {employee_skill_id} updated by user {current_user.name} ({current_user.email}). '
                   f'Employee: {employee_skill.employee.first_name} {employee_skill.employee.last_name}, '
                   f'Skill: {employee_skill.skill.skill_name}, '
                   f'Level: {employee_skill.proficiency_level}')
        
        # Log audit action
        try:
            # Get user info from JWT payload for better accuracy
            jwt_payload = get_jwt()
            user_name = jwt_payload.get('name', current_user.name)
            user_email = jwt_payload.get('email', current_user.email)
            
            log_audit_action(
                action_page="Skills",
                action_performed="EDIT",
                entity_id=employee_skill.employee_skill_id,
                entity_name=f"{employee_skill.employee.first_name} {employee_skill.employee.last_name} -> {employee_skill.skill.skill_name}",
                old_values=old_values,
                new_values=data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('UPDATE', 'EmployeeSkill', entity_id=employee_skill_id)
        return jsonify({
            'message': 'Employee skill updated successfully',
            'employee_skill': emp_skill_dict
        })
        
    except Exception as e:
        db.session.rollback()
        log_route_error('UPDATE', 'EmployeeSkill', error_message=str(e), error_code='UPDATE_ERROR', entity_id=employee_skill_id, exception=e)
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
        log_route_entry('DELETE', 'EmployeeSkill', entity_id=employee_skill_id)
        # Check user permissions
        current_user_email = get_jwt_identity()
        logger.info(f'JWT Identity received: {current_user_email}')
        logger.info(f'Type of JWT Identity: {type(current_user_email)}')
        
        # Check if it's a Google user ID instead of email
        if current_user_email and not '@' in str(current_user_email):
            logger.warning(f'Received Google user ID instead of email: {current_user_email}')
            # Try to find user by google_id instead
            current_user = User.query.filter_by(google_id=current_user_email).first()
            if current_user:
                logger.info(f'Found user by Google ID: {current_user.email}')
            else:
                logger.error(f'No user found with Google ID: {current_user_email}')
                # Try to create a temporary user for this Google ID
                logger.info(f'Creating temporary user for Google ID: {current_user_email}')
                current_user = User(
                    email=f'google_{current_user_email}@squareshift.co',
                    name=f'Google User {current_user_email}',
                    google_id=current_user_email,
                    role='user'
                )
                db.session.add(current_user)
                db.session.commit()
                logger.info(f'Created temporary user: {current_user.email}')
        else:
            current_user = User.query.filter_by(email=current_user_email).first()
            logger.info(f'Found user by email: {current_user.email if current_user else "None"}')
        
        logger.info(f'Current user: {current_user.email if current_user else "None"}, Role: {current_user.role if current_user else "None"}')
        
        # For now, allow all authenticated users to delete employee skills
        # TODO: Implement proper role-based permissions
        if not current_user:
            log_route_error('DELETE', 'EmployeeSkill', error_message='User not found', error_code='USER_NOT_FOUND', entity_id=employee_skill_id)
            return jsonify({
                'error': 'User not found',
                'code': 'USER_NOT_FOUND',
                'user_email': current_user_email
            }), 403
        
        employee_skill = EmployeeSkill.query.get_or_404(employee_skill_id)
        
        # Store employee skill info for logging
        employee_name = f"{employee_skill.employee.first_name} {employee_skill.employee.last_name}" if employee_skill.employee else "Unknown"
        skill_name = employee_skill.skill.skill_name if employee_skill.skill else "Unknown"
        employee_skill_data = employee_skill.to_dict()  # Capture data before deletion
        
        db.session.delete(employee_skill)
        db.session.commit()
        
        logger.info(f'Employee skill {employee_skill_id} ({employee_name} -> {skill_name}) deleted successfully')
        
        # Log audit action
        try:
            # Get user info from JWT payload for better accuracy
            jwt_payload = get_jwt()
            user_name = jwt_payload.get('name', current_user.name)
            user_email = jwt_payload.get('email', current_user.email)
            
            log_audit_action(
                action_page="Skills",
                action_performed="DELETE",
                entity_id=employee_skill_id,
                entity_name=f"{employee_name} -> {skill_name}",
                old_values=employee_skill_data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('DELETE', 'EmployeeSkill', entity_id=employee_skill_id, employee_name=employee_name, skill_name=skill_name)
        return jsonify({
            'message': 'Employee skill deleted successfully',
            'deleted_employee_skill_id': employee_skill_id
        })
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'EmployeeSkill', error_message=str(e), error_code='DELETE_ERROR', entity_id=employee_skill_id, exception=e)
        log_error_with_context(e, f"deleting employee skill {employee_skill_id}")
        error_response = create_error_response(
            'Unable to delete employee skill',
            'DELETE_ERROR',
            exception=e,
            include_details=True
        )
        return jsonify(error_response), 500

@employee_skill_bp.route('/employee/<int:employee_id>', methods=['GET'])
@jwt_required()
def get_employee_skills_by_employee(employee_id):
    """Get all skills for a specific employee"""
    try:
        log_route_entry('GET', 'EmployeeSkill', entity_id=employee_id, employee_id=employee_id)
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
        
        log_route_success('GET', 'EmployeeSkill', entity_id=employee_id, total_skills=len(employee_skills))
        return jsonify({
            'employee_id': employee_id,
            'employee_name': f"{employee.first_name} {employee.last_name}",
            'employee_skills': skills_with_details,
            'total_skills': len(employee_skills)
        })
    except Exception as e:
        log_route_error('GET', 'EmployeeSkill', error_message=str(e), error_code='FETCH_ERROR', entity_id=employee_id, exception=e)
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
        log_route_entry('GET', 'ProficiencyLevel')
        levels = ['Beginner', 'Intermediate', 'Advanced', 'Expert']
        
        log_route_success('GET', 'ProficiencyLevel', total_count=len(levels))
        return jsonify({
            'proficiency_levels': levels,
            'total': len(levels)
        })
    except Exception as e:
        log_route_error('GET', 'ProficiencyLevel', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching proficiency levels',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_skill_bp.route('/bulk', methods=['POST'])
@jwt_required()
def bulk_create_employee_skills():
    """Bulk create employee skills"""
    try:
        log_route_entry('BULK_CREATE', 'EmployeeSkill', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        if not data or 'employee_skills' not in data:
            log_route_error('BULK_CREATE', 'EmployeeSkill', error_message='No employee skills data provided', error_code='NO_DATA')
            return jsonify({
                'error': 'No employee skills data provided',
                'code': 'NO_DATA'
            }), 400
        
        employee_skills_data = data['employee_skills']
        if not isinstance(employee_skills_data, list):
            log_route_error('BULK_CREATE', 'EmployeeSkill', error_message='employee_skills must be a list', error_code='INVALID_DATA_FORMAT')
            return jsonify({
                'error': 'employee_skills must be a list',
                'code': 'INVALID_DATA_FORMAT'
            }), 400
        
        created_skills = []
        errors = []
        
        for skill_data in employee_skills_data:
            try:
                # Validate required fields
                required_fields = ['emp_id', 'skill_id', 'proficiency_level']
                for field in required_fields:
                    if not skill_data.get(field):
                        errors.append(f'Missing required field: {field}')
                        continue
                
                # Validate proficiency level
                valid_levels = ['Beginner', 'Intermediate', 'Advanced', 'Expert']
                if skill_data['proficiency_level'] not in valid_levels:
                    errors.append(f'Invalid proficiency level: {skill_data["proficiency_level"]}')
                    continue
                
                # Check if employee and skill exist
                employee = Employee.query.get(skill_data['emp_id'])
                if not employee:
                    errors.append(f'Employee not found: {skill_data["emp_id"]}')
                    continue
                
                skill = Skill.query.get(skill_data['skill_id'])
                if not skill:
                    errors.append(f'Skill not found: {skill_data["skill_id"]}')
                    continue
                
                # Check for duplicate
                existing_emp_skill = EmployeeSkill.query.filter_by(
                    emp_id=skill_data['emp_id'],
                    skill_id=skill_data['skill_id']
                ).first()
                
                if existing_emp_skill:
                    errors.append(f'Employee skill already exists: {employee.first_name} {employee.last_name} - {skill.skill_name}')
                    continue
                
                # Parse dates if provided
                certification_date = None
                start_date = None
                expiry_date = None
                last_assessed = None
                
                if skill_data.get('certification_date'):
                    certification_date = datetime.strptime(skill_data['certification_date'], '%Y-%m-%d').date()
                if skill_data.get('start_date'):
                    start_date = datetime.strptime(skill_data['start_date'], '%Y-%m-%d').date()
                if skill_data.get('expiry_date'):
                    expiry_date = datetime.strptime(skill_data['expiry_date'], '%Y-%m-%d').date()
                if skill_data.get('last_assessed'):
                    # Handle both YYYY-MM-DD and YYYY-MM formats
                    last_assessed_str = skill_data['last_assessed'].strip()
                    if len(last_assessed_str) == 7 and last_assessed_str.count('-') == 1:
                        # YYYY-MM format - convert to YYYY-MM-01 (first day of month)
                        last_assessed = datetime.strptime(last_assessed_str + '-01', '%Y-%m-%d').date()
                    else:
                        # YYYY-MM-DD format
                        last_assessed = datetime.strptime(last_assessed_str, '%Y-%m-%d').date()
                
                # Create employee skill
                employee_skill = EmployeeSkill(
                    emp_id=skill_data['emp_id'],
                    skill_id=skill_data['skill_id'],
                    proficiency_level=skill_data['proficiency_level'],
                    certified=skill_data.get('certified', False),
                    certification_name=skill_data.get('certification_name'),
                    certification_date=certification_date,
                    start_date=start_date,
                    expiry_date=expiry_date,
                    last_assessed=last_assessed
                )
                
                db.session.add(employee_skill)
                created_skills.append(employee_skill)
                
            except Exception as e:
                errors.append(f'Error processing skill data: {str(e)}')
                continue
        
        # Commit all changes
        db.session.commit()
        
        # Prepare response data
        response_data = []
        for emp_skill in created_skills:
            emp_skill_dict = emp_skill.to_dict()
            emp_skill_dict.update({
                'employee_name': f"{emp_skill.employee.first_name} {emp_skill.employee.last_name}" if emp_skill.employee else "Unknown",
                'skill_name': emp_skill.skill.skill_name if emp_skill.skill else "Unknown",
                'skill_category': emp_skill.skill.skill_category if emp_skill.skill else "Unknown"
            })
            response_data.append(emp_skill_dict)
        
        logger.info(f'Bulk created {len(created_skills)} employee skills')
        
        log_bulk_operation('CREATE', 'EmployeeSkill', len(employee_skills_data), len(created_skills), len(errors))
        return jsonify({
            'message': f'Successfully created {len(created_skills)} employee skills',
            'created_skills': response_data,
            'total_created': len(created_skills),
            'errors': errors if errors else None
        }), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('BULK_CREATE', 'EmployeeSkill', error_message=str(e), error_code='BULK_CREATE_ERROR', exception=e)
        return jsonify({
            'error': 'Error bulk creating employee skills',
            'code': 'BULK_CREATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_skill_bp.route('/matrix', methods=['GET'])
@jwt_required()
def get_skills_matrix():
    """Get Skills data for all employees and skills"""
    try:
        log_route_entry('GET', 'EmployeeSkillMatrix')
        # Get all employees with limit to prevent timeout
        employees = Employee.query.limit(100).all()
        
        # Get all skills with limit to prevent timeout
        skills = Skill.query.limit(50).all()
        
        # Get all employee skills with joins to avoid N+1 queries
        employee_skills = db.session.query(EmployeeSkill, Employee, Skill).join(
            Employee, EmployeeSkill.emp_id == Employee.id
        ).join(
            Skill, EmployeeSkill.skill_id == Skill.skill_id
        ).all()
        
        # Create employee skill map for quick lookup
        employee_skill_map = {}
        for emp_skill, employee, skill in employee_skills:
            key = f"{emp_skill.emp_id}_{emp_skill.skill_id}"
            employee_skill_map[key] = emp_skill
        
        # Build matrix data
        matrix_data = []
        for employee in employees:
            employee_row = {
                'employee': employee.to_dict(),
                'skills': []
            }
            
            for skill in skills:
                key = f"{employee.id}_{skill.skill_id}"
                emp_skill = employee_skill_map.get(key)
                
                skill_data = {
                    'skill': skill.to_dict(),
                    'employee_skill': emp_skill.to_dict() if emp_skill else None
                }
                employee_row['skills'].append(skill_data)
            
            matrix_data.append(employee_row)
        
        log_route_success('GET', 'EmployeeSkillMatrix', total_employees=len(employees), total_skills=len(skills))
        return jsonify({
            'matrix_data': matrix_data,
            'employees': [emp.to_dict() for emp in employees],
            'skills': [skill.to_dict() for skill in skills],
            'total_employees': len(employees),
            'total_skills': len(skills)
        })
        
    except Exception as e:
        log_route_error('GET', 'EmployeeSkillMatrix', error_message=str(e), error_code='MATRIX_FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching Skills',
            'code': 'MATRIX_FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500




