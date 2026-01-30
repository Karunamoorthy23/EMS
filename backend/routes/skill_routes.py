"""
Skill management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
import pandas as pd
from datetime import datetime, date
from database.models import db, Skill, EmployeeSkill, Employee
from utils.audit_utils import log_audit_action
from middlewares.permission_middleware import require_permission
from utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)
skill_bp = Blueprint('skills', __name__)

@skill_bp.route('', methods=['GET'])
@jwt_required()
def get_skills():
    """Get skills with pagination, search, and optional filtering"""
    try:
        from sqlalchemy import func, or_
        log_route_entry('GET', 'Skill', **{k: v for k, v in request.args.items()})
        # Query parameters for filtering
        category = request.args.get('category')
        
        # Get pagination parameters
        limit = request.args.get('limit', type=int, default=None)
        offset = request.args.get('offset', type=int, default=0)
        
        # Get search parameter
        search = request.args.get('search', '').strip()
        
        # Query parameters for filtering
        category = request.args.get('category')  # Legacy single category filter
        parent_category = request.args.get('parent_category')  # Multiple values, comma-separated
        skill_category = request.args.get('skill_category')  # Multiple values, comma-separated
        
        # Build query
        query = Skill.query
        
        # Apply search filter (searches in skill_name)
        if search:
            search_term = f'%{search}%'
            query = query.filter(Skill.skill_name.ilike(search_term))
        
        # Apply legacy category filter (for backward compatibility)
        if category:
            query = query.filter(Skill.skill_category == category)
        
        # Apply parent_category filter (supports multiple values)
        if parent_category:
            parent_categories = [cat.strip() for cat in parent_category.split(',') if cat.strip()]
            if parent_categories:
                # Handle 'Others' special case - skills with null or empty parent_skill
                if 'Others' in parent_categories:
                    parent_categories.remove('Others')
                    if parent_categories:
                        query = query.filter(
                            or_(
                                Skill.parent_skill.in_(parent_categories),
                                Skill.parent_skill.is_(None),
                                Skill.parent_skill == ''
                            )
                        )
                    else:
                        query = query.filter(
                            or_(
                                Skill.parent_skill.is_(None),
                                Skill.parent_skill == ''
                            )
                        )
                else:
                    query = query.filter(Skill.parent_skill.in_(parent_categories))
        
        # Apply skill_category filter (supports multiple values)
        if skill_category:
            skill_categories = [cat.strip() for cat in skill_category.split(',') if cat.strip()]
            if skill_categories:
                query = query.filter(Skill.skill_category.in_(skill_categories))
        
        # Get total count (only if limit is provided, for pagination)
        total_count = None
        has_more = False
        if limit is not None:
            total_count = query.count()
            # Apply pagination
            skills = query.order_by(Skill.skill_name).offset(offset).limit(limit + 1).all()
            # Check if there are more records
            has_more = len(skills) > limit
            if has_more:
                skills = skills[:limit]  # Remove the extra record
        else:
            # No pagination - return all (with safety limit for backward compatibility)
            skills = query.order_by(Skill.skill_name).limit(1000).all()
            total_count = len(skills)
        
        log_route_success('GET', 'Skill', total_count=len(skills), category=category)
        return jsonify({
            'skills': [skill.to_dict() for skill in skills],
            'total': total_count if total_count is not None else len(skills),
            'offset': offset,
            'limit': limit,
            'has_more': has_more
        })
    except Exception as e:
        log_route_error('GET', 'Skill', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching skills',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@skill_bp.route('/minimal', methods=['GET'])
@jwt_required()
def get_skills_minimal():
    """Get skills with only skill_name field - OPTIMIZED for Analysis tab"""
    try:
        skills = Skill.query.order_by(Skill.skill_name).all()
        
        return jsonify({
            'skills': [{'skill_id': skill.skill_id, 'skill_name': skill.skill_name} for skill in skills],
            'total': len(skills)
        })
    except Exception as e:
        logger.error(f'Error fetching minimal skills: {str(e)}')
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
        log_route_entry('CREATE', 'Skill', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        if not data:
            log_route_error('CREATE', 'Skill', error_message='No data provided', error_code='NO_DATA')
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
        valid_categories = ['Technical Skill', 'Non-Technical Skill']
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
        
        # Log skill creation
        current_user_identity = get_jwt_identity()
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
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
        
        log_route_success('CREATE', 'Skill', entity_id=skill.skill_id, skill_name=skill.skill_name)
        return jsonify({
            'message': 'Skill created successfully',
            'skill': skill.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'Skill', error_message=str(e), error_code='CREATE_ERROR', exception=e)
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
        log_route_entry('UPDATE', 'Skill', entity_id=skill_id, **request.get_json() if request.get_json() else {})
        skill = Skill.query.get_or_404(skill_id)
        data = request.get_json()
        
        if not data:
            log_route_error('UPDATE', 'Skill', error_message='No data provided', error_code='NO_DATA', entity_id=skill_id)
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Store old values for audit logging
        old_values = skill.to_dict()
        
        # Validate skill category if provided
        if 'skill_category' in data:
            valid_categories = ['Technical Skill', 'Non-Technical Skill']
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
        
        # Log skill update
        current_user_identity = get_jwt_identity()
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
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
        
        log_route_success('UPDATE', 'Skill', entity_id=skill_id, skill_name=skill.skill_name)
        return jsonify({
            'message': 'Skill updated successfully',
            'skill': skill.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        log_route_error('UPDATE', 'Skill', error_message=str(e), error_code='UPDATE_ERROR', entity_id=skill_id, exception=e)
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
        log_route_entry('DELETE', 'Skill', entity_id=skill_id)
        skill = Skill.query.get_or_404(skill_id)
        
        # Store skill info for logging
        skill_name = skill.skill_name
        skill_data = skill.to_dict()  # Capture data before deletion
        
        # Check if skill has any employee skills associated
        employee_skills_count = EmployeeSkill.query.filter_by(skill_id=skill_id).count()
        logger.info(f'Found {employee_skills_count} employee skills associated with skill {skill_id}')
        
        # If skill is allocated to employees, return a specific error
        if employee_skills_count > 0:
            log_route_warning('DELETE', 'Skill', warning_message=f'Skill allocated to {employee_skills_count} employee(s)', error_code='SKILL_ALLOCATED_TO_EMPLOYEES', entity_id=skill_id)
            return jsonify({
                'error': f'Cannot delete skill "{skill_name}" because it is allocated to {employee_skills_count} employee(s). Please remove the skill from all employees first.',
                'code': 'SKILL_ALLOCATED_TO_EMPLOYEES',
                'allocated_count': employee_skills_count,
                'skill_name': skill_name
            }), 400
        
        # Delete the skill - this should cascade to employee_skills due to foreign key constraint
        db.session.delete(skill)
        db.session.commit()
        
        # Log skill deletion
        current_user_identity = get_jwt_identity()
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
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
        
        log_route_success('DELETE', 'Skill', entity_id=skill_id, skill_name=skill_name)
        return jsonify({
            'message': 'Skill deleted successfully',
            'deleted_skill_id': skill_id
        })
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'Skill', error_message=str(e), error_code='DELETE_ERROR', entity_id=skill_id, exception=e)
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
        log_route_entry('GET', 'SkillCategory')
        categories = db.session.query(Skill.skill_category).distinct().all()
        category_list = [category[0] for category in categories]
        
        log_route_success('GET', 'SkillCategory', total_count=len(category_list))
        return jsonify({
            'categories': category_list,
            'total': len(category_list)
        })
    except Exception as e:
        log_route_error('GET', 'SkillCategory', error_message=str(e), error_code='FETCH_ERROR', exception=e)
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
        log_route_entry('GET', 'ParentSkillCategory')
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
            'Non-Technical Skill', 'Game Development', 'Blockchain', 'Cybersecurity'
        ]
        
        # Combine and deduplicate
        all_categories = list(set(predefined_categories + parent_list))
        all_categories.sort()  # Sort alphabetically
        
        log_route_success('GET', 'ParentSkillCategory', total_count=len(all_categories))
        return jsonify({
            'parent_categories': all_categories,
            'total': len(all_categories)
        })
    except Exception as e:
        log_route_error('GET', 'ParentSkillCategory', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching parent skill categories',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@skill_bp.route('/bulk-import', methods=['POST'])
@jwt_required()
@require_permission('matrix-import')
def bulk_import_skills():
    """Bulk import employee skills from Excel file"""
    try:
        log_route_entry('BULK_IMPORT', 'Skill', analyze_only=request.args.get('analyze', 'false').lower() == 'true')
        # Check if this is an analysis request
        analyze_only = request.args.get('analyze', 'false').lower() == 'true'
        
        # Check if file is present
        if 'file' not in request.files:
            log_route_error('BULK_IMPORT', 'Skill', error_message='No file provided', error_code='NO_FILE')
            return jsonify({
                'error': 'No file provided',
                'code': 'NO_FILE'
            }), 400
        
        file = request.files['file']
        if file.filename == '':
            return jsonify({
                'error': 'No file selected',
                'code': 'NO_FILE_SELECTED'
            }), 400
        
        # Check file extension
        if not file.filename.lower().endswith(('.xlsx', '.xls')):
            return jsonify({
                'error': 'Only Excel files (.xlsx, .xls) are supported',
                'code': 'INVALID_FILE_TYPE'
            }), 400
        
        logger.info(f'Skill bulk import started for file: {file.filename} (analyze_only: {analyze_only})')
        
        # Read Excel file
        try:
            if file.filename.lower().endswith('.xls'):
                df = pd.read_excel(file, engine='xlrd')
            else:
                df = pd.read_excel(file, engine='openpyxl')
        except Exception as e:
            logger.error(f'Error reading Excel file: {str(e)}')
            return jsonify({
                'error': f'Error reading Excel file: {str(e)}',
                'code': 'FILE_READ_ERROR'
            }), 400
        
        if df.empty:
            return jsonify({
                'error': 'Excel file is empty',
                'code': 'EMPTY_FILE'
            }), 400
        
        # Normalize column names (case-insensitive, remove spaces, handle variations)
        df.columns = df.columns.str.strip().str.lower().str.replace(' ', '_').str.replace('-', '_')
        
        # Map column names to expected keys (handle variations)
        column_mapping = {
            'employee_id': ['employee_id', 'emp_id', 'id', 'employeeid', 'empid', 'employee number'],
            'first_name': ['first_name', 'firstname', 'fname', 'first name'],
            'last_name': ['last_name', 'lastname', 'lname', 'last name'],
            'skill_name': ['skill_name', 'skills', 'skills_name', 'skill', 'skill name', 'skills name'],
            'category': ['category', 'skill_category', 'skillcategory', 'skill category'],
            'parent_skill': ['parent_skill', 'parent_name', 'parent', 'parentskill', 'parent skill', 'parent name'],
            'proficiency_level': ['proficiency_level', 'proficiency', 'level', 'proficiencylevel', 'proficiency level'],
            'certified': ['certified', 'certification'],
            'start_date': ['start_date', 'startdate', 'start date', 'start'],
            'expiry_date': ['expiry_date', 'expirydate', 'expiry', 'expiry date', 'end_date', 'enddate', 'end date'],
            'last_assessed': ['last_assessed', 'lastassessed', 'last assessed', 'last_assessed_date']
        }
        
        # Find actual column names in the dataframe
        mapped_columns = {}
        for key, variations in column_mapping.items():
            for col in df.columns:
                if col in variations:
                    mapped_columns[key] = col
                    break
        
        # Check required columns
        required_columns = ['employee_id', 'first_name', 'last_name', 'skill_name', 'category', 'parent_skill', 'proficiency_level']
        missing_columns = [col for col in required_columns if col not in mapped_columns]
        
        if missing_columns:
            # Provide helpful mapping information
            mapped_info = {mapped_columns[k]: k for k in mapped_columns.keys()}
            return jsonify({
                'error': f'Missing required columns: {", ".join(missing_columns)}',
                'code': 'MISSING_COLUMNS',
                'available_columns': list(df.columns),
                'mapped_columns': mapped_info,
                'details': f'Found columns in file: {list(df.columns)}. Successfully mapped: {mapped_info}. Missing mappings: {", ".join(missing_columns)}. Please ensure your file has columns matching: {", ".join(required_columns)}'
            }), 400
        
        # Process and validate data
        processed_data = []
        warnings = []
        validation_errors = []
        
        for index, row in df.iterrows():
            row_num = index + 2  # +2 because index is 0-based and header is row 1
            
            try:
                # Extract data using mapped columns
                employee_id = str(row[mapped_columns['employee_id']]).strip() if pd.notna(row[mapped_columns['employee_id']]) else None
                first_name = str(row[mapped_columns['first_name']]).strip() if pd.notna(row[mapped_columns['first_name']]) else None
                last_name = str(row[mapped_columns['last_name']]).strip() if pd.notna(row[mapped_columns['last_name']]) else None
                skill_name = str(row[mapped_columns['skill_name']]).strip() if pd.notna(row[mapped_columns['skill_name']]) else None
                category = str(row[mapped_columns['category']]).strip() if pd.notna(row[mapped_columns['category']]) else None
                parent_skill = str(row[mapped_columns['parent_skill']]).strip() if pd.notna(row[mapped_columns['parent_skill']]) else None
                proficiency_level = str(row[mapped_columns['proficiency_level']]).strip() if pd.notna(row[mapped_columns['proficiency_level']]) else None
                
                # Optional fields
                certified = False
                if 'certified' in mapped_columns:
                    certified_val = row[mapped_columns['certified']]
                    if pd.notna(certified_val):
                        certified_str = str(certified_val).strip().lower()
                        certified = certified_str in ['yes', 'y', 'true', '1', 'certified']
                
                start_date = None
                if 'start_date' in mapped_columns:
                    start_val = row[mapped_columns['start_date']]
                    if pd.notna(start_val):
                        try:
                            if isinstance(start_val, str):
                                for fmt in ['%Y-%m-%d', '%d/%m/%Y', '%d-%m-%Y', '%m/%d/%Y', '%m-%d-%Y']:
                                    try:
                                        start_date = datetime.strptime(start_val.strip(), fmt).date()
                                        break
                                    except:
                                        continue
                                if not start_date:
                                    start_date = pd.to_datetime(start_val).date()
                            else:
                                if hasattr(start_val, 'date'):
                                    start_date = start_val.date()
                                elif hasattr(start_val, 'to_pydatetime'):
                                    start_date = start_val.to_pydatetime().date()
                                else:
                                    start_date = pd.to_datetime(start_val).date()
                        except Exception as e:
                            warnings.append(f'Row {row_num}: Invalid start_date format, ignoring')
                
                expiry_date = None
                if 'expiry_date' in mapped_columns:
                    expiry_val = row[mapped_columns['expiry_date']]
                    if pd.notna(expiry_val):
                        try:
                            if isinstance(expiry_val, str):
                                for fmt in ['%Y-%m-%d', '%d/%m/%Y', '%d-%m-%Y', '%m/%d/%Y', '%m-%d-%Y']:
                                    try:
                                        expiry_date = datetime.strptime(expiry_val.strip(), fmt).date()
                                        break
                                    except:
                                        continue
                                if not expiry_date:
                                    expiry_date = pd.to_datetime(expiry_val).date()
                            else:
                                if hasattr(expiry_val, 'date'):
                                    expiry_date = expiry_val.date()
                                elif hasattr(expiry_val, 'to_pydatetime'):
                                    expiry_date = expiry_val.to_pydatetime().date()
                                else:
                                    expiry_date = pd.to_datetime(expiry_val).date()
                        except Exception as e:
                            warnings.append(f'Row {row_num}: Invalid expiry_date format, ignoring')
                
                last_assessed = None
                if 'last_assessed' in mapped_columns:
                    assessed_val = row[mapped_columns['last_assessed']]
                    if pd.notna(assessed_val):
                        try:
                            if isinstance(assessed_val, str):
                                assessed_val_str = assessed_val.strip()
                                # Check if it's YYYY-MM format first
                                if len(assessed_val_str) == 7 and assessed_val_str.count('-') == 1:
                                    try:
                                        last_assessed = datetime.strptime(assessed_val_str + '-01', '%Y-%m-%d').date()
                                    except:
                                        pass
                                # If not YYYY-MM format or parsing failed, try other date formats
                                if not last_assessed:
                                    for fmt in ['%Y-%m-%d', '%d/%m/%Y', '%d-%m-%Y', '%m/%d/%Y', '%m-%d-%Y']:
                                        try:
                                            last_assessed = datetime.strptime(assessed_val_str, fmt).date()
                                            break
                                        except:
                                            continue
                                if not last_assessed:
                                    last_assessed = pd.to_datetime(assessed_val_str).date()
                            else:
                                if hasattr(assessed_val, 'date'):
                                    last_assessed = assessed_val.date()
                                elif hasattr(assessed_val, 'to_pydatetime'):
                                    last_assessed = assessed_val.to_pydatetime().date()
                                else:
                                    last_assessed = pd.to_datetime(assessed_val).date()
                        except Exception as e:
                            warnings.append(f'Row {row_num}: Invalid last_assessed format, ignoring')
                
                # Validate required fields
                if not employee_id:
                    validation_errors.append(f'Row {row_num}: Employee ID is required')
                    continue
                if not first_name:
                    validation_errors.append(f'Row {row_num}: First Name is required')
                    continue
                if not last_name:
                    validation_errors.append(f'Row {row_num}: Last Name is required')
                    continue
                if not skill_name:
                    validation_errors.append(f'Row {row_num}: Skill Name is required')
                    continue
                if not category:
                    validation_errors.append(f'Row {row_num}: Category is required')
                    continue
                if not parent_skill:
                    validation_errors.append(f'Row {row_num}: Parent Skill is required')
                    continue
                if not proficiency_level:
                    validation_errors.append(f'Row {row_num}: Proficiency Level is required')
                    continue
                
                # Normalize category
                category_lower = category.lower()
                if 'hard' in category_lower or 'technical' in category_lower:
                    category = 'Technical Skill'
                elif 'soft' in category_lower or 'non-technical' in category_lower:
                    category = 'Non-Technical Skill'
                else:
                    # Try to match existing categories
                    existing_categories = db.session.query(Skill.skill_category).distinct().all()
                    existing_cat_list = [cat[0].lower() for cat in existing_categories]
                    if category_lower not in existing_cat_list:
                        validation_errors.append(f'Row {row_num}: Invalid category "{category}". Must be Technical Skill or Non-Technical Skill')
                        continue
                
                # Validate proficiency level
                proficiency_lower = proficiency_level.lower()
                if proficiency_lower in ['beginner']:
                    proficiency_level = 'Beginner'
                elif proficiency_lower in ['intermediate']:
                    proficiency_level = 'Intermediate'
                elif proficiency_lower in ['advanced', 'advance']:
                    proficiency_level = 'Advanced'
                elif proficiency_lower in ['expert']:
                    proficiency_level = 'Expert'
                else:
                    validation_errors.append(f'Row {row_num}: Invalid proficiency level "{proficiency_level}". Must be Beginner, Intermediate, Advanced, or Expert')
                    continue
                
                processed_data.append({
                    'employee_id': employee_id,
                    'first_name': first_name,
                    'last_name': last_name,
                    'skill_name': skill_name,
                    'category': category,
                    'parent_skill': parent_skill,
                    'proficiency_level': proficiency_level,
                    'certified': certified,
                    'start_date': start_date if certified else None,
                    'expiry_date': expiry_date if certified else None,
                    'last_assessed': last_assessed,
                    'row_num': row_num
                })
                
            except Exception as e:
                validation_errors.append(f'Row {row_num}: Error processing row - {str(e)}')
                logger.error(f'Error processing row {row_num}: {str(e)}')
        
        if validation_errors:
            return jsonify({
                'error': 'Validation errors found in Excel file',
                'code': 'VALIDATION_ERRORS',
                'details': validation_errors,
                'valid_rows': len(processed_data),
                'total_rows': len(df),
                'warnings': warnings
            }), 400
        
        if not processed_data:
            return jsonify({
                'error': 'No valid data found in Excel file',
                'code': 'NO_VALID_DATA'
            }), 400
        
        # Analyze data for preview
        unique_skills = {}
        assignments_count = len(processed_data)
        new_skills_count = 0
        
        for item in processed_data:
            skill_key = (item['skill_name'].lower(), item['category'].lower(), item['parent_skill'].lower())
            if skill_key not in unique_skills:
                unique_skills[skill_key] = {
                    'skill_name': item['skill_name'],
                    'category': item['category'],
                    'parent_skill': item['parent_skill']
                }
        
        # Check which skills already exist
        existing_skills = {}
        skill_names_lower = [skill['skill_name'].lower() for skill in unique_skills.values()]
        existing_skill_objs = Skill.query.filter(
            db.func.lower(Skill.skill_name).in_(skill_names_lower)
        ).all()
        for skill in existing_skill_objs:
            existing_skills[skill.skill_name.lower()] = skill
        
        for skill_data in unique_skills.values():
            if skill_data['skill_name'].lower() not in existing_skills:
                new_skills_count += 1
        
        # Prepare analysis result with date strings for preview (all data)
        preview_data = []
        for item in processed_data:
            preview_item = {
                'employee_id': item['employee_id'],
                'first_name': item['first_name'],
                'last_name': item['last_name'],
                'skill_name': item['skill_name'],
                'category': item['category'],
                'parent_skill': item['parent_skill'],
                'proficiency_level': item['proficiency_level'],
                'certified': item['certified'],
                'start_date': item['start_date'].isoformat() if item['start_date'] else '',
                'expiry_date': item['expiry_date'].isoformat() if item['expiry_date'] else '',
                'last_assessed': item['last_assessed'].isoformat() if item['last_assessed'] else ''
            }
            preview_data.append(preview_item)
        
        # Prepare analysis result
        analysis_result = {
            'total_rows': len(df),
            'valid_rows': len(processed_data),
            'new_skills': new_skills_count,
            'existing_skills': len(unique_skills) - new_skills_count,
            'assignments': assignments_count,
            'warnings': warnings,
            'preview_data': preview_data
        }
        
        if analyze_only:
            return jsonify(analysis_result)
        
        # Perform actual import
        skills_created = 0
        assignments_created = 0
        import_errors = []
        
        # Create or get skills in skills table
        skill_map = {}  # Maps (skill_name_lower, category, parent_skill) to skill_id
        for item in processed_data:
            skill_name = item['skill_name']
            category = item['category']
            parent_skill = item['parent_skill']
            skill_key = (skill_name.lower(), category.lower(), parent_skill.lower())
            
            if skill_key not in skill_map:
                # Check if skill exists
                existing_skill = Skill.query.filter(
                    db.func.lower(Skill.skill_name) == skill_name.lower(),
                    Skill.skill_category == category,
                    Skill.parent_skill == parent_skill
                ).first()
                
                if existing_skill:
                    skill_map[skill_key] = existing_skill.skill_id
                else:
                    # Create new skill
                    new_skill = Skill(
                        skill_name=skill_name,
                        skill_category=category,
                        parent_skill=parent_skill
                    )
                    db.session.add(new_skill)
                    db.session.flush()  # Get the ID
                    skill_map[skill_key] = new_skill.skill_id
                    skills_created += 1
        
        db.session.commit()
        
        # Get employee map by employee_id (employee_id is String field in Employee model)
        employee_ids = list(set([str(item['employee_id']).strip() for item in processed_data]))
        employees = Employee.query.filter(Employee.employee_id.in_(employee_ids)).all()
        employee_map = {emp.employee_id: emp.id for emp in employees}  # employee_id is already string
        
        # Create skill assignments
        for item in processed_data:
            try:
                # Match employee_id as string (strip for matching)
                employee_id_key = str(item['employee_id']).strip()
                emp_id = employee_map.get(employee_id_key)
                if not emp_id:
                    import_errors.append(f'Row {item["row_num"]}: Employee ID {item["employee_id"]} not found')
                    continue
                
                skill_key = (item['skill_name'].lower(), item['category'].lower(), item['parent_skill'].lower())
                skill_id = skill_map.get(skill_key)
                
                if not skill_id:
                    import_errors.append(f'Row {item["row_num"]}: Skill {item["skill_name"]} not found')
                    continue
                
                # Check if assignment already exists
                existing_assignment = EmployeeSkill.query.filter_by(
                    emp_id=emp_id,
                    skill_id=skill_id
                ).first()
                
                if existing_assignment:
                    # Update existing assignment
                    existing_assignment.proficiency_level = item['proficiency_level']
                    existing_assignment.certified = item['certified']
                    if item['start_date']:
                        existing_assignment.start_date = item['start_date']
                    if item['expiry_date']:
                        existing_assignment.expiry_date = item['expiry_date']
                    if item['last_assessed']:
                        existing_assignment.last_assessed = item['last_assessed']
                else:
                    # Create new assignment
                    new_assignment = EmployeeSkill(
                        emp_id=emp_id,
                        skill_id=skill_id,
                        proficiency_level=item['proficiency_level'],
                        certified=item['certified'],
                        start_date=item['start_date'],
                        expiry_date=item['expiry_date'],
                        last_assessed=item['last_assessed']
                    )
                    db.session.add(new_assignment)
                    assignments_created += 1
                    
            except Exception as e:
                import_errors.append(f'Row {item["row_num"]}: Error - {str(e)}')
                logger.error(f'Error creating assignment for row {item["row_num"]}: {str(e)}')
        
        try:
            db.session.commit()
            
            # Log audit actions
            current_user_identity = get_jwt_identity()
            jwt_payload = get_jwt()
            user_name = jwt_payload.get('name', current_user_identity)
            user_email = jwt_payload.get('email', current_user_identity)
            
            if skills_created > 0:
                try:
                    log_audit_action(
                        action_page="Skills Management",
                        action_performed="BULK_IMPORT",
                        entity_id=None,
                        entity_name=f"{skills_created} skills",
                        new_values={'skills_created': skills_created},
                        user_name=user_name,
                        user_email=user_email
                    )
                except Exception as audit_error:
                    logger.error(f"Error logging audit action: {str(audit_error)}")
            
            logger.info(f'Skill bulk import completed: {skills_created} skills created, {assignments_created} assignments created')
            
            log_bulk_operation('IMPORT', 'Skill', len(processed_data), skills_created, len(import_errors) if import_errors else 0, assignments_created=assignments_created)
            return jsonify({
                'message': 'Bulk import completed successfully',
                'skills_created': skills_created,
                'assignments_created': assignments_created,
                'total_processed': len(processed_data),
                'errors': import_errors if import_errors else None
            })
            
        except Exception as e:
            db.session.rollback()
            log_route_error('BULK_IMPORT', 'Skill', error_message=str(e), error_code='IMPORT_ERROR', exception=e)
            return jsonify({
                'error': 'Error importing skills',
                'code': 'IMPORT_ERROR',
                'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
            }), 500
        
    except Exception as e:
        db.session.rollback()
        log_route_error('BULK_IMPORT', 'Skill', error_message=str(e), error_code='PROCESSING_ERROR', exception=e)
        return jsonify({
            'error': 'Error processing skill import',
            'code': 'PROCESSING_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500


