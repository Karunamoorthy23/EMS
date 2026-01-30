"""
Project management routes
"""
from flask import Blueprint, request, jsonify, send_file
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
import os
from werkzeug.utils import secure_filename
from sqlalchemy.orm import joinedload
from database.models import db, Project, Employee, ProjectAllocation, Customer, ProjectDocumentation
from datetime import datetime, date
from utils.audit_utils import log_audit_action
from middlewares.permission_middleware import require_permission
from utils.document_parser import parse_document
from utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)
project_bp = Blueprint('projects', __name__)

# Simple in-memory cache for filter options (5 minute TTL)
_filter_cache = {}
_cache_ttl = 5 * 60  # 5 minutes in seconds

@project_bp.route('/minimal', methods=['GET'])
@jwt_required()
def get_projects_minimal():
    """Get minimal project data (names only) for fast loading in filters"""
    try:
        # Check cache first (5 minute TTL)
        import time
        cache_key = 'projects_minimal'
        if cache_key in _filter_cache:
            cached_data, cached_time = _filter_cache[cache_key]
            if time.time() - cached_time < _cache_ttl:
                logger.info('Returning cached minimal projects')
                return jsonify(cached_data)
        
        # Query parameters for filtering
        status = request.args.get('status')
        project_manager_id = request.args.get('project_manager_id')
        
        query = db.session.query(Project.name)
        
        if status:
            query = query.filter(Project.status == status)
        if project_manager_id:
            query = query.filter(Project.project_manager_id == project_manager_id)
        
        # Query project names and order by name - SQLAlchemy will optimize
        project_results = query.order_by(Project.name.asc()).distinct().all()
        project_names = sorted([proj[0] for proj in project_results if proj[0]], key=str.lower)
        
        result = {
            'projects': project_names,
            'total': len(project_names)
        }
        
        # Cache the result
        _filter_cache[cache_key] = (result, time.time())
        
        logger.info(f'Fetched {len(project_names)} minimal projects successfully (status={status}, project_manager_id={project_manager_id})')
        
        # Return only names (minimal data for filter dropdown, like departments/roles)
        return jsonify(result)
    except Exception as e:
        import traceback
        error_trace = traceback.format_exc()
        logger.error(f'Error fetching minimal projects: {str(e)}')
        logger.error(f'Traceback: {error_trace}')
        return jsonify({
            'error': 'Error fetching projects',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@project_bp.route('', methods=['GET'])
@jwt_required()
def get_projects():
    """Get all projects with optional filtering"""
    try:
        log_route_entry('GET', 'Project', **{k: v for k, v in request.args.items()})
        # Query parameters for filtering
        status = request.args.get('status')
        project_manager_id = request.args.get('project_manager_id')
        project_tab = request.args.get('project_tab')  # No default - return all projects if not specified
        
        # OPTIMIZATION: Add eager loading to prevent N+1 queries
        # This loads customer and project_manager relationships in the same query
        # Without this, accessing project.customer or project.project_manager in to_dict()
        # would trigger lazy loading (one query per project!)
        query = Project.query.options(
            joinedload(Project.customer),
            joinedload(Project.project_manager)
        )
        
        if status:
            query = query.filter(Project.status == status)
        if project_manager_id:
            query = query.filter(Project.project_manager_id == project_manager_id)
        if project_tab:
            query = query.filter(Project.project_tab == project_tab)
        
        projects = query.order_by(Project.created_at.desc()).all()
        
        log_route_success('GET', 'Project', total_count=len(projects))
        return jsonify({
            'projects': [project.to_dict() for project in projects],
            'total': len(projects)
        })
    except Exception as e:
        log_route_error('GET', 'Project', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching projects',
            'code': 'FETCH_ERROR'
        }), 500

@project_bp.route('/<int:project_id>', methods=['GET'])
@jwt_required()
def get_project(project_id):
    """Get a specific project"""
    try:
        log_route_entry('GET', 'Project', entity_id=project_id)
        project = Project.query.get_or_404(project_id)
        log_route_success('GET', 'Project', entity_id=project_id)
        return jsonify({'project': project.to_dict()})
    except Exception as e:
        log_route_error('GET', 'Project', error_message=str(e), error_code='PROJECT_NOT_FOUND', entity_id=project_id, exception=e)
        return jsonify({
            'error': 'Project not found',
            'code': 'PROJECT_NOT_FOUND'
        }), 404

@project_bp.route('', methods=['POST'])
@jwt_required()
@require_permission('project-add')
def create_project():
    """Create a new project"""
    try:
        log_route_entry('CREATE', 'Project', **request.get_json() if request.get_json() else {})
        # Handle file upload if present
        project_file_path = None
        parsed_contents = None
        if 'project_file' in request.files:
            file = request.files['project_file']
            if file.filename != '':
                # Secure the filename
                filename = secure_filename(file.filename)
                # Create unique filename with timestamp
                timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
                unique_filename = f"{timestamp}_{filename}"
                
                # Get absolute path to backend/project directory
                # Get the directory where app.py is located (backend/)
                backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
                project_dir = os.path.join(backend_dir, 'project')
                
                # Ensure the directory exists
                os.makedirs(project_dir, exist_ok=True)
                
                # Full path to save the file
                file_path = os.path.join(project_dir, unique_filename)
                file.save(file_path)
                
                # Store relative path in database for portability
                project_file_path = os.path.join('backend', 'project', unique_filename)
                logger.info(f'File uploaded successfully: {file_path}')
                
                # Parse file and extract contents for AI analysis
                try:
                    logger.info(f'Attempting to parse file: {file_path}')
                    parsed_contents = parse_document(file_path)
                    logger.info(f'Parse result type: {type(parsed_contents)}, length: {len(parsed_contents) if parsed_contents else 0}')
                    if parsed_contents:
                        logger.info(f'Successfully parsed file contents: {len(parsed_contents)} items extracted')
                        # Log first item structure for debugging
                        if len(parsed_contents) > 0:
                            logger.info(f'First item keys: {list(parsed_contents[0].keys()) if isinstance(parsed_contents[0], dict) else "not a dict"}')
                    else:
                        logger.warning(f'No content extracted from file: {filename} (returned empty list)')
                        # Store empty list to indicate parsing was attempted
                        parsed_contents = []
                except Exception as parse_error:
                    logger.error(f'Error parsing file contents: {str(parse_error)}', exc_info=True)
                    import traceback
                    logger.error(f'Traceback: {traceback.format_exc()}')
                    parsed_contents = None

        # Get form data or JSON data
        if request.content_type.startswith('multipart/form-data'):
            data = request.form.to_dict()
        else:
            data = request.get_json()

        if not data:
            log_route_error('CREATE', 'Project', error_message='No data provided', error_code='NO_DATA')
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400

        # Validate required fields
        required_fields = ['name']
        for field in required_fields:
            if not data.get(field):
                log_route_error('CREATE', 'Project', error_message=f'{field} is required', error_code='MISSING_REQUIRED_FIELD')
                return jsonify({
                    'error': f'{field} is required',
                    'code': 'MISSING_REQUIRED_FIELD'
                }), 400

        # Check if project manager exists (if provided)
        if data.get('project_manager_id'):
            project_manager = Employee.query.get(data['project_manager_id'])
            if not project_manager:
                return jsonify({
                    'error': 'Project manager not found',
                    'code': 'PROJECT_MANAGER_NOT_FOUND'
                }), 404

        # Check if customer exists (if provided)
        if data.get('customer_id'):
            customer = Customer.query.get(data['customer_id'])
            if not customer:
                return jsonify({
                    'error': 'Customer not found',
                    'code': 'CUSTOMER_NOT_FOUND'
                }), 404

        # Parse start_date - handle 'N/A' or empty values
        start_date = None
        if data.get('start_date') and data['start_date'].strip() and data['start_date'] != 'N/A':
            try:
                start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
            except ValueError:
                return jsonify({
                    'error': 'Invalid start_date format. Expected YYYY-MM-DD or N/A',
                    'code': 'INVALID_START_DATE_FORMAT'
                }), 400

        # Parse end_date - handle 'N/A' or empty values
        end_date = None
        if data.get('end_date') and data['end_date'].strip() and data['end_date'] != 'N/A':
            try:
                end_date = datetime.strptime(data['end_date'], '%Y-%m-%d').date()
            except ValueError:
                return jsonify({
                    'error': 'Invalid end_date format. Expected YYYY-MM-DD or N/A',
                    'code': 'INVALID_END_DATE_FORMAT'
                }), 400

        # Create project
        project = Project(
            name=data['name'],
            description=data.get('description'),
            status=data.get('status', 'Planning'),
            start_date=start_date,
            end_date=end_date,
            estimated_team_size=data.get('estimated_team_size', 1),
            progress_percentage=data.get('progress_percentage', 0),
            budget=data.get('budget'),
            priority=data.get('priority', 'Medium'),
            project_manager_id=data.get('project_manager_id'),
            customer_id=data.get('customer_id'),
            spent_budget=data.get('spent_budget'),
            project_type=data.get('project_type'),
            custom_project_type=data.get('custom_project_type'),
            practice=data.get('practice'),
            project_tab=data.get('project_tab', 'active'),
            project_files=project_file_path,
            project_file_contents=parsed_contents
        )

        db.session.add(project)
        db.session.commit()

        # Log project creation
        current_user_identity = get_jwt_identity()
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        try:
            log_audit_action(
                action_page="Project",
                action_performed="CREATE",
                entity_id=project.id,
                entity_name=project.name,
                new_values=project.to_dict(),
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('CREATE', 'Project', entity_id=project.id, project_name=project.name)
        return jsonify({
            'message': 'Project created successfully',
            'project': project.to_dict()
        }), 201

    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'Project', error_message=str(e), error_code='CREATE_ERROR', exception=e)
        return jsonify({
            'error': 'Error creating project',
            'code': 'CREATE_ERROR'
        }), 500

@project_bp.route('/<int:project_id>', methods=['PUT'])
@jwt_required()
@require_permission('project-edit')
def update_project(project_id):
    """Update a project"""
    try:
        project = Project.query.get_or_404(project_id)
        # Support both JSON and multipart form when updating files
        data = None
        project_file_path = None

        # Gather fields first to check for delete flag
        if request.content_type and request.content_type.startswith('multipart/form-data'):
            data = request.form.to_dict()
        else:
            data = request.get_json() or {}
        
        # Handle file deletion - support both string and boolean values
        delete_file_value = data.get('delete_project_file', False)
        if isinstance(delete_file_value, bool):
            delete_file = delete_file_value
        else:
            delete_file = str(delete_file_value).lower() == 'true'
        if delete_file and project.project_files:
            # Delete the old file from filesystem
            try:
                old_file_path = project.project_files
                # Convert relative path to absolute if needed
                if not os.path.isabs(old_file_path):
                    backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
                    old_file_path = os.path.join(backend_dir, old_file_path)
                
                if os.path.exists(old_file_path):
                    os.remove(old_file_path)
                    logger.info(f'Deleted old project file: {old_file_path}')
                project.project_files = None
                project.project_file_contents = None  # Also clear parsed contents
            except Exception as e:
                logger.warning(f'Could not delete old project file: {str(e)}')
                # Continue even if deletion fails

        # Handle optional file upload (only if not deleting)
        project_file_path = None
        parsed_contents = None
        if not delete_file and 'project_file' in request.files:
            file = request.files['project_file']
            if getattr(file, 'filename', ''):
                from werkzeug.utils import secure_filename
                filename = secure_filename(file.filename)
                timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
                unique_filename = f"{timestamp}_{filename}"

                backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
                project_dir = os.path.join(backend_dir, 'project')
                os.makedirs(project_dir, exist_ok=True)
                file_path = os.path.join(project_dir, unique_filename)
                file.save(file_path)
                project_file_path = os.path.join('backend', 'project', unique_filename)
                logger.info(f'File uploaded for project {project_id}: {file_path}')
                
                # Parse file and extract contents for AI analysis
                try:
                    logger.info(f'Attempting to parse file: {file_path}')
                    parsed_contents = parse_document(file_path)
                    logger.info(f'Parse result type: {type(parsed_contents)}, length: {len(parsed_contents) if parsed_contents else 0}')
                    if parsed_contents:
                        logger.info(f'Successfully parsed file contents: {len(parsed_contents)} items extracted')
                        # Log first item structure for debugging
                        if len(parsed_contents) > 0:
                            logger.info(f'First item keys: {list(parsed_contents[0].keys()) if isinstance(parsed_contents[0], dict) else "not a dict"}')
                    else:
                        logger.warning(f'No content extracted from file: {filename} (returned empty list)')
                        # Store empty list to indicate parsing was attempted
                        parsed_contents = []
                except Exception as parse_error:
                    logger.error(f'Error parsing file contents: {str(parse_error)}', exc_info=True)
                    import traceback
                    logger.error(f'Traceback: {traceback.format_exc()}')
                    parsed_contents = None
                
                # Delete old file if exists
                if project.project_files:
                    try:
                        old_file_path = project.project_files
                        if not os.path.isabs(old_file_path):
                            old_file_path = os.path.join(backend_dir, old_file_path)
                        if os.path.exists(old_file_path):
                            os.remove(old_file_path)
                            logger.info(f'Deleted old project file: {old_file_path}')
                    except Exception as e:
                        logger.warning(f'Could not delete old project file: {str(e)}')
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Remove delete_project_file from data as it's already handled
        if 'delete_project_file' in data:
            del data['delete_project_file']
        
        # Debug logging
        logger.info(f'Updating project {project_id} with data: {data}')
        
        # Check if project manager exists (if provided)
        if data.get('project_manager_id') and data.get('project_manager_id') != '' and data.get('project_manager_id') is not None:
            project_manager = Employee.query.get(data['project_manager_id'])
            if not project_manager:
                return jsonify({
                    'error': 'Project manager not found',
                    'code': 'PROJECT_MANAGER_NOT_FOUND'
                }), 404
        
        # Fields that should not be set directly (relationship fields and system fields)
        excluded_fields = {'id', 'customer', 'project_manager', 'allocations', 'created_at', 'updated_at'}
        
        # Capture old values for audit logging
        old_values = {}
        for field in data.keys():
            if hasattr(project, field) and field not in excluded_fields:
                old_values[field] = getattr(project, field)
        
        # Update project fields
        for field, value in data.items():
            if hasattr(project, field) and field not in excluded_fields:
                if field in ['start_date', 'end_date'] and value and value.strip():
                    setattr(project, field, datetime.strptime(value, '%Y-%m-%d').date())
                elif field in ['start_date', 'end_date'] and not value:
                    setattr(project, field, None)
                else:
                    setattr(project, field, value)

        # If a new file was uploaded, update project_files and project_file_contents
        if project_file_path:
            project.project_files = project_file_path
            logger.info(f'Setting project_files to: {project_file_path}')
            # Always update project_file_contents if we attempted parsing
            # parsed_contents could be a list (empty or with items) or None (if parsing failed)
            if parsed_contents is not None:
                project.project_file_contents = parsed_contents
                item_count = len(parsed_contents) if isinstance(parsed_contents, list) else 1
                logger.info(f'Updated project_file_contents for project {project_id} with {item_count} items')
            elif parsed_contents is None:
                # If parsing failed, set to None to clear old contents
                project.project_file_contents = None
                logger.warning(f'Parsing failed for project {project_id}, clearing project_file_contents')
        
        # Log what will be saved
        logger.info(f'About to commit - project_file_contents type: {type(project.project_file_contents)}, is None: {project.project_file_contents is None}')
        
        db.session.commit()
        logger.info(f'Project {project_id} updated successfully')
        
        # Log project update
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for PROJECT EDIT: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for PROJECT EDIT: {jwt_payload}")
        logger.info(f"Logging project edit for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Project",
                action_performed="EDIT",
                entity_id=project.id,
                entity_name=project.name,
                old_values=old_values,
                new_values=data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        return jsonify({
            'message': 'Project updated successfully',
            'project': project.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating project {project_id}: {str(e)}')
        logger.error(f'Exception type: {type(e).__name__}')
        import traceback
        logger.error(f'Traceback: {traceback.format_exc()}')
        return jsonify({
            'error': f'Error updating project: {str(e)}',
            'code': 'UPDATE_ERROR'
        }), 500

@project_bp.route('/<int:project_id>', methods=['DELETE'])
@jwt_required()
def delete_project(project_id):
    """Delete a project"""
    try:
        project = Project.query.get_or_404(project_id)
        
        # Store project info for logging
        project_name = project.name
        project_data = project.to_dict()  # Capture data before deletion
        
        # Delete project (allocations will be cascade deleted)
        db.session.delete(project)
        db.session.commit()
        
        logger.info(f'Project {project_id} ({project_name}) deleted successfully')
        
        # Log project deletion
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for PROJECT DELETE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for PROJECT DELETE: {jwt_payload}")
        logger.info(f"Logging project deletion for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Project",
                action_performed="DELETE",
                entity_id=project_id,
                entity_name=project_name,
                old_values=project_data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        return jsonify({
            'message': 'Project deleted successfully',
            'deleted_project_id': project_id
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error deleting project {project_id}: {str(e)}')
        return jsonify({
            'error': 'Error deleting project',
            'code': 'DELETE_ERROR'
        }), 500

@project_bp.route('/<int:project_id>/team', methods=['GET'])
@jwt_required()
def get_project_team(project_id):
    """Get team members for a specific project - ROBUST VERSION"""
    
    # Input validation
    if not isinstance(project_id, int) or project_id <= 0:
        logger.warning(f'Invalid project ID format: {project_id}')
        return jsonify({
            'error': 'Invalid project ID',
            'message': f'Project ID must be a positive integer, got: {project_id}',
            'code': 'INVALID_PROJECT_ID',
            'project_id': project_id,
            'team_members': []
        }), 400
    
    # Log the request for debugging
    logger.info(f'🔍 Team request for project ID: {project_id}')
    
    try:
        # Step 1: Check if project exists using explicit query
        logger.debug(f'Checking existence of project {project_id}')
        project = db.session.query(Project).filter(Project.id == project_id).first()
        
        if project is None:
            # Project doesn't exist - return 404
            logger.warning(f'❌ Project {project_id} not found in database')
            return jsonify({
                'error': 'Project not found',
                'message': f'Project with ID {project_id} does not exist',
                'code': 'PROJECT_NOT_FOUND',
                'project_id': project_id,
                'team_members': [],
                'total_members': 0
            }), 404
        
        # Step 2: Project exists, log and fetch allocations
        logger.info(f'✅ Found project {project_id}: "{project.name}" (Status: {project.status})')
        
        # Fetch allocations with explicit query and error handling
        try:
            allocations = db.session.query(ProjectAllocation).filter(
                ProjectAllocation.project_id == project_id,
                ProjectAllocation.status == 'Active'
            ).all()
            logger.debug(f'Found {len(allocations)} active allocations for project {project_id}')
        except Exception as allocation_query_error:
            logger.error(f'Database error fetching allocations for project {project_id}: {str(allocation_query_error)}')
            # Return empty team if allocation query fails
            return jsonify({
                'project_id': project_id,
                'project_name': project.name,
                'team_members': [],
                'total_members': 0,
                'warning': 'Could not fetch team allocations due to database error'
            }), 200
        
        # Step 3: Process allocations safely
        team_members = []
        processing_errors = 0
        
        for allocation in allocations:
            try:
                # Validate allocation has required data
                if not allocation:
                    logger.warning(f'Null allocation found for project {project_id}')
                    continue
                
                # Check if employee relationship exists
                if not allocation.employee:
                    logger.warning(f'Allocation {allocation.id} for project {project_id} has missing employee (employee_id: {allocation.employee_id})')
                    processing_errors += 1
                    continue
                
                # Safely extract employee data
                try:
                    employee_name = f"{allocation.employee.first_name or ''} {allocation.employee.last_name or ''}".strip()
                    if not employee_name:
                        employee_name = f"Employee {allocation.employee_id}"
                except AttributeError as attr_error:
                    logger.warning(f'Employee data incomplete for allocation {allocation.id}: {str(attr_error)}')
                    employee_name = f"Employee {allocation.employee_id}"
                
                # Build team member data with safe defaults
                team_member = {
                    'allocation_id': allocation.id,
                    'employee_id': allocation.employee_id,
                    'employee_name': employee_name,
                    'employee_employee_id': getattr(allocation.employee, 'employee_id', 'Unknown'),
                    'role': allocation.role or 'Unspecified',
                    'allocation_percentage': allocation.allocation_percentage or 0,
                    'status': allocation.status or 'Unknown',
                    'start_date': allocation.start_date.isoformat() if allocation.start_date else None,
                    'end_date': allocation.end_date.isoformat() if allocation.end_date else None,
                    'billable': getattr(allocation, 'billable', False)
                }
                
                team_members.append(team_member)
                
            except Exception as member_error:
                logger.error(f'Error processing allocation {allocation.id} for project {project_id}: {str(member_error)}')
                processing_errors += 1
                continue
        
        # Step 4: Log results and return response
        success_count = len(team_members)
        total_allocations = len(allocations)
        
        if processing_errors > 0:
            logger.warning(f'⚠️ Processed {success_count}/{total_allocations} allocations for project {project_id} ({processing_errors} errors)')
        else:
            logger.info(f'✅ Successfully processed all {success_count} team members for project {project_id}')
        
        response_data = {
            'project_id': project_id,
            'project_name': project.name,
            'team_members': team_members,
            'total_members': len(team_members)
        }
        
        # Add warning if there were processing errors
        if processing_errors > 0:
            response_data['warning'] = f'{processing_errors} team member(s) could not be processed due to data issues'
        
        return jsonify(response_data), 200
        
    except Exception as e:
        # Catch-all error handler for unexpected issues
        error_msg = str(e)
        logger.error(f'💥 Unexpected error in get_project_team for project {project_id}: {error_msg}', exc_info=True)
        
        # Don't return 500 for database connection issues - return 503 instead
        if 'database' in error_msg.lower() or 'connection' in error_msg.lower():
            return jsonify({
                'error': 'Database temporarily unavailable',
                'message': 'Unable to connect to database. Please try again later.',
                'code': 'DATABASE_ERROR',
                'project_id': project_id
            }), 503
        
        # Return 500 only for genuine server errors
        return jsonify({
            'error': 'Internal server error',
            'message': 'An unexpected error occurred while fetching project team.',
            'code': 'INTERNAL_ERROR',
            'project_id': project_id,
            'details': error_msg if logger.level <= logging.DEBUG else None
        }), 500

@project_bp.route('/<int:project_id>/move', methods=['PUT'])
@jwt_required()
def move_project(project_id):
    """Move a project between active and archived tabs"""
    try:
        project = Project.query.get_or_404(project_id)
        data = request.get_json()
        
        if not data or 'project_tab' not in data:
            return jsonify({
                'error': 'project_tab is required',
                'code': 'MISSING_PROJECT_TAB'
            }), 400
        
        new_tab = data['project_tab']
        if new_tab not in ['active', 'archive']:
            return jsonify({
                'error': 'project_tab must be either "active" or "archive"',
                'code': 'INVALID_PROJECT_TAB'
            }), 400
        
        # Update project tab
        project.project_tab = new_tab
        db.session.commit()
        
        logger.info(f'Project {project_id} moved to {new_tab} tab')
        
        return jsonify({
            'message': f'Project moved to {new_tab} tab successfully',
            'project': project.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error moving project {project_id}: {str(e)}')
        return jsonify({
            'error': 'Error moving project',
            'code': 'MOVE_ERROR'
        }), 500

@project_bp.route('/stats', methods=['GET'])
@jwt_required()
def get_project_stats():
    """Get project statistics"""
    try:
        total_projects = Project.query.count()
        active_projects = Project.query.filter(Project.status == 'Active').count()
        planning_projects = Project.query.filter(Project.status == 'Planning').count()
        completed_projects = Project.query.filter(Project.status == 'Completed').count()
        on_hold_projects = Project.query.filter(Project.status == 'On Hold').count()

        # Get projects by priority
        high_priority = Project.query.filter(Project.priority == 'High').count()
        medium_priority = Project.query.filter(Project.priority == 'Medium').count()
        low_priority = Project.query.filter(Project.priority == 'Low').count()

        # Get projects by tab
        active_tab_projects = Project.query.filter(Project.project_tab == 'active').count()
        archived_tab_projects = Project.query.filter(Project.project_tab == 'archive').count()

        return jsonify({
            'total_projects': total_projects,
            'active_projects': active_projects,
            'planning_projects': planning_projects,
            'completed_projects': completed_projects,
            'on_hold_projects': on_hold_projects,
            'high_priority_projects': high_priority,
            'medium_priority_projects': medium_priority,
            'low_priority_projects': low_priority,
            'active_tab_projects': active_tab_projects,
            'archived_tab_projects': archived_tab_projects
        })
    except Exception as e:
        logger.error(f'Error fetching project stats: {str(e)}')
        return jsonify({
            'error': 'Error fetching project statistics',
            'code': 'FETCH_ERROR'
        }), 500

@project_bp.route('/<int:project_id>/download', methods=['GET'])
@jwt_required()
def download_project_file(project_id):
    """Download project file"""
    try:
        project = Project.query.get_or_404(project_id)

        if not project.project_files:
            return jsonify({
                'error': 'No file associated with this project',
                'code': 'NO_FILE'
            }), 404

        # Convert relative path to absolute path
        file_path = project.project_files
        if not os.path.isabs(file_path):
            # If it's a relative path, construct absolute path from project root
            # Assuming the path is relative to project root (e.g., 'backend/project/file.pdf')
            project_root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
            file_path = os.path.join(project_root, file_path)
        
        if not os.path.exists(file_path):
            logger.error(f'File not found: {file_path} (stored path: {project.project_files})')
            return jsonify({
                'error': 'File not found on server',
                'code': 'FILE_NOT_FOUND'
            }), 404

        # Extract filename from path
        filename = os.path.basename(project.project_files)

        logger.info(f'Downloading file {filename} for project {project_id} from {file_path}')

        return send_file(
            file_path,
            as_attachment=True,
            download_name=filename
        )

    except Exception as e:
        logger.error(f'Error downloading file for project {project_id}: {str(e)}')
        return jsonify({
            'error': 'Error downloading file',
            'code': 'DOWNLOAD_ERROR'
        }), 500

@project_bp.route('/<int:project_id>/documentation', methods=['GET'])
@jwt_required()
def get_project_documentation(project_id):
    """Get project documentation for a specific project"""
    try:
        # Verify project exists
        project = Project.query.get_or_404(project_id)
        
        # Get or create documentation
        documentation = ProjectDocumentation.query.filter_by(project_id=project_id).first()
        
        if not documentation:
            # Create empty documentation record
            documentation = ProjectDocumentation(project_id=project_id)
            db.session.add(documentation)
            db.session.commit()
        
        # Convert documentation to dict and handle backward compatibility for owners
        doc_dict = documentation.to_dict()
        if doc_dict.get('owners'):
            # Convert single IDs to arrays for backward compatibility
            for key in ['project_owner_id', 'product_owner_id', 'technical_owner_id']:
                if key in doc_dict['owners'] and doc_dict['owners'][key] is not None:
                    if not isinstance(doc_dict['owners'][key], list):
                        doc_dict['owners'][key] = [doc_dict['owners'][key]]
        
        return jsonify({
            'documentation': doc_dict
        })
    except Exception as e:
        logger.error(f'Error fetching project documentation {project_id}: {str(e)}')
        return jsonify({
            'error': 'Error fetching project documentation',
            'code': 'FETCH_ERROR'
        }), 500

@project_bp.route('/<int:project_id>/documentation', methods=['PUT'])
@jwt_required()
@require_permission('project-edit')
def update_project_documentation(project_id):
    """Update project documentation for a specific project"""
    try:
        # Verify project exists
        project = Project.query.get_or_404(project_id)
        
        data = request.get_json() or {}
        
        # Get or create documentation
        documentation = ProjectDocumentation.query.filter_by(project_id=project_id).first()
        
        if not documentation:
            documentation = ProjectDocumentation(project_id=project_id)
            db.session.add(documentation)
        
        # Update fields
        if 'owners' in data:
            documentation.owners = data['owners']
        if 'ideation_and_discovery' in data:
            documentation.ideation_and_discovery = data['ideation_and_discovery']
        if 'planning' in data:
            documentation.planning = data['planning']
        if 'design_architecture' in data:
            documentation.design_architecture = data['design_architecture']
        if 'data_foundation_setup' in data:
            documentation.data_foundation_setup = data['data_foundation_setup']
        if 'mvp_build_phase' in data:
            documentation.mvp_build_phase = data['mvp_build_phase']
        if 'engineering_quality_process' in data:
            documentation.engineering_quality_process = data['engineering_quality_process']
        if 'testing_validation' in data:
            documentation.testing_validation = data['testing_validation']
        if 'release_closure' in data:
            documentation.release_closure = data['release_closure']
        if 'launch_enablement' in data:
            documentation.launch_enablement = data['launch_enablement']
        
        db.session.commit()
        
        logger.info(f'Project documentation {project_id} updated successfully')
        
        return jsonify({
            'message': 'Project documentation updated successfully',
            'documentation': documentation.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating project documentation {project_id}: {str(e)}')
        import traceback
        logger.error(f'Traceback: {traceback.format_exc()}')
        return jsonify({
            'error': f'Error updating project documentation: {str(e)}',
            'code': 'UPDATE_ERROR'
        }), 500
