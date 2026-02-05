"""
Audit log routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from backend_v2.database.models import db, AuditLog, User
from backend_v2.middlewares.permission_middleware import require_permission
import logging
from datetime import datetime, timedelta, timezone
from backend_v2.utils.route_logging import log_route_entry, log_route_success, log_route_error

logger = logging.getLogger(__name__)
audit_bp = Blueprint('audit', __name__)

@audit_bp.route('/audit-logs/test', methods=['GET'])
def test_audit_route():
    """Test endpoint to verify audit routes are working"""
    try:
        log_route_entry('GET', 'AuditTest')
        log_route_success('GET', 'AuditTest', message='Audit routes are working')
        return jsonify({
            'message': 'Audit routes are working',
            'status': 'success'
        })
    except Exception as e:
        log_route_error('GET', 'AuditTest', error_message=str(e), exception=e)
        return jsonify({'error': 'Test failed'}), 500

@audit_bp.route('/audit-logs', methods=['GET'])
@jwt_required()
def get_audit_logs():
    """Get audit logs for the current user with filtering and pagination"""
    try:
        log_route_entry('GET', 'AuditLog', **{k: v for k, v in request.args.items()})
        # Get current user email
        user_email = get_jwt_identity()
        if not user_email:
            log_route_error('GET', 'AuditLog', error_message='User not authenticated', error_code='NOT_AUTHENTICATED')
            return jsonify({
                'error': 'User not authenticated',
                'code': 'NOT_AUTHENTICATED'
            }), 401
        
        # Check if AuditLog table exists
        try:
            # Try to query the table to see if it exists
            test_query = AuditLog.query.limit(1).all()
        except Exception as table_error:
            logger.error(f'AuditLog table error: {str(table_error)}')
            return jsonify({
                'error': 'Audit log table not found. Please run database migration.',
                'code': 'TABLE_NOT_FOUND',
                'details': str(table_error) if request.environ.get('FLASK_ENV') == 'development' else None
            }), 500
        
        # Get query parameters
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 50, type=int)
        action_type = request.args.get('action_type', '')
        page_name = request.args.get('page_name', '')
        start_date = request.args.get('start_date', '')
        end_date = request.args.get('end_date', '')
        search = request.args.get('search', '')
        
        # Validate pagination parameters
        if page < 1:
            page = 1
        if per_page < 1 or per_page > 100:
            per_page = 50
        
        # Build query - Show all audit logs instead of filtering by user
        logger.info(f"Fetching all audit logs (requested by user: {user_email})")
        
        # First, let's see what audit logs exist
        all_logs = AuditLog.query.all()
        logger.info(f"Total audit logs in database: {len(all_logs)}")
        for log in all_logs[-5:]:  # Show last 5 logs
            logger.info(f"Recent log: user_email='{log.user_email}', user_name='{log.user_name}', action='{log.action_performed}', page='{log.action_page}'")
        
        # Show all audit logs instead of filtering by user
        query = AuditLog.query
        
        # Apply search filter (searches in user_name and user_email)
        if search:
            search_filter = f'%{search}%'
            query = query.filter(
                db.or_(
                    AuditLog.user_name.ilike(search_filter),
                    AuditLog.user_email.ilike(search_filter)
                )
            )
        
        # Apply filters
        if action_type:
            query = query.filter(AuditLog.action_performed == action_type.upper())
        
        if page_name:
            query = query.filter(AuditLog.action_page.ilike(f'%{page_name}%'))
        
        if start_date:
            try:
                # Parse the datetime string - datetime-local inputs come without timezone
                # Database timestamps are stored as naive UTC, so we'll use naive datetime for comparison
                start_date_clean = start_date.replace('Z', '+00:00')
                
                # Try to parse as timezone-aware first
                try:
                    start_datetime = datetime.fromisoformat(start_date_clean)
                    # Convert to naive UTC datetime for comparison with database (which stores naive UTC)
                    if start_datetime.tzinfo is not None:
                        start_datetime = start_datetime.replace(tzinfo=None)
                except ValueError:
                    # If parsing fails, try without timezone suffix
                    start_date_no_tz = start_date.replace('Z', '').replace('+00:00', '')
                    start_datetime = datetime.fromisoformat(start_date_no_tz)
                    # Already naive, use as-is
                
                logger.info(f"Start date filter: {start_date} -> {start_datetime} (naive UTC)")
                logger.info(f"Filtering: AuditLog.timestamp >= {start_datetime}")
                
                # Filter: timestamp >= start_datetime (on or after the specified time)
                # This means records with timestamp on or after start_datetime will be included
                # Example: If start_datetime is 2025-12-31 01:23:00, it will show records from 01:23:00 onwards
                # Records with timestamp BEFORE start_datetime will be EXCLUDED
                query = query.filter(AuditLog.timestamp >= start_datetime)
            except ValueError as e:
                logger.error(f'Error parsing start_date: {start_date}, error: {str(e)}')
                return jsonify({
                    'error': 'Invalid start_date format. Use ISO format (YYYY-MM-DDTHH:MM:SS)',
                    'code': 'INVALID_DATE_FORMAT'
                }), 400
        
        if end_date:
            try:
                # Parse the datetime string - datetime-local inputs come without timezone
                # Database timestamps are stored as naive UTC, so we'll use naive datetime for comparison
                end_date_clean = end_date.replace('Z', '+00:00')
                
                # Try to parse as timezone-aware first
                try:
                    end_datetime = datetime.fromisoformat(end_date_clean)
                    # Convert to naive UTC datetime for comparison with database (which stores naive UTC)
                    if end_datetime.tzinfo is not None:
                        end_datetime = end_datetime.replace(tzinfo=None)
                except ValueError:
                    # If parsing fails, try without timezone suffix
                    end_date_no_tz = end_date.replace('Z', '').replace('+00:00', '')
                    end_datetime = datetime.fromisoformat(end_date_no_tz)
                    # Already naive, use as-is
                
                logger.info(f"End date filter: {end_date} -> {end_datetime} (naive UTC)")
                
                # Filter: timestamp <= end_datetime (on or before the specified time)
                # Use cast to ensure proper comparison with database DateTime column
                query = query.filter(AuditLog.timestamp <= end_datetime)
            except ValueError as e:
                logger.error(f'Error parsing end_date: {end_date}, error: {str(e)}')
                return jsonify({
                    'error': 'Invalid end_date format. Use ISO format (YYYY-MM-DDTHH:MM:SS)',
                    'code': 'INVALID_DATE_FORMAT'
                }), 400
        
        # Order by timestamp (newest first)
        query = query.order_by(AuditLog.timestamp.desc())
        
        # Get total count for pagination
        total_count = query.count()
        logger.info(f"Filtered audit logs count: {total_count}")
        
        # Apply pagination
        audit_logs = query.paginate(
            page=page,
            per_page=per_page,
            error_out=False
        )
        
        logger.info(f"Paginated audit logs: {len(audit_logs.items)} items on page {page}")
        
        # Calculate pagination info
        total_pages = audit_logs.pages
        has_next = audit_logs.has_next
        has_prev = audit_logs.has_prev
        
        log_route_success('GET', 'AuditLog', total_count=total_count, page=page, per_page=per_page)
        return jsonify({
            'audit_logs': [log.to_dict() for log in audit_logs.items],
            'pagination': {
                'current_page': page,
                'per_page': per_page,
                'total_count': total_count,
                'total_pages': total_pages,
                'has_next': has_next,
                'has_prev': has_prev
            },
            'filters': {
                'action_type': action_type,
                'page_name': page_name,
                'start_date': start_date,
                'end_date': end_date,
                'search': search
            }
        })
        
    except Exception as e:
        log_route_error('GET', 'AuditLog', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching audit logs',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@audit_bp.route('/audit-logs/stats', methods=['GET'])
@jwt_required()
def get_audit_stats():
    """Get audit log statistics for the current user"""
    try:
        # Get current user email
        user_email = get_jwt_identity()
        if not user_email:
            return jsonify({
                'error': 'User not authenticated',
                'code': 'NOT_AUTHENTICATED'
            }), 401
        
        # Check if AuditLog table exists
        try:
            # Try to query the table to see if it exists
            test_query = AuditLog.query.limit(1).all()
        except Exception as table_error:
            logger.error(f'AuditLog table error: {str(table_error)}')
            return jsonify({
                'error': 'Audit log table not found. Please run database migration.',
                'code': 'TABLE_NOT_FOUND',
                'details': str(table_error) if request.environ.get('FLASK_ENV') == 'development' else None
            }), 500
        
        # Get date range (default to last 30 days)
        days = request.args.get('days', 30, type=int)
        if days < 1 or days > 365:
            days = 30
        
        start_date = datetime.utcnow() - timedelta(days=days)
        
        # Get statistics for all users
        total_actions = AuditLog.query.filter(
            AuditLog.timestamp >= start_date
        ).count()
        
        # Actions by type
        actions_by_type = db.session.query(
            AuditLog.action_performed,
            db.func.count(AuditLog.id)
        ).filter(
            AuditLog.timestamp >= start_date
        ).group_by(AuditLog.action_performed).all()
        
        # Actions by page
        actions_by_page = db.session.query(
            AuditLog.action_page,
            db.func.count(AuditLog.id)
        ).filter(
            AuditLog.timestamp >= start_date
        ).group_by(AuditLog.action_page).all()
        
        # Recent activity (last 7 days)
        recent_start = datetime.utcnow() - timedelta(days=7)
        recent_actions = AuditLog.query.filter(
            AuditLog.timestamp >= recent_start
        ).order_by(AuditLog.timestamp.desc()).limit(10).all()
        
        return jsonify({
            'total_actions': total_actions,
            'date_range_days': days,
            'actions_by_type': dict(actions_by_type),
            'actions_by_page': dict(actions_by_page),
            'recent_activity': [log.to_dict() for log in recent_actions]
        })
        
    except Exception as e:
        logger.error(f'Error fetching audit stats: {str(e)}')
        return jsonify({
            'error': 'Error fetching audit statistics',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@audit_bp.route('/audit-logs/pages', methods=['GET'])
@jwt_required()
def get_available_pages():
    """Get all available action pages from audit logs"""
    try:
        # Check if AuditLog table exists
        try:
            # Try to query the table to see if it exists
            test_query = AuditLog.query.limit(1).all()
        except Exception as table_error:
            logger.error(f'AuditLog table error: {str(table_error)}')
            return jsonify({
                'error': 'Audit log table not found. Please run database migration.',
                'code': 'TABLE_NOT_FOUND',
                'details': str(table_error) if request.environ.get('FLASK_ENV') == 'development' else None
            }), 500
        
        # Get all unique action pages
        pages = db.session.query(AuditLog.action_page).distinct().all()
        page_list = [page[0] for page in pages if page[0]]  # Filter out None values
        page_list.sort()  # Sort alphabetically
        
        logger.info(f"Found {len(page_list)} unique pages: {page_list}")
        
        return jsonify({
            'pages': page_list,
            'total_pages': len(page_list)
        })
        
    except Exception as e:
        logger.error(f'Error fetching available pages: {str(e)}')
        return jsonify({
            'error': 'Error fetching available pages',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@audit_bp.route('/audit-logs/action-types', methods=['GET'])
@jwt_required()
def get_available_action_types():
    """Get all available action types from audit logs"""
    try:
        # Check if AuditLog table exists
        try:
            # Try to query the table to see if it exists
            test_query = AuditLog.query.limit(1).all()
        except Exception as table_error:
            logger.error(f'AuditLog table error: {str(table_error)}')
            return jsonify({
                'error': 'Audit log table not found. Please run database migration.',
                'code': 'TABLE_NOT_FOUND',
                'details': str(table_error) if request.environ.get('FLASK_ENV') == 'development' else None
            }), 500
        
        # Get all unique action types
        action_types = db.session.query(AuditLog.action_performed).distinct().all()
        action_type_list = [action[0] for action in action_types if action[0]]  # Filter out None values
        action_type_list.sort()  # Sort alphabetically
        
        logger.info(f"Found {len(action_type_list)} unique action types: {action_type_list}")
        
        return jsonify({
            'action_types': action_type_list,
            'total_action_types': len(action_type_list)
        })
        
    except Exception as e:
        logger.error(f'Error fetching available action types: {str(e)}')
        return jsonify({
            'error': 'Error fetching available action types',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@audit_bp.route('/audit-logs/export', methods=['GET'])
@jwt_required()
def export_audit_logs():
    """Export audit logs to CSV format"""
    try:
        # Get current user email
        user_email = get_jwt_identity()
        if not user_email:
            return jsonify({
                'error': 'User not authenticated',
                'code': 'NOT_AUTHENTICATED'
            }), 401
        
        # Get query parameters
        action_type = request.args.get('action_type', '')
        page_name = request.args.get('page_name', '')
        start_date = request.args.get('start_date', '')
        end_date = request.args.get('end_date', '')
        
        # Build query (same as get_audit_logs)
        query = AuditLog.query.filter_by(user_email=user_email)
        
        if action_type:
            query = query.filter(AuditLog.action_performed == action_type.upper())
        
        if page_name:
            query = query.filter(AuditLog.action_page.ilike(f'%{page_name}%'))
        
        if start_date:
            try:
                start_datetime = datetime.fromisoformat(start_date.replace('Z', '+00:00'))
                query = query.filter(AuditLog.timestamp >= start_datetime)
            except ValueError:
                return jsonify({
                    'error': 'Invalid start_date format',
                    'code': 'INVALID_DATE_FORMAT'
                }), 400
        
        if end_date:
            try:
                end_datetime = datetime.fromisoformat(end_date.replace('Z', '+00:00'))
                query = query.filter(AuditLog.timestamp <= end_datetime)
            except ValueError:
                return jsonify({
                    'error': 'Invalid end_date format',
                    'code': 'INVALID_DATE_FORMAT'
                }), 400
        
        # Get all matching records
        audit_logs = query.order_by(AuditLog.timestamp.desc()).all()
        
        # Generate CSV content
        csv_content = "Timestamp,User Name,User Email,Action Page,Action Performed,Entity ID,Entity Name,IP Address\n"
        
        for log in audit_logs:
            csv_content += f'"{log.timestamp}","{log.user_name}","{log.user_email}","{log.action_page}","{log.action_performed}","{log.entity_id or ""}","{log.entity_name or ""}","{log.ip_address or ""}"\n'
        
        return jsonify({
            'csv_content': csv_content,
            'total_records': len(audit_logs),
            'filename': f'audit_logs_{datetime.now().strftime("%Y%m%d_%H%M%S")}.csv'
        })
        
    except Exception as e:
        logger.error(f'Error exporting audit logs: {str(e)}')
        return jsonify({
            'error': 'Error exporting audit logs',
            'code': 'EXPORT_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500
