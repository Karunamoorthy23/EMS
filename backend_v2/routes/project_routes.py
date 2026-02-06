"""
Project management routes - OPTIMIZED VERSION

PERFORMANCE IMPROVEMENTS:
1. Eager loading for customer and project_manager relationships
2. Cached minimal project list for filter dropdowns
3. Guard clauses for cleaner control flow
4. Optimized team member query with single JOIN
"""
from flask import Blueprint, request, jsonify, send_file
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
import os
from datetime import datetime
from werkzeug.utils import secure_filename
from sqlalchemy.orm import joinedload, load_only

from backend_v2.database.models import db, Project, Employee, ProjectAllocation, Customer
from backend_v2.utils.audit_utils import log_audit_action
from backend_v2.utils.cache_utils import get_filter_cache
from backend_v2.middlewares.permission_middleware import require_permission

logger = logging.getLogger(__name__)
project_bp = Blueprint('projects_v2', __name__)

_cache = get_filter_cache()


@project_bp.route('/minimal', methods=['GET'])
@jwt_required()
def get_projects_minimal():
    """
    Get minimal project data for filter dropdowns.
    
    OPTIMIZATION: Uses load_only() to fetch only project names,
    cached for 5 minutes to reduce database load.
    """
    cache_key = 'projects_minimal'
    
    cached_result = _cache.get(cache_key)
    if cached_result:
        return jsonify(cached_result)
    
    try:
        status = request.args.get('status')
        project_manager_id = request.args.get('project_manager_id')
        
        # Query only names with optional filters
        query = db.session.query(Project.name)
        
        if status:
            query = query.filter(Project.status == status)
        if project_manager_id:
            query = query.filter(Project.project_manager_id == project_manager_id)
        
        # Get distinct names, sorted
        results = query.order_by(Project.name.asc()).distinct().all()
        project_names = sorted([r[0] for r in results if r[0]], key=str.lower)
        
        result = {
            'projects': project_names,
            'total': len(project_names)
        }
        
        # Cache only if no filters applied
        if not status and not project_manager_id:
            _cache.set(cache_key, result, ttl=300)
        
        return jsonify(result)
        
    except Exception as e:
        logger.error(f'Error fetching minimal projects: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error fetching projects',
            'code': 'FETCH_ERROR'
        }), 500


@project_bp.route('', methods=['GET'])
@jwt_required()
def get_projects():
    """
    Get projects with optional filtering and pagination.
    
    OPTIMIZATION: Uses eager loading to prevent N+1 queries
    when accessing customer and project_manager in to_dict().
    Supports limit/offset pagination for better performance.
    """
    try:
        status = request.args.get('status')
        project_manager_id = request.args.get('project_manager_id')
        project_tab = request.args.get('project_tab')
        
        # Pagination parameters
        limit = request.args.get('limit', type=int)
        offset = request.args.get('offset', type=int, default=0)
        
        # Eager load relationships to avoid N+1
        query = Project.query.options(
            joinedload(Project.customer),
            joinedload(Project.project_manager).load_only(
                Employee.id, Employee.first_name, Employee.last_name
            )
        )
        
        # Apply filters
        if status:
            query = query.filter(Project.status == status)
        if project_manager_id:
            query = query.filter(Project.project_manager_id == project_manager_id)
        if project_tab:
            query = query.filter(Project.project_tab == project_tab)
        
        # Optimize: Only get total count on first page (offset=0) for better performance
        # On subsequent pages, we can detect has_more by fetching limit+1 items
        total_count = None
        has_more = False
        
        # Apply pagination if limit is provided
        if limit is not None:
            # Get total count only on first page
            if offset == 0:
                total_count = query.count()
            
            # Fetch one extra item to detect has_more without needing total count
            query = query.order_by(Project.created_at.desc()).offset(offset).limit(limit + 1)
            projects = query.all()
            
            # If we got more items than requested, there are more pages
            has_more = len(projects) > limit
            # Return only the requested number of items
            projects = projects[:limit]
            
            # If we have total_count, use it for has_more calculation (more accurate)
            if total_count is not None:
                has_more = (offset + len(projects)) < total_count
        else:
            # No pagination - return all projects
            total_count = query.count()
            projects = query.order_by(Project.created_at.desc()).all()
            has_more = False
        
        response_data = {
            'projects': [p.to_dict() for p in projects],
            'total': total_count
        }
        
        # Include pagination metadata if limit was provided
        if limit is not None:
            response_data['has_more'] = has_more
            response_data['limit'] = limit
            response_data['offset'] = offset
        
        return jsonify(response_data)
        
    except Exception as e:
        logger.error(f'Error fetching projects: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error fetching projects',
            'code': 'FETCH_ERROR'
        }), 500


