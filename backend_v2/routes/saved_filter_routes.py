"""
Saved Filters Routes
Handles CRUD operations for user-defined custom filter presets
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from backend_v2.database.models import db, SavedFilter, SavedFilterValue
from backend_v2.middlewares.permission_middleware import require_permission
import json
import logging
from backend_v2.utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning

# Create blueprint
saved_filter_bp = Blueprint('saved_filters', __name__)

# Configure logging
logger = logging.getLogger(__name__)


@saved_filter_bp.route('', methods=['GET'])
@jwt_required()
def get_saved_filters():
    """
    Get all saved filters for the current user
    Query params:
      - page_context: Filter by specific page (default: 'overall_utilization')
    """
    try:
        log_route_entry('GET', 'SavedFilter', **{k: v for k, v in request.args.items()})
        # Get current user from JWT token
        current_user_email = get_jwt_identity()
        
        if not current_user_email:
            log_route_error('GET', 'SavedFilter', error_message='No JWT token provided', error_code='NOT_AUTHENTICATED')
            return jsonify({'error': 'No JWT token provided'}), 401
        
        # Get page context from query params
        page_context = request.args.get('page_context', 'overall_utilization')
        
        # Fetch filters for this user and page
        filters = SavedFilter.query.filter_by(
            user_email=current_user_email,
            page_context=page_context
        ).order_by(SavedFilter.created_at.desc()).all()
        
        log_route_success('GET', 'SavedFilter', total_count=len(filters), page_context=page_context)
        return jsonify({
            'filters': [f.to_dict() for f in filters],
            'count': len(filters)
        }), 200
        
    except Exception as e:
        log_route_error('GET', 'SavedFilter', error_message=str(e), exception=e)
        return jsonify({'error': 'Failed to fetch saved filters', 'details': str(e)}), 500


@saved_filter_bp.route('/<int:filter_id>', methods=['GET'])
@jwt_required()
def get_saved_filter(filter_id):
    """
    Get a specific saved filter by ID
    """
    try:
        log_route_entry('GET', 'SavedFilter', entity_id=filter_id)
        # Get current user from JWT token
        current_user_email = get_jwt_identity()
        
        if not current_user_email:
            log_route_error('GET', 'SavedFilter', error_message='No JWT token provided', error_code='NOT_AUTHENTICATED', entity_id=filter_id)
            return jsonify({'error': 'No JWT token provided'}), 401
        
        # Fetch the filter (ensure it belongs to current user)
        saved_filter = SavedFilter.query.filter_by(
            id=filter_id,
            user_email=current_user_email
        ).first()
        
        if not saved_filter:
            log_route_warning('GET', 'SavedFilter', warning_message='Saved filter not found or access denied', error_code='NOT_FOUND', entity_id=filter_id)
            return jsonify({'error': 'Saved filter not found or access denied'}), 404
        
        log_route_success('GET', 'SavedFilter', entity_id=filter_id)
        return jsonify(saved_filter.to_dict()), 200
        
    except Exception as e:
        log_route_error('GET', 'SavedFilter', error_message=str(e), entity_id=filter_id, exception=e)
        return jsonify({'error': 'Failed to fetch saved filter', 'details': str(e)}), 500


@saved_filter_bp.route('', methods=['POST'])
@jwt_required()
@require_permission('utilization-filters-create')
def create_saved_filter():
    """
    Create a new saved filter
    Request body:
    {
        "filter_name": "DevOps Filter",
        "page_context": "overall_utilization",
        "is_default": false,
        "filters": {
            "selected_departments": ["IT"],
            "selected_roles": ["DevOps"],
            "selected_projects": [3]
        }
    }
    """
    try:
        logger.info('Create saved filter request received')
        
        # Get current user from JWT token
        current_user_email = get_jwt_identity()
        logger.info(f'JWT Identity: {current_user_email}')
        
        if not current_user_email:
            return jsonify({'error': 'No JWT token provided'}), 401
        
        data = request.get_json()
        logger.info(f'Request data: {data}')
        
        # Validate required fields
        if not data.get('filter_name'):
            logger.error('Filter name is missing')
            return jsonify({'error': 'Filter name is required'}), 400
        
        if not data.get('filters'):
            logger.error('Filter values are missing')
            return jsonify({'error': 'Filter values are required'}), 400
        
        # Check if filter name already exists for this user and page
        page_context = data.get('page_context', 'overall_utilization')
        existing_filter = SavedFilter.query.filter_by(
            user_email=current_user_email,
            filter_name=data['filter_name'],
            page_context=page_context
        ).first()
        
        if existing_filter:
            return jsonify({'error': 'A filter with this name already exists'}), 409
        
        # Create new saved filter
        new_filter = SavedFilter(
            user_email=current_user_email,
            filter_name=data['filter_name'],
            page_context=page_context,
            is_default=data.get('is_default', False)
        )
        
        logger.info(f'Creating new filter: {new_filter.filter_name} for user {current_user_email}')
        db.session.add(new_filter)
        db.session.flush()  # Get the ID without committing
        logger.info(f'New filter ID: {new_filter.id}')
        
        # Add filter values
        filters_data = data['filters']
        for filter_key, filter_value in filters_data.items():
            # Skip empty values
            if filter_value is None or (isinstance(filter_value, list) and len(filter_value) == 0):
                continue
                
            # Convert value to JSON string if it's a list or dict
            if isinstance(filter_value, (list, dict)):
                value_str = json.dumps(filter_value)
            else:
                value_str = str(filter_value)
            
            filter_val = SavedFilterValue(
                saved_filter_id=new_filter.id,
                filter_key=filter_key,
                filter_value=value_str
            )
            db.session.add(filter_val)
            logger.info(f'Added filter value: {filter_key} = {value_str}')
        
        logger.info('Committing to database...')
        db.session.commit()
        logger.info('Database commit successful')
        
        logger.info(f'Created saved filter: {new_filter.filter_name} for user {current_user_email}')
        
        return jsonify({
            'message': 'Filter saved successfully',
            'filter': new_filter.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error creating saved filter: {str(e)}', exc_info=True)
        return jsonify({'error': 'Failed to create saved filter', 'details': str(e)}), 500


@saved_filter_bp.route('/<int:filter_id>', methods=['PUT'])
@jwt_required()
def update_saved_filter(filter_id):
    """
    Update an existing saved filter
    Request body: Same as create
    """
    try:
        # Get current user from JWT token
        current_user_email = get_jwt_identity()
        if not current_user_email:
            return jsonify({'error': 'No JWT token provided'}), 401
        
        # Fetch the filter (ensure it belongs to current user)
        saved_filter = SavedFilter.query.filter_by(
            id=filter_id,
            user_email=current_user_email
        ).first()
        
        if not saved_filter:
            return jsonify({'error': 'Saved filter not found or access denied'}), 404
        
        data = request.get_json()
        
        # Update basic fields
        if 'filter_name' in data:
            # Check if new name conflicts with another filter
            if data['filter_name'] != saved_filter.filter_name:
                existing = SavedFilter.query.filter_by(
                    user_email=current_user_email,
                    filter_name=data['filter_name'],
                    page_context=saved_filter.page_context
                ).first()
                if existing:
                    return jsonify({'error': 'A filter with this name already exists'}), 409
                saved_filter.filter_name = data['filter_name']
        
        if 'is_default' in data:
            saved_filter.is_default = data['is_default']
        
        # Update filter values if provided
        if 'filters' in data:
            # Delete old filter values
            SavedFilterValue.query.filter_by(saved_filter_id=filter_id).delete()
            
            # Add new filter values
            filters_data = data['filters']
            for filter_key, filter_value in filters_data.items():
                # Skip empty values
                if filter_value is None or (isinstance(filter_value, list) and len(filter_value) == 0):
                    continue
                    
                # Convert value to JSON string if it's a list or dict
                if isinstance(filter_value, (list, dict)):
                    value_str = json.dumps(filter_value)
                else:
                    value_str = str(filter_value)
                
                filter_val = SavedFilterValue(
                    saved_filter_id=saved_filter.id,
                    filter_key=filter_key,
                    filter_value=value_str
                )
                db.session.add(filter_val)
        
        saved_filter.updated_at = db.func.current_timestamp()
        db.session.commit()
        
        logger.info(f'Updated saved filter: {saved_filter.filter_name} for user {user.email}')
        
        return jsonify({
            'message': 'Filter updated successfully',
            'filter': saved_filter.to_dict()
        }), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating saved filter: {str(e)}')
        return jsonify({'error': 'Failed to update saved filter', 'details': str(e)}), 500


@saved_filter_bp.route('/<int:filter_id>', methods=['DELETE'])
@jwt_required()
def delete_saved_filter(filter_id):
    """
    Delete a saved filter
    """
    try:
        logger.info(f'Delete request for filter ID: {filter_id}')
        
        # Get current user from JWT token
        current_user_email = get_jwt_identity()
        logger.info(f'JWT Identity: {current_user_email}')
        
        if not current_user_email:
            return jsonify({'error': 'No JWT token provided'}), 401
        
        # Fetch the filter (ensure it belongs to current user)
        saved_filter = SavedFilter.query.filter_by(
            id=filter_id,
            user_email=current_user_email
        ).first()
        
        logger.info(f'Found filter: {saved_filter.filter_name if saved_filter else "None"}')
        
        if not saved_filter:
            return jsonify({'error': 'Saved filter not found or access denied'}), 404
        
        filter_name = saved_filter.filter_name
        
        # Delete the filter (cascade will delete related filter_values)
        db.session.delete(saved_filter)
        db.session.commit()
        
        logger.info(f'Deleted saved filter: {filter_name} for user {current_user_email}')
        
        return jsonify({
            'message': 'Filter deleted successfully'
        }), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error deleting saved filter: {str(e)}')
        return jsonify({'error': 'Failed to delete saved filter', 'details': str(e)}), 500

