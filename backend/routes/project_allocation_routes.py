"""
Project allocation management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from sqlalchemy import func
from database.models import db, ProjectAllocation, Employee, Project
from datetime import datetime, date
from sqlalchemy.exc import IntegrityError
from utils.audit_utils import log_audit_action
from middlewares.permission_middleware import require_permission
from utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)
allocation_bp = Blueprint('allocations', __name__)

@allocation_bp.route('', methods=['GET'])
@jwt_required()
def get_allocations():
    """Get all project allocations with optional filtering"""
    try:
        log_route_entry('GET', 'ProjectAllocation', **{k: v for k, v in request.args.items()})
        # Query parameters for filtering
        employee_id = request.args.get('employee_id')
        project_id = request.args.get('project_id')
        status = request.args.get('status')
        
        query = ProjectAllocation.query.filter(ProjectAllocation.status == 'Active')
        
        if employee_id:
            # Convert string to integer for proper comparison
            try:
                employee_id_int = int(employee_id)
                query = query.filter(ProjectAllocation.employee_id == employee_id_int)
            except (ValueError, TypeError):
                log_route_error('GET', 'ProjectAllocation', error_message='Invalid employee_id format', error_code='INVALID_EMPLOYEE_ID')
                return jsonify({
                    'error': 'Invalid employee_id format',
                    'code': 'INVALID_EMPLOYEE_ID'
                }), 400
        if project_id:
            query = query.filter(ProjectAllocation.project_id == project_id)
        if status:
            query = query.filter(ProjectAllocation.status == status)
        
        allocations = query.order_by(ProjectAllocation.created_at.desc()).all()
        
        # Include related data for each allocation
        allocations_with_details = []
        for allocation in allocations:
            allocation_dict = allocation.to_dict()
            allocation_dict.update({
                'employee_name': f"{allocation.employee.first_name} {allocation.employee.last_name}" if allocation.employee else "Unknown",
                'employee_employee_id': allocation.employee.employee_id if allocation.employee else "Unknown",
                'project_name': allocation.project.name if allocation.project else "Unknown"
            })
            allocations_with_details.append(allocation_dict)
        
        log_route_success('GET', 'ProjectAllocation', total_count=len(allocations))
        return jsonify({
            'allocations': allocations_with_details,
            'total': len(allocations)
        })
    except Exception as e:
        log_route_error('GET', 'ProjectAllocation', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching allocations',
            'code': 'FETCH_ERROR'
        }), 500

@allocation_bp.route('/<int:allocation_id>', methods=['GET'])
@jwt_required()
def get_allocation(allocation_id):
    """Get a specific allocation"""
    try:
        log_route_entry('GET', 'ProjectAllocation', entity_id=allocation_id)
        allocation = ProjectAllocation.query.get_or_404(allocation_id)
        log_route_success('GET', 'ProjectAllocation', entity_id=allocation_id)
        return jsonify({'allocation': allocation.to_dict()})
    except Exception as e:
        log_route_error('GET', 'ProjectAllocation', error_message=str(e), error_code='ALLOCATION_NOT_FOUND', entity_id=allocation_id, exception=e)
        return jsonify({
            'error': 'Allocation not found',
            'code': 'ALLOCATION_NOT_FOUND'
        }), 404

@allocation_bp.route('/migrate-constraint', methods=['POST'])
@jwt_required()
def migrate_allocation_constraint():
    """Run migration to fix allocation constraint to allow same project in different weeks"""
    try:
        from sqlalchemy import text
        from config.config import Config
        
        # Detect database type
        db_url = Config.SQLALCHEMY_DATABASE_URI
        is_postgresql = 'postgresql' in db_url.lower()
        is_sqlite = 'sqlite' in db_url.lower()
        
        logger.info(f'Running migration on {db_url}')
        logger.info(f'Database type: {"PostgreSQL" if is_postgresql else "SQLite" if is_sqlite else "Unknown"}')
        
        # Drop the existing constraint that prevents duplicate employee-project pairs
        try:
            if is_postgresql:
                # PostgreSQL syntax
                db.session.execute(text("""
                    ALTER TABLE project_allocations 
                    DROP CONSTRAINT unique_employee_project
                """))
            else:
                # SQLite syntax
                db.session.execute(text("""
                    DROP INDEX IF EXISTS unique_employee_project
                """))
            logger.info('Dropped existing unique_employee_project constraint')
        except Exception as e:
            logger.warning(f'Constraint may not exist or already dropped: {e}')
        
        # Add a new constraint that allows the same project for the same employee
        # but prevents exact duplicates (same employee, project, start_date, end_date)
        try:
            if is_postgresql:
                # PostgreSQL syntax
                db.session.execute(text("""
                    ALTER TABLE project_allocations 
                    ADD CONSTRAINT unique_employee_project_period 
                    UNIQUE (employee_id, project_id, start_date, end_date)
                """))
            else:
                # SQLite syntax - create unique index instead of constraint
                db.session.execute(text("""
                    CREATE UNIQUE INDEX unique_employee_project_period 
                    ON project_allocations (employee_id, project_id, start_date, end_date)
                """))
            logger.info('Added new unique_employee_project_period constraint')
        except Exception as e:
            logger.warning(f'Constraint may already exist: {e}')
        
        # Add an index for better performance on allocation queries
        try:
            db.session.execute(text("""
                CREATE INDEX IF NOT EXISTS idx_project_allocations_employee_project_dates 
                ON project_allocations (employee_id, project_id, start_date, end_date)
            """))
            logger.info('Added performance index')
        except Exception as e:
            logger.warning(f'Index may already exist: {e}')
        
        db.session.commit()
        
        logger.info('Allocation constraint migration completed successfully')
        
        return jsonify({
            'message': 'Migration completed successfully. Same project can now be allocated to same employee in different weeks.',
            'success': True
        }), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error running allocation constraint migration: {str(e)}')
        return jsonify({
            'error': 'Migration failed',
            'code': 'MIGRATION_ERROR'
        }), 500

@allocation_bp.route('/migrate-constraint-active-only', methods=['POST'])
@jwt_required()
def migrate_allocation_constraint_active_only():
    """Run migration to modify constraint to only apply to active allocations"""
    try:
        from sqlalchemy import text
        from config.config import Config
        
        # Detect database type
        db_url = Config.SQLALCHEMY_DATABASE_URI
        is_postgresql = 'postgresql' in db_url.lower()
        is_sqlite = 'sqlite' in db_url.lower()
        
        logger.info(f'Running active-only constraint migration on {db_url}')
        logger.info(f'Database type: {"PostgreSQL" if is_postgresql else "SQLite" if is_sqlite else "Unknown"}')
        
        # Drop the existing constraint
        try:
            if is_postgresql:
                # PostgreSQL syntax
                db.session.execute(text("""
                    ALTER TABLE project_allocations 
                    DROP CONSTRAINT unique_employee_project_period
                """))
            else:
                # SQLite syntax
                db.session.execute(text("""
                    DROP INDEX IF EXISTS unique_employee_project_period
                """))
            logger.info('Dropped existing unique_employee_project_period constraint')
        except Exception as e:
            logger.warning(f'Constraint may not exist or already dropped: {e}')
        
        # Add a new partial unique constraint that only applies to active allocations
        try:
            if is_postgresql:
                # PostgreSQL syntax - partial unique index
                db.session.execute(text("""
                    CREATE UNIQUE INDEX unique_employee_project_period_active 
                    ON project_allocations (employee_id, project_id, start_date, end_date) 
                    WHERE status = 'Active'
                """))
            else:
                # SQLite syntax - partial unique index
                db.session.execute(text("""
                    CREATE UNIQUE INDEX unique_employee_project_period_active 
                    ON project_allocations (employee_id, project_id, start_date, end_date) 
                    WHERE status = 'Active'
                """))
            logger.info('Added new partial unique constraint for active allocations only')
        except Exception as e:
            logger.warning(f'Constraint may already exist: {e}')
        
        db.session.commit()
        
        logger.info('Active-only allocation constraint migration completed successfully')
        
        return jsonify({
            'message': 'Migration completed successfully. Unique constraint now only applies to active allocations.',
            'success': True
        }), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error running active-only allocation constraint migration: {str(e)}')
        return jsonify({
            'error': 'Migration failed',
            'code': 'MIGRATION_ERROR'
        }), 500

@allocation_bp.route('', methods=['POST'])
@jwt_required()
@require_permission('utilization-allocations-create')
def create_allocation():
    """Create a new project allocation"""
    try:
        log_route_entry('CREATE', 'ProjectAllocation', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        if not data:
            log_route_error('CREATE', 'ProjectAllocation', error_message='No data provided', error_code='NO_DATA')
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate required fields
        required_fields = ['employee_id', 'project_id', 'role', 'start_date']
        for field in required_fields:
            if not data.get(field):
                return jsonify({
                    'error': f'{field} is required',
                    'code': 'MISSING_REQUIRED_FIELD'
                }), 400
        
        # Check if employee and project exist
        employee = Employee.query.get(data['employee_id'])
        if not employee:
            return jsonify({
                'error': 'Employee not found',
                'code': 'EMPLOYEE_NOT_FOUND'
            }), 404
        
        project = Project.query.get(data['project_id'])
        if not project:
            return jsonify({
                'error': 'Project not found',
                'code': 'PROJECT_NOT_FOUND'
            }), 404
        
        # Parse dates
        start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
        end_date = datetime.strptime(data['end_date'], '%Y-%m-%d').date() if data.get('end_date') and data['end_date'].strip() else None
        
        # Log the allocation being created for debugging
        logger.info(f'Creating allocation: employee_id={data["employee_id"]}, project_id={data["project_id"]}, start_date={start_date}, end_date={end_date}')
        
        # Create allocation
        allocation = ProjectAllocation(
            employee_id=data['employee_id'],
            project_id=data['project_id'],
            role=data['role'],
            allocation_percentage=data.get('allocation_percentage', 100),
            status='Active',  # Always set to Active for new allocations
            start_date=start_date,
            end_date=end_date,
            billable=data.get('billable', True)
        )
        
        db.session.add(allocation)
        
        try:
            db.session.commit()
        except IntegrityError as db_error:
            # Check if this is a unique constraint violation
            if 'unique_employee_project_period' in str(db_error.orig) or 'duplicate key value violates unique constraint' in str(db_error.orig):
                logger.info(f'Unique constraint violation detected, handling duplicate allocation')
                db.session.rollback()
                
                # Find and deactivate any existing ACTIVE allocation
                existing_allocation = ProjectAllocation.query.filter_by(
                    employee_id=data['employee_id'],
                    project_id=data['project_id'],
                    start_date=start_date,
                    end_date=end_date,
                    status='Active'
                ).first()
                
                if existing_allocation:
                    # Set the existing allocation to inactive
                    existing_allocation.status = 'Inactive'
                    db.session.commit()
                    logger.info(f'Set existing allocation {existing_allocation.id} to inactive for employee {data["employee_id"]} and project {data["project_id"]}')
                    
                    # Now create the new allocation
                    allocation = ProjectAllocation(
                        employee_id=data['employee_id'],
                        project_id=data['project_id'],
                        role=data['role'],
                        allocation_percentage=data.get('allocation_percentage', 100),
                        status='Active',
                        start_date=start_date,
                        end_date=end_date,
                        billable=data.get('billable', True)
                    )
                    
                    db.session.add(allocation)
                    db.session.commit()
                    logger.info(f'Created new allocation after setting existing one to inactive')
                else:
                    # This shouldn't happen, but handle it gracefully
                    logger.error(f'Unique constraint violation but no existing allocation found')
                    raise db_error
            else:
                # Re-raise if it's not a unique constraint violation
                raise db_error
        
        # Refresh the allocation to get the related data
        db.session.refresh(allocation)
        
        # Include related data for the response
        allocation_dict = allocation.to_dict()
        allocation_dict.update({
            'employee_name': f"{allocation.employee.first_name} {allocation.employee.last_name}" if allocation.employee else "Unknown",
            'employee_employee_id': allocation.employee.employee_id if allocation.employee else "Unknown",
            'project_name': allocation.project.name if allocation.project else "Unknown"
        })
        
        # Log allocation creation
        current_user_identity = get_jwt_identity()
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        try:
            log_audit_action(
                action_page="Allocation",
                action_performed="CREATE",
                entity_id=allocation.id,
                entity_name=f"{allocation.employee.first_name} {allocation.employee.last_name} -> {allocation.project.name}" if allocation.employee and allocation.project else "Unknown",
                new_values=allocation_dict,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('CREATE', 'ProjectAllocation', entity_id=allocation.id, employee_id=allocation.employee_id, project_id=allocation.project_id)
        return jsonify({
            'message': 'Allocation created successfully',
            'allocation': allocation_dict
        }), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'ProjectAllocation', error_message=str(e), error_code='CREATE_ERROR', exception=e)
        return jsonify({
            'error': 'Error creating allocation',
            'code': 'CREATE_ERROR'
        }), 500

@allocation_bp.route('/<int:allocation_id>', methods=['PUT'])
@jwt_required()
@require_permission('utilization-allocations-edit')
def update_allocation(allocation_id):
    """Update a project allocation using the new active flag logic"""
    try:
        allocation = ProjectAllocation.query.get_or_404(allocation_id)
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Parse new dates if provided
        new_start_date = allocation.start_date
        new_end_date = allocation.end_date
        
        if data.get('start_date') and data['start_date'].strip():
            try:
                new_start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
            except ValueError:
                logger.error(f'Invalid start_date format: {data["start_date"]}')
                return jsonify({
                    'error': 'Invalid start_date format. Expected YYYY-MM-DD',
                    'code': 'INVALID_DATE_FORMAT'
                }), 400
        
        if data.get('end_date') and data['end_date'].strip():
            try:
                new_end_date = datetime.strptime(data['end_date'], '%Y-%m-%d').date()
            except ValueError:
                logger.error(f'Invalid end_date format: {data["end_date"]}')
                return jsonify({
                    'error': 'Invalid end_date format. Expected YYYY-MM-DD',
                    'code': 'INVALID_DATE_FORMAT'
                }), 400
        
        # Check if this is just a status update to 'Inactive' (soft delete)
        if data.get('status') == 'Inactive' and len(data) == 1:
            # Simple status update for soft delete
            allocation.status = 'Inactive'
            logger.info(f'Soft deleting allocation {allocation_id} by setting status to Inactive')
        else:
            # Check if this is an update to the same employee/project/date combination
            # If so, we can update in place, otherwise we need to deactivate and create new
            if (allocation.employee_id == data.get('employee_id', allocation.employee_id) and
                allocation.project_id == data.get('project_id', allocation.project_id) and
                allocation.start_date == new_start_date and
                allocation.end_date == new_end_date):
                
                # Update in place
                for field, value in data.items():
                    if hasattr(allocation, field) and field != 'id':
                        if field in ['start_date', 'end_date']:
                            # Use the already parsed dates
                            if field == 'start_date':
                                setattr(allocation, field, new_start_date)
                            elif field == 'end_date':
                                setattr(allocation, field, new_end_date)
                        else:
                            setattr(allocation, field, value)
            else:
                # Deactivate current allocation and create new one
                allocation.status = 'Inactive'
                
                # Create new allocation with updated data
                new_allocation = ProjectAllocation(
                    employee_id=data.get('employee_id', allocation.employee_id),
                    project_id=data.get('project_id', allocation.project_id),
                    role=data.get('role', allocation.role),
                    allocation_percentage=data.get('allocation_percentage', allocation.allocation_percentage),
                    status='Active',  # Always set to Active for new allocations
                    start_date=new_start_date,
                    end_date=new_end_date,
                    billable=data.get('billable', allocation.billable)
                )
                
                db.session.add(new_allocation)
                allocation = new_allocation  # Use new allocation for response
        
        db.session.commit()
        
        # Include related data for the response
        allocation_dict = allocation.to_dict()
        allocation_dict.update({
            'employee_name': f"{allocation.employee.first_name} {allocation.employee.last_name}" if allocation.employee else "Unknown",
            'employee_employee_id': allocation.employee.employee_id if allocation.employee else "Unknown",
            'project_name': allocation.project.name if allocation.project else "Unknown"
        })
        
        logger.info(f'Allocation {allocation_id} updated successfully')
        
        # Log allocation update
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for ALLOCATION EDIT: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for ALLOCATION EDIT: {jwt_payload}")
        logger.info(f"Logging allocation edit for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Allocation",
                action_performed="EDIT",
                entity_id=allocation.id,
                entity_name=f"{allocation.employee.first_name} {allocation.employee.last_name} -> {allocation.project.name}" if allocation.employee and allocation.project else "Unknown",
                new_values=allocation_dict,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        return jsonify({
            'message': 'Allocation updated successfully',
            'allocation': allocation_dict
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating allocation {allocation_id}: {str(e)}')
        return jsonify({
            'error': 'Error updating allocation',
            'code': 'UPDATE_ERROR'
        }), 500

@allocation_bp.route('/<int:allocation_id>', methods=['DELETE'])
@jwt_required()
@require_permission('utilization-allocations-delete')
def delete_allocation(allocation_id):
    """Soft delete a project allocation by setting active = False"""
    try:
        log_route_entry('DELETE', 'ProjectAllocation', entity_id=allocation_id)
        allocation = ProjectAllocation.query.get_or_404(allocation_id)
        
        # Store allocation info for logging
        employee_name = f"{allocation.employee.first_name} {allocation.employee.last_name}" if allocation.employee else "Unknown"
        project_name = allocation.project.name if allocation.project else "Unknown"
        
        # Store allocation data for audit logging
        allocation_data = allocation.to_dict()
        
        # Soft delete by setting status = 'Inactive'
        allocation.status = 'Inactive'
        db.session.commit()
        
        logger.info(f'Allocation {allocation_id} ({employee_name} -> {project_name}) soft deleted successfully')
        
        # Log allocation deletion
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for ALLOCATION DELETE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for ALLOCATION DELETE: {jwt_payload}")
        logger.info(f"Logging allocation deletion for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Allocation",
                action_performed="DELETE",
                entity_id=allocation_id,
                entity_name=f"{employee_name} -> {project_name}",
                old_values=allocation_data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('DELETE', 'ProjectAllocation', entity_id=allocation_id, employee_name=employee_name, project_name=project_name)
        return jsonify({
            'message': 'Allocation deleted successfully',
            'deleted_allocation_id': allocation_id
        })
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'ProjectAllocation', error_message=str(e), error_code='DELETE_ERROR', entity_id=allocation_id, exception=e)
        return jsonify({
            'error': 'Error deleting allocation',
            'code': 'DELETE_ERROR'
        }), 500

@allocation_bp.route('/employee/<int:employee_id>', methods=['GET'])
@jwt_required()
def get_employee_allocations(employee_id):
    """Get all allocations for a specific employee"""
    try:
        employee = Employee.query.get_or_404(employee_id)
        allocations = ProjectAllocation.query.filter_by(employee_id=employee_id, status='Active').all()
        
        # Calculate total allocation percentage
        total_allocation = sum(allocation.allocation_percentage for allocation in allocations 
                             if allocation.status in ['Active', 'Planning'])
        
        return jsonify({
            'employee_id': employee_id,
            'employee_name': f"{employee.first_name} {employee.last_name}",
            'allocations': [allocation.to_dict() for allocation in allocations],
            'total_allocations': len(allocations),
            'total_allocation_percentage': total_allocation
        })
    except Exception as e:
        logger.error(f'Error fetching employee allocations {employee_id}: {str(e)}')
        return jsonify({
            'error': 'Error fetching employee allocations',
            'code': 'FETCH_ERROR'
        }), 500

@allocation_bp.route('/project/<int:project_id>', methods=['GET'])
@jwt_required()
def get_project_allocations(project_id):
    """Get all allocations for a specific project"""
    try:
        project = Project.query.get_or_404(project_id)
        allocations = ProjectAllocation.query.filter_by(project_id=project_id, status='Active').all()
        
        return jsonify({
            'project_id': project_id,
            'project_name': project.name,
            'allocations': [allocation.to_dict() for allocation in allocations],
            'total_allocations': len(allocations)
        })
    except Exception as e:
        logger.error(f'Error fetching project allocations {project_id}: {str(e)}')
        return jsonify({
            'error': 'Error fetching project allocations',
            'code': 'FETCH_ERROR'
        }), 500

@allocation_bp.route('/stats', methods=['GET'])
@jwt_required()
def get_allocation_stats():
    """Get allocation statistics"""
    try:
        total_allocations = ProjectAllocation.query.filter(ProjectAllocation.status == 'Active').count()
        active_allocations = ProjectAllocation.query.filter(ProjectAllocation.status == 'Active').count()
        planning_allocations = ProjectAllocation.query.filter(ProjectAllocation.status == 'Planning').count()
        completed_allocations = ProjectAllocation.query.filter(ProjectAllocation.status == 'Completed').count()
        
        # Get over-allocated employees (only active allocations)
        from sqlalchemy import func
        over_allocated = db.session.query(
            ProjectAllocation.employee_id,
            func.sum(ProjectAllocation.allocation_percentage).label('total_allocation')
        ).filter(
            ProjectAllocation.status.in_(['Active', 'Planning'])
        ).group_by(ProjectAllocation.employee_id).having(
            func.sum(ProjectAllocation.allocation_percentage) > 100
        ).all()
        
        return jsonify({
            'total_allocations': total_allocations,
            'active_allocations': active_allocations,
            'planning_allocations': planning_allocations,
            'completed_allocations': completed_allocations,
            'over_allocated_employees': len(over_allocated)
        })
    except Exception as e:
        logger.error(f'Error fetching allocation stats: {str(e)}')
        return jsonify({
            'error': 'Error fetching allocation statistics',
            'code': 'FETCH_ERROR'
        }), 500

@allocation_bp.route('/available-employees', methods=['GET'])
@jwt_required()
def get_available_employees():
    """Get employees with their current allocation status"""
    try:
        # Get role filter from query parameters
        role_filter = request.args.get('role', None)
        
        # Build query
        from database.models import Designation
        query = Employee.query
        if role_filter:
            # Try to find designation by name first
            designation = Designation.query.filter(
                func.lower(func.trim(Designation.designation_name)) == func.lower(func.trim(role_filter))
            ).first()
            if designation:
                query = query.filter(Employee.designation_id == designation.designation_id)
            else:
                # If designation not found, return empty list
                return jsonify({
                    'available_employees': [],
                    'total': 0
                }), 200
        
        employees = query.all()
        available_employees = []
        
        for employee in employees:
            # Get current active allocations
            allocations = ProjectAllocation.query.filter_by(employee_id=employee.id, status='Active').all()
            current_allocation = sum(
                allocation.allocation_percentage for allocation in allocations 
                if allocation.status in ['Active', 'Planning']
            )
            
            available_employees.append({
                'id': employee.id,
                'employee_id': employee.employee_id,
                'name': f"{employee.first_name} {employee.last_name}",
                'email': employee.email,
                'department': (employee.department_rel.department_name if employee.department_rel else None),
                'designation': (employee.designation_rel.designation_name if employee.designation_rel else None),
                'current_allocation': current_allocation,
                'available_allocation': 100 - current_allocation,
                'is_fully_allocated': current_allocation >= 100
            })
        
        return jsonify({
            'employees': available_employees,
            'total_employees': len(available_employees),
            'role_filter': role_filter
        })
    except Exception as e:
        logger.error(f'Error fetching available employees: {str(e)}')
        return jsonify({
            'error': 'Error fetching available employees',
            'code': 'FETCH_ERROR'
        }), 500

@allocation_bp.route('/split', methods=['POST'])
@jwt_required()
@require_permission('utilization-allocations-edit')
def split_allocation():
    """Split an existing allocation into multiple segments"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate required fields
        required_fields = ['original_allocation_id', 'split_segments']
        for field in required_fields:
            if not data.get(field):
                return jsonify({
                    'error': f'{field} is required',
                    'code': 'MISSING_REQUIRED_FIELD'
                }), 400
        
        original_allocation_id = data['original_allocation_id']
        split_segments = data['split_segments']
        
        if not isinstance(split_segments, list) or len(split_segments) == 0:
            return jsonify({
                'error': 'split_segments must be a non-empty array',
                'code': 'INVALID_SPLIT_SEGMENTS'
            }), 400
        
        # Get the original allocation
        original_allocation = ProjectAllocation.query.get_or_404(original_allocation_id)
        
        # Validate that the original allocation is active
        if original_allocation.status != 'Active':
            return jsonify({
                'error': 'Cannot split inactive allocation',
                'code': 'INACTIVE_ALLOCATION'
            }), 400
        
        # Validate each split segment
        for i, segment in enumerate(split_segments):
            required_segment_fields = ['start_date', 'end_date', 'allocation_percentage', 'role']
            for field in required_segment_fields:
                if not segment.get(field):
                    return jsonify({
                        'error': f'Segment {i+1} missing required field: {field}',
                        'code': 'MISSING_SEGMENT_FIELD'
                    }), 400
        
        # Start transaction
        try:
            # Deactivate the original allocation
            original_allocation.status = 'Inactive'
            logger.info(f'Deactivated original allocation {original_allocation_id}')
            
            # Create new allocations for each segment
            new_allocations = []
            for i, segment in enumerate(split_segments):
                # Parse dates
                start_date = datetime.strptime(segment['start_date'], '%Y-%m-%d').date()
                end_date = datetime.strptime(segment['end_date'], '%Y-%m-%d').date()
                
                # Create new allocation
                new_allocation = ProjectAllocation(
                    employee_id=original_allocation.employee_id,
                    project_id=original_allocation.project_id,
                    role=segment['role'],
                    allocation_percentage=segment['allocation_percentage'],
                    status='Active',
                    start_date=start_date,
                    end_date=end_date,
                    billable=original_allocation.billable
                )
                
                db.session.add(new_allocation)
                new_allocations.append(new_allocation)
                logger.info(f'Created split segment {i+1} for allocation {original_allocation_id}')
            
            # Commit all changes
            db.session.commit()
            
            # Refresh allocations to get IDs
            for allocation in new_allocations:
                db.session.refresh(allocation)
            
            # Prepare response data
            response_allocations = []
            for allocation in new_allocations:
                allocation_dict = allocation.to_dict()
                allocation_dict.update({
                    'employee_name': f"{allocation.employee.first_name} {allocation.employee.last_name}" if allocation.employee else "Unknown",
                    'employee_employee_id': allocation.employee.employee_id if allocation.employee else "Unknown",
                    'project_name': allocation.project.name if allocation.project else "Unknown"
                })
                response_allocations.append(allocation_dict)
            
            logger.info(f'Successfully split allocation {original_allocation_id} into {len(new_allocations)} segments')
            
            return jsonify({
                'message': 'Allocation split successfully',
                'original_allocation_id': original_allocation_id,
                'new_allocations': response_allocations,
                'total_segments': len(new_allocations)
            }), 200
            
        except IntegrityError as db_error:
            db.session.rollback()
            logger.error(f'Database integrity error during split: {str(db_error)}')
            return jsonify({
                'error': 'Database constraint violation during split operation',
                'code': 'INTEGRITY_ERROR'
            }), 400
        except Exception as db_error:
            db.session.rollback()
            logger.error(f'Database error during split: {str(db_error)}')
            raise db_error
            
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error splitting allocation: {str(e)}')
        return jsonify({
            'error': 'Error splitting allocation',
            'code': 'SPLIT_ERROR'
        }), 500

