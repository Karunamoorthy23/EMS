"""
Goal and Milestone management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from datetime import datetime
from sqlalchemy.orm import joinedload, selectinload
from middlewares.permission_middleware import require_permission
from database.models import db, Goal, Milestone, GoalComment, SelfGoalComment, Employee, KRA, Department
from routes.overall_kra_allocation_routes import sync_employee_allocation
from utils.audit_utils import log_audit_action
from utils.auth_utils import get_user_permissions_from_role
from utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)
goal_bp = Blueprint('goals', __name__)

# =============================================
# GOAL ROUTES
# =============================================

@goal_bp.route('/goals', methods=['GET'])
@jwt_required()
@require_permission('kra-goals-view')
def get_goals():
    """Get all goals for an employee - OPTIMIZED with eager loading"""
    try:
        log_route_entry('GET', 'Goal', **{k: v for k, v in request.args.items()})
        employee_id = request.args.get('employee_id')
        if not employee_id:
            log_route_error('GET', 'Goal', error_message='Employee ID is required', error_code='MISSING_EMPLOYEE_ID')
            return jsonify({'error': 'Employee ID is required'}), 400
        
        # Convert employee_id to integer to match database column type
        try:
            employee_id = int(employee_id)
        except ValueError:
            return jsonify({'error': 'Employee ID must be a valid integer'}), 400
        
        # OPTIMIZATION: Use eager loading to fetch all related data in minimal queries
        goals = db.session.query(Goal).options(
            joinedload(Goal.kra),  # Eager load KRA
            selectinload(Goal.milestones),  # Eager load milestones
            selectinload(Goal.comments),  # Eager load comments
            selectinload(Goal.self_comments)  # Eager load self comments
        ).filter_by(employee_id=employee_id).all()
        
        # OPTIMIZATION: Collect all KRA department IDs for batch fetch
        all_dept_ids = set()
        for goal in goals:
            if goal.kra and goal.kra.department_id:
                all_dept_ids.update(goal.kra.department_id)
        
        # Single query to get all departments
        dept_lookup = {}
        if all_dept_ids:
            departments = Department.query.filter(
                Department.department_id.in_(all_dept_ids)
            ).all()
            dept_lookup = {d.department_id: d.department_name for d in departments}
        
        goals_data = []
        for goal in goals:
            goal_dict = goal.to_dict()
            
            # Add KRA information with optimized department lookup
            if goal.kra:
                kra = goal.kra
                dept_names = [dept_lookup.get(did) for did in (kra.department_id or []) if dept_lookup.get(did)]
                goal_dict['kra'] = {
                    'id': kra.id,
                    'kra_title': kra.kra_title,
                    'department_id': kra.department_id or [],
                    'department': dept_names[0] if dept_names else None,
                    'departments': dept_names,
                    'role': kra.role or [],
                    'impact': kra.impact,
                    'year': kra.year,
                    'description': kra.details.get('description') if kra.details else None,
                    'expectations': kra.details.get('expectations') if kra.details else [],
                    'details': kra.details,
                    'created_at': kra.created_at.isoformat() if kra.created_at else None,
                    'updated_at': kra.updated_at.isoformat() if kra.updated_at else None,
                }
            
            # Add milestones (already eager loaded)
            goal_dict['milestones'] = [milestone.to_dict() for milestone in goal.milestones]
            # Add comments (already eager loaded)
            goal_dict['comments'] = [comment.to_dict() for comment in goal.comments]
            # Add self comments (already eager loaded)
            goal_dict['self_comments'] = [comment.to_dict() for comment in goal.self_comments]
            goals_data.append(goal_dict)
        
        return jsonify(goals_data), 200
        
    except Exception as e:
        logger.error(f"Error fetching goals: {e}")
        import traceback
        logger.error(f"Traceback: {traceback.format_exc()}")
        log_route_success('GET', 'Goal', total_count=len(goals_data), employee_id=employee_id)
        return jsonify(goals_data), 200
        
    except Exception as e:
        log_route_error('GET', 'Goal', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({'error': 'Failed to fetch goals'}), 500

@goal_bp.route('/goals', methods=['POST'])
@jwt_required()
@require_permission('kra-goals-add')
def create_goal():
    """Create a new goal"""
    try:
        log_route_entry('CREATE', 'Goal', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        # Validate required fields
        required_fields = ['employee_id', 'kra_id', 'description', 'start_date', 'target_date']
        for field in required_fields:
            if field not in data or not data[field]:
                log_route_error('CREATE', 'Goal', error_message=f'Missing required field: {field}', error_code='MISSING_FIELD')
                return jsonify({'error': f'Missing required field: {field}'}), 400
        
        # Validate weightage
        weightage = data.get('weightage', 0)
        if not isinstance(weightage, int) or weightage < 0 or weightage > 100:
            log_route_error('CREATE', 'Goal', error_message='Weightage must be between 0 and 100', error_code='INVALID_WEIGHTAGE')
            return jsonify({'error': 'Weightage must be between 0 and 100'}), 400
        
        # Validate dates
        start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
        target_date = datetime.strptime(data['target_date'], '%Y-%m-%d').date()
        if target_date < start_date:
            log_route_error('CREATE', 'Goal', error_message='Target date must be after start date', error_code='INVALID_DATE_RANGE')
            return jsonify({'error': 'Target date must be after start date'}), 400
        
        # Validate employee exists
        employee = Employee.query.get(data['employee_id'])
        if not employee:
            log_route_error('CREATE', 'Goal', error_message='Employee not found', error_code='EMPLOYEE_NOT_FOUND')
            return jsonify({'error': 'Employee not found'}), 400
        
        # Validate KRA exists
        kra = KRA.query.get(data['kra_id'])
        if not kra:
            log_route_error('CREATE', 'Goal', error_message='KRA not found', error_code='KRA_NOT_FOUND')
            return jsonify({'error': 'KRA not found'}), 400
        
        # Create new goal
        new_goal = Goal(
            employee_id=data['employee_id'],
            kra_id=data['kra_id'],
            description=data['description'],
            priority=data.get('priority', 'medium'),
            weightage=weightage,
            start_date=start_date,
            target_date=target_date,
            status=data.get('status', 'backlog'),
            created_by=get_jwt_identity(),
            updated_by=get_jwt_identity()
        )
        
        db.session.add(new_goal)
        db.session.commit()
        
        logger.info(f'Goal {new_goal.id} created successfully')
        
        # Log goal creation
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for GOAL CREATE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for GOAL CREATE: {jwt_payload}")
        logger.info(f"Logging goal creation for user: {user_name} ({user_email})")
        
        try:
            entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title} -> {new_goal.description[:50]}"
            log_audit_action(
                action_page="KRA Goals and Milestones",
                action_performed="CREATE",
                entity_id=new_goal.id,
                entity_name=entity_name,
                new_values=new_goal.to_dict(),
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        # Add system comment
        system_comment = GoalComment(
            goal_id=new_goal.id,
            comment_text='System Goal created',
            author='System',
            comment_type='system'
        )
        db.session.add(system_comment)
        db.session.commit()
        
        # Auto-sync overall allocation - use goal's start_date year
        try:
            # If goal has start_date, sync that year. Otherwise, auto-detect all years
            year_to_sync = None
            if new_goal.start_date:
                year_to_sync = [new_goal.start_date.year]
            else:
                # If no start_date, auto-detect from all goals and KRAs
                logger.warning(f"Goal {new_goal.id} created without start_date, using auto-detection for sync")
            
            result = sync_employee_allocation(
                employee_id=data['employee_id'],
                years=year_to_sync,
                updated_by=get_jwt_identity()
            )
            
            if result.get('errors'):
                logger.warning(f"Errors during sync after goal creation: {result['errors']}")
            else:
                logger.info(f"Successfully synced allocations for employee {data['employee_id']}, years: {result.get('synced_years', [])}")
        except Exception as sync_error:
            logger.error(f"Failed to auto-sync allocation after goal creation: {sync_error}", exc_info=True)
            # Don't fail the main operation if sync fails
        
        # Return goal with related data
        goal_dict = new_goal.to_dict()
        goal_dict['kra'] = kra.to_dict()
        goal_dict['milestones'] = []
        goal_dict['comments'] = [system_comment.to_dict()]
        
        log_route_success('CREATE', 'Goal', entity_id=new_goal.id, employee_id=data['employee_id'], kra_id=data['kra_id'])
        return jsonify(goal_dict), 201
        
    except ValueError as e:
        log_route_error('CREATE', 'Goal', error_message=f'Invalid date format: {str(e)}', error_code='INVALID_DATE_FORMAT', exception=e)
        return jsonify({'error': f'Invalid date format: {str(e)}'}), 400
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'Goal', error_message=str(e), error_code='CREATE_ERROR', exception=e)
        return jsonify({'error': 'Failed to create goal'}), 500

@goal_bp.route('/goals/<goal_id>', methods=['PUT'])
@jwt_required()
@require_permission('kra-goals-edit')
def update_goal(goal_id):
    """Update an existing goal"""
    try:
        log_route_entry('UPDATE', 'Goal', entity_id=goal_id, **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        # Find the goal
        goal = Goal.query.get(goal_id)
        if not goal:
            log_route_error('UPDATE', 'Goal', error_message='Goal not found', error_code='GOAL_NOT_FOUND', entity_id=goal_id)
            return jsonify({'error': 'Goal not found'}), 404
        
        # Store old values for audit logging
        old_values = goal.to_dict()
        
        # Update fields
        if 'description' in data:
            goal.description = data['description']
        if 'priority' in data:
            goal.priority = data['priority']
        if 'weightage' in data:
            weightage = data['weightage']
            if not isinstance(weightage, int) or weightage < 0 or weightage > 100:
                log_route_error('UPDATE', 'Goal', error_message='Weightage must be between 0 and 100', error_code='INVALID_WEIGHTAGE', entity_id=goal_id)
                return jsonify({'error': 'Weightage must be between 0 and 100'}), 400
            goal.weightage = weightage
        if 'start_date' in data:
            goal.start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
        if 'target_date' in data:
            goal.target_date = datetime.strptime(data['target_date'], '%Y-%m-%d').date()
        if 'actual_end_date' in data:
            if data['actual_end_date']:
                goal.actual_end_date = datetime.strptime(data['actual_end_date'], '%Y-%m-%d').date()
            else:
                goal.actual_end_date = None
        if 'status' in data:
            goal.status = data['status']
        if 'rating' in data:
            rating = data['rating']
            if rating is not None and (not isinstance(rating, int) or rating < 1 or rating > 5):
                log_route_error('UPDATE', 'Goal', error_message='Rating must be between 1 and 5', error_code='INVALID_RATING', entity_id=goal_id)
                return jsonify({'error': 'Rating must be between 1 and 5'}), 400
            goal.rating = rating
            # If rating is set, also set who gave the rating
            if rating is not None:
                # Get user name from JWT payload
                jwt_payload = get_jwt()
                user_name = jwt_payload.get('name', get_jwt_identity())
                goal.rating_given_by = user_name
            elif rating is None:
                goal.rating_given_by = None
        
        # Handle self_rating - only goal owner can update
        if 'self_rating' in data:
            # Check if current user is the goal owner
            jwt_payload = get_jwt()
            user_email = jwt_payload.get('email', get_jwt_identity())
            
            # Get employee by email to check if they own this goal
            employee = Employee.query.filter_by(email=user_email).first()
            if not employee or employee.id != goal.employee_id:
                log_route_warning('UPDATE', 'Goal', warning_message='Only the goal owner can update self rating', error_code='PERMISSION_DENIED', entity_id=goal_id)
                return jsonify({'error': 'Only the goal owner can update self rating'}), 403
            
            self_rating = data['self_rating']
            if self_rating is not None and (not isinstance(self_rating, int) or self_rating < 1 or self_rating > 5):
                log_route_error('UPDATE', 'Goal', error_message='Self rating must be between 1 and 5', error_code='INVALID_SELF_RATING', entity_id=goal_id)
                return jsonify({'error': 'Self rating must be between 1 and 5'}), 400
            goal.self_rating = self_rating
        
        if 'live_or_archived' in data:
            if data['live_or_archived'] not in ['live', 'archived']:
                log_route_error('UPDATE', 'Goal', error_message='live_or_archived must be either "live" or "archived"', error_code='INVALID_STATUS', entity_id=goal_id)
                return jsonify({'error': 'live_or_archived must be either "live" or "archived"'}), 400
            goal.live_or_archived = data['live_or_archived']
        
        # Update metadata
        goal.updated_at = datetime.utcnow()
        goal.updated_by = get_jwt_identity()
        
        db.session.commit()
        logger.info(f'Goal {goal_id} updated successfully')
        
        # Log goal update
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for GOAL EDIT: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for GOAL EDIT: {jwt_payload}")
        logger.info(f"Logging goal edit for user: {user_name} ({user_email})")
        
        try:
            # Get employee and KRA for entity_name
            employee = Employee.query.get(goal.employee_id)
            kra = KRA.query.get(goal.kra_id) if goal.kra_id else None
            entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title if kra else 'Unknown'} -> {goal.description[:50]}" if employee else f"Goal {goal_id}"
            
            log_audit_action(
                action_page="KRA Goals and Milestones",
                action_performed="EDIT",
                entity_id=goal.id,
                entity_name=entity_name,
                old_values=old_values,
                new_values=data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        # Auto-sync overall allocation - use goal's start_date year
        try:
            year_to_sync = None
            if goal.start_date:
                year_to_sync = [goal.start_date.year]
            
            # If start_date was changed, we might need to sync both old and new year
            # For simplicity, just sync with auto-detection which will handle all relevant years
            sync_employee_allocation(
                employee_id=goal.employee_id,
                years=year_to_sync,  # If None, will auto-detect from goals and KRAs
                updated_by=get_jwt_identity()
            )
        except Exception as sync_error:
            logger.warning(f"Failed to auto-sync allocation after goal update: {sync_error}")
        
        log_route_success('UPDATE', 'Goal', entity_id=goal_id)
        return jsonify(goal.to_dict()), 200
        
    except ValueError as e:
        log_route_error('UPDATE', 'Goal', error_message=f'Invalid date format: {str(e)}', error_code='INVALID_DATE_FORMAT', entity_id=goal_id, exception=e)
        return jsonify({'error': f'Invalid date format: {str(e)}'}), 400
    except Exception as e:
        db.session.rollback()
        log_route_error('UPDATE', 'Goal', error_message=str(e), error_code='UPDATE_ERROR', entity_id=goal_id, exception=e)
        return jsonify({'error': 'Failed to update goal'}), 500

@goal_bp.route('/goals/<goal_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-goals-delete')
def delete_goal(goal_id):
    """Delete a goal"""
    try:
        log_route_entry('DELETE', 'Goal', entity_id=goal_id)
        # Find the goal
        goal = Goal.query.get(goal_id)
        if not goal:
            log_route_error('DELETE', 'Goal', error_message='Goal not found', error_code='GOAL_NOT_FOUND', entity_id=goal_id)
            return jsonify({'error': 'Goal not found'}), 404
        
        # Store goal info for logging
        employee_id = goal.employee_id
        goal_data = goal.to_dict()  # Capture data before deletion
        
        # Get employee and KRA for entity_name
        employee = Employee.query.get(employee_id)
        kra = KRA.query.get(goal.kra_id) if goal.kra_id else None
        entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title if kra else 'Unknown'} -> {goal.description[:50]}" if employee and kra else f"Goal {goal_id}"
        
        # Store year before deletion for sync
        year_to_sync = None
        if goal.start_date:
            year_to_sync = [goal.start_date.year]
        
        # Delete the goal (cascade will handle milestones and comments)
        db.session.delete(goal)
        db.session.commit()
        
        logger.info(f'Goal {goal_id} deleted successfully')
        
        # Log goal deletion
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for GOAL DELETE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for GOAL DELETE: {jwt_payload}")
        logger.info(f"Logging goal deletion for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="KRA Goals and Milestones",
                action_performed="DELETE",
                entity_id=goal_id,
                entity_name=entity_name,
                old_values=goal_data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        # Auto-sync overall allocation after deletion
        try:
            sync_employee_allocation(
                employee_id=employee_id,
                years=year_to_sync,
                updated_by=get_jwt_identity()
            )
        except Exception as sync_error:
            logger.warning(f"Failed to auto-sync allocation after goal deletion: {sync_error}")
        
        log_route_success('DELETE', 'Goal', entity_id=goal_id)
        return jsonify({'message': 'Goal deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'Goal', error_message=str(e), error_code='DELETE_ERROR', entity_id=goal_id, exception=e)
        return jsonify({'error': 'Failed to delete goal'}), 500

# =============================================
# MILESTONE ROUTES
# =============================================

@goal_bp.route('/milestones', methods=['GET'])
@jwt_required()
@require_permission('kra-milestones-view')
def get_milestones():
    """Get all milestones for a goal"""
    try:
        log_route_entry('GET', 'Milestone', **{k: v for k, v in request.args.items()})
        goal_id = request.args.get('goal_id')
        if not goal_id:
            log_route_error('GET', 'Milestone', error_message='Goal ID is required', error_code='MISSING_GOAL_ID')
            return jsonify({'error': 'Goal ID is required'}), 400
        
        # Convert goal_id to integer to match database column type
        try:
            goal_id = int(goal_id)
        except ValueError:
            return jsonify({'error': 'Goal ID must be a valid integer'}), 400
        
        # Get milestones with related data
        milestones = db.session.query(Milestone).filter_by(goal_id=goal_id).all()
        
        milestones_data = []
        for milestone in milestones:
            milestone_dict = milestone.to_dict()
            # Add comments
            milestone_dict['comments'] = [comment.to_dict() for comment in milestone.comments]
            milestones_data.append(milestone_dict)
        
        log_route_success('GET', 'Milestone', total_count=len(milestones_data), goal_id=goal_id)
        return jsonify(milestones_data), 200
        
    except Exception as e:
        log_route_error('GET', 'Milestone', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({'error': 'Failed to fetch milestones'}), 500

@goal_bp.route('/milestones', methods=['POST'])
@jwt_required()
@require_permission('kra-milestones-add')
def create_milestone():
    """Create a new milestone"""
    try:
        log_route_entry('CREATE', 'Milestone', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        # Validate required fields
        required_fields = ['goal_id', 'description', 'start_date', 'target_date']
        for field in required_fields:
            if field not in data or not data[field]:
                log_route_error('CREATE', 'Milestone', error_message=f'Missing required field: {field}', error_code='MISSING_FIELD')
                return jsonify({'error': f'Missing required field: {field}'}), 400
        
        # Validate dates
        start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
        target_date = datetime.strptime(data['target_date'], '%Y-%m-%d').date()
        if target_date < start_date:
            log_route_error('CREATE', 'Milestone', error_message='Target date must be after start date', error_code='INVALID_DATE_RANGE')
            return jsonify({'error': 'Target date must be after start date'}), 400
        
        # Validate goal exists
        goal = Goal.query.get(data['goal_id'])
        if not goal:
            log_route_error('CREATE', 'Milestone', error_message='Goal not found', error_code='GOAL_NOT_FOUND')
            return jsonify({'error': 'Goal not found'}), 400
        
        # Create new milestone
        new_milestone = Milestone(
            goal_id=data['goal_id'],
            description=data['description'],
            priority=data.get('priority', 'medium'),
            start_date=start_date,
            target_date=target_date,
            status=data.get('status', 'this_weeks_plan'),
            created_by=get_jwt_identity(),
            updated_by=get_jwt_identity()
        )
        
        db.session.add(new_milestone)
        db.session.commit()
        
        logger.info(f'Milestone {new_milestone.id} created successfully')
        
        # Log milestone creation
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for MILESTONE CREATE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for MILESTONE CREATE: {jwt_payload}")
        logger.info(f"Logging milestone creation for user: {user_name} ({user_email})")
        
        try:
            # Get goal for entity_name
            goal = Goal.query.get(new_milestone.goal_id)
            if goal:
                employee = Employee.query.get(goal.employee_id)
                kra = KRA.query.get(goal.kra_id) if goal.kra_id else None
                entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title if kra else 'Unknown'} -> {new_milestone.description[:50]}" if employee else f"Milestone {new_milestone.id}"
            else:
                entity_name = f"Milestone {new_milestone.id}"
            
            log_audit_action(
                action_page="KRA Goals and Milestones",
                action_performed="CREATE",
                entity_id=new_milestone.id,
                entity_name=entity_name,
                new_values=new_milestone.to_dict(),
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        # Add system comment
        system_comment = GoalComment(
            milestone_id=new_milestone.id,
            comment_text='System Milestone created',
            author='System',
            comment_type='system'
        )
        db.session.add(system_comment)
        db.session.commit()
        
        # Return milestone with comments
        milestone_dict = new_milestone.to_dict()
        milestone_dict['comments'] = [system_comment.to_dict()]
        
        log_route_success('CREATE', 'Milestone', entity_id=new_milestone.id, goal_id=data['goal_id'])
        return jsonify(milestone_dict), 201
        
    except ValueError as e:
        log_route_error('CREATE', 'Milestone', error_message=f'Invalid date format: {str(e)}', error_code='INVALID_DATE_FORMAT', exception=e)
        return jsonify({'error': f'Invalid date format: {str(e)}'}), 400
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'Milestone', error_message=str(e), error_code='CREATE_ERROR', exception=e)
        return jsonify({'error': 'Failed to create milestone'}), 500

@goal_bp.route('/milestones/<milestone_id>', methods=['PUT'])
@jwt_required()
@require_permission('kra-milestones-edit')
def update_milestone(milestone_id):
    """Update an existing milestone"""
    try:
        log_route_entry('UPDATE', 'Milestone', entity_id=milestone_id, **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        # Find the milestone
        milestone = Milestone.query.get(milestone_id)
        if not milestone:
            log_route_error('UPDATE', 'Milestone', error_message='Milestone not found', error_code='MILESTONE_NOT_FOUND', entity_id=milestone_id)
            return jsonify({'error': 'Milestone not found'}), 404
        
        # Store old values for audit logging
        old_values = milestone.to_dict()
        
        # Update fields
        if 'description' in data:
            milestone.description = data['description']
        if 'priority' in data:
            milestone.priority = data['priority']
        if 'start_date' in data:
            milestone.start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
        if 'target_date' in data:
            milestone.target_date = datetime.strptime(data['target_date'], '%Y-%m-%d').date()
        if 'actual_end_date' in data:
            if data['actual_end_date']:
                milestone.actual_end_date = datetime.strptime(data['actual_end_date'], '%Y-%m-%d').date()
            else:
                milestone.actual_end_date = None
        if 'status' in data:
            milestone.status = data['status']
        if 'live_or_archived' in data:
            if data['live_or_archived'] not in ['live', 'archived']:
                log_route_error('UPDATE', 'Milestone', error_message='live_or_archived must be either "live" or "archived"', error_code='INVALID_STATUS', entity_id=milestone_id)
                return jsonify({'error': 'live_or_archived must be either "live" or "archived"'}), 400
            milestone.live_or_archived = data['live_or_archived']
        
        # Update metadata
        milestone.updated_at = datetime.utcnow()
        milestone.updated_by = get_jwt_identity()
        
        db.session.commit()
        logger.info(f'Milestone {milestone_id} updated successfully')
        
        # Log milestone update
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for MILESTONE EDIT: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for MILESTONE EDIT: {jwt_payload}")
        logger.info(f"Logging milestone edit for user: {user_name} ({user_email})")
        
        try:
            # Get goal, employee and KRA for entity_name
            goal = Goal.query.get(milestone.goal_id) if milestone.goal_id else None
            if goal:
                employee = Employee.query.get(goal.employee_id)
                kra = KRA.query.get(goal.kra_id) if goal.kra_id else None
                entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title if kra else 'Unknown'} -> {milestone.description[:50]}" if employee else f"Milestone {milestone_id}"
            else:
                entity_name = f"Milestone {milestone_id}"
            
            log_audit_action(
                action_page="KRA Goals and Milestones",
                action_performed="EDIT",
                entity_id=milestone.id,
                entity_name=entity_name,
                old_values=old_values,
                new_values=data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('UPDATE', 'Milestone', entity_id=milestone_id)
        return jsonify(milestone.to_dict()), 200
        
    except ValueError as e:
        log_route_error('UPDATE', 'Milestone', error_message=f'Invalid date format: {str(e)}', error_code='INVALID_DATE_FORMAT', entity_id=milestone_id, exception=e)
        return jsonify({'error': f'Invalid date format: {str(e)}'}), 400
    except Exception as e:
        db.session.rollback()
        log_route_error('UPDATE', 'Milestone', error_message=str(e), error_code='UPDATE_ERROR', entity_id=milestone_id, exception=e)
        return jsonify({'error': 'Failed to update milestone'}), 500

@goal_bp.route('/milestones/<milestone_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-milestones-delete')
def delete_milestone(milestone_id):
    """Delete a milestone"""
    try:
        log_route_entry('DELETE', 'Milestone', entity_id=milestone_id)
        # Find the milestone
        milestone = Milestone.query.get(milestone_id)
        if not milestone:
            log_route_error('DELETE', 'Milestone', error_message='Milestone not found', error_code='MILESTONE_NOT_FOUND', entity_id=milestone_id)
            return jsonify({'error': 'Milestone not found'}), 404
        
        # Store milestone info for logging
        milestone_data = milestone.to_dict()  # Capture data before deletion
        
        # Get goal, employee and KRA for entity_name
        goal = Goal.query.get(milestone.goal_id) if milestone.goal_id else None
        if goal:
            employee = Employee.query.get(goal.employee_id)
            kra = KRA.query.get(goal.kra_id) if goal.kra_id else None
            entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title if kra else 'Unknown'} -> {milestone.description[:50]}" if employee and kra else f"Milestone {milestone_id}"
        else:
            entity_name = f"Milestone {milestone_id}"
        
        # Delete the milestone (cascade will handle comments)
        db.session.delete(milestone)
        db.session.commit()
        
        logger.info(f'Milestone {milestone_id} deleted successfully')
        
        # Log milestone deletion
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for MILESTONE DELETE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for MILESTONE DELETE: {jwt_payload}")
        logger.info(f"Logging milestone deletion for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="KRA Goals and Milestones",
                action_performed="DELETE",
                entity_id=milestone_id,
                entity_name=entity_name,
                old_values=milestone_data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('DELETE', 'Milestone', entity_id=milestone_id)
        return jsonify({'message': 'Milestone deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'Milestone', error_message=str(e), error_code='DELETE_ERROR', entity_id=milestone_id, exception=e)
        return jsonify({'error': 'Failed to delete milestone'}), 500

# =============================================
# COMMENT ROUTES
# =============================================

@goal_bp.route('/comments', methods=['POST'])
@jwt_required()
@require_permission('kra-comments-add')
def add_comment():
    """Add a comment to a goal or milestone"""
    try:
        log_route_entry('CREATE', 'GoalComment', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        # Validate required fields
        if 'comment_text' not in data or not data['comment_text']:
            log_route_error('CREATE', 'GoalComment', error_message='Comment text is required', error_code='MISSING_COMMENT_TEXT')
            return jsonify({'error': 'Comment text is required'}), 400
        
        goal_id = data.get('goal_id')
        milestone_id = data.get('milestone_id')
        
        if not goal_id and not milestone_id:
            log_route_error('CREATE', 'GoalComment', error_message='Either goal_id or milestone_id is required', error_code='MISSING_TARGET')
            return jsonify({'error': 'Either goal_id or milestone_id is required'}), 400
        
        if goal_id and milestone_id:
            log_route_error('CREATE', 'GoalComment', error_message='Cannot specify both goal_id and milestone_id', error_code='INVALID_TARGET')
            return jsonify({'error': 'Cannot specify both goal_id and milestone_id'}), 400
        
        # Validate goal or milestone exists
        if goal_id:
            goal = Goal.query.get(goal_id)
            if not goal:
                log_route_error('CREATE', 'GoalComment', error_message='Goal not found', error_code='GOAL_NOT_FOUND', entity_id=goal_id)
                return jsonify({'error': 'Goal not found'}), 400
        else:
            milestone = Milestone.query.get(milestone_id)
            if not milestone:
                log_route_error('CREATE', 'GoalComment', error_message='Milestone not found', error_code='MILESTONE_NOT_FOUND', entity_id=milestone_id)
                return jsonify({'error': 'Milestone not found'}), 400
        
        # Get user name from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', get_jwt_identity())
        
        # Create new comment
        new_comment = GoalComment(
            goal_id=goal_id,
            milestone_id=milestone_id,
            comment_text=data['comment_text'],
            author=user_name,
            comment_type='user'
        )
        
        db.session.add(new_comment)
        db.session.commit()
        
        logger.info(f'Comment {new_comment.id} created successfully')
        
        # Log comment creation
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for COMMENT CREATE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for COMMENT CREATE: {jwt_payload}")
        logger.info(f"Logging comment creation for user: {user_name} ({user_email})")
        
        try:
            # Build entity_name based on whether it's a goal or milestone comment
            entity_name = ""
            if goal_id:
                goal = Goal.query.get(goal_id)
                if goal:
                    employee = Employee.query.get(goal.employee_id)
                    kra = KRA.query.get(goal.kra_id) if goal.kra_id else None
                    entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title if kra else 'Unknown'} -> Comment" if employee else f"Goal {goal_id} Comment"
                else:
                    entity_name = f"Goal {goal_id} Comment"
            elif milestone_id:
                milestone = Milestone.query.get(milestone_id)
                if milestone:
                    goal = Goal.query.get(milestone.goal_id) if milestone.goal_id else None
                    if goal:
                        employee = Employee.query.get(goal.employee_id)
                        kra = KRA.query.get(goal.kra_id) if goal.kra_id else None
                        entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title if kra else 'Unknown'} -> Milestone Comment" if employee else f"Milestone {milestone_id} Comment"
                    else:
                        entity_name = f"Milestone {milestone_id} Comment"
                else:
                    entity_name = f"Milestone {milestone_id} Comment"
            
            log_audit_action(
                action_page="KRA Goals and Milestones",
                action_performed="CREATE",
                entity_id=new_comment.id,
                entity_name=entity_name,
                new_values=new_comment.to_dict(),
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('CREATE', 'GoalComment', entity_id=new_comment.id, goal_id=goal_id, milestone_id=milestone_id)
        return jsonify(new_comment.to_dict()), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'GoalComment', error_message=str(e), error_code='CREATE_ERROR', exception=e)
        return jsonify({'error': 'Failed to add comment'}), 500

@goal_bp.route('/comments/<comment_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-comments-delete')
def delete_comment(comment_id):
    """Delete a comment"""
    try:
        log_route_entry('DELETE', 'GoalComment', entity_id=comment_id)
        # Find the comment
        comment = GoalComment.query.get(comment_id)
        if not comment:
            log_route_error('DELETE', 'GoalComment', error_message='Comment not found', error_code='COMMENT_NOT_FOUND', entity_id=comment_id)
            return jsonify({'error': 'Comment not found'}), 404
        
        # Store comment info for logging
        comment_data = comment.to_dict()  # Capture data before deletion
        
        # Build entity_name based on whether it's a goal or milestone comment
        entity_name = ""
        if comment.goal_id:
            goal = Goal.query.get(comment.goal_id)
            if goal:
                employee = Employee.query.get(goal.employee_id)
                kra = KRA.query.get(goal.kra_id) if goal.kra_id else None
                entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title if kra else 'Unknown'} -> Comment" if employee else f"Goal {comment.goal_id} Comment"
            else:
                entity_name = f"Goal {comment.goal_id} Comment"
        elif comment.milestone_id:
            milestone = Milestone.query.get(comment.milestone_id)
            if milestone:
                goal = Goal.query.get(milestone.goal_id) if milestone.goal_id else None
                if goal:
                    employee = Employee.query.get(goal.employee_id)
                    kra = KRA.query.get(goal.kra_id) if goal.kra_id else None
                    entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title if kra else 'Unknown'} -> Milestone Comment" if employee else f"Milestone {comment.milestone_id} Comment"
                else:
                    entity_name = f"Milestone {comment.milestone_id} Comment"
            else:
                entity_name = f"Milestone {comment.milestone_id} Comment"
        
        # Delete the comment
        db.session.delete(comment)
        db.session.commit()
        
        logger.info(f'Comment {comment_id} deleted successfully')
        
        # Log comment deletion
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for COMMENT DELETE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for COMMENT DELETE: {jwt_payload}")
        logger.info(f"Logging comment deletion for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="KRA Goals and Milestones",
                action_performed="DELETE",
                entity_id=comment_id,
                entity_name=entity_name,
                old_values=comment_data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('DELETE', 'GoalComment', entity_id=comment_id)
        return jsonify({'message': 'Comment deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'GoalComment', error_message=str(e), error_code='DELETE_ERROR', entity_id=comment_id, exception=e)
        return jsonify({'error': 'Failed to delete comment'}), 500


@goal_bp.route('/comments/<comment_id>', methods=['PUT'])
@jwt_required()
def update_comment(comment_id):
    """Update a comment (only comment owner)"""
    try:
        # Convert comment_id to integer
        try:
            comment_id = int(comment_id)
        except ValueError:
            return jsonify({'error': 'Invalid comment ID'}), 400
        
        data = request.get_json()
        
        # Find the comment
        comment = GoalComment.query.get(comment_id)
        if not comment:
            return jsonify({'error': 'Comment not found'}), 404
        
        # System comments cannot be edited
        if comment.comment_type == 'system':
            return jsonify({'error': 'System comments cannot be edited'}), 403
        
        # Get user name from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', get_jwt_identity())
        
        # Check if user is the comment owner
        if comment.author != user_name:
            return jsonify({'error': 'Only the comment owner can edit comments'}), 403
        
        # Update comment text
        if 'comment_text' in data:
            if not data['comment_text']:
                return jsonify({'error': 'Comment text cannot be empty'}), 400
            comment.comment_text = data['comment_text']
        
        db.session.commit()
        
        logger.info(f'Comment {comment_id} updated successfully by user {user_name}')
        return jsonify(comment.to_dict()), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error updating comment: {e}")
        return jsonify({'error': 'Failed to update comment'}), 500


# =============================================
# SELF COMMENT ROUTES (Only goal owner can manage)
# =============================================

def check_goal_ownership(goal_id, user_email):
    """Helper function to check if user owns the goal"""
    goal = Goal.query.get(goal_id)
    if not goal:
        return None, jsonify({'error': 'Goal not found'}), 404
    
    employee = Employee.query.filter_by(email=user_email).first()
    if not employee or employee.id != goal.employee_id:
        return None, jsonify({'error': 'Only the goal owner can manage self comments'}), 403
    
    return goal, None, None


@goal_bp.route('/goals/<goal_id>/self-comments', methods=['POST'])
@jwt_required()
def create_self_comment(goal_id):
    """Create a self comment for a goal (only goal owner)"""
    try:
        # Convert goal_id to integer
        try:
            goal_id = int(goal_id)
        except ValueError:
            return jsonify({'error': 'Invalid goal ID'}), 400
        
        data = request.get_json()
        
        # Validate required fields
        if 'comment_text' not in data or not data['comment_text']:
            return jsonify({'error': 'Comment text is required'}), 400
        
        # Check goal ownership
        jwt_payload = get_jwt()
        user_email = jwt_payload.get('email', get_jwt_identity())
        goal, error_response, status_code = check_goal_ownership(goal_id, user_email)
        if error_response:
            return error_response, status_code
        
        # Get employee for author field
        employee = Employee.query.filter_by(email=user_email).first()
        if not employee:
            logger.error(f"Employee not found for email: {user_email}")
            return jsonify({'error': 'Employee not found. Please ensure you are logged in with a valid employee account.'}), 404
        
        author = str(employee.id)
        
        # Create new self comment
        new_comment = SelfGoalComment(
            goal_id=goal_id,
            comment_text=data['comment_text'],
            author=author
        )
        
        db.session.add(new_comment)
        db.session.commit()
        
        logger.info(f'Self comment {new_comment.id} created successfully')
        return jsonify(new_comment.to_dict()), 201
        
    except Exception as e:
        db.session.rollback()
        error_msg = str(e)
        logger.error(f"Error creating self comment: {error_msg}", exc_info=True)
        
        # Check if table doesn't exist
        if 'relation "self_goal_comments" does not exist' in error_msg.lower() or \
           ('table' in error_msg.lower() and 'does not exist' in error_msg.lower()) or \
           'no such table' in error_msg.lower():
            return jsonify({
                'error': 'Database table not found. Please run the migration: add_self_rating_and_self_comment_to_goals.sql'
            }), 500
        
        return jsonify({'error': f'Failed to create self comment: {error_msg}'}), 500


@goal_bp.route('/goals/<goal_id>/self-comments/<comment_id>', methods=['PUT'])
@jwt_required()
def update_self_comment(goal_id, comment_id):
    """Update a self comment (only comment owner)"""
    try:
        # Convert IDs to integers
        try:
            goal_id = int(goal_id)
            comment_id = int(comment_id)
        except ValueError:
            return jsonify({'error': 'Invalid goal ID or comment ID'}), 400
        
        data = request.get_json()
        
        # Get user email
        jwt_payload = get_jwt()
        user_email = jwt_payload.get('email', get_jwt_identity())
        
        # Find the goal
        goal = Goal.query.get(goal_id)
        if not goal:
            return jsonify({'error': 'Goal not found'}), 404
        
        # Find the comment
        comment = SelfGoalComment.query.filter_by(id=comment_id, goal_id=goal_id).first()
        if not comment:
            return jsonify({'error': 'Self comment not found'}), 404
        
        # Get employee for ownership check
        employee = Employee.query.filter_by(email=user_email).first()
        if not employee:
            return jsonify({'error': 'Employee not found'}), 404
        
        # Check if user is the comment owner (author field stores employee ID as string)
        if str(employee.id) != str(comment.author):
            return jsonify({'error': 'Only the comment owner can edit self comments'}), 403
        
        # Update comment text
        if 'comment_text' in data:
            if not data['comment_text']:
                return jsonify({'error': 'Comment text cannot be empty'}), 400
            comment.comment_text = data['comment_text']
            comment.updated_at = datetime.utcnow()
        
        db.session.commit()
        
        logger.info(f'Self comment {comment_id} updated successfully by user {user_email}')
        return jsonify(comment.to_dict()), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error updating self comment: {e}")
        return jsonify({'error': 'Failed to update self comment'}), 500


@goal_bp.route('/goals/<goal_id>/self-comments/<comment_id>', methods=['DELETE'])
@jwt_required()
def delete_self_comment(goal_id, comment_id):
    """Delete a self comment (goal owner or user with kra-comments-delete permission)"""
    try:
        # Convert IDs to integers
        try:
            goal_id = int(goal_id)
            comment_id = int(comment_id)
        except ValueError:
            return jsonify({'error': 'Invalid goal ID or comment ID'}), 400
        
        # Get user email
        jwt_payload = get_jwt()
        user_email = jwt_payload.get('email', get_jwt_identity())
        
        # Find the goal
        goal = Goal.query.get(goal_id)
        if not goal:
            return jsonify({'error': 'Goal not found'}), 404
        
        # Find the comment
        comment = SelfGoalComment.query.filter_by(id=comment_id, goal_id=goal_id).first()
        if not comment:
            return jsonify({'error': 'Self comment not found'}), 404
        
        # Get employee for ownership check
        employee = Employee.query.filter_by(email=user_email).first()
        if not employee:
            return jsonify({'error': 'Employee not found'}), 404
        
        # Check if user is goal owner
        is_goal_owner = employee.id == goal.employee_id
        
        # Check if user has kra-comments-delete permission
        user_permissions = get_user_permissions_from_role(user_email)
        has_delete_permission = 'kra-comments-delete' in user_permissions
        
        # Allow deletion if user is goal owner OR has delete permission
        if not is_goal_owner and not has_delete_permission:
            return jsonify({'error': 'Only the goal owner or users with kra-comments-delete permission can delete self comments'}), 403
        
        # Delete the comment
        db.session.delete(comment)
        db.session.commit()
        
        logger.info(f'Self comment {comment_id} deleted successfully by user {user_email}')
        return jsonify({'message': 'Self comment deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error deleting self comment: {e}")
        return jsonify({'error': 'Failed to delete self comment'}), 500
