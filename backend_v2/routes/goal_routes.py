"""
Goal and Milestone management routes - OPTIMIZED VERSION

PERFORMANCE IMPROVEMENTS:
1. Eager loading with joinedload/selectinload for all relationships
2. Batch department lookup to avoid N+1 queries
3. Guard clauses for cleaner validation flow
4. Optimized serialization with pre-loaded data
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from datetime import datetime
from sqlalchemy.orm import joinedload, selectinload

from backend_v2.models.models import db, Goal, Milestone, GoalComment, SelfGoalComment, Employee, KRA, Department
from backend_v2.routes.overall_kra_allocation_routes import sync_employee_allocation
from backend_v2.services.audit_service import log_audit_action
from backend_v2.middlewares.permission_middleware import require_permission

logger = logging.getLogger(__name__)
goal_bp = Blueprint('goals_v2', __name__)


def _batch_load_departments(kras: list) -> dict:
    """
    Batch load department names for a list of KRAs.
    
    OPTIMIZATION: Single query to fetch all departments instead of
    N queries (one per KRA).
    """
    all_dept_ids = set()
    for kra in kras:
        if kra and kra.department_id:
            all_dept_ids.update(kra.department_id)
    
    if not all_dept_ids:
        return {}
    
    departments = Department.query.filter(
        Department.department_id.in_(all_dept_ids)
    ).all()
    
    return {d.department_id: d.department_name for d in departments}


def _serialize_kra(kra, dept_lookup: dict) -> dict:
    """
    Serialize KRA with pre-loaded department lookup.
    
    OPTIMIZATION: Uses pre-fetched department data instead of
    triggering lazy loads.
    """
    if not kra:
        return None
    
    dept_names = [
        dept_lookup.get(did) 
        for did in (kra.department_id or []) 
        if dept_lookup.get(did)
    ]
    
    return {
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


@goal_bp.route('/goals', methods=['GET'])
@jwt_required()
@require_permission('kra-goals-view')
def get_goals():
    """
    Get all goals for an employee.
    
    OPTIMIZATION: Uses eager loading to fetch all related data in 2-3 queries
    instead of N+1 queries. Department lookup is batched.
    """
    try:
        employee_id = request.args.get('employee_id')
        
        # Guard clause: Missing employee_id
        if not employee_id:
            return jsonify({'error': 'Employee ID is required'}), 400
        
        try:
            employee_id = int(employee_id)
        except ValueError:
            return jsonify({'error': 'Employee ID must be a valid integer'}), 400
        
        # Eager load all relationships in single query
        goals = db.session.query(Goal).options(
            joinedload(Goal.kra),
            selectinload(Goal.milestones),
            selectinload(Goal.comments),
            selectinload(Goal.self_comments)
        ).filter_by(employee_id=employee_id).all()
        
        # Batch load departments for all KRAs
        kras = [g.kra for g in goals if g.kra]
        dept_lookup = _batch_load_departments(kras)
        
        # Build response with pre-loaded data
        goals_data = []
        for goal in goals:
            goal_dict = goal.to_dict()
            goal_dict['kra'] = _serialize_kra(goal.kra, dept_lookup)
            goal_dict['milestones'] = [m.to_dict() for m in goal.milestones]
            goal_dict['comments'] = [c.to_dict() for c in goal.comments]
            goal_dict['self_comments'] = [c.to_dict() for c in goal.self_comments]
            goals_data.append(goal_dict)
        
        return jsonify(goals_data), 200
        
    except Exception as e:
        logger.error(f"Error fetching goals: {e}", exc_info=True)
        return jsonify({'error': 'Failed to fetch goals'}), 500


@goal_bp.route('/goals', methods=['POST'])
@jwt_required()
@require_permission('kra-goals-add')
def create_goal():
    """
    Create a new goal.
    
    OPTIMIZATION: Uses guard clauses for validation, reducing nesting.
    """
    try:
        data = request.get_json()
        
        # Guard clauses for required fields
        required_fields = ['employee_id', 'kra_id', 'description', 'start_date', 'target_date']
        for field in required_fields:
            if not data.get(field):
                return jsonify({'error': f'Missing required field: {field}'}), 400
        
        # Validate weightage
        weightage = data.get('weightage', 0)
        if not isinstance(weightage, int) or not 0 <= weightage <= 100:
            return jsonify({'error': 'Weightage must be between 0 and 100'}), 400
        
        # Parse and validate dates
        try:
            start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
            target_date = datetime.strptime(data['target_date'], '%Y-%m-%d').date()
        except ValueError as e:
            return jsonify({'error': f'Invalid date format: {e}'}), 400
        
        if target_date < start_date:
            return jsonify({'error': 'Target date must be after start date'}), 400
        
        # Validate employee exists
        employee = Employee.query.get(data['employee_id'])
        if not employee:
            return jsonify({'error': 'Employee not found'}), 400
        
        # Validate KRA exists
        kra = KRA.query.get(data['kra_id'])
        if not kra:
            return jsonify({'error': 'KRA not found'}), 400
        
        # Create goal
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
        
        # Add system comment
        system_comment = GoalComment(
            goal_id=new_goal.id,
            comment_text='System Goal created',
            author='System',
            comment_type='system'
        )
        db.session.add(system_comment)
        db.session.commit()
        
        # Audit logging
        jwt_payload = get_jwt()
        try:
            entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title} -> {new_goal.description[:50]}"
            log_audit_action(
                action_page="KRA Goals and Milestones",
                action_performed="CREATE",
                entity_id=new_goal.id,
                entity_name=entity_name,
                new_values=new_goal.to_dict(),
                user_name=jwt_payload.get('name', get_jwt_identity()),
                user_email=jwt_payload.get('email', get_jwt_identity())
            )
        except Exception as audit_error:
            logger.error(f"Audit logging failed: {audit_error}")
        
        # Auto-sync allocation
        try:
            year_to_sync = [start_date.year] if start_date else None
            sync_employee_allocation(
                employee_id=data['employee_id'],
                years=year_to_sync,
                updated_by=get_jwt_identity()
            )
        except Exception as sync_error:
            logger.warning(f"Allocation sync failed: {sync_error}")
        
        # Return with related data
        goal_dict = new_goal.to_dict()
        goal_dict['kra'] = kra.to_dict()
        goal_dict['milestones'] = []
        goal_dict['comments'] = [system_comment.to_dict()]
        
        return jsonify(goal_dict), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error creating goal: {e}", exc_info=True)
        return jsonify({'error': 'Failed to create goal'}), 500


@goal_bp.route('/goals/<goal_id>', methods=['PUT'])
@jwt_required()
@require_permission('kra-goals-edit')
def update_goal(goal_id):
    """
    Update an existing goal.
    
    OPTIMIZATION: Uses guard clauses and minimal field updates.
    """
    try:
        data = request.get_json()
        
        goal = Goal.query.get(goal_id)
        if not goal:
            return jsonify({'error': 'Goal not found'}), 404
        
        old_values = goal.to_dict()
        
        # Update fields with guard clauses
        if 'description' in data:
            goal.description = data['description']
        
        if 'priority' in data:
            goal.priority = data['priority']
        
        if 'weightage' in data:
            weightage = data['weightage']
            if not isinstance(weightage, int) or not 0 <= weightage <= 100:
                return jsonify({'error': 'Weightage must be between 0 and 100'}), 400
            goal.weightage = weightage
        
        if 'start_date' in data:
            goal.start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
        
        if 'target_date' in data:
            goal.target_date = datetime.strptime(data['target_date'], '%Y-%m-%d').date()
        
        if 'actual_end_date' in data:
            goal.actual_end_date = datetime.strptime(data['actual_end_date'], '%Y-%m-%d').date() if data['actual_end_date'] else None
        
        if 'status' in data:
            goal.status = data['status']
        
        if 'rating' in data:
            rating = data['rating']
            if rating is not None and (not isinstance(rating, int) or not 1 <= rating <= 5):
                return jsonify({'error': 'Rating must be between 1 and 5'}), 400
            goal.rating = rating
            if rating is not None:
                jwt_payload = get_jwt()
                goal.rating_given_by = jwt_payload.get('name', get_jwt_identity())
            else:
                goal.rating_given_by = None
        
        if 'self_rating' in data:
            jwt_payload = get_jwt()
            user_email = jwt_payload.get('email', get_jwt_identity())
            employee = Employee.query.filter_by(email=user_email).first()
            
            if not employee or employee.id != goal.employee_id:
                return jsonify({'error': 'Only the goal owner can update self rating'}), 403
            
            self_rating = data['self_rating']
            if self_rating is not None and (not isinstance(self_rating, int) or not 1 <= self_rating <= 5):
                return jsonify({'error': 'Self rating must be between 1 and 5'}), 400
            goal.self_rating = self_rating
        
        if 'live_or_archived' in data:
            if data['live_or_archived'] not in ['live', 'archived']:
                return jsonify({'error': 'live_or_archived must be "live" or "archived"'}), 400
            goal.live_or_archived = data['live_or_archived']
        
        goal.updated_at = datetime.utcnow()
        goal.updated_by = get_jwt_identity()
        
        db.session.commit()
        
        # Audit logging
        jwt_payload = get_jwt()
        try:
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
                user_name=jwt_payload.get('name', get_jwt_identity()),
                user_email=jwt_payload.get('email', get_jwt_identity())
            )
        except Exception as audit_error:
            logger.error(f"Audit logging failed: {audit_error}")
        
        # Auto-sync allocation
        try:
            year_to_sync = [goal.start_date.year] if goal.start_date else None
            sync_employee_allocation(
                employee_id=goal.employee_id,
                years=year_to_sync,
                updated_by=get_jwt_identity()
            )
        except Exception as sync_error:
            logger.warning(f"Allocation sync failed: {sync_error}")
        
        return jsonify(goal.to_dict()), 200
        
    except ValueError as e:
        return jsonify({'error': f'Invalid date format: {e}'}), 400
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error updating goal: {e}", exc_info=True)
        return jsonify({'error': 'Failed to update goal'}), 500


@goal_bp.route('/goals/<goal_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-goals-delete')
def delete_goal(goal_id):
    """Delete a goal."""
    try:
        goal = Goal.query.get(goal_id)
        if not goal:
            return jsonify({'error': 'Goal not found'}), 404
        
        employee_id = goal.employee_id
        goal_data = goal.to_dict()
        year_to_sync = [goal.start_date.year] if goal.start_date else None
        
        # Get info for audit
        employee = Employee.query.get(employee_id)
        kra = KRA.query.get(goal.kra_id) if goal.kra_id else None
        entity_name = f"{employee.first_name} {employee.last_name} -> {kra.kra_title if kra else 'Unknown'} -> {goal.description[:50]}" if employee and kra else f"Goal {goal_id}"
        
        db.session.delete(goal)
        db.session.commit()
        
        # Audit logging
        jwt_payload = get_jwt()
        try:
            log_audit_action(
                action_page="KRA Goals and Milestones",
                action_performed="DELETE",
                entity_id=goal_id,
                entity_name=entity_name,
                old_values=goal_data,
                user_name=jwt_payload.get('name', get_jwt_identity()),
                user_email=jwt_payload.get('email', get_jwt_identity())
            )
        except Exception as audit_error:
            logger.error(f"Audit logging failed: {audit_error}")
        
        # Auto-sync allocation
        try:
            sync_employee_allocation(
                employee_id=employee_id,
                years=year_to_sync,
                updated_by=get_jwt_identity()
            )
        except Exception as sync_error:
            logger.warning(f"Allocation sync failed: {sync_error}")
        
        return jsonify({'message': 'Goal deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error deleting goal: {e}", exc_info=True)
        return jsonify({'error': 'Failed to delete goal'}), 500


@goal_bp.route('/milestones', methods=['GET'])
@jwt_required()
@require_permission('kra-milestones-view')
def get_milestones():
    """Get all milestones for a goal."""
    try:
        goal_id = request.args.get('goal_id')
        
        if not goal_id:
            return jsonify({'error': 'Goal ID is required'}), 400
        
        try:
            goal_id = int(goal_id)
        except ValueError:
            return jsonify({'error': 'Goal ID must be a valid integer'}), 400
        
        # Eager load comments
        milestones = Milestone.query.options(
            selectinload(Milestone.comments)
        ).filter_by(goal_id=goal_id).all()
        
        milestones_data = [
            {**m.to_dict(), 'comments': [c.to_dict() for c in m.comments]}
            for m in milestones
        ]
        
        return jsonify(milestones_data), 200
        
    except Exception as e:
        logger.error(f"Error fetching milestones: {e}", exc_info=True)
        return jsonify({'error': 'Failed to fetch milestones'}), 500


@goal_bp.route('/milestones', methods=['POST'])
@jwt_required()
@require_permission('kra-milestones-add')
def create_milestone():
    """Create a new milestone."""
    try:
        data = request.get_json()
        
        # Guard clauses
        required_fields = ['goal_id', 'description', 'start_date', 'target_date']
        for field in required_fields:
            if not data.get(field):
                return jsonify({'error': f'Missing required field: {field}'}), 400
        
        try:
            start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
            target_date = datetime.strptime(data['target_date'], '%Y-%m-%d').date()
        except ValueError as e:
            return jsonify({'error': f'Invalid date format: {e}'}), 400
        
        if target_date < start_date:
            return jsonify({'error': 'Target date must be after start date'}), 400
        
        goal = Goal.query.get(data['goal_id'])
        if not goal:
            return jsonify({'error': 'Goal not found'}), 400
        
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
        
        # Add system comment
        system_comment = GoalComment(
            milestone_id=new_milestone.id,
            comment_text='System Milestone created',
            author='System',
            comment_type='system'
        )
        db.session.add(system_comment)
        db.session.commit()
        
        milestone_dict = new_milestone.to_dict()
        milestone_dict['comments'] = [system_comment.to_dict()]
        
        return jsonify(milestone_dict), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error creating milestone: {e}", exc_info=True)
        return jsonify({'error': 'Failed to create milestone'}), 500


@goal_bp.route('/milestones/<milestone_id>', methods=['PUT'])
@jwt_required()
@require_permission('kra-milestones-edit')
def update_milestone(milestone_id):
    """Update an existing milestone."""
    try:
        data = request.get_json()
        
        milestone = Milestone.query.get(milestone_id)
        if not milestone:
            return jsonify({'error': 'Milestone not found'}), 404
        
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
            milestone.actual_end_date = datetime.strptime(data['actual_end_date'], '%Y-%m-%d').date() if data['actual_end_date'] else None
        if 'status' in data:
            milestone.status = data['status']
        if 'live_or_archived' in data:
            if data['live_or_archived'] not in ['live', 'archived']:
                return jsonify({'error': 'live_or_archived must be "live" or "archived"'}), 400
            milestone.live_or_archived = data['live_or_archived']
        
        milestone.updated_at = datetime.utcnow()
        milestone.updated_by = get_jwt_identity()
        
        db.session.commit()
        
        return jsonify(milestone.to_dict()), 200
        
    except ValueError as e:
        return jsonify({'error': f'Invalid date format: {e}'}), 400
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error updating milestone: {e}", exc_info=True)
        return jsonify({'error': 'Failed to update milestone'}), 500


@goal_bp.route('/milestones/<milestone_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-milestones-delete')
def delete_milestone(milestone_id):
    """Delete a milestone."""
    try:
        milestone = Milestone.query.get(milestone_id)
        if not milestone:
            return jsonify({'error': 'Milestone not found'}), 404
        
        db.session.delete(milestone)
        db.session.commit()
        
        return jsonify({'message': 'Milestone deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error deleting milestone: {e}", exc_info=True)
        return jsonify({'error': 'Failed to delete milestone'}), 500


# =============================================
# COMMENT ROUTES
# =============================================

@goal_bp.route('/comments', methods=['POST'])
@jwt_required()
@require_permission('kra-comments-add')
def add_comment():
    """Add a comment to a goal or milestone."""
    try:
        data = request.get_json()
        
        if 'comment_text' not in data or not data['comment_text']:
            return jsonify({'error': 'Comment text is required'}), 400
        
        goal_id = data.get('goal_id')
        milestone_id = data.get('milestone_id')
        
        if not goal_id and not milestone_id:
            return jsonify({'error': 'Either goal_id or milestone_id is required'}), 400
        
        if goal_id and milestone_id:
            return jsonify({'error': 'Cannot specify both goal_id and milestone_id'}), 400
        
        # Validate target exists
        if goal_id:
            goal = Goal.query.get(goal_id)
            if not goal:
                return jsonify({'error': 'Goal not found'}), 400
        else:
            milestone = Milestone.query.get(milestone_id)
            if not milestone:
                return jsonify({'error': 'Milestone not found'}), 400
        
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', get_jwt_identity())
        
        new_comment = GoalComment(
            goal_id=goal_id,
            milestone_id=milestone_id,
            comment_text=data['comment_text'],
            author=user_name,
            comment_type='user'
        )
        
        db.session.add(new_comment)
        db.session.commit()
        
        # Audit logging
        try:
            user_email = jwt_payload.get('email', get_jwt_identity())
            entity_name = f"Goal {goal_id} Comment" if goal_id else f"Milestone {milestone_id} Comment"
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
            logger.error(f"Audit logging failed: {audit_error}")
        
        return jsonify(new_comment.to_dict()), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error adding comment: {e}", exc_info=True)
        return jsonify({'error': 'Failed to add comment'}), 500


@goal_bp.route('/comments/<comment_id>', methods=['PUT'])
@jwt_required()
def update_comment(comment_id):
    """Update a comment (only comment owner)."""
    try:
        try:
            comment_id = int(comment_id)
        except ValueError:
            return jsonify({'error': 'Invalid comment ID'}), 400
        
        data = request.get_json()
        
        comment = GoalComment.query.get(comment_id)
        if not comment:
            return jsonify({'error': 'Comment not found'}), 404
        
        if comment.comment_type == 'system':
            return jsonify({'error': 'System comments cannot be edited'}), 403
        
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', get_jwt_identity())
        
        if comment.author != user_name:
            return jsonify({'error': 'Only the comment owner can edit comments'}), 403
        
        if 'comment_text' in data:
            if not data['comment_text']:
                return jsonify({'error': 'Comment text cannot be empty'}), 400
            comment.comment_text = data['comment_text']
        
        db.session.commit()
        
        return jsonify(comment.to_dict()), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error updating comment: {e}", exc_info=True)
        return jsonify({'error': 'Failed to update comment'}), 500


@goal_bp.route('/comments/<comment_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-comments-delete')
def delete_comment(comment_id):
    """Delete a comment."""
    try:
        comment = GoalComment.query.get(comment_id)
        if not comment:
            return jsonify({'error': 'Comment not found'}), 404
        
        comment_data = comment.to_dict()
        
        db.session.delete(comment)
        db.session.commit()
        
        # Audit logging
        jwt_payload = get_jwt()
        try:
            user_name = jwt_payload.get('name', get_jwt_identity())
            user_email = jwt_payload.get('email', get_jwt_identity())
            log_audit_action(
                action_page="KRA Goals and Milestones",
                action_performed="DELETE",
                entity_id=comment_id,
                entity_name=f"Comment {comment_id}",
                old_values=comment_data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Audit logging failed: {audit_error}")
        
        return jsonify({'message': 'Comment deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error deleting comment: {e}", exc_info=True)
        return jsonify({'error': 'Failed to delete comment'}), 500


# =============================================
# SELF COMMENT ROUTES
# =============================================

def _check_goal_ownership(goal_id, user_email):
    """Helper to check if user owns the goal."""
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
    """Create a self comment for a goal (only goal owner)."""
    try:
        try:
            goal_id = int(goal_id)
        except ValueError:
            return jsonify({'error': 'Invalid goal ID'}), 400
        
        data = request.get_json()
        
        if 'comment_text' not in data or not data['comment_text']:
            return jsonify({'error': 'Comment text is required'}), 400
        
        jwt_payload = get_jwt()
        user_email = jwt_payload.get('email', get_jwt_identity())
        goal, error_response, status_code = _check_goal_ownership(goal_id, user_email)
        if error_response:
            return error_response, status_code
        
        employee = Employee.query.filter_by(email=user_email).first()
        if not employee:
            return jsonify({'error': 'Employee not found'}), 404
        
        new_comment = SelfGoalComment(
            goal_id=goal_id,
            comment_text=data['comment_text'],
            author=str(employee.id)
        )
        
        db.session.add(new_comment)
        db.session.commit()
        
        return jsonify(new_comment.to_dict()), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error creating self comment: {e}", exc_info=True)
        return jsonify({'error': 'Failed to create self comment'}), 500


@goal_bp.route('/goals/<goal_id>/self-comments/<comment_id>', methods=['PUT'])
@jwt_required()
def update_self_comment(goal_id, comment_id):
    """Update a self comment (only comment owner)."""
    try:
        try:
            goal_id = int(goal_id)
            comment_id = int(comment_id)
        except ValueError:
            return jsonify({'error': 'Invalid goal ID or comment ID'}), 400
        
        data = request.get_json()
        
        jwt_payload = get_jwt()
        user_email = jwt_payload.get('email', get_jwt_identity())
        
        goal = Goal.query.get(goal_id)
        if not goal:
            return jsonify({'error': 'Goal not found'}), 404
        
        comment = SelfGoalComment.query.filter_by(id=comment_id, goal_id=goal_id).first()
        if not comment:
            return jsonify({'error': 'Self comment not found'}), 404
        
        employee = Employee.query.filter_by(email=user_email).first()
        if not employee:
            return jsonify({'error': 'Employee not found'}), 404
        
        if str(employee.id) != str(comment.author):
            return jsonify({'error': 'Only the comment owner can edit self comments'}), 403
        
        if 'comment_text' in data:
            if not data['comment_text']:
                return jsonify({'error': 'Comment text cannot be empty'}), 400
            comment.comment_text = data['comment_text']
            comment.updated_at = datetime.utcnow()
        
        db.session.commit()
        
        return jsonify(comment.to_dict()), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error updating self comment: {e}", exc_info=True)
        return jsonify({'error': 'Failed to update self comment'}), 500


@goal_bp.route('/goals/<goal_id>/self-comments/<comment_id>', methods=['DELETE'])
@jwt_required()
def delete_self_comment(goal_id, comment_id):
    """Delete a self comment (goal owner or user with permission)."""
    try:
        try:
            goal_id = int(goal_id)
            comment_id = int(comment_id)
        except ValueError:
            return jsonify({'error': 'Invalid goal ID or comment ID'}), 400
        
        jwt_payload = get_jwt()
        user_email = jwt_payload.get('email', get_jwt_identity())
        
        goal = Goal.query.get(goal_id)
        if not goal:
            return jsonify({'error': 'Goal not found'}), 404
        
        comment = SelfGoalComment.query.filter_by(id=comment_id, goal_id=goal_id).first()
        if not comment:
            return jsonify({'error': 'Self comment not found'}), 404
        
        employee = Employee.query.filter_by(email=user_email).first()
        if not employee:
            return jsonify({'error': 'Employee not found'}), 404
        
        is_goal_owner = employee.id == goal.employee_id
        
        # Import permission check
        from backend_v2.services.auth_service import get_user_permissions_from_role
        user_permissions = get_user_permissions_from_role(user_email)
        has_delete_permission = 'kra-comments-delete' in user_permissions
        
        if not is_goal_owner and not has_delete_permission:
            return jsonify({'error': 'Only the goal owner or users with permission can delete self comments'}), 403
        
        db.session.delete(comment)
        db.session.commit()
        
        return jsonify({'message': 'Self comment deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error deleting self comment: {e}", exc_info=True)
        return jsonify({'error': 'Failed to delete self comment'}), 500
