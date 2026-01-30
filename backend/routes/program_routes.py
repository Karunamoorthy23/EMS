"""
Learning Management Program routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from datetime import datetime
from sqlalchemy import or_
from sqlalchemy.orm.attributes import flag_modified
from database.models import db, Program, Employee, CertificateManagement, EmployeeProgramParticipation
from utils.audit_utils import log_audit_action
from middlewares.permission_middleware import require_permission
from utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning, log_bulk_operation
import re

logger = logging.getLogger(__name__)
program_bp = Blueprint('programs', __name__)


def normalize_date_to_iso(date_str):
    """
    Normalize various date formats to YYYY-MM-DD format.
    Handles formats like: '09 Jul', '2025-07-09', '09-07-2025', etc.
    """
    if not date_str or not isinstance(date_str, str):
        return None
    
    date_str = date_str.strip()
    
    # If already in YYYY-MM-DD format, return as-is
    if re.match(r'^\d{4}-\d{2}-\d{2}$', date_str):
        return date_str
    
    # Try parsing common formats
    date_formats = [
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
    
    current_year = datetime.now().year
    
    for fmt in date_formats:
        try:
            if fmt in ['%d %b', '%d %B']:
                # For formats without year, append current year
                parsed_date = datetime.strptime(f"{date_str} {current_year}", f"{fmt} %Y")
            else:
                parsed_date = datetime.strptime(date_str, fmt)
            
            # Return in YYYY-MM-DD format
            return parsed_date.strftime('%Y-%m-%d')
        except (ValueError, TypeError):
            continue
    
    # If all parsing fails, try to extract date parts from "DD MMM" format manually
    # Pattern: "09 Jul" or "09 July"
    month_map = {
        'jan': '01', 'feb': '02', 'mar': '03', 'apr': '04', 'may': '05', 'jun': '06',
        'jul': '07', 'aug': '08', 'sep': '09', 'oct': '10', 'nov': '11', 'dec': '12'
    }
    
    match = re.match(r'^(\d{1,2})\s+([A-Za-z]+)', date_str)
    if match:
        day = match.group(1).zfill(2)
        month_name = match.group(2).lower()[:3]  # First 3 letters
        if month_name in month_map:
            month = month_map[month_name]
            return f"{current_year}-{month}-{day}"
    
    # If all else fails, return None
    logger.warning(f'Could not parse date: {date_str}')
    return None


def create_participation_records(program, participant_ids, current_user_id):
    """
    Helper function to create participation records for participants when a program is created or updated.
    Initializes module_data with dates from program modules.
    """
    if not participant_ids or not program or not program.modules:
        return
    
    for participant_id in participant_ids:
        # Check if participation record already exists
        existing = EmployeeProgramParticipation.query.filter_by(
            program_id=program.program_id,
            employee_id=participant_id
        ).first()
        
        if existing:
            # Participation record already exists, skip
            continue
        
        # Initialize module_data from program modules
        module_data = []
        for module_idx, module in enumerate(program.modules):
            module_entry = {
                'module_id': module.get('module_id'),
                'module_name': module.get('name', f'Module {module_idx + 1}'),
                'module_index': module_idx,
                'original_start_date': None,
                'original_end_date': None,
                'start_date': None,
                'end_date': None,
                'progress': 0,
                'status': 'Not Started',
                'change_count': 0,
                'submodules': []
            }
            
            if module.get('submodules'):
                for sub_idx, submodule in enumerate(module.get('submodules', [])):
                    # Normalize dates to YYYY-MM-DD format
                    start_date = normalize_date_to_iso(submodule.get('startDate'))
                    end_date = normalize_date_to_iso(submodule.get('endDate'))
                    
                    submodule_entry = {
                        'submodule_id': submodule.get('submodule_id'),
                        'submodule_name': submodule.get('name', f'Submodule {sub_idx + 1}'),
                        'submodule_index': sub_idx,
                        'original_start_date': start_date,
                        'original_end_date': end_date,
                        'original_progress': submodule.get('progress', 0),
                        'start_date': start_date,
                        'end_date': end_date,
                        'progress': submodule.get('progress', 0),
                        'status': 'Not Started',
                        'change_count': 0,
                        'last_modified': None,
                        'modified_by': None,
                        'url': submodule.get('url') or submodule.get('URL') or None
                    }
                    module_entry['submodules'].append(submodule_entry)
            
            # Calculate module dates from submodules
            if module_entry['submodules']:
                start_dates = [s['start_date'] for s in module_entry['submodules'] if s['start_date']]
                end_dates = [s['end_date'] for s in module_entry['submodules'] if s['end_date']]
                if start_dates:
                    module_entry['original_start_date'] = min(start_dates)
                    module_entry['start_date'] = min(start_dates)
                if end_dates:
                    module_entry['original_end_date'] = max(end_dates)
                    module_entry['end_date'] = max(end_dates)
            
            module_data.append(module_entry)
        
        # Calculate employee-level dates from modules
        employee_start_date = None
        employee_end_date = None
        if module_data:
            module_start_dates = [m['start_date'] for m in module_data if m['start_date']]
            module_end_dates = [m['end_date'] for m in module_data if m['end_date']]
            if module_start_dates:
                employee_start_date = min(module_start_dates)
            if module_end_dates:
                employee_end_date = max(module_end_dates)
        
        # Create participation record
        participation = EmployeeProgramParticipation(
            program_id=program.program_id,
            employee_id=participant_id,
            module_data=module_data,
            date_change_history=[],
            start_date=datetime.strptime(employee_start_date, '%Y-%m-%d').date() if employee_start_date else None,
            end_date=datetime.strptime(employee_end_date, '%Y-%m-%d').date() if employee_end_date else None,
            progress=0,
            status='Not Started',
            total_change_count=0,
            created_by=current_user_id,
            last_modified_by=current_user_id
        )
        db.session.add(participation)
        
        logger.info(f'Created participation record for employee {participant_id} in program {program.program_id}')


def sync_modules_to_participations(program_id, new_modules):
    """
    Sync program module changes to all participant records in employee_program_participation.
    This function:
    - Updates module/submodule names if they changed
    - Adds new modules/submodules if they don't exist
    - Removes modules/submodules that were deleted from the program
    - Preserves existing dates, progress, change_count, etc. from participation records
    """
    try:
        logger.info(f'Starting sync_modules_to_participations for program {program_id} with {len(new_modules) if new_modules else 0} modules')
        
        # Get all participation records for this program
        participations = EmployeeProgramParticipation.query.filter_by(
            program_id=program_id
        ).all()
        
        if not participations:
            logger.info(f'No participation records found for program {program_id}')
            return
        
        logger.info(f'Found {len(participations)} participation records to sync')
        
        # Update each participation record
        for participation in participations:
            if not participation.module_data:
                # If no module_data exists, initialize from new modules
                module_data = []
                for module_idx, module in enumerate(new_modules or []):
                    if not module:
                        continue
                    module_entry = create_module_entry_from_program_module(module, module_idx)
                    if module_entry:
                        module_data.append(module_entry)
                participation.module_data = module_data
                flag_modified(participation, 'module_data')
                continue
            
            # Create a deep copy to ensure SQLAlchemy detects changes
            import copy
            module_data = copy.deepcopy(participation.module_data)
            updated_module_data = []
            
            # Process each module in the new program modules
            for module_idx, new_module in enumerate(new_modules or []):
                if not new_module:
                    continue
                    
                new_module_id = new_module.get('module_id')
                new_module_name = new_module.get('name', '')
                
                if not new_module_id:
                    logger.warning(f'Skipping module without module_id at index {module_idx}')
                    continue
                
                # Find existing module in participation by module_id
                existing_module = None
                for mod in module_data:
                    if mod.get('module_id') == new_module_id:
                        existing_module = mod
                        break
                
                if existing_module:
                    # Update existing module
                    updated_module = copy.deepcopy(existing_module)
                    # Update module name if changed
                    updated_module['module_name'] = new_module_name
                    updated_module['module_index'] = module_idx
                    
                    # Process submodules
                    updated_submodules = []
                    for sub_idx, new_submodule in enumerate(new_module.get('submodules', [])):
                        if not new_submodule:
                            continue
                            
                        new_submodule_id = new_submodule.get('submodule_id')
                        new_submodule_name = new_submodule.get('name', '')
                        
                        if not new_submodule_id:
                            logger.warning(f'Skipping submodule without submodule_id at index {sub_idx} in module {module_idx}')
                            continue
                        
                        # Find existing submodule by submodule_id
                        existing_submodule = None
                        for sub in existing_module.get('submodules', []):
                            if sub.get('submodule_id') == new_submodule_id:
                                existing_submodule = sub
                                break
                        
                        if existing_submodule:
                            # Update existing submodule - preserve dates, progress, change_count, etc.
                            updated_submodule = copy.deepcopy(existing_submodule)
                            # Only update name if it changed
                            updated_submodule['submodule_name'] = new_submodule_name
                            updated_submodule['submodule_index'] = sub_idx
                            # Update URL if provided in new submodule data
                            if new_submodule.get('url') or new_submodule.get('URL'):
                                updated_submodule['url'] = new_submodule.get('url') or new_submodule.get('URL')
                            # Preserve all other fields (dates, progress, change_count, etc.)
                            updated_submodules.append(updated_submodule)
                        else:
                            # New submodule - create with default values
                            start_date = normalize_date_to_iso(new_submodule.get('startDate'))
                            end_date = normalize_date_to_iso(new_submodule.get('endDate'))
                            new_submodule_entry = {
                                'submodule_id': new_submodule_id,
                                'submodule_name': new_submodule_name,
                                'submodule_index': sub_idx,
                                'original_start_date': start_date,
                                'original_end_date': end_date,
                                'original_progress': new_submodule.get('progress', 0),
                                'start_date': start_date,
                                'end_date': end_date,
                                'progress': new_submodule.get('progress', 0),
                                'status': 'Not Started',
                                'change_count': 0,
                                'last_modified': None,
                                'modified_by': None,
                                'url': new_submodule.get('url') or new_submodule.get('URL') or None
                            }
                            updated_submodules.append(new_submodule_entry)
                    
                    # Update module dates from submodules
                    if updated_submodules:
                        start_dates = [s.get('start_date') for s in updated_submodules if s.get('start_date') and s.get('start_date') != '']
                        end_dates = [s.get('end_date') for s in updated_submodules if s.get('end_date') and s.get('end_date') != '']
                        # Filter valid dates (must be strings with at least 10 characters for YYYY-MM-DD format)
                        valid_start_dates = [d for d in start_dates if d and isinstance(d, str) and len(d) >= 10]
                        valid_end_dates = [d for d in end_dates if d and isinstance(d, str) and len(d) >= 10]
                        if valid_start_dates:
                            updated_module['start_date'] = min(valid_start_dates)
                        else:
                            updated_module['start_date'] = None
                        if valid_end_dates:
                            updated_module['end_date'] = max(valid_end_dates)
                        else:
                            updated_module['end_date'] = None
                    else:
                        updated_module['start_date'] = None
                        updated_module['end_date'] = None
                    
                    updated_module['submodules'] = updated_submodules
                    updated_module_data.append(updated_module)
                else:
                    # New module - create with default values
                    new_module_entry = create_module_entry_from_program_module(new_module, module_idx)
                    if new_module_entry:
                        updated_module_data.append(new_module_entry)
            
            # Update participation record
            participation.module_data = updated_module_data
            flag_modified(participation, 'module_data')
            
            # Recalculate employee-level dates and progress
            if updated_module_data:
                module_start_dates = [m.get('start_date') for m in updated_module_data if m.get('start_date') and m.get('start_date') != '']
                module_end_dates = [m.get('end_date') for m in updated_module_data if m.get('end_date') and m.get('end_date') != '']
                if module_start_dates:
                    try:
                        # Filter out None and empty strings, ensure valid date format
                        valid_start_dates = [d for d in module_start_dates if d and isinstance(d, str) and len(d) >= 10]
                        if valid_start_dates:
                            participation.start_date = datetime.strptime(min(valid_start_dates), '%Y-%m-%d').date()
                        else:
                            participation.start_date = None
                    except (ValueError, TypeError) as e:
                        logger.warning(f'Error parsing start_date: {e}, setting to None')
                        participation.start_date = None
                else:
                    participation.start_date = None
                    
                if module_end_dates:
                    try:
                        # Filter out None and empty strings, ensure valid date format
                        valid_end_dates = [d for d in module_end_dates if d and isinstance(d, str) and len(d) >= 10]
                        if valid_end_dates:
                            participation.end_date = datetime.strptime(max(valid_end_dates), '%Y-%m-%d').date()
                        else:
                            participation.end_date = None
                    except (ValueError, TypeError) as e:
                        logger.warning(f'Error parsing end_date: {e}, setting to None')
                        participation.end_date = None
                else:
                    participation.end_date = None
                
                # Recalculate total_change_count
                total_change_count = 0
                for module in updated_module_data:
                    total_change_count += module.get('change_count', 0)
                participation.total_change_count = total_change_count
            else:
                # No modules left, clear dates
                participation.start_date = None
                participation.end_date = None
                participation.total_change_count = 0
        
        db.session.commit()
        logger.info(f'Successfully synced module changes to {len(participations)} participation records for program {program_id}')
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error syncing modules to participations for program {program_id}: {str(e)}')
        logger.error(f'Error type: {type(e).__name__}', exc_info=True)
        import traceback
        logger.error(f'Full traceback: {traceback.format_exc()}')
        raise


def create_module_entry_from_program_module(module, module_index):
    """Helper function to create a module entry from program module structure"""
    if not module:
        return None
        
    module_id = module.get('module_id')
    module_name = module.get('name', '')
    submodules = []
    
    for sub_idx, submodule in enumerate(module.get('submodules', [])):
        if not submodule:
            continue
        start_date = normalize_date_to_iso(submodule.get('startDate'))
        end_date = normalize_date_to_iso(submodule.get('endDate'))
        submodule_entry = {
            'submodule_id': submodule.get('submodule_id'),
            'submodule_name': submodule.get('name', ''),
            'submodule_index': sub_idx,
            'original_start_date': start_date,
            'original_end_date': end_date,
            'original_progress': submodule.get('progress', 0),
            'start_date': start_date,
            'end_date': end_date,
            'progress': submodule.get('progress', 0),
            'status': 'Not Started',
            'change_count': 0,
            'last_modified': None,
            'modified_by': None,
            'url': submodule.get('url') or submodule.get('URL') or None
        }
        submodules.append(submodule_entry)
    
    # Calculate module dates from submodules
    start_dates = [s.get('start_date') for s in submodules if s.get('start_date') and s.get('start_date') != '']
    end_dates = [s.get('end_date') for s in submodules if s.get('end_date') and s.get('end_date') != '']
    
    # Filter valid dates (must be strings with at least 10 characters for YYYY-MM-DD format)
    valid_start_dates = [d for d in start_dates if d and isinstance(d, str) and len(d) >= 10]
    valid_end_dates = [d for d in end_dates if d and isinstance(d, str) and len(d) >= 10]
    
    module_entry = {
        'module_id': module_id,
        'module_name': module_name,
        'module_index': module_index,
        'original_start_date': min(valid_start_dates) if valid_start_dates else None,
        'original_end_date': max(valid_end_dates) if valid_end_dates else None,
        'start_date': min(valid_start_dates) if valid_start_dates else None,
        'end_date': max(valid_end_dates) if valid_end_dates else None,
        'progress': 0,
        'status': 'Not Started',
        'change_count': 0,
        'submodules': submodules
    }
    
    return module_entry


@program_bp.route('', methods=['POST'])
@jwt_required()
@require_permission('learning-management-add')
def create_program():
    """Create a new learning program"""
    try:
        log_route_entry('CREATE', 'Program', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        # Validate required fields
        required_fields = ['program_name', 'program_type']
        for field in required_fields:
            if field not in data or not data[field]:
                log_route_error('CREATE', 'Program', error_message=f'Missing required field: {field}', error_code='MISSING_REQUIRED_FIELD')
                return jsonify({
                    'error': f'Missing required field: {field}',
                    'code': 'MISSING_REQUIRED_FIELD'
                }), 400
        
        program_type = data['program_type']
        
        # Validate program_type
        if program_type not in ['Training', 'Certification']:
            return jsonify({
                'error': "program_type must be either 'Training' or 'Certification'",
                'code': 'INVALID_PROGRAM_TYPE'
            }), 400
        
        # Validate Certification-specific fields
        if program_type == 'Certification':
            if not data.get('version'):
                return jsonify({
                    'error': 'version is required when program_type is Certification',
                    'code': 'MISSING_VERSION'
                }), 400
            
            if not data.get('certificate_id'):
                return jsonify({
                    'error': 'certificate_id is required when program_type is Certification',
                    'code': 'MISSING_CERTIFICATE_ID'
                }), 400
            
            # Verify certificate exists
            certificate = CertificateManagement.query.get(data['certificate_id'])
            if not certificate:
                return jsonify({
                    'error': 'Certificate not found',
                    'code': 'CERTIFICATE_NOT_FOUND'
                }), 404
        
        # Get current user email from JWT claims (identity might be Google user ID)
        jwt_identity = get_jwt_identity()
        jwt_claims = get_jwt()
        
        # Get email from claims (identity might be Google user ID which is a large number)
        user_email = jwt_claims.get('email', jwt_identity)
        
        # If identity is a number (Google user ID), we must use email from claims
        if isinstance(jwt_identity, (int, float)) or (isinstance(jwt_identity, str) and jwt_identity.isdigit()):
            if not user_email or user_email == jwt_identity:
                return jsonify({
                    'error': 'Unable to determine user email from token',
                    'code': 'INVALID_TOKEN'
                }), 401
        
        # Map email to employee ID from employees table (instead of using large Google ID)
        # This ensures we use the proper integer employee ID for foreign key relationships
        employee = Employee.query.filter_by(email=user_email).first()
        if not employee:
            logger.error(f'Employee not found for email: {user_email}')
            return jsonify({
                'error': 'Employee not found. Please ensure your email is registered in the system.',
                'code': 'EMPLOYEE_NOT_FOUND'
            }), 404
        
        # Use the employee ID from employees table (proper integer, not Google ID)
        current_user_id = employee.id
        logger.info(f'Mapped user email {user_email} to employee ID {current_user_id}')
        
        # Prepare JSONB data
        modules = data.get('modules', [])
        owners = data.get('owners', [])  # Array of employee IDs
        resources = data.get('resources', [])  # Array of {title, url}
        participants = data.get('participants', [])  # Array of employee IDs
        
        # Validate owners and participants are arrays of integers
        if owners and not isinstance(owners, list):
            return jsonify({
                'error': 'owners must be an array of employee IDs',
                'code': 'INVALID_OWNERS_FORMAT'
            }), 400
        
        if participants and not isinstance(participants, list):
            return jsonify({
                'error': 'participants must be an array of employee IDs',
                'code': 'INVALID_PARTICIPANTS_FORMAT'
            }), 400
        
        # Validate that owner and participant employee IDs exist
        all_employee_ids = set(owners + participants)
        if all_employee_ids:
            existing_employees = Employee.query.filter(Employee.id.in_(all_employee_ids)).all()
            existing_ids = {emp.id for emp in existing_employees}
            missing_ids = all_employee_ids - existing_ids
            if missing_ids:
                return jsonify({
                    'error': f'Invalid employee IDs: {list(missing_ids)}',
                    'code': 'INVALID_EMPLOYEE_IDS'
                }), 400
        
        # Create new program
        new_program = Program(
            program_name=data['program_name'],
            program_type=program_type,
            version=data.get('version') if program_type == 'Certification' else None,
            certificate_id=data.get('certificate_id') if program_type == 'Certification' else None,
            description=data.get('description'),
            category_tags=data.get('category_tags'),
            estimated_duration=data.get('estimated_duration'),
            modules=modules if modules else None,
            owners=owners if owners else None,
            resources=resources if resources else None,
            participants=participants if participants else None,
            created_by=current_user_id,
            last_modified_by=current_user_id
        )
        
        db.session.add(new_program)
        db.session.flush()  # Flush to get program_id
        
        # Create participation records for participants if provided
        if participants and len(participants) > 0:
            create_participation_records(new_program, participants, current_user_id)
        
        db.session.commit()
        
        logger.info(f'Program {new_program.program_name} created successfully by user {current_user_id}')
        
        # Log audit action
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', user_email)
        audit_user_email = jwt_payload.get('email', user_email)
        
        try:
            log_audit_action(
                action_page="Learning Management",
                action_performed="CREATE",
                entity_id=new_program.program_id,
                entity_name=new_program.program_name,
                user_name=user_name,
                user_email=audit_user_email,
                old_values=None,
                new_values={
                    'program_name': new_program.program_name,
                    'program_type': new_program.program_type,
                    'version': new_program.version,
                    'certificate_id': new_program.certificate_id
                }
            )
        except Exception as audit_error:
            logger.error(f'Error logging audit action: {str(audit_error)}')
        
        return jsonify({
            'message': 'Program created successfully',
            'program': new_program.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error creating program: {str(e)}')
        return jsonify({
            'error': 'Failed to create program',
            'code': 'CREATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500


@program_bp.route('', methods=['GET'])
@jwt_required()
@require_permission('learning-management-view')
def get_programs():
    """Get all programs with optional filtering"""
    try:
        log_route_entry('GET', 'Program', **{k: v for k, v in request.args.items()})
        # Query parameters for filtering
        program_type = request.args.get('program_type')  # 'Training' or 'Certification'
        search = request.args.get('search')  # Search in program_name or description
        
        query = Program.query
        
        # Filter by program type
        if program_type and program_type in ['Training', 'Certification']:
            query = query.filter(Program.program_type == program_type)
        
        # Search filter
        if search:
            search_term = f'%{search}%'
            query = query.filter(
                or_(
                    Program.program_name.ilike(search_term),
                    Program.description.ilike(search_term)
                )
            )
        
        # Order by created_at descending
        programs = query.order_by(Program.created_at.desc()).all()
        
        log_route_success('GET', 'Program', total_count=len(programs), program_type=program_type)
        return jsonify({
            'programs': [program.to_dict() for program in programs],
            'total': len(programs)
        }), 200
        
    except Exception as e:
        log_route_error('GET', 'Program', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching programs',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500


@program_bp.route('/<int:program_id>', methods=['GET'])
@jwt_required()
@require_permission('learning-management-view')
def get_program(program_id):
    """Get a specific program by ID"""
    try:
        log_route_entry('GET', 'Program', entity_id=program_id)
        program = Program.query.get(program_id)
        
        if not program:
            return jsonify({
                'error': 'Program not found',
                'code': 'PROGRAM_NOT_FOUND'
            }), 404
        
        return jsonify({
            'program': program.to_dict()
        }), 200
        
    except Exception as e:
        logger.error(f'Error fetching program: {str(e)}')
        return jsonify({
            'error': 'Error fetching program',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500


@program_bp.route('/<int:program_id>', methods=['PUT'])
@jwt_required()
@require_permission('learning-management-edit')
def update_program(program_id):
    """Update an existing learning program"""
    try:
        log_route_entry('UPDATE', 'Program', entity_id=program_id, **request.get_json() if request.get_json() else {})
        program = Program.query.get(program_id)
        if not program:
            log_route_error('UPDATE', 'Program', error_message='Program not found', error_code='PROGRAM_NOT_FOUND', entity_id=program_id)
            return jsonify({
                'error': 'Program not found',
                'code': 'PROGRAM_NOT_FOUND'
            }), 404
        
        data = request.get_json()
        
        # Get current user email from JWT claims
        jwt_identity = get_jwt_identity()
        jwt_claims = get_jwt()
        user_email = jwt_claims.get('email', jwt_identity)
        
        # Map email to employee ID
        employee = Employee.query.filter_by(email=user_email).first()
        if not employee:
            return jsonify({
                'error': 'Employee not found. Please ensure your email is registered in the system.',
                'code': 'EMPLOYEE_NOT_FOUND'
            }), 404
        
        current_user_id = employee.id
        
        # Update program fields
        if 'program_name' in data:
            program.program_name = data['program_name']
        if 'program_type' in data:
            program.program_type = data['program_type']
        if 'version' in data:
            program.version = data['version'] if data.get('program_type') == 'Certification' else None
        if 'certificate_id' in data:
            # Only update certificate_id if it's explicitly provided and not None
            # For Certification programs, preserve existing certificate_id if not provided
            if data.get('program_type') == 'Certification':
                if data.get('certificate_id') is not None:
                    program.certificate_id = data['certificate_id']
                # If certificate_id is None but program is Certification, don't update (preserve existing)
            else:
                program.certificate_id = None
        if 'description' in data:
            program.description = data.get('description')
        if 'category_tags' in data:
            program.category_tags = data.get('category_tags')
        if 'estimated_duration' in data:
            program.estimated_duration = data.get('estimated_duration')
        if 'modules' in data:
            new_modules = data.get('modules') if data.get('modules') else None
            logger.info(f'Updating program {program_id} modules. New modules count: {len(new_modules) if new_modules else 0}')
            if new_modules:
                for mod_idx, mod in enumerate(new_modules):
                    logger.info(f'  Module {mod_idx}: {mod.get("name")}, submodules: {len(mod.get("submodules", []))}')
            program.modules = new_modules
            # Flag the modules column as modified to ensure SQLAlchemy detects JSONB changes
            flag_modified(program, 'modules')
        if 'owners' in data:
            program.owners = data.get('owners') if data.get('owners') else None
        if 'resources' in data:
            program.resources = data.get('resources') if data.get('resources') else None
        if 'participants' in data:
            new_participants = data.get('participants') if data.get('participants') else []
            old_participants = program.participants if program.participants else []
            
            # Find newly added participants
            new_participant_ids = [p for p in new_participants if p not in old_participants]
            
            program.participants = new_participants
            
            # Create participation records for newly added participants
            if new_participant_ids and len(new_participant_ids) > 0:
                create_participation_records(program, new_participant_ids, current_user_id)
        
        program.last_modified_by = current_user_id
        program.updated_at = datetime.utcnow()
        
        # Commit program changes first
        db.session.commit()
        
        # Sync module changes to all participant records AFTER program is committed
        if 'modules' in data:
            new_modules = data.get('modules') if data.get('modules') else None
            if new_modules is not None:
                try:
                    sync_modules_to_participations(program_id, new_modules)
                except Exception as sync_error:
                    logger.error(f'Error syncing modules to participations: {str(sync_error)}')
                    # Don't fail the program update if sync fails, but log the error
                    # The program update was successful, sync can be retried
        
        logger.info(f'Program {program_id} updated successfully by user {current_user_id}')
        
        # Log audit action
        user_name = jwt_claims.get('name', user_email)
        audit_user_email = jwt_claims.get('email', user_email)
        
        try:
            log_audit_action(
                action_page="Learning Management",
                action_performed="EDIT",
                entity_id=program.program_id,
                entity_name=program.program_name,
                user_name=user_name,
                user_email=audit_user_email,
                old_values=None,  # Could capture old values if needed
                new_values={
                    'program_name': program.program_name,
                    'program_type': program.program_type,
                    'version': program.version,
                    'certificate_id': program.certificate_id
                }
            )
        except Exception as audit_error:
            logger.error(f'Error logging audit action: {str(audit_error)}')
        
        log_route_success('UPDATE', 'Program', entity_id=program_id, program_name=program.program_name)
        return jsonify({
            'message': 'Program updated successfully',
            'program': program.to_dict()
        }), 200
        
    except Exception as e:
        db.session.rollback()
        log_route_error('UPDATE', 'Program', error_message=str(e), error_code='UPDATE_ERROR', entity_id=program_id, exception=e)
        return jsonify({
            'error': 'Failed to update program',
            'code': 'UPDATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500


@program_bp.route('/<int:program_id>', methods=['DELETE'])
@jwt_required()
@require_permission('learning-management-delete')
def delete_program(program_id):
    """Delete a learning program"""
    try:
        log_route_entry('DELETE', 'Program', entity_id=program_id)
        program = Program.query.get(program_id)
        if not program:
            log_route_error('DELETE', 'Program', error_message='Program not found', error_code='PROGRAM_NOT_FOUND', entity_id=program_id)
            return jsonify({
                'error': 'Program not found',
                'code': 'PROGRAM_NOT_FOUND'
            }), 404
        
        # Store program info for logging
        program_name = program.program_name
        program_data = program.to_dict()
        
        # Get current user info for audit logging
        jwt_identity = get_jwt_identity()
        jwt_claims = get_jwt()
        user_email = jwt_claims.get('email', jwt_identity)
        user_name = jwt_claims.get('name', user_email)
        
        # Get count of related participant records before deletion
        participant_count = EmployeeProgramParticipation.query.filter_by(
            program_id=program_id
        ).count()
        
        # Delete all related participant records first (cascade delete)
        EmployeeProgramParticipation.query.filter_by(
            program_id=program_id
        ).delete()
        
        # Delete the program
        db.session.delete(program)
        db.session.commit()
        
        logger.info(f'Program {program_id} ({program_name}) deleted successfully')
        
        # Log audit action
        try:
            log_audit_action(
                action_page="Learning Management",
                action_performed="DELETE",
                entity_id=program_id,
                entity_name=program_name,
                user_name=user_name,
                user_email=user_email,
                old_values={
                    **program_data,
                    'deleted_participant_records': participant_count
                },
                new_values=None
            )
        except Exception as audit_error:
            logger.error(f'Error logging audit action: {str(audit_error)}')
        
        return jsonify({
            'message': 'Program deleted successfully',
            'deleted_program_id': program_id
        }), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error deleting program: {str(e)}')
        return jsonify({
            'error': 'Failed to delete program',
            'code': 'DELETE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500


# =============================================
# PARTICIPANT MANAGEMENT ROUTES
# =============================================

@program_bp.route('/<int:program_id>/participants', methods=['GET'])
@jwt_required()
@require_permission('view-learning-and-training')
def get_program_participants(program_id):
    """Get all participants for a program with their progress data"""
    try:
        # Verify program exists
        program = Program.query.get(program_id)
        if not program:
            return jsonify({
                'error': 'Program not found',
                'code': 'PROGRAM_NOT_FOUND'
            }), 404
        
        # Get all participations for this program
        participations = EmployeeProgramParticipation.query.filter_by(
            program_id=program_id
        ).all()
        
        # Build response with employee details
        participants_data = []
        for participation in participations:
            employee = Employee.query.get(participation.employee_id)
            if employee:
                # Normalize dates in module_data when reading from database
                module_data = participation.module_data if participation.module_data else []
                if module_data:
                    for module in module_data:
                        # Normalize module dates
                        if module.get('start_date'):
                            module['start_date'] = normalize_date_to_iso(module['start_date']) or module['start_date']
                        if module.get('end_date'):
                            module['end_date'] = normalize_date_to_iso(module['end_date']) or module['end_date']
                        if module.get('original_start_date'):
                            module['original_start_date'] = normalize_date_to_iso(module['original_start_date']) or module['original_start_date']
                        if module.get('original_end_date'):
                            module['original_end_date'] = normalize_date_to_iso(module['original_end_date']) or module['original_end_date']
                        
                        # Normalize submodule dates
                        if module.get('submodules'):
                            for submodule in module['submodules']:
                                if submodule.get('start_date'):
                                    submodule['start_date'] = normalize_date_to_iso(submodule['start_date']) or submodule['start_date']
                                if submodule.get('end_date'):
                                    submodule['end_date'] = normalize_date_to_iso(submodule['end_date']) or submodule['end_date']
                                if submodule.get('original_start_date'):
                                    submodule['original_start_date'] = normalize_date_to_iso(submodule['original_start_date']) or submodule['original_start_date']
                                if submodule.get('original_end_date'):
                                    submodule['original_end_date'] = normalize_date_to_iso(submodule['original_end_date']) or submodule['original_end_date']
                
                participants_data.append({
                    'id': f"{program_id}-{participation.employee_id}",
                    'employee_id': participation.employee_id,
                    'employee_name': f"{employee.first_name or ''} {employee.last_name or ''}".strip(),
                    'employee_title': (employee.designation_rel.designation_name if employee.designation_rel else None) or 'N/A',
                    'start_date': participation.start_date.isoformat() if participation.start_date else None,
                    'end_date': participation.end_date.isoformat() if participation.end_date else None,
                    'progress': participation.progress,
                    'status': participation.status,
                    'total_change_count': participation.total_change_count,
                    'module_data': module_data,
                    'base_date': participation.base_date if participation.base_date else {},
                    'has_modules': bool(module_data and len(module_data) > 0),
                    'comments': participation.comment if participation.comment else []
                })
        
        return jsonify({
            'participants': participants_data,
            'total': len(participants_data)
        }), 200
        
    except Exception as e:
        logger.error(f'Error fetching program participants: {str(e)}')
        return jsonify({
            'error': 'Error fetching program participants',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500


@program_bp.route('/<int:program_id>/participants/<int:employee_id>', methods=['GET'])
@jwt_required()
@require_permission('view-learning-and-training')
def get_participant(program_id, employee_id):
    """Get detailed participation data for a specific employee"""
    try:
        participation = EmployeeProgramParticipation.query.filter_by(
            program_id=program_id,
            employee_id=employee_id
        ).first()
        
        if not participation:
            return jsonify({
                'error': 'Participation record not found',
                'code': 'PARTICIPATION_NOT_FOUND'
            }), 404
        
        employee = Employee.query.get(employee_id)
        
        return jsonify({
            'participation': participation.to_dict(),
            'employee': {
                'id': employee.id,
                'name': f"{employee.first_name or ''} {employee.last_name or ''}".strip(),
                'title': (employee.designation_rel.designation_name if employee.designation_rel else None) or 'N/A'
            } if employee else None
        }), 200
        
    except Exception as e:
        logger.error(f'Error fetching participant: {str(e)}')
        return jsonify({
            'error': 'Error fetching participant',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500


@program_bp.route('/<int:program_id>/participants/<int:employee_id>', methods=['PUT'])
@jwt_required()
@require_permission('view-learning-and-training')
def update_participant(program_id, employee_id):
    """Update participant data including submodule changes, module recalculations, and employee recalculations"""
    try:
        data = request.get_json()
        
        # Get current user
        jwt_identity = get_jwt_identity()
        jwt_claims = get_jwt()
        user_email = jwt_claims.get('email', jwt_identity)
        employee = Employee.query.filter_by(email=user_email).first()
        if not employee:
            return jsonify({
                'error': 'Employee not found',
                'code': 'EMPLOYEE_NOT_FOUND'
            }), 404
        current_user_id = employee.id
        
        # Get or create participation record
        participation = EmployeeProgramParticipation.query.filter_by(
            program_id=program_id,
            employee_id=employee_id
        ).first()
        
        if not participation:
            # Create new participation record
            program = Program.query.get(program_id)
            if not program:
                return jsonify({
                    'error': 'Program not found',
                    'code': 'PROGRAM_NOT_FOUND'
                }), 404
            
            # Initialize module_data from program modules
            module_data = []
            if program.modules:
                for module_idx, module in enumerate(program.modules):
                    module_entry = {
                        'module_id': module.get('module_id'),
                        'module_name': module.get('name', f'Module {module_idx + 1}'),
                        'module_index': module_idx,
                        'original_start_date': None,
                        'original_end_date': None,
                        'start_date': None,
                        'end_date': None,
                        'progress': 0,
                        'status': 'Not Started',
                        'change_count': 0,
                        'submodules': []
                    }
                    
                    if module.get('submodules'):
                        for sub_idx, submodule in enumerate(module.get('submodules', [])):
                            # Normalize dates to YYYY-MM-DD format
                            start_date = normalize_date_to_iso(submodule.get('startDate'))
                            end_date = normalize_date_to_iso(submodule.get('endDate'))
                            
                            submodule_entry = {
                                'submodule_id': submodule.get('submodule_id'),
                                'submodule_name': submodule.get('name', f'Submodule {sub_idx + 1}'),
                                'submodule_index': sub_idx,
                                'original_start_date': start_date,
                                'original_end_date': end_date,
                                'original_progress': submodule.get('progress', 0),
                                'start_date': start_date,
                                'end_date': end_date,
                                'progress': submodule.get('progress', 0),
                                'status': 'Not Started',
                                'change_count': 0,
                                'last_modified': None,
                                'modified_by': None,
                                'url': submodule.get('url') or submodule.get('URL') or None
                            }
                            module_entry['submodules'].append(submodule_entry)
                    
                    # Calculate module dates from submodules (normalized dates)
                    if module_entry['submodules']:
                        start_dates = [s['start_date'] for s in module_entry['submodules'] if s['start_date']]
                        end_dates = [s['end_date'] for s in module_entry['submodules'] if s['end_date']]
                        if start_dates:
                            # All dates are now in YYYY-MM-DD format, so string comparison works
                            module_entry['original_start_date'] = min(start_dates)
                            module_entry['start_date'] = min(start_dates)
                        if end_dates:
                            module_entry['original_end_date'] = max(end_dates)
                            module_entry['end_date'] = max(end_dates)
                    
                    module_data.append(module_entry)
            
            participation = EmployeeProgramParticipation(
                program_id=program_id,
                employee_id=employee_id,
                module_data=module_data,
                date_change_history=[],
                created_by=current_user_id,
                last_modified_by=current_user_id
            )
            db.session.add(participation)
        
        # Update module_data with changes
        changed_submodules = data.get('changedSubmodules', [])
        recalculated_modules = data.get('recalculatedModules', [])
        recalculated_employee = data.get('recalculatedEmployee', {})
        
        # Update submodules in module_data
        # Create a deep copy to ensure SQLAlchemy detects changes to JSONB
        import copy
        module_data = copy.deepcopy(participation.module_data) if participation.module_data else []
        
        # Create a map of changed submodules for quick lookup
        changed_submodules_map = {}
        logger.info(f'Processing {len(changed_submodules)} changed submodules')
        for changed_submodule in changed_submodules:
            submodule_id = changed_submodule.get('id', '')
            parts = submodule_id.split('-')
            logger.info(f'Parsing submodule ID: {submodule_id}, parts: {parts}')
            if len(parts) >= 4:
                try:
                    module_idx = int(parts[-2])
                    submodule_idx = int(parts[-1])
                    key = f"{module_idx}-{submodule_idx}"
                    changed_submodules_map[key] = changed_submodule
                    logger.info(f'Mapped submodule ID {submodule_id} to key {key}')
                except (ValueError, IndexError) as e:
                    logger.warning(f'Failed to parse submodule ID {submodule_id}: {e}')
                    continue
            else:
                logger.warning(f'Submodule ID {submodule_id} has insufficient parts: {len(parts)}')
        
        logger.info(f'Changed submodules map: {list(changed_submodules_map.keys())}')
        
        # Update all submodules - use changed values if available, otherwise keep existing
        for module_idx, module in enumerate(module_data):
            if module.get('submodules'):
                for sub_idx, submodule in enumerate(module.get('submodules', [])):
                    key = f"{module_idx}-{sub_idx}"
                    changed_submodule = changed_submodules_map.get(key)
                    
                    if changed_submodule:
                        # Update with changed values
                        # ALWAYS update dates in module_data if provided, regardless of whether they changed
                        if 'startDate' in changed_submodule and changed_submodule['startDate'] is not None:
                            # Compare against original_start_date (baseline set by program owner via base dates)
                            original_value = normalize_date_to_iso(submodule.get('original_start_date')) or normalize_date_to_iso(submodule.get('start_date')) or submodule.get('start_date')
                            old_value = normalize_date_to_iso(submodule.get('start_date')) or submodule.get('start_date')
                            new_value = normalize_date_to_iso(changed_submodule['startDate']) or changed_submodule['startDate']
                            
                            # Always update the date in module_data
                            submodule['start_date'] = new_value
                            submodule['last_modified'] = datetime.utcnow().isoformat()
                            submodule['modified_by'] = current_user_id
                            
                            # Only add to history and increment change_count if value actually changed from the original baseline
                            # This ensures base date updates don't increment change_count, but employee edits do
                            if original_value and new_value and normalize_date_to_iso(original_value) != normalize_date_to_iso(new_value):
                                # Add to history
                                history_entry = {
                                    'id': f"{datetime.utcnow().isoformat()}-{module_idx}-{sub_idx}",
                                    'timestamp': datetime.utcnow().isoformat() + 'Z',  # Add 'Z' to indicate UTC
                                    'module_id': module_data[module_idx].get('module_id'),
                                    'module_name': module_data[module_idx].get('module_name'),
                                    'module_index': module_idx,
                                    'submodule_id': submodule.get('submodule_id'),
                                    'submodule_name': submodule.get('submodule_name'),
                                    'submodule_index': sub_idx,
                                    'field': 'Start Date',
                                    'old_value': original_value,  # Use original baseline value
                                    'new_value': new_value,
                                    'changed_by': current_user_id,
                                    'changed_by_name': f"{employee.first_name or ''} {employee.last_name or ''}".strip()
                                }
                                if not participation.date_change_history:
                                    participation.date_change_history = []
                                participation.date_change_history.append(history_entry)
                                
                                submodule['change_count'] = submodule.get('change_count', 0) + 1
                        
                        if 'endDate' in changed_submodule and changed_submodule['endDate'] is not None:
                            # Compare against original_end_date (baseline set by program owner via base dates)
                            original_value = normalize_date_to_iso(submodule.get('original_end_date')) or normalize_date_to_iso(submodule.get('end_date')) or submodule.get('end_date')
                            old_value = normalize_date_to_iso(submodule.get('end_date')) or submodule.get('end_date')
                            new_value = normalize_date_to_iso(changed_submodule['endDate']) or changed_submodule['endDate']
                            
                            logger.info(f'Updating submodule {module_idx}-{sub_idx} end_date: {old_value} -> {new_value}')
                            
                            # Always update the date in module_data
                            submodule['end_date'] = new_value
                            submodule['last_modified'] = datetime.utcnow().isoformat()
                            submodule['modified_by'] = current_user_id
                            
                            # Only add to history and increment change_count if value actually changed from the original baseline
                            # This ensures base date updates don't increment change_count, but employee edits do
                            if original_value and new_value and normalize_date_to_iso(original_value) != normalize_date_to_iso(new_value):
                                logger.info(f'Date changed, adding to history and incrementing change_count')
                                # Add to history
                                history_entry = {
                                    'id': f"{datetime.utcnow().isoformat()}-{module_idx}-{sub_idx}",
                                    'timestamp': datetime.utcnow().isoformat() + 'Z',  # Add 'Z' to indicate UTC
                                    'module_id': module_data[module_idx].get('module_id'),
                                    'module_name': module_data[module_idx].get('module_name'),
                                    'module_index': module_idx,
                                    'submodule_id': submodule.get('submodule_id'),
                                    'submodule_name': submodule.get('submodule_name'),
                                    'submodule_index': sub_idx,
                                    'field': 'End Date',
                                    'old_value': original_value,  # Use original baseline value
                                    'new_value': new_value,
                                    'changed_by': current_user_id,
                                    'changed_by_name': f"{employee.first_name or ''} {employee.last_name or ''}".strip()
                                }
                                if not participation.date_change_history:
                                    participation.date_change_history = []
                                participation.date_change_history.append(history_entry)
                                
                                submodule['change_count'] = submodule.get('change_count', 0) + 1
                        
                        if 'progress' in changed_submodule and changed_submodule['progress'] is not None:
                            submodule['progress'] = changed_submodule['progress']
                            # Status is derived from progress
                            progress_value = changed_submodule['progress']
                            if progress_value == 100:
                                submodule['status'] = 'Completed'
                            elif progress_value > 0:
                                submodule['status'] = 'In Progress'
                            else:
                                submodule['status'] = 'Not Started'
                            submodule['last_modified'] = datetime.utcnow().isoformat()
                            submodule['modified_by'] = current_user_id
        
        # Update module-level calculated values
        for recalc_module in recalculated_modules:
            parts = recalc_module.get('id', '').split('-')
            if len(parts) >= 3:
                try:
                    module_idx = int(parts[-1])
                    if module_idx < len(module_data):
                        if 'startDate' in recalc_module:
                            module_data[module_idx]['start_date'] = normalize_date_to_iso(recalc_module['startDate']) or recalc_module['startDate']
                        if 'endDate' in recalc_module:
                            module_data[module_idx]['end_date'] = normalize_date_to_iso(recalc_module['endDate']) or recalc_module['endDate']
                        if 'progress' in recalc_module:
                            module_data[module_idx]['progress'] = recalc_module['progress']
                            # Derive status from progress
                            progress_value = recalc_module['progress']
                            if progress_value == 100:
                                module_data[module_idx]['status'] = 'Completed'
                            elif progress_value > 0:
                                module_data[module_idx]['status'] = 'In Progress'
                            else:
                                module_data[module_idx]['status'] = 'Not Started'
                        if 'changesCount' in recalc_module:
                            module_data[module_idx]['change_count'] = recalc_module['changesCount']
                except (ValueError, IndexError) as e:
                    logger.warning(f'Invalid module ID format: {recalc_module.get("id")}')
                    continue
        
        # Update employee-level calculated values
        if recalculated_employee:
            if 'startDate' in recalculated_employee and recalculated_employee['startDate']:
                try:
                    participation.start_date = datetime.fromisoformat(recalculated_employee['startDate'].replace('Z', '+00:00')).date()
                except (ValueError, AttributeError):
                    participation.start_date = None
            if 'endDate' in recalculated_employee and recalculated_employee['endDate']:
                try:
                    participation.end_date = datetime.fromisoformat(recalculated_employee['endDate'].replace('Z', '+00:00')).date()
                except (ValueError, AttributeError):
                    participation.end_date = None
            if 'progress' in recalculated_employee:
                participation.progress = recalculated_employee['progress']
                # Derive status from progress
                progress_value = recalculated_employee['progress']
                if progress_value == 100:
                    participation.status = 'Completed'
                elif progress_value > 0:
                    participation.status = 'In Progress'
                else:
                    participation.status = 'Not Started'
        
        # Recalculate module dates from submodules after updates
        # This ensures module dates always reflect the actual submodule dates
        for module_idx, module in enumerate(module_data):
            if module.get('submodules') and len(module['submodules']) > 0:
                start_dates = []
                end_dates = []
                total_change_count = 0
                
                for submodule in module['submodules']:
                    # Normalize existing dates to ensure consistent format
                    if submodule.get('start_date'):
                        normalized_start = normalize_date_to_iso(submodule['start_date'])
                        if normalized_start:
                            submodule['start_date'] = normalized_start
                            start_dates.append(normalized_start)
                    if submodule.get('end_date'):
                        normalized_end = normalize_date_to_iso(submodule['end_date'])
                        if normalized_end:
                            submodule['end_date'] = normalized_end
                            end_dates.append(normalized_end)
                    
                    # Sum up submodule change counts
                    total_change_count += submodule.get('change_count', 0)
                
                # Update module dates - always recalculate from submodules
                if start_dates:
                    module['start_date'] = min(start_dates)
                else:
                    # If no submodule start dates, clear module start date
                    module['start_date'] = None
                    
                if end_dates:
                    module['end_date'] = max(end_dates)
                else:
                    # If no submodule end dates, clear module end date
                    module['end_date'] = None
                
                # Update module change count
                module['change_count'] = total_change_count
        
        # Calculate total_change_count from all modules
        total_change_count = 0
        for module in module_data:
            total_change_count += module.get('change_count', 0)
        participation.total_change_count = total_change_count
        
        # Update module_data - ensure it's properly set
        # IMPORTANT: For JSONB columns, we need to flag_modified to ensure SQLAlchemy detects the change
        participation.module_data = module_data
        flag_modified(participation, 'module_data')
        
        # Also flag date_change_history if it was modified
        if participation.date_change_history:
            flag_modified(participation, 'date_change_history')
        
        participation.last_modified_by = current_user_id
        
        # Log for debugging
        logger.info(f'Updated module_data for participation {participation.id}: {len(module_data)} modules')
        for mod_idx, mod in enumerate(module_data):
            logger.info(f'Module {mod_idx}: start_date={mod.get("start_date")}, end_date={mod.get("end_date")}, change_count={mod.get("change_count")}')
            if mod.get('submodules'):
                for sub_idx, sub in enumerate(mod['submodules']):
                    logger.info(f'  Submodule {sub_idx}: start_date={sub.get("start_date")}, end_date={sub.get("end_date")}, change_count={sub.get("change_count")}')
        
        db.session.commit()
        
        # Get program and participant employee info for audit log
        program = Program.query.get(program_id)
        participant_employee = Employee.query.get(employee_id)
        
        # Prepare audit log data
        # Capture what was changed
        audit_changes = {
            'changed_submodules_count': len(changed_submodules),
            'recalculated_modules_count': len(recalculated_modules),
            'employee_progress': recalculated_employee.get('progress') if recalculated_employee else None,
            'employee_start_date': recalculated_employee.get('startDate') if recalculated_employee else None,
            'employee_end_date': recalculated_employee.get('endDate') if recalculated_employee else None,
            'total_change_count': total_change_count
        }
        
        # Add details of changed submodules
        if changed_submodules:
            audit_changes['changed_submodules'] = [
                {
                    'id': sub.get('id'),
                    'startDate': sub.get('startDate'),
                    'endDate': sub.get('endDate'),
                    'progress': sub.get('progress'),
                    'status': sub.get('status')
                }
                for sub in changed_submodules
            ]
        
        # Log audit action
        user_name = jwt_claims.get('name', user_email)
        audit_user_email = jwt_claims.get('email', user_email)
        program_name = program.program_name if program else f'Program {program_id}'
        participant_name = f"{participant_employee.first_name} {participant_employee.last_name}".strip() if participant_employee else f'Employee {employee_id}'
        entity_name = f"{program_name} - {participant_name}"
        
        try:
            log_audit_action(
                action_page="Learning & Training",
                action_performed="EDIT",
                entity_id=participation.id,
                entity_name=entity_name,
                user_name=user_name,
                user_email=audit_user_email,
                old_values=None,  # Could capture old values if needed
                new_values=audit_changes
            )
        except Exception as audit_error:
            logger.error(f'Error logging audit action: {str(audit_error)}')
        
        return jsonify({
            'message': 'Participant data updated successfully',
            'participation': participation.to_dict()
        }), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating participant: {str(e)}')
        return jsonify({
            'error': 'Error updating participant',
            'code': 'UPDATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500


@program_bp.route('/<int:program_id>/participants/<int:employee_id>/base-dates', methods=['PUT'])
@jwt_required()
@require_permission('view-learning-and-training')
def update_participant_base_dates(program_id, employee_id):
    """Update base dates for modules in participant's module_data"""
    try:
        data = request.get_json()
        
        # Get current user
        jwt_identity = get_jwt_identity()
        jwt_claims = get_jwt()
        user_email = jwt_claims.get('email', jwt_identity)
        employee = Employee.query.filter_by(email=user_email).first()
        if not employee:
            return jsonify({
                'error': 'Employee not found',
                'code': 'EMPLOYEE_NOT_FOUND'
            }), 404
        current_user_id = employee.id
        
        # Get participation record
        participation = EmployeeProgramParticipation.query.filter_by(
            program_id=program_id,
            employee_id=employee_id
        ).first()
        
        if not participation:
            return jsonify({
                'error': 'Participation record not found',
                'code': 'PARTICIPATION_NOT_FOUND'
            }), 404
        
        # Get base dates from request
        base_dates = data.get('baseDates', {})
        if not base_dates:
            return jsonify({
                'error': 'Base dates are required',
                'code': 'BASE_DATES_REQUIRED'
            }), 400
        
        # Update base_date column directly (separate from module_data)
        # Structure: {moduleId: {submoduleId: {startDate, endDate}, ...}, ...}
        import copy
        base_date_data = copy.deepcopy(participation.base_date) if participation.base_date else {}
        module_data = copy.deepcopy(participation.module_data) if participation.module_data else []
        
        # Create a map of module_idx to module_id and submodule_idx to submodule_id for lookup
        module_id_map = {}  # {module_idx: module_id}
        submodule_id_map = {}  # {module_idx: {sub_idx: submodule_id}}
        
        for module_idx, module in enumerate(module_data):
            module_id = module.get('module_id')
            if module_id:
                module_id_map[module_idx] = module_id
                submodule_id_map[module_idx] = {}
                if module.get('submodules'):
                    for sub_idx, submodule in enumerate(module['submodules']):
                        submodule_id = submodule.get('submodule_id')
                        if submodule_id:
                            submodule_id_map[module_idx][sub_idx] = submodule_id
        
        # Update base_dates for each submodule AND update submodule start/end dates
        for module_idx_str, module_base_dates in base_dates.items():
            try:
                module_idx = int(module_idx_str)
                if module_idx < len(module_data) and isinstance(module_base_dates, dict):
                    module = module_data[module_idx]
                    module_id = module_id_map.get(module_idx)
                    
                    if not module_id:
                        logger.warning(f'Module at index {module_idx} has no module_id, skipping')
                        continue
                    
                    if module_id not in base_date_data:
                        base_date_data[module_id] = {}
                    
                    if module.get('submodules'):
                        for sub_idx_str, submodule_base_dates in module_base_dates.items():
                            try:
                                sub_idx = int(sub_idx_str)
                                if sub_idx < len(module['submodules']):
                                    submodule = module['submodules'][sub_idx]
                                    submodule_id = submodule_id_map.get(module_idx, {}).get(sub_idx)
                                    
                                    if not submodule_id:
                                        logger.warning(f'Submodule at index {sub_idx} in module {module_idx} has no submodule_id, skipping')
                                        continue
                                    
                                    # Store base dates using IDs
                                    base_date_data[module_id][submodule_id] = {
                                        'startDate': submodule_base_dates.get('startDate'),
                                        'endDate': submodule_base_dates.get('endDate')
                                    }
                                    
                                    # Update submodule start_date and end_date from base dates (without incrementing change_count)
                                    # This is the initial setting by program owner, so we update both current and original dates
                                    new_start_date = submodule_base_dates.get('startDate')
                                    new_end_date = submodule_base_dates.get('endDate')
                                    
                                    if new_start_date:
                                        submodule['start_date'] = new_start_date
                                        submodule['original_start_date'] = new_start_date  # Set as new baseline
                                    if new_end_date:
                                        submodule['end_date'] = new_end_date
                                        submodule['original_end_date'] = new_end_date  # Set as new baseline
                                    
                                    # Reset change_count to 0 since this is initial setting, not a change by employee
                                    submodule['change_count'] = 0
                                    
                                    logger.info(f'Updated base dates and submodule dates for module_id {module_id}, submodule_id {submodule_id}: startDate={new_start_date}, endDate={new_end_date}')
                            except (ValueError, KeyError) as e:
                                logger.warning(f'Invalid submodule index or base date data: {sub_idx_str}, error: {str(e)}')
                                continue
                    
                    # Recalculate module dates from submodules
                    if module.get('submodules'):
                        start_dates = [s.get('start_date') for s in module['submodules'] if s.get('start_date')]
                        end_dates = [s.get('end_date') for s in module['submodules'] if s.get('end_date')]
                        if start_dates:
                            module['start_date'] = min(start_dates)
                            module['original_start_date'] = min(start_dates)
                        if end_dates:
                            module['end_date'] = max(end_dates)
                            module['original_end_date'] = max(end_dates)
                        # Reset module change_count
                        module['change_count'] = 0
            except (ValueError, KeyError) as e:
                logger.warning(f'Invalid module index or base date data: {module_idx_str}, error: {str(e)}')
                continue
        
        # Recalculate employee-level dates from modules
        if module_data:
            all_start_dates = [m.get('start_date') for m in module_data if m.get('start_date')]
            all_end_dates = [m.get('end_date') for m in module_data if m.get('end_date')]
            if all_start_dates:
                participation.start_date = min(all_start_dates)
            if all_end_dates:
                participation.end_date = max(all_end_dates)
            # Reset total_change_count
            participation.total_change_count = 0
        
        # Update base_date column and module_data
        participation.base_date = base_date_data
        participation.module_data = module_data
        flag_modified(participation, 'base_date')
        flag_modified(participation, 'module_data')
        participation.last_modified_by = current_user_id
        participation.updated_at = datetime.utcnow()
        
        db.session.commit()
        
        # Get program and participant employee info for audit log
        program = Program.query.get(program_id)
        participant_employee = Employee.query.get(employee_id)
        
        # Prepare audit log data
        audit_changes = {
            'base_dates_updated': base_dates
        }
        
        program_name = program.program_name if program else f'Program {program_id}'
        participant_name = f'{participant_employee.first_name} {participant_employee.last_name}'.strip() if participant_employee else f'Employee {employee_id}'
        user_name = f'{employee.first_name} {employee.last_name}'.strip() if employee else user_email
        audit_user_email = user_email
        
        entity_name = f"{program_name} - {participant_name}"
        
        try:
            log_audit_action(
                action_page="Learning & Training",
                action_performed="EDIT",
                entity_id=participation.id,
                entity_name=entity_name,
                user_name=user_name,
                user_email=audit_user_email,
                old_values=None,
                new_values=audit_changes
            )
        except Exception as audit_error:
            logger.error(f'Error logging audit action: {str(audit_error)}')
        
        return jsonify({
            'message': 'Base dates updated successfully',
            'participation': participation.to_dict()
        }), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating base dates: {str(e)}')
        return jsonify({
            'error': 'Error updating base dates',
            'code': 'UPDATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500


@program_bp.route('/<int:program_id>/participants/<int:employee_id>/history', methods=['GET'])
@jwt_required()
@require_permission('view-learning-and-training')
def get_participant_history(program_id, employee_id):
    """Get date change history for a participant"""
    try:
        participation = EmployeeProgramParticipation.query.filter_by(
            program_id=program_id,
            employee_id=employee_id
        ).first()
        
        if not participation:
            return jsonify({
                'error': 'Participation record not found',
                'code': 'PARTICIPATION_NOT_FOUND'
            }), 404
        
        # Sort history by timestamp descending (most recent first)
        history = participation.date_change_history if participation.date_change_history else []
        history_sorted = sorted(history, key=lambda x: x.get('timestamp', ''), reverse=True)
        
        return jsonify({
            'history': history_sorted,
            'total': len(history_sorted)
        }), 200
        
    except Exception as e:
        logger.error(f'Error fetching participant history: {str(e)}')
        return jsonify({
            'error': 'Error fetching participant history',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500


# =============================================
# COMMENT MANAGEMENT ROUTES
# =============================================

@program_bp.route('/<int:program_id>/participants/<int:employee_id>/comments', methods=['POST'])
@jwt_required()
def add_participant_comment(program_id, employee_id):
    """Add a comment to a participant's participation record"""
    try:
        data = request.get_json()
        
        # Validate required fields
        if 'comment_text' not in data or not data['comment_text']:
            return jsonify({'error': 'Comment text is required'}), 400
        
        # Get participation record
        participation = EmployeeProgramParticipation.query.filter_by(
            program_id=program_id,
            employee_id=employee_id
        ).first()
        
        if not participation:
            return jsonify({
                'error': 'Participation record not found',
                'code': 'PARTICIPATION_NOT_FOUND'
            }), 404
        
        # Get current user info
        jwt_identity = get_jwt_identity()
        jwt_claims = get_jwt()
        user_email = jwt_claims.get('email', jwt_identity)
        user_name = jwt_claims.get('name', user_email)
        
        # Get employee record for author_id
        employee = Employee.query.filter_by(email=user_email).first()
        if not employee:
            return jsonify({
                'error': 'Employee not found',
                'code': 'EMPLOYEE_NOT_FOUND'
            }), 404
        
        # Get comments array or initialize
        comments = participation.comment if participation.comment else []
        
        # Generate new comment ID (use timestamp + random or max id + 1)
        import time
        new_comment_id = int(time.time() * 1000)  # Use timestamp as ID
        
        # Create new comment
        new_comment = {
            'id': new_comment_id,
            'text': data['comment_text'].strip(),
            'author_id': employee.id,
            'author_name': user_name,
            'created_at': datetime.utcnow().isoformat(),
            'updated_at': datetime.utcnow().isoformat()
        }
        
        # Add comment to array
        comments.append(new_comment)
        participation.comment = comments
        flag_modified(participation, 'comment')
        
        db.session.commit()
        
        logger.info(f'Comment {new_comment_id} added to participation {participation.id}')
        
        return jsonify(new_comment), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error adding comment: {str(e)}')
        return jsonify({
            'error': 'Error adding comment',
            'code': 'ADD_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500


@program_bp.route('/<int:program_id>/participants/<int:employee_id>/comments/<int:comment_id>', methods=['PUT'])
@jwt_required()
def update_participant_comment(program_id, employee_id, comment_id):
    """Update a comment (only by the comment owner)"""
    try:
        data = request.get_json()
        
        # Validate required fields
        if 'comment_text' not in data or not data['comment_text']:
            return jsonify({'error': 'Comment text is required'}), 400
        
        # Get participation record
        participation = EmployeeProgramParticipation.query.filter_by(
            program_id=program_id,
            employee_id=employee_id
        ).first()
        
        if not participation:
            return jsonify({
                'error': 'Participation record not found',
                'code': 'PARTICIPATION_NOT_FOUND'
            }), 404
        
        # Get current user info
        jwt_identity = get_jwt_identity()
        jwt_claims = get_jwt()
        user_email = jwt_claims.get('email', jwt_identity)
        
        # Get employee record
        employee = Employee.query.filter_by(email=user_email).first()
        if not employee:
            return jsonify({
                'error': 'Employee not found',
                'code': 'EMPLOYEE_NOT_FOUND'
            }), 404
        
        # Get comments array
        comments = participation.comment if participation.comment else []
        
        # Find comment
        comment_index = None
        for idx, comment in enumerate(comments):
            if comment.get('id') == comment_id:
                comment_index = idx
                break
        
        if comment_index is None:
            return jsonify({
                'error': 'Comment not found',
                'code': 'COMMENT_NOT_FOUND'
            }), 404
        
        # Check if user is the comment owner
        if comments[comment_index].get('author_id') != employee.id:
            return jsonify({
                'error': 'You can only edit your own comments',
                'code': 'PERMISSION_DENIED'
            }), 403
        
        # Update comment
        comments[comment_index]['text'] = data['comment_text'].strip()
        comments[comment_index]['updated_at'] = datetime.utcnow().isoformat()
        
        participation.comment = comments
        flag_modified(participation, 'comment')
        
        db.session.commit()
        
        logger.info(f'Comment {comment_id} updated in participation {participation.id}')
        
        return jsonify(comments[comment_index]), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating comment: {str(e)}')
        return jsonify({
            'error': 'Error updating comment',
            'code': 'UPDATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500


@program_bp.route('/<int:program_id>/participants/<int:employee_id>/comments/<int:comment_id>', methods=['DELETE'])
@jwt_required()
def delete_participant_comment(program_id, employee_id, comment_id):
    """Delete a comment (by owner or user with learning-comment-delete permission)"""
    try:
        from utils.auth_utils import get_user_permissions_from_role
        
        # Get participation record
        participation = EmployeeProgramParticipation.query.filter_by(
            program_id=program_id,
            employee_id=employee_id
        ).first()
        
        if not participation:
            return jsonify({
                'error': 'Participation record not found',
                'code': 'PARTICIPATION_NOT_FOUND'
            }), 404
        
        # Get current user info
        jwt_identity = get_jwt_identity()
        jwt_claims = get_jwt()
        user_email = jwt_claims.get('email', jwt_identity)
        
        # Get employee record
        employee = Employee.query.filter_by(email=user_email).first()
        if not employee:
            return jsonify({
                'error': 'Employee not found',
                'code': 'EMPLOYEE_NOT_FOUND'
            }), 404
        
        # Get comments array
        comments = participation.comment if participation.comment else []
        
        # Find comment
        comment_index = None
        for idx, comment in enumerate(comments):
            if comment.get('id') == comment_id:
                comment_index = idx
                break
        
        if comment_index is None:
            return jsonify({
                'error': 'Comment not found',
                'code': 'COMMENT_NOT_FOUND'
            }), 404
        
        # Check permissions: user can delete if they are the owner OR have learning-comment-delete permission
        is_owner = comments[comment_index].get('author_id') == employee.id
        user_permissions = get_user_permissions_from_role(user_email)
        has_delete_permission = 'learning-comment-delete' in user_permissions
        
        if not is_owner and not has_delete_permission:
            return jsonify({
                'error': 'You can only delete your own comments or need learning-comment-delete permission',
                'code': 'PERMISSION_DENIED'
            }), 403
        
        # Remove comment
        deleted_comment = comments.pop(comment_index)
        
        participation.comment = comments
        flag_modified(participation, 'comment')
        
        db.session.commit()
        
        logger.info(f'Comment {comment_id} deleted from participation {participation.id}')
        
        return jsonify({'message': 'Comment deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error deleting comment: {str(e)}')
        return jsonify({
            'error': 'Error deleting comment',
            'code': 'DELETE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

