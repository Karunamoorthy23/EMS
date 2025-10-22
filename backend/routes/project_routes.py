"""
Project management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from database.models import db, Project, Employee, ProjectAllocation, Customer
from datetime import datetime, date
from utils.audit_utils import log_audit_action
from middlewares.permission_middleware import require_permission

logger = logging.getLogger(__name__)
project_bp = Blueprint('projects', __name__)

@project_bp.route('', methods=['GET'])
@jwt_required()
def get_projects():
    """Get all projects with optional filtering"""
    try:
        # Query parameters for filtering
        status = request.args.get('status')
        project_manager_id = request.args.get('project_manager_id')
        project_tab = request.args.get('project_tab')  # No default - return all projects if not specified
        
        query = Project.query
        
        if status:
            query = query.filter(Project.status == status)
        if project_manager_id:
            query = query.filter(Project.project_manager_id == project_manager_id)
        if project_tab:
            query = query.filter(Project.project_tab == project_tab)
        
        projects = query.order_by(Project.created_at.desc()).all()
        
        return jsonify({
            'projects': [project.to_dict() for project in projects],
            'total': len(projects)
        })
    except Exception as e:
        logger.error(f'Error fetching projects: {str(e)}')
        return jsonify({
            'error': 'Error fetching projects',
            'code': 'FETCH_ERROR'
        }), 500

@project_bp.route('/<int:project_id>', methods=['GET'])
@jwt_required()
def get_project(project_id):
    """Get a specific project"""
    try:
        project = Project.query.get_or_404(project_id)
        return jsonify({'project': project.to_dict()})
    except Exception as e:
        logger.error(f'Error fetching project {project_id}: {str(e)}')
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
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate required fields
        required_fields = ['name']
        for field in required_fields:
            if not data.get(field):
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
            project_tab=data.get('project_tab', 'active')
        )
        
        db.session.add(project)
        db.session.commit()
        
        logger.info(f'Project {project.id} created successfully')
        
        # Log project creation
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for PROJECT CREATE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for PROJECT CREATE: {jwt_payload}")
        logger.info(f"Logging project creation for user: {user_name} ({user_email})")
        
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
        
        return jsonify({
            'message': 'Project created successfully',
            'project': project.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error creating project: {str(e)}')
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
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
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
