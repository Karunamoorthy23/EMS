"""
Goal and Milestone management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
from datetime import datetime
from middlewares.permission_middleware import require_permission
from database.models import db, Goal, Milestone, GoalComment, Employee, KRA
from routes.overall_kra_allocation_routes import sync_employee_allocation

logger = logging.getLogger(__name__)
goal_bp = Blueprint('goals', __name__)

# =============================================
# GOAL ROUTES
# =============================================

@goal_bp.route('/goals', methods=['GET'])
@jwt_required()
@require_permission('kra-goals-view')
def get_goals():
    """Get all goals for an employee"""
    try:
        employee_id = request.args.get('employee_id')
        if not employee_id:
            return jsonify({'error': 'Employee ID is required'}), 400
        
        # Convert employee_id to integer to match database column type
        try:
            employee_id = int(employee_id)
        except ValueError:
            return jsonify({'error': 'Employee ID must be a valid integer'}), 400
        
        # Get goals with related data
        goals = db.session.query(Goal).filter_by(employee_id=employee_id).all()
        
        goals_data = []
        for goal in goals:
            goal_dict = goal.to_dict()
            # Add KRA information
            if goal.kra:
                goal_dict['kra'] = goal.kra.to_dict()
            # Add milestones
            goal_dict['milestones'] = [milestone.to_dict() for milestone in goal.milestones]
            # Add comments
            goal_dict['comments'] = [comment.to_dict() for comment in goal.comments]
            goals_data.append(goal_dict)
        return jsonify(goals_data), 200
        
    except Exception as e:
        logger.error(f"Error fetching goals: {e}")
        return jsonify({'error': 'Failed to fetch goals'}), 500

@goal_bp.route('/goals', methods=['POST'])
@jwt_required()
@require_permission('kra-goals-add')
def create_goal():
    """Create a new goal"""
    try:
        data = request.get_json()
        
        # Validate required fields
        required_fields = ['employee_id', 'kra_id', 'description', 'start_date', 'target_date']
        for field in required_fields:
            if field not in data or not data[field]:
                return jsonify({'error': f'Missing required field: {field}'}), 400
        
        # Validate weightage
        weightage = data.get('weightage', 0)
        if not isinstance(weightage, int) or weightage < 0 or weightage > 100:
            return jsonify({'error': 'Weightage must be between 0 and 100'}), 400
        
        # Validate dates
        start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
        target_date = datetime.strptime(data['target_date'], '%Y-%m-%d').date()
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
        
        return jsonify(goal_dict), 201
        
    except ValueError as e:
        return jsonify({'error': f'Invalid date format: {str(e)}'}), 400
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error creating goal: {e}")
        return jsonify({'error': 'Failed to create goal'}), 500

@goal_bp.route('/goals/<goal_id>', methods=['PUT'])
@jwt_required()
@require_permission('kra-goals-edit')
def update_goal(goal_id):
    """Update an existing goal"""
    try:
        data = request.get_json()
        
        # Find the goal
        goal = Goal.query.get(goal_id)
        if not goal:
            return jsonify({'error': 'Goal not found'}), 404
        
        # Update fields
        if 'description' in data:
            goal.description = data['description']
        if 'priority' in data:
            goal.priority = data['priority']
        if 'weightage' in data:
            weightage = data['weightage']
            if not isinstance(weightage, int) or weightage < 0 or weightage > 100:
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
        if 'live_or_archived' in data:
            if data['live_or_archived'] not in ['live', 'archived']:
                return jsonify({'error': 'live_or_archived must be either "live" or "archived"'}), 400
            goal.live_or_archived = data['live_or_archived']
        
        # Update metadata
        goal.updated_at = datetime.utcnow()
        goal.updated_by = get_jwt_identity()
        
        db.session.commit()
        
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
        
        return jsonify(goal.to_dict()), 200
        
    except ValueError as e:
        return jsonify({'error': f'Invalid date format: {str(e)}'}), 400
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error updating goal: {e}")
        return jsonify({'error': 'Failed to update goal'}), 500

@goal_bp.route('/goals/<goal_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-goals-delete')
def delete_goal(goal_id):
    """Delete a goal"""
    try:
        # Find the goal
        goal = Goal.query.get(goal_id)
        if not goal:
            return jsonify({'error': 'Goal not found'}), 404
        
        # Store employee_id and year before deletion for sync
        employee_id = goal.employee_id
        year_to_sync = None
        if goal.start_date:
            year_to_sync = [goal.start_date.year]
        
        # Delete the goal (cascade will handle milestones and comments)
        db.session.delete(goal)
        db.session.commit()
        
        # Auto-sync overall allocation after deletion
        try:
            sync_employee_allocation(
                employee_id=employee_id,
                years=year_to_sync,
                updated_by=get_jwt_identity()
            )
        except Exception as sync_error:
            logger.warning(f"Failed to auto-sync allocation after goal deletion: {sync_error}")
        
        return jsonify({'message': 'Goal deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error deleting goal: {e}")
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
        goal_id = request.args.get('goal_id')
        if not goal_id:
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
        
        return jsonify(milestones_data), 200
        
    except Exception as e:
        logger.error(f"Error fetching milestones: {e}")
        return jsonify({'error': 'Failed to fetch milestones'}), 500

@goal_bp.route('/milestones', methods=['POST'])
@jwt_required()
@require_permission('kra-milestones-add')
def create_milestone():
    """Create a new milestone"""
    try:
        data = request.get_json()
        
        # Validate required fields
        required_fields = ['goal_id', 'description', 'start_date', 'target_date']
        for field in required_fields:
            if field not in data or not data[field]:
                return jsonify({'error': f'Missing required field: {field}'}), 400
        
        # Validate dates
        start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
        target_date = datetime.strptime(data['target_date'], '%Y-%m-%d').date()
        if target_date < start_date:
            return jsonify({'error': 'Target date must be after start date'}), 400
        
        # Validate goal exists
        goal = Goal.query.get(data['goal_id'])
        if not goal:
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
        
        return jsonify(milestone_dict), 201
        
    except ValueError as e:
        return jsonify({'error': f'Invalid date format: {str(e)}'}), 400
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error creating milestone: {e}")
        return jsonify({'error': 'Failed to create milestone'}), 500

@goal_bp.route('/milestones/<milestone_id>', methods=['PUT'])
@jwt_required()
@require_permission('kra-milestones-edit')
def update_milestone(milestone_id):
    """Update an existing milestone"""
    try:
        data = request.get_json()
        
        # Find the milestone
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
            if data['actual_end_date']:
                milestone.actual_end_date = datetime.strptime(data['actual_end_date'], '%Y-%m-%d').date()
            else:
                milestone.actual_end_date = None
        if 'status' in data:
            milestone.status = data['status']
        if 'live_or_archived' in data:
            if data['live_or_archived'] not in ['live', 'archived']:
                return jsonify({'error': 'live_or_archived must be either "live" or "archived"'}), 400
            milestone.live_or_archived = data['live_or_archived']
        
        # Update metadata
        milestone.updated_at = datetime.utcnow()
        milestone.updated_by = get_jwt_identity()
        
        db.session.commit()
        
        return jsonify(milestone.to_dict()), 200
        
    except ValueError as e:
        return jsonify({'error': f'Invalid date format: {str(e)}'}), 400
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error updating milestone: {e}")
        return jsonify({'error': 'Failed to update milestone'}), 500

@goal_bp.route('/milestones/<milestone_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-milestones-delete')
def delete_milestone(milestone_id):
    """Delete a milestone"""
    try:
        # Find the milestone
        milestone = Milestone.query.get(milestone_id)
        if not milestone:
            return jsonify({'error': 'Milestone not found'}), 404
        
        # Delete the milestone (cascade will handle comments)
        db.session.delete(milestone)
        db.session.commit()
        
        return jsonify({'message': 'Milestone deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error deleting milestone: {e}")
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
        data = request.get_json()
        
        # Validate required fields
        if 'comment_text' not in data or not data['comment_text']:
            return jsonify({'error': 'Comment text is required'}), 400
        
        goal_id = data.get('goal_id')
        milestone_id = data.get('milestone_id')
        
        if not goal_id and not milestone_id:
            return jsonify({'error': 'Either goal_id or milestone_id is required'}), 400
        
        if goal_id and milestone_id:
            return jsonify({'error': 'Cannot specify both goal_id and milestone_id'}), 400
        
        # Validate goal or milestone exists
        if goal_id:
            goal = Goal.query.get(goal_id)
            if not goal:
                return jsonify({'error': 'Goal not found'}), 400
        else:
            milestone = Milestone.query.get(milestone_id)
            if not milestone:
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
        
        return jsonify(new_comment.to_dict()), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error adding comment: {e}")
        return jsonify({'error': 'Failed to add comment'}), 500

@goal_bp.route('/comments/<comment_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-comments-delete')
def delete_comment(comment_id):
    """Delete a comment"""
    try:
        # Find the comment
        comment = GoalComment.query.get(comment_id)
        if not comment:
            return jsonify({'error': 'Comment not found'}), 404
        
        # Delete the comment
        db.session.delete(comment)
        db.session.commit()
        
        return jsonify({'message': 'Comment deleted successfully'}), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f"Error deleting comment: {e}")
        return jsonify({'error': 'Failed to delete comment'}), 500
