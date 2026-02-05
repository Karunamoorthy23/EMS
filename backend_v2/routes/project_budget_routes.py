"""
Project budget breakdown management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
import logging
from backend_v2.database.models import db, ProjectBudgetBreakdown, Project
from backend_v2.utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)
budget_bp = Blueprint('project_budgets', __name__)

@budget_bp.route('', methods=['GET'])
@jwt_required()
def get_project_budget_breakdowns():
    """Get all project budget breakdowns with optional filtering"""
    try:
        log_route_entry('GET', 'ProjectBudget', **{k: v for k, v in request.args.items()})
        # Query parameters for filtering
        project_id = request.args.get('project_id')
        
        query = ProjectBudgetBreakdown.query
        
        if project_id:
            query = query.filter(ProjectBudgetBreakdown.project_id == project_id)
        
        budget_breakdowns = query.order_by(ProjectBudgetBreakdown.project_id, ProjectBudgetBreakdown.department_or_role).all()
        
        # Include related data for each budget breakdown
        budget_breakdowns_with_details = []
        for breakdown in budget_breakdowns:
            breakdown_dict = breakdown.to_dict()
            breakdown_dict.update({
                'project_name': breakdown.project.name if breakdown.project else "Unknown"
            })
            budget_breakdowns_with_details.append(breakdown_dict)
        
        log_route_success('GET', 'ProjectBudget', total_count=len(budget_breakdowns), project_id=project_id)
        return jsonify({
            'budget_breakdowns': budget_breakdowns_with_details,
            'total': len(budget_breakdowns)
        })
    except Exception as e:
        log_route_error('GET', 'ProjectBudget', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching project budget breakdowns',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@budget_bp.route('/<int:breakdown_id>', methods=['GET'])
@jwt_required()
def get_project_budget_breakdown(breakdown_id):
    """Get a specific project budget breakdown"""
    try:
        log_route_entry('GET', 'ProjectBudget', entity_id=breakdown_id)
        breakdown = ProjectBudgetBreakdown.query.get_or_404(breakdown_id)
        breakdown_dict = breakdown.to_dict()
        breakdown_dict.update({
            'project_name': breakdown.project.name if breakdown.project else "Unknown"
        })
        
        log_route_success('GET', 'ProjectBudget', entity_id=breakdown_id)
        return jsonify({'budget_breakdown': breakdown_dict})
    except Exception as e:
        log_route_error('GET', 'ProjectBudget', error_message=str(e), error_code='BUDGET_BREAKDOWN_NOT_FOUND', entity_id=breakdown_id, exception=e)
        return jsonify({
            'error': 'Project budget breakdown not found',
            'code': 'BUDGET_BREAKDOWN_NOT_FOUND',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 404

@budget_bp.route('', methods=['POST'])
@jwt_required()
def create_project_budget_breakdown():
    """Create a new project budget breakdown"""
    try:
        log_route_entry('CREATE', 'ProjectBudget', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        if not data:
            log_route_error('CREATE', 'ProjectBudget', error_message='No data provided', error_code='NO_DATA')
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate required fields
        required_fields = ['project_id', 'department_or_role', 'allocated_budget', 'percentage_of_total']
        for field in required_fields:
            if not data.get(field):
                log_route_error('CREATE', 'ProjectBudget', error_message=f'{field} is required', error_code='MISSING_FIELD')
                return jsonify({
                    'error': f'{field} is required',
                    'code': 'MISSING_FIELD'
                }), 400
        
        # Check if project exists
        project = Project.query.get(data['project_id'])
        if not project:
            log_route_error('CREATE', 'ProjectBudget', error_message='Project not found', error_code='PROJECT_NOT_FOUND', project_id=data['project_id'])
            return jsonify({
                'error': 'Project not found',
                'code': 'PROJECT_NOT_FOUND'
            }), 404
        
        # Validate numeric fields
        try:
            allocated_budget = float(data['allocated_budget'])
            spent_budget = float(data.get('spent_budget', 0))
            percentage_of_total = float(data['percentage_of_total'])
        except (ValueError, TypeError):
            return jsonify({
                'error': 'Invalid numeric values for budget fields',
                'code': 'INVALID_NUMERIC_VALUES'
            }), 400
        
        # Validate constraints
        if allocated_budget < 0:
            return jsonify({
                'error': 'allocated_budget must be non-negative',
                'code': 'INVALID_ALLOCATED_BUDGET'
            }), 400
        
        if spent_budget < 0:
            return jsonify({
                'error': 'spent_budget must be non-negative',
                'code': 'INVALID_SPENT_BUDGET'
            }), 400
        
        if percentage_of_total < 0 or percentage_of_total > 100:
            return jsonify({
                'error': 'percentage_of_total must be between 0 and 100',
                'code': 'INVALID_PERCENTAGE'
            }), 400
        
        if spent_budget > allocated_budget:
            return jsonify({
                'error': 'spent_budget cannot exceed allocated_budget',
                'code': 'SPENT_EXCEEDS_ALLOCATED'
            }), 400
        
        # Create budget breakdown
        breakdown = ProjectBudgetBreakdown(
            project_id=data['project_id'],
            department_or_role=data['department_or_role'],
            allocated_budget=allocated_budget,
            spent_budget=spent_budget,
            percentage_of_total=percentage_of_total
        )
        
        db.session.add(breakdown)
        db.session.commit()
        
        # Include related data for the response
        breakdown_dict = breakdown.to_dict()
        breakdown_dict.update({
            'project_name': breakdown.project.name if breakdown.project else "Unknown"
        })
        
        log_route_success('CREATE', 'ProjectBudget', entity_id=breakdown.breakdown_id, project_id=data['project_id'])
        return jsonify({
            'message': 'Project budget breakdown created successfully',
            'budget_breakdown': breakdown_dict
        }), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'ProjectBudget', error_message=str(e), error_code='CREATE_ERROR', exception=e)
        return jsonify({
            'error': 'Error creating project budget breakdown',
            'code': 'CREATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@budget_bp.route('/<int:breakdown_id>', methods=['PUT'])
@jwt_required()
def update_project_budget_breakdown(breakdown_id):
    """Update a project budget breakdown"""
    try:
        log_route_entry('UPDATE', 'ProjectBudget', entity_id=breakdown_id, **request.get_json() if request.get_json() else {})
        breakdown = ProjectBudgetBreakdown.query.get_or_404(breakdown_id)
        data = request.get_json()
        
        if not data:
            log_route_error('UPDATE', 'ProjectBudget', error_message='No data provided', error_code='NO_DATA', entity_id=breakdown_id)
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate numeric fields if provided
        if 'allocated_budget' in data:
            try:
                allocated_budget = float(data['allocated_budget'])
                if allocated_budget < 0:
                    return jsonify({
                        'error': 'allocated_budget must be non-negative',
                        'code': 'INVALID_ALLOCATED_BUDGET'
                    }), 400
            except (ValueError, TypeError):
                return jsonify({
                    'error': 'Invalid allocated_budget value',
                    'code': 'INVALID_NUMERIC_VALUES'
                }), 400
        
        if 'spent_budget' in data:
            try:
                spent_budget = float(data['spent_budget'])
                if spent_budget < 0:
                    return jsonify({
                        'error': 'spent_budget must be non-negative',
                        'code': 'INVALID_SPENT_BUDGET'
                    }), 400
            except (ValueError, TypeError):
                return jsonify({
                    'error': 'Invalid spent_budget value',
                    'code': 'INVALID_NUMERIC_VALUES'
                }), 400
        
        if 'percentage_of_total' in data:
            try:
                percentage_of_total = float(data['percentage_of_total'])
                if percentage_of_total < 0 or percentage_of_total > 100:
                    return jsonify({
                        'error': 'percentage_of_total must be between 0 and 100',
                        'code': 'INVALID_PERCENTAGE'
                    }), 400
            except (ValueError, TypeError):
                return jsonify({
                    'error': 'Invalid percentage_of_total value',
                    'code': 'INVALID_NUMERIC_VALUES'
                }), 400
        
        # Update breakdown fields
        for field, value in data.items():
            if hasattr(breakdown, field) and field != 'breakdown_id':
                if field in ['allocated_budget', 'spent_budget', 'percentage_of_total']:
                    setattr(breakdown, field, float(value))
                else:
                    setattr(breakdown, field, value)
        
        # Validate final constraints
        if breakdown.spent_budget > breakdown.allocated_budget:
            return jsonify({
                'error': 'spent_budget cannot exceed allocated_budget',
                'code': 'SPENT_EXCEEDS_ALLOCATED'
            }), 400
        
        db.session.commit()
        
        # Include related data for the response
        breakdown_dict = breakdown.to_dict()
        breakdown_dict.update({
            'project_name': breakdown.project.name if breakdown.project else "Unknown"
        })
        
        log_route_success('UPDATE', 'ProjectBudget', entity_id=breakdown_id)
        return jsonify({
            'message': 'Project budget breakdown updated successfully',
            'budget_breakdown': breakdown_dict
        })
        
    except Exception as e:
        db.session.rollback()
        log_route_error('UPDATE', 'ProjectBudget', error_message=str(e), error_code='UPDATE_ERROR', entity_id=breakdown_id, exception=e)
        return jsonify({
            'error': 'Error updating project budget breakdown',
            'code': 'UPDATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@budget_bp.route('/<int:breakdown_id>', methods=['DELETE'])
@jwt_required()
def delete_project_budget_breakdown(breakdown_id):
    """Delete a project budget breakdown"""
    try:
        log_route_entry('DELETE', 'ProjectBudget', entity_id=breakdown_id)
        breakdown = ProjectBudgetBreakdown.query.get_or_404(breakdown_id)
        
        # Store breakdown info for logging
        project_name = breakdown.project.name if breakdown.project else "Unknown"
        department_or_role = breakdown.department_or_role
        
        db.session.delete(breakdown)
        db.session.commit()
        
        log_route_success('DELETE', 'ProjectBudget', entity_id=breakdown_id, project_name=project_name, department_or_role=department_or_role)
        return jsonify({
            'message': 'Project budget breakdown deleted successfully',
            'deleted_breakdown_id': breakdown_id
        })
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'ProjectBudget', error_message=str(e), error_code='DELETE_ERROR', entity_id=breakdown_id, exception=e)
        return jsonify({
            'error': 'Error deleting project budget breakdown',
            'code': 'DELETE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@budget_bp.route('/project/<int:project_id>', methods=['GET'])
@jwt_required()
def get_project_budget_breakdowns_by_project(project_id):
    """Get all budget breakdowns for a specific project"""
    try:
        log_route_entry('GET', 'ProjectBudgetByProject', entity_id=project_id)
        project = Project.query.get_or_404(project_id)
        breakdowns = ProjectBudgetBreakdown.query.filter_by(project_id=project_id).all()
        
        # Include related data
        breakdowns_with_details = []
        for breakdown in breakdowns:
            breakdown_dict = breakdown.to_dict()
            breakdowns_with_details.append(breakdown_dict)
        
        # Calculate totals
        total_allocated = sum(breakdown.allocated_budget for breakdown in breakdowns)
        total_spent = sum(breakdown.spent_budget for breakdown in breakdowns)
        total_percentage = sum(breakdown.percentage_of_total for breakdown in breakdowns)
        
        log_route_success('GET', 'ProjectBudgetByProject', entity_id=project_id, total_breakdowns=len(breakdowns))
        return jsonify({
            'project_id': project_id,
            'project_name': project.name,
            'budget_breakdowns': breakdowns_with_details,
            'total_breakdowns': len(breakdowns),
            'summary': {
                'total_allocated_budget': float(total_allocated),
                'total_spent_budget': float(total_spent),
                'total_percentage': float(total_percentage),
                'remaining_budget': float(total_allocated - total_spent)
            }
        })
    except Exception as e:
        log_route_error('GET', 'ProjectBudgetByProject', error_message=str(e), error_code='FETCH_ERROR', entity_id=project_id, exception=e)
        return jsonify({
            'error': 'Error fetching project budget breakdowns',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500