@allocation_bp.route('/utilization', methods=['GET'])
@jwt_required()
def get_utilization_data():
    """Get utilization data for overall utilization tab"""
    try:
        logger.info('Utilization data request received')
        # Query parameters for filtering
        view_type = request.args.get('view_type', 'week')  # week, month, year
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        employee_id = request.args.get('employee_id')
        project_id = request.args.get('project_id')
        
        # Build base query
        query = ProjectAllocation.query.join(Employee).join(Project)
        
        # Apply filters
        if employee_id:
            # Convert string to integer for proper comparison
            try:
                employee_id_int = int(employee_id)
                query = query.filter(ProjectAllocation.employee_id == employee_id_int)
            except (ValueError, TypeError):
                return jsonify({
                    'error': 'Invalid employee_id format',
                    'code': 'INVALID_EMPLOYEE_ID'
                }), 400
        if project_id:
            query = query.filter(ProjectAllocation.project_id == project_id)
        if start_date:
            query = query.filter(ProjectAllocation.start_date >= datetime.strptime(start_date, '%Y-%m-%d').date())
        if end_date:
            query = query.filter(ProjectAllocation.end_date <= datetime.strptime(end_date, '%Y-%m-%d').date())
        
        # Only get active allocations
        query = query.filter(ProjectAllocation.status == 'Active')
        
        allocations = query.all()
        
        # Group allocations by employee and time period
        utilization_data = {}
        
        for allocation in allocations:
            employee_id = allocation.employee_id
            if employee_id not in utilization_data:
                utilization_data[employee_id] = {
                    'employee_id': employee_id,
                    'employee_name': f"{allocation.employee.first_name} {allocation.employee.last_name}",
                    'employee_employee_id': allocation.employee.employee_id,
                    'department': (allocation.employee.department_rel.department_name if allocation.employee.department_rel else None),
                    'designation': (allocation.employee.designation_rel.designation_name if allocation.employee.designation_rel else None),
                    'allocations': []
                }
            
            utilization_data[employee_id]['allocations'].append({
                'project_id': allocation.project_id,
                'project_name': allocation.project.name,
                'role': allocation.role,
                'allocation_percentage': allocation.allocation_percentage,
                'start_date': allocation.start_date.isoformat() if allocation.start_date else None,
                'end_date': allocation.end_date.isoformat() if allocation.end_date else None,
                'status': allocation.status
            })
        
        result = {
            'utilization_data': list(utilization_data.values()),
            'total_employees': len(utilization_data),
            'view_type': view_type
        }
        
        logger.info(f'Returning utilization data for {len(utilization_data)} employees')
        return jsonify(result)
        
    except Exception as e:
        logger.error(f'Error fetching utilization data: {str(e)}')
        return jsonify({
            'error': 'Failed to fetch utilization data',
            'code': 'FETCH_ERROR'
        }), 500