@project_bp.route('/<int:project_id>', methods=['GET'])
@jwt_required()
def get_project(project_id: int):
    """Get a specific project with eager loading."""
    try:
        project = Project.query.options(
            joinedload(Project.customer),
            joinedload(Project.project_manager)
        ).get_or_404(project_id)
        
        return jsonify({'project': project.to_dict()})
        
    except Exception as e:
        logger.error(f'Error fetching project {project_id}: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Project not found',
            'code': 'PROJECT_NOT_FOUND'
        }), 404


@project_bp.route('', methods=['POST'])
@jwt_required()
@require_permission('project-add')
def create_project():
    """
    Create a new project.
    
    OPTIMIZATION: Uses guard clauses for validation.
    """
    try:
        # Handle file upload
        project_file_path = None
        parsed_contents = None
        
        if 'project_file' in request.files:
            file = request.files['project_file']
            if file.filename:
                filename = secure_filename(file.filename)
                timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
                unique_filename = f"{timestamp}_{filename}"
                
                backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
                project_dir = os.path.join(backend_dir, 'project')
                os.makedirs(project_dir, exist_ok=True)
                
                file_path = os.path.join(project_dir, unique_filename)
                file.save(file_path)
                project_file_path = os.path.join('backend', 'project', unique_filename)
                
                # Parse document if parser available
                try:
                    from backend_v2.utils.document_parser import parse_document
                    parsed_contents = parse_document(file_path)
                except Exception as parse_error:
                    logger.warning(f'Document parsing failed: {parse_error}')
        
        # Get form data
        if request.content_type and request.content_type.startswith('multipart/form-data'):
            data = request.form.to_dict()
        else:
            data = request.get_json()
        
        # Guard clause: No data
        if not data:
            return jsonify({'error': 'No data provided', 'code': 'NO_DATA'}), 400
        
        # Guard clause: Required fields
        if not data.get('name'):
            return jsonify({'error': 'name is required', 'code': 'MISSING_REQUIRED_FIELD'}), 400
        
        # Validate project manager
        if data.get('project_manager_id'):
            if not Employee.query.get(data['project_manager_id']):
                return jsonify({
                    'error': 'Project manager not found',
                    'code': 'PROJECT_MANAGER_NOT_FOUND'
                }), 404
        
        # Validate customer
        if data.get('customer_id'):
            if not Customer.query.get(data['customer_id']):
                return jsonify({
                    'error': 'Customer not found',
                    'code': 'CUSTOMER_NOT_FOUND'
                }), 404
        
        # Parse dates with guard clauses
        start_date = None
        if data.get('start_date') and data['start_date'].strip() and data['start_date'] != 'N/A':
            try:
                start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
            except ValueError:
                return jsonify({
                    'error': 'Invalid start_date format',
                    'code': 'INVALID_START_DATE_FORMAT'
                }), 400
        
        end_date = None
        if data.get('end_date') and data['end_date'].strip() and data['end_date'] != 'N/A':
            try:
                end_date = datetime.strptime(data['end_date'], '%Y-%m-%d').date()
            except ValueError:
                return jsonify({
                    'error': 'Invalid end_date format',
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
        
        # Invalidate cache
        _cache.delete('projects_minimal')
        
        # Audit logging
        jwt_payload = get_jwt()
        try:
            log_audit_action(
                action_page="Project",
                action_performed="CREATE",
                entity_id=project.id,
                entity_name=project.name,
                new_values=project.to_dict(),
                user_name=jwt_payload.get('name', get_jwt_identity()),
                user_email=jwt_payload.get('email', get_jwt_identity())
            )
        except Exception as audit_error:
            logger.error(f"Audit logging failed: {audit_error}")
        
        return jsonify({
            'message': 'Project created successfully',
            'project': project.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error creating project: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error creating project',
            'code': 'CREATE_ERROR'
        }), 500


@project_bp.route('/<int:project_id>/team', methods=['GET'])
@jwt_required()
def get_project_team(project_id: int):
    """
    Get team members for a project.
    
    OPTIMIZATION: Uses single query with JOIN to fetch allocations
    and employees together, avoiding N+1 queries.
    """
    # Validate project_id
    if project_id <= 0:
        return jsonify({
            'error': 'Invalid project ID',
            'code': 'INVALID_PROJECT_ID',
            'team_members': []
        }), 400
    
    try:
        # Check project exists
        project = Project.query.options(
            load_only(Project.id, Project.name, Project.status)
        ).get(project_id)
        
        if not project:
            return jsonify({
                'error': 'Project not found',
                'code': 'PROJECT_NOT_FOUND',
                'team_members': []
            }), 404
        
        # Fetch allocations with employee data in single query
        allocations = ProjectAllocation.query.options(
            joinedload(ProjectAllocation.employee).load_only(
                Employee.id, Employee.employee_id, 
                Employee.first_name, Employee.last_name
            )
        ).filter(
            ProjectAllocation.project_id == project_id,
            ProjectAllocation.status == 'Active'
        ).all()
        
        # Build response using list comprehension
        team_members = [
            {
                'allocation_id': a.id,
                'employee_id': a.employee_id,
                'employee_name': f"{a.employee.first_name or ''} {a.employee.last_name or ''}".strip() if a.employee else f"Employee {a.employee_id}",
                'employee_employee_id': a.employee.employee_id if a.employee else 'Unknown',
                'role': a.role or 'Unspecified',
                'allocation_percentage': a.allocation_percentage or 0,
                'status': a.status or 'Unknown',
                'start_date': a.start_date.isoformat() if a.start_date else None,
                'end_date': a.end_date.isoformat() if a.end_date else None,
                'billable': getattr(a, 'billable', False)
            }
            for a in allocations if a.employee
        ]
        
        return jsonify({
            'project_id': project_id,
            'project_name': project.name,
            'team_members': team_members,
            'total_members': len(team_members)
        })
        
    except Exception as e:
        logger.error(f'Error fetching project team: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Internal server error',
            'code': 'INTERNAL_ERROR',
            'project_id': project_id
        }), 500


@project_bp.route('/<int:project_id>', methods=['PUT'])
@jwt_required()
@require_permission('project-edit')
def update_project(project_id: int):
    """Update a project with optimized validation."""
    try:
        project = Project.query.get_or_404(project_id)
        
        # Get data
        if request.content_type and request.content_type.startswith('multipart/form-data'):
            data = request.form.to_dict()
        else:
            data = request.get_json() or {}
        
        if not data:
            return jsonify({'error': 'No data provided', 'code': 'NO_DATA'}), 400
        
        # Handle file deletion
        delete_file = str(data.get('delete_project_file', 'false')).lower() == 'true'
        if delete_file and project.project_files:
            try:
                old_path = project.project_files
                if not os.path.isabs(old_path):
                    backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
                    old_path = os.path.join(backend_dir, old_path)
                if os.path.exists(old_path):
                    os.remove(old_path)
                project.project_files = None
                project.project_file_contents = None
            except Exception as e:
                logger.warning(f'Could not delete file: {e}')
        
        # Handle file upload
        if not delete_file and 'project_file' in request.files:
            file = request.files['project_file']
            if file.filename:
                filename = secure_filename(file.filename)
                timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
                unique_filename = f"{timestamp}_{filename}"
                
                backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
                project_dir = os.path.join(backend_dir, 'project')
                os.makedirs(project_dir, exist_ok=True)
                
                file_path = os.path.join(project_dir, unique_filename)
                file.save(file_path)
                
                # Delete old file
                if project.project_files:
                    try:
                        old_path = project.project_files
                        if not os.path.isabs(old_path):
                            old_path = os.path.join(backend_dir, old_path)
                        if os.path.exists(old_path):
                            os.remove(old_path)
                    except Exception:
                        pass
                
                project.project_files = os.path.join('backend', 'project', unique_filename)
                
                try:
                    from backend_v2.utils.document_parser import parse_document
                    project.project_file_contents = parse_document(file_path)
                except Exception:
                    project.project_file_contents = None
        
        # Capture old values
        excluded = {'id', 'customer', 'project_manager', 'allocations', 'created_at', 'updated_at', 'delete_project_file'}
        old_values = {k: getattr(project, k) for k in data.keys() if hasattr(project, k) and k not in excluded}
        
        # Validate project manager
        if data.get('project_manager_id'):
            if not Employee.query.get(data['project_manager_id']):
                return jsonify({
                    'error': 'Project manager not found',
                    'code': 'PROJECT_MANAGER_NOT_FOUND'
                }), 404
        
        # Update fields
        for field, value in data.items():
            if hasattr(project, field) and field not in excluded:
                if field in ['start_date', 'end_date'] and value and str(value).strip():
                    setattr(project, field, datetime.strptime(value, '%Y-%m-%d').date())
                elif field in ['start_date', 'end_date'] and not value:
                    setattr(project, field, None)
                else:
                    setattr(project, field, value)
        
        db.session.commit()
        
        # Invalidate cache
        _cache.delete('projects_minimal')
        
        # Audit logging
        jwt_payload = get_jwt()
        try:
            log_audit_action(
                action_page="Project",
                action_performed="EDIT",
                entity_id=project.id,
                entity_name=project.name,
                old_values=old_values,
                new_values=data,
                user_name=jwt_payload.get('name', get_jwt_identity()),
                user_email=jwt_payload.get('email', get_jwt_identity())
            )
        except Exception as audit_error:
            logger.error(f"Audit logging failed: {audit_error}")
        
        return jsonify({
            'message': 'Project updated successfully',
            'project': project.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating project {project_id}: {str(e)}', exc_info=True)
        return jsonify({
            'error': f'Error updating project: {str(e)}',
            'code': 'UPDATE_ERROR'
        }), 500


@project_bp.route('/<int:project_id>', methods=['DELETE'])
@jwt_required()
def delete_project(project_id: int):
    """Delete a project."""
    try:
        project = Project.query.get_or_404(project_id)
        
        project_name = project.name
        project_data = project.to_dict()
        
        db.session.delete(project)
        db.session.commit()
        
        # Invalidate cache
        _cache.delete('projects_minimal')
        
        # Audit logging
        jwt_payload = get_jwt()
        try:
            log_audit_action(
                action_page="Project",
                action_performed="DELETE",
                entity_id=project_id,
                entity_name=project_name,
                old_values=project_data,
                user_name=jwt_payload.get('name', get_jwt_identity()),
                user_email=jwt_payload.get('email', get_jwt_identity())
            )
        except Exception as audit_error:
            logger.error(f"Audit logging failed: {audit_error}")
        
        return jsonify({
            'message': 'Project deleted successfully',
            'deleted_project_id': project_id
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error deleting project {project_id}: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error deleting project',
            'code': 'DELETE_ERROR'
        }), 500


@project_bp.route('/<int:project_id>/move', methods=['PUT'])
@jwt_required()
def move_project(project_id: int):
    """Move project between active and archived tabs."""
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
                'error': 'project_tab must be "active" or "archive"',
                'code': 'INVALID_PROJECT_TAB'
            }), 400
        
        project.project_tab = new_tab
        db.session.commit()
        
        return jsonify({
            'message': f'Project moved to {new_tab} tab',
            'project': project.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error moving project {project_id}: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error moving project',
            'code': 'MOVE_ERROR'
        }), 500


@project_bp.route('/stats', methods=['GET'])
@jwt_required()
def get_project_stats():
    """
    Get project statistics.
    
    OPTIMIZATION: Uses COUNT queries which are optimized by database.
    """
    try:
        total_projects = Project.query.count()
        active_projects = Project.query.filter(Project.status == 'Active').count()
        planning_projects = Project.query.filter(Project.status == 'Planning').count()
        completed_projects = Project.query.filter(Project.status == 'Completed').count()
        on_hold_projects = Project.query.filter(Project.status == 'On Hold').count()
        
        high_priority = Project.query.filter(Project.priority == 'High').count()
        medium_priority = Project.query.filter(Project.priority == 'Medium').count()
        low_priority = Project.query.filter(Project.priority == 'Low').count()
        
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
        logger.error(f'Error fetching project stats: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error fetching project statistics',
            'code': 'FETCH_ERROR'
        }), 500


@project_bp.route('/<int:project_id>/download', methods=['GET'])
@jwt_required()
def download_project_file(project_id: int):
    """Download project file."""
    try:
        project = Project.query.get_or_404(project_id)
        
        if not project.project_files:
            return jsonify({
                'error': 'No file associated with this project',
                'code': 'NO_FILE'
            }), 404
        
        file_path = project.project_files
        if not os.path.isabs(file_path):
            project_root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
            file_path = os.path.join(project_root, file_path)
        
        if not os.path.exists(file_path):
            logger.error(f'File not found: {file_path}')
            return jsonify({
                'error': 'File not found on server',
                'code': 'FILE_NOT_FOUND'
            }), 404
        
        filename = os.path.basename(project.project_files)
        
        return send_file(
            file_path,
            as_attachment=True,
            download_name=filename
        )
        
    except Exception as e:
        logger.error(f'Error downloading file for project {project_id}: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error downloading file',
            'code': 'DOWNLOAD_ERROR'
        }), 500


@project_bp.route('/<int:project_id>/documentation', methods=['GET'])
@jwt_required()
def get_project_documentation(project_id: int):
    """Get project documentation."""
    try:
        from backend_v2.database.models import ProjectDocumentation
        
        project = Project.query.get_or_404(project_id)
        
        documentation = ProjectDocumentation.query.filter_by(project_id=project_id).first()
        
        if not documentation:
            documentation = ProjectDocumentation(project_id=project_id)
            db.session.add(documentation)
            db.session.commit()
        
        doc_dict = documentation.to_dict()
        if doc_dict.get('owners'):
            for key in ['project_owner_id', 'product_owner_id', 'technical_owner_id']:
                if key in doc_dict['owners'] and doc_dict['owners'][key] is not None:
                    if not isinstance(doc_dict['owners'][key], list):
                        doc_dict['owners'][key] = [doc_dict['owners'][key]]
        
        return jsonify({'documentation': doc_dict})
        
    except Exception as e:
        logger.error(f'Error fetching project documentation {project_id}: {str(e)}', exc_info=True)
        return jsonify({
            'error': 'Error fetching project documentation',
            'code': 'FETCH_ERROR'
        }), 500


@project_bp.route('/<int:project_id>/documentation', methods=['PUT'])
@jwt_required()
@require_permission('project-edit')
def update_project_documentation(project_id: int):
    """Update project documentation."""
    try:
        from backend_v2.database.models import ProjectDocumentation
        
        project = Project.query.get_or_404(project_id)
        data = request.get_json() or {}
        
        documentation = ProjectDocumentation.query.filter_by(project_id=project_id).first()
        
        if not documentation:
            documentation = ProjectDocumentation(project_id=project_id)
            db.session.add(documentation)
        
        # Update fields
        updatable_fields = [
            'owners', 'ideation_and_discovery', 'planning', 'design_architecture',
            'data_foundation_setup', 'mvp_build_phase', 'engineering_quality_process',
            'testing_validation', 'release_closure', 'launch_enablement'
        ]
        
        for field in updatable_fields:
            if field in data:
                setattr(documentation, field, data[field])
        
        db.session.commit()
        
        return jsonify({
            'message': 'Project documentation updated successfully',
            'documentation': documentation.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating project documentation {project_id}: {str(e)}', exc_info=True)
        return jsonify({
            'error': f'Error updating project documentation',
            'code': 'UPDATE_ERROR'
        }), 500
