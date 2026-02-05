"""
KRA (Key Result Areas) management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
import pandas as pd
from sqlalchemy import func, cast, String
from backend_v2.middlewares.permission_middleware import require_permission
from backend_v2.database.models import db, KRA, Department, Employee, KRAAssignment, Goal
from datetime import datetime
from backend_v2.utils.audit_utils import log_audit_action
from backend_v2.utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning

logger = logging.getLogger(__name__)
kra_bp = Blueprint('kras', __name__)

@kra_bp.route('/kras', methods=['GET'])
@jwt_required()
@require_permission('kra-view')
def get_kras():
    """Get KRAs with pagination, filtering, and optimized department loading"""
    try:
        # Get pagination parameters
        limit = request.args.get('limit', type=int)
        offset = request.args.get('offset', 0, type=int)
        log_route_entry('GET', 'KRA')
        # Get all KRAs (no join needed since department_id is now an array)
        kras = db.session.query(KRA).order_by(KRA.kra_title).all()
        
        # Get filter parameters
        search = request.args.get('search', '').strip()
        department_filter = request.args.get('department', '').strip()
        role_filter = request.args.get('role', '').strip()
        impact_filter = request.args.get('impact', '').strip()
        year_filter = request.args.get('year', '').strip()
        
        # Start building the query
        query = db.session.query(KRA)
        
        # Apply search filter (searches in kra_title and description)
        # Handle NULL details safely using COALESCE and cast for JSON field
        if search:
            search_term = f'%{search}%'
            query = query.filter(
                db.or_(
                    KRA.kra_title.ilike(search_term),
                    func.coalesce(cast(KRA.details['description'], String), '').ilike(search_term)
                )
            )
        
        # Apply year filter (supports multiple years separated by comma)
        if year_filter:
            years = [int(y.strip()) for y in year_filter.split(',') if y.strip().isdigit()]
            if years:
                query = query.filter(KRA.year.in_(years))
        
        # Apply impact filter (supports multiple impacts separated by comma)
        if impact_filter:
            impacts = [i.strip() for i in impact_filter.split(',') if i.strip()]
            if impacts:
                query = query.filter(KRA.impact.in_(impacts))
        
        # Order by title
        query = query.order_by(KRA.kra_title)
        
        # Execute query to get ALL matching KRAs first (we need to filter by dept/role client-side)
        all_kras = query.all()
        
        # OPTIMIZATION: Preload all departments in a single query to avoid N+1
        all_dept_ids = set()
        for kra in all_kras:
            if kra.department_id:
                all_dept_ids.update(kra.department_id)
        
        # Single query to get all departments
        dept_lookup = {}
        if all_dept_ids:
            departments = Department.query.filter(
                Department.department_id.in_(all_dept_ids)
            ).all()
            dept_lookup = {d.department_id: d.department_name for d in departments}
        
        # Parse department and role filters
        dept_filters = [d.strip() for d in department_filter.split(',') if d.strip()] if department_filter else []
        role_filters = [r.strip() for r in role_filter.split(',') if r.strip()] if role_filter else []
        
        # Convert to dictionary format and apply array-based filters
        all_kras_data = []
        for kra in all_kras:
            # Get department names from lookup (no N+1 queries)
            dept_names = [dept_lookup.get(did) for did in (kra.department_id or []) if dept_lookup.get(did)]
            kra_roles = kra.role or []
            
            # Apply department filter (since department_id is an array, filter here)
            if dept_filters:
                if not any(dept in dept_names for dept in dept_filters):
                    continue  # Skip this KRA if no department match
            
            # Apply role filter (since role is an array, filter here)
            if role_filters:
                if not any(role in kra_roles for role in role_filters):
                    continue  # Skip this KRA if no role match
            
            kra_dict = {
                'id': kra.id,
                'kra_title': kra.kra_title,
                'department_id': kra.department_id or [],
                'department': dept_names[0] if dept_names else None,  # First for backward compatibility
                'departments': dept_names,  # All department names
                'role': kra_roles,
                'impact': kra.impact,
                'year': kra.year,
                'description': kra.details.get('description') if kra.details else None,
                'expectations': kra.details.get('expectations') if kra.details else [],
                'details': kra.details,
                'created_at': kra.created_at.isoformat() if kra.created_at else None,
                'updated_at': kra.updated_at.isoformat() if kra.updated_at else None,
                'created_by': kra.created_by,
                'updated_by': kra.updated_by
            }
            
            all_kras_data.append(kra_dict)
        
        # Now apply pagination to the filtered results
        total_count = len(all_kras_data)
        
        # Apply pagination
        if limit:
            kras_data = all_kras_data[offset:offset + limit]
        else:
            kras_data = all_kras_data
        
        # Return response with pagination info
        response = {
            'kras': kras_data,
            'total_count': total_count,
            'offset': offset,
            'limit': limit,
            'has_more': (offset + len(kras_data)) < total_count if limit else False
        }
        
        return jsonify(response), 200
        
    except Exception as e:
        logger.error(f"Error fetching KRAs: {e}")
        import traceback
        logger.error(f"Traceback: {traceback.format_exc()}")
        return jsonify({'error': 'Failed to fetch KRAs'}), 500

@kra_bp.route('/kras', methods=['POST'])
@jwt_required()
@require_permission('kra-add')
def create_kra():
    """Create a new KRA"""
    try:
        log_route_entry('CREATE', 'KRA', **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        # Validate required fields
        required_fields = ['kra_title', 'role', 'impact']
        for field in required_fields:
            if field not in data or not data[field]:
                log_route_error('CREATE', 'KRA', error_message=f'Missing required field: {field}', error_code='MISSING_FIELD')
                return jsonify({'error': f'Missing required field: {field}'}), 400
        
        # Validate and process department_id - accept array or single value (for backward compatibility)
        department_ids = []
        if 'department_id' in data and data['department_id']:
            raw_ids = data['department_id'] if isinstance(data['department_id'], list) else [data['department_id']]
            
            # Validate and convert all department IDs - ensure they are integers
            for dept_id in raw_ids:
                # If it's already an integer, use it directly
                if isinstance(dept_id, int):
                    department = Department.query.get(dept_id)
                    if not department:
                        return jsonify({'error': f'Department with ID {dept_id} not found'}), 400
                    department_ids.append(dept_id)
                # If it's a string, try to find the department by name and get its ID
                elif isinstance(dept_id, str):
                    department = Department.query.filter_by(department_name=dept_id).first()
                    if not department:
                        return jsonify({'error': f'Department "{dept_id}" not found'}), 400
                    department_ids.append(department.department_id)
                else:
                    return jsonify({'error': f'Invalid department ID type: {type(dept_id).__name__}'}), 400
        elif 'department' in data and data['department']:
            # Department provided as string - find or create it
            department_name = data['department'].strip()
            department = Department.query.filter_by(department_name=department_name).first()
            if not department:
                # Create new department if it doesn't exist
                department = Department(department_name=department_name)
                db.session.add(department)
                db.session.flush()  # Get the ID without committing
            department_ids = [department.department_id]
        elif 'department_names' in data and data['department_names']:
            # Multiple department names provided
            department_names = data['department_names'] if isinstance(data['department_names'], list) else [data['department_names']]
            for dept_name in department_names:
                department = Department.query.filter_by(department_name=dept_name.strip()).first()
                if not department:
                    # Create new department if it doesn't exist
                    department = Department(department_name=dept_name.strip())
                    db.session.add(department)
                    db.session.flush()
                department_ids.append(department.department_id)
        else:
            return jsonify({'error': 'Missing required field: department_id or department'}), 400
        
        if not department_ids:
            return jsonify({'error': 'No valid department IDs provided'}), 400
        
        # Validate and process role - accept array or single value (for backward compatibility)
        roles = []
        if 'role' in data and data['role']:
            if isinstance(data['role'], list):
                roles = data['role']
            else:
                # Single value - convert to array for backward compatibility
                roles = [data['role']]
        else:
            return jsonify({'error': 'Missing required field: role'}), 400
        
        # Validate impact value
        if data['impact'] not in ['Low', 'Medium', 'High']:
            return jsonify({'error': 'Impact must be Low, Medium, or High'}), 400
        
        # Prepare details JSON
        details = {
            'description': data.get('description', ''),
            'expectations': data.get('expectations', [])
        }
        
        # Create new KRA (using snake_case)
        new_kra = KRA(
            kra_title=data['kra_title'],
            department_id=department_ids,
            role=roles,
            impact=data['impact'],
            year=data.get('year'),  # Year is optional
            details=details,
            created_by=get_jwt_identity(),
            updated_by=get_jwt_identity()
        )
        
        db.session.add(new_kra)
        db.session.commit()
        
        # Log KRA creation
        current_user_identity = get_jwt_identity()
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        try:
            log_audit_action(
                action_page="KRA Management",
                action_performed="CREATE",
                entity_id=new_kra.id,
                entity_name=new_kra.kra_title,
                new_values=new_kra.to_dict(),
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('CREATE', 'KRA', entity_id=new_kra.id, kra_title=new_kra.kra_title)
        return jsonify(new_kra.to_dict()), 201
        
    except Exception as e:
        db.session.rollback()
        log_route_error('CREATE', 'KRA', error_message=str(e), error_code='CREATE_ERROR', exception=e)
        return jsonify({'error': 'Failed to create KRA'}), 500

@kra_bp.route('/kras/<kra_id>', methods=['PUT'])
@jwt_required()
@require_permission('kra-edit')
def update_kra(kra_id):
    """Update an existing KRA"""
    try:
        log_route_entry('UPDATE', 'KRA', entity_id=kra_id, **request.get_json() if request.get_json() else {})
        data = request.get_json()
        
        # Find the KRA
        kra = KRA.query.get(kra_id)
        if not kra:
            log_route_error('UPDATE', 'KRA', error_message='KRA not found', error_code='KRA_NOT_FOUND', entity_id=kra_id)
            return jsonify({'error': 'KRA not found'}), 404
        
        # Store old values for audit logging
        old_values = kra.to_dict()
        
        # Validate impact value if provided
        if 'impact' in data and data['impact'] not in ['Low', 'Medium', 'High']:
            log_route_error('UPDATE', 'KRA', error_message='Impact must be Low, Medium, or High', error_code='INVALID_IMPACT', entity_id=kra_id)
            return jsonify({'error': 'Impact must be Low, Medium, or High'}), 400
        
        # Handle department update - accept array or single value (for backward compatibility)
        if 'department_id' in data and data['department_id']:
            department_ids = []
            if isinstance(data['department_id'], list):
                raw_ids = data['department_id']
            else:
                # Single value - convert to array for backward compatibility
                raw_ids = [data['department_id']]
            
            # Validate and convert all department IDs - ensure they are integers
            for dept_id in raw_ids:
                # If it's already an integer, use it directly
                if isinstance(dept_id, int):
                    department = Department.query.get(dept_id)
                    if not department:
                        return jsonify({'error': f'Department with ID {dept_id} not found'}), 400
                    department_ids.append(dept_id)
                # If it's a string, try to find the department by name and get its ID
                elif isinstance(dept_id, str):
                    department = Department.query.filter_by(department_name=dept_id).first()
                    if not department:
                        return jsonify({'error': f'Department "{dept_id}" not found'}), 400
                    department_ids.append(department.department_id)
                else:
                    return jsonify({'error': f'Invalid department ID type: {type(dept_id).__name__}'}), 400
            
            if not department_ids:
                return jsonify({'error': 'No valid department IDs provided'}), 400
            
            kra.department_id = department_ids
        elif 'department' in data and data['department']:
            # Department provided as string - find or create it
            department_name = data['department'].strip()
            department = Department.query.filter_by(department_name=department_name).first()
            if not department:
                # Create new department if it doesn't exist
                department = Department(department_name=department_name)
                db.session.add(department)
                db.session.flush()  # Get the ID without committing
            kra.department_id = [department.department_id]
        elif 'department_names' in data and data['department_names']:
            # Multiple department names provided
            department_names = data['department_names'] if isinstance(data['department_names'], list) else [data['department_names']]
            department_ids = []
            for dept_name in department_names:
                department = Department.query.filter_by(department_name=dept_name.strip()).first()
                if not department:
                    # Create new department if it doesn't exist
                    department = Department(department_name=dept_name.strip())
                    db.session.add(department)
                    db.session.flush()
                department_ids.append(department.department_id)
            kra.department_id = department_ids
        
        # Update fields
        if 'kra_title' in data:
            kra.kra_title = data['kra_title']
        if 'role' in data:
            # Handle role update - accept array or single value (for backward compatibility)
            if isinstance(data['role'], list):
                kra.role = data['role']
            else:
                # Single value - convert to array for backward compatibility
                kra.role = [data['role']]
        if 'impact' in data:
            kra.impact = data['impact']
        if 'year' in data:
            kra.year = data['year']
        
        # Update details if provided
        if 'description' in data or 'expectations' in data:
            current_details = kra.details or {}
            if 'description' in data:
                current_details['description'] = data['description']
            if 'expectations' in data:
                current_details['expectations'] = data['expectations']
            kra.details = current_details
            # Mark the details field as changed for SQLAlchemy
            from sqlalchemy.orm.attributes import flag_modified
            flag_modified(kra, 'details')
        
        # Update metadata
        kra.updated_at = datetime.utcnow()
        kra.updated_by = get_jwt_identity()
        
        db.session.commit()
        
        # Log KRA update
        current_user_identity = get_jwt_identity()
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        try:
            log_audit_action(
                action_page="KRA Management",
                action_performed="EDIT",
                entity_id=kra.id,
                entity_name=kra.kra_title,
                old_values=old_values,
                new_values=data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('UPDATE', 'KRA', entity_id=kra_id, kra_title=kra.kra_title)
        return jsonify(kra.to_dict()), 200
        
    except Exception as e:
        db.session.rollback()
        log_route_error('UPDATE', 'KRA', error_message=str(e), error_code='UPDATE_ERROR', entity_id=kra_id, exception=e)
        return jsonify({'error': 'Failed to update KRA'}), 500

@kra_bp.route('/kras/<kra_id>', methods=['DELETE'])
@jwt_required()
@require_permission('kra-delete')
def delete_kra(kra_id):
    """Delete a KRA"""
    try:
        log_route_entry('DELETE', 'KRA', entity_id=kra_id)
        # Convert kra_id to integer (comes from URL as string)
        try:
            kra_id_int = int(kra_id)
        except (ValueError, TypeError):
            log_route_error('DELETE', 'KRA', error_message='Invalid KRA ID', error_code='INVALID_KRA_ID', entity_id=kra_id)
            return jsonify({'error': 'Invalid KRA ID'}), 400
        
        # Find the KRA
        kra = KRA.query.get(kra_id_int)
        if not kra:
            log_route_error('DELETE', 'KRA', error_message='KRA not found', error_code='KRA_NOT_FOUND', entity_id=kra_id_int)
            return jsonify({'error': 'KRA not found'}), 404
        
        # Store KRA info for logging
        kra_title = kra.kra_title
        kra_data = kra.to_dict()  # Capture data before deletion
        
        # Delete all related records first
        # 1. Delete all KRA assignments
        assignments_count = KRAAssignment.query.filter_by(kra_id=kra_id_int).count()
        if assignments_count > 0:
            KRAAssignment.query.filter_by(kra_id=kra_id_int).delete()
            logger.info(f'Deleted {assignments_count} KRA assignment(s) for KRA {kra_id_int}')
        
        # 2. Delete all goals associated with this KRA
        goals_count = Goal.query.filter_by(kra_id=kra_id_int).count()
        if goals_count > 0:
            Goal.query.filter_by(kra_id=kra_id_int).delete()
            logger.info(f'Deleted {goals_count} goal(s) for KRA {kra_id_int}')
        
        # Now delete the KRA itself
        db.session.delete(kra)
        db.session.commit()
        
        # Log KRA deletion
        current_user_identity = get_jwt_identity()
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        try:
            log_audit_action(
                action_page="KRA Management",
                action_performed="DELETE",
                entity_id=kra_id_int,
                entity_name=kra_title,
                old_values=kra_data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        log_route_success('DELETE', 'KRA', entity_id=kra_id_int, kra_title=kra_title, deleted_assignments=assignments_count, deleted_goals=goals_count)
        return jsonify({
            'message': 'KRA deleted successfully',
            'deleted_assignments': assignments_count,
            'deleted_goals': goals_count
        }), 200
        
    except Exception as e:
        db.session.rollback()
        log_route_error('DELETE', 'KRA', error_message=str(e), error_code='DELETE_ERROR', entity_id=kra_id, exception=e)
        return jsonify({'error': f'Failed to delete KRA: {str(e)}'}), 500

@kra_bp.route('/kras/import', methods=['POST'])
@jwt_required()
@require_permission('kra-add')
def import_kras():
    """Import KRAs from Excel file with analysis support"""
    try:
        log_route_entry('IMPORT', 'KRA', analyze_only=request.args.get('analyze', 'false').lower() == 'true')
        # Check if this is an analysis request
        analyze_only = request.args.get('analyze', 'false').lower() == 'true'
        
        # Check if file is present
        if 'file' not in request.files:
            log_route_error('IMPORT', 'KRA', error_message='No file provided', error_code='NO_FILE')
            return jsonify({
                'error': 'No file provided',
                'code': 'NO_FILE'
            }), 400
        
        file = request.files['file']
        if file.filename == '':
            log_route_error('IMPORT', 'KRA', error_message='No file selected', error_code='NO_FILE_SELECTED')
            return jsonify({
                'error': 'No file selected',
                'code': 'NO_FILE_SELECTED'
            }), 400
        
        # Check file extension
        if not file.filename.lower().endswith(('.xlsx', '.xls')):
            log_route_error('IMPORT', 'KRA', error_message='Only Excel files (.xlsx, .xls) are supported', error_code='INVALID_FILE_TYPE')
            return jsonify({
                'error': 'Only Excel files (.xlsx, .xls) are supported',
                'code': 'INVALID_FILE_TYPE'
            }), 400
        
        logger.info(f'KRA import started for file: {file.filename} (analyze_only: {analyze_only})')
        
        # Read Excel file
        try:
            if file.filename.lower().endswith('.xls'):
                df = pd.read_excel(file, engine='xlrd')
            else:
                df = pd.read_excel(file, engine='openpyxl')
        except Exception as e:
            logger.error(f'Error reading Excel file: {str(e)}')
            return jsonify({
                'error': f'Error reading Excel file: {str(e)}',
                'code': 'FILE_READ_ERROR'
            }), 400
        
        if df.empty:
            return jsonify({
                'error': 'Excel file is empty',
                'code': 'EMPTY_FILE'
            }), 400
        
        # Process the data
        processed_data, validation_errors = process_kra_excel_data(df)
        
        if analyze_only:
            # Return analysis results
            log_route_success('IMPORT', 'KRA', valid_count=len(processed_data), error_count=len(validation_errors), analyze_only=True)
            return jsonify({
                'valid_count': len(processed_data),
                'errors': validation_errors,
                'message': f'Found {len(processed_data)} valid KRAs'
            }), 200
        else:
            # Import the data
            imported_count = 0
            for kra_data in processed_data:
                try:
                    # Create new KRA with SQLAlchemy
                    new_kra = KRA(
                        kra_title=kra_data['kra_title'],
                        department_id=kra_data['department_id'],
                        role=kra_data['role'],
                        impact=kra_data['impact'],
                        year=kra_data.get('year'),
                        details={
                            'description': kra_data.get('description', ''),
                            'expectations': kra_data.get('expectations', [])
                        },
                        created_by=get_jwt_identity(),
                        updated_by=get_jwt_identity()
                    )
                    
                    db.session.add(new_kra)
                    db.session.commit()
                    imported_count += 1
                except Exception as e:
                    db.session.rollback()
                    logger.error(f'Error importing KRA: {e}')
                    validation_errors.append(f'Failed to import KRA: {kra_data.get("kra_title", "Unknown")}')
            
            # Log audit action for bulk import
            if imported_count > 0:
                current_user_identity = get_jwt_identity()
                jwt_payload = get_jwt()
                user_name = jwt_payload.get('name', current_user_identity)
                user_email = jwt_payload.get('email', current_user_identity)
                
                try:
                    log_audit_action(
                        action_page="KRA Management",
                        action_performed="BULK_IMPORT",
                        entity_id=None,
                        entity_name=f"{imported_count} KRAs",
                        new_values={'kras_imported': imported_count},
                        user_name=user_name,
                        user_email=user_email
                    )
                except Exception as audit_error:
                    logger.error(f"Error logging audit action: {str(audit_error)}")
                    # Don't fail the main operation if audit logging fails
            
            logger.info(f'KRA bulk import completed: {imported_count} KRAs imported')
            
            log_bulk_operation('IMPORT', 'KRA', len(processed_data), imported_count, len(validation_errors))
            return jsonify({
                'imported_count': imported_count,
                'errors': validation_errors,
                'message': f'Successfully imported {imported_count} KRAs'
            }), 200
            
    except Exception as e:
        log_route_error('IMPORT', 'KRA', error_message=str(e), error_code='IMPORT_ERROR', exception=e)
        return jsonify({'error': 'Failed to import KRAs'}), 500


def process_kra_excel_data(df):
    """Process Excel data for KRA import"""
    processed_data = []
    validation_errors = []
    
    # Required columns
    required_columns = ['KRA Title', 'Department', 'Role', 'Description']
    optional_columns = ['Year', 'Impact', 'Expectations']
    
    # Check for required columns
    missing_columns = [col for col in required_columns if col not in df.columns]
    if missing_columns:
        validation_errors.append(f'Missing required columns: {", ".join(missing_columns)}')
        return processed_data, validation_errors
    
    # Process each row
    for index, row in df.iterrows():
        try:
            # Get department value and support multiple departments separated by semicolon or comma
            department_str = str(row['Department']).strip() if pd.notna(row['Department']) else ''
            if ';' in department_str or ',' in department_str:
                # Split by semicolon or comma
                separator = ';' if ';' in department_str else ','
                departments_list = [d.strip() for d in department_str.split(separator) if d.strip()]
            else:
                departments_list = [department_str] if department_str else []
            
            # Get role value and support multiple roles separated by semicolon or comma
            role_str = str(row['Role']).strip() if pd.notna(row['Role']) else ''
            if ';' in role_str or ',' in role_str:
                # Split by semicolon or comma
                separator = ';' if ';' in role_str else ','
                roles_list = [r.strip() for r in role_str.split(separator) if r.strip()]
            else:
                roles_list = [role_str] if role_str else []
            
            kra_data = {
                'kra_title': str(row['KRA Title']).strip() if pd.notna(row['KRA Title']) else '',
                'department_name': departments_list,  # Array of departments
                'role': roles_list,  # Array of roles
                'description': str(row['Description']).strip() if pd.notna(row['Description']) else '',
                'impact': 'Low',  # Default value
                'expectations': []
            }
            
            # Validate required fields
            if not kra_data['kra_title']:
                validation_errors.append(f'Row {index + 2}: KRA Title is required')
                continue
            if not kra_data['department_name'] or len(kra_data['department_name']) == 0:
                validation_errors.append(f'Row {index + 2}: Department is required')
                continue
            if not kra_data['role'] or len(kra_data['role']) == 0:
                validation_errors.append(f'Row {index + 2}: Role is required')
                continue
            if not kra_data['description']:
                validation_errors.append(f'Row {index + 2}: Description is required')
                continue
            
            # Validate all departments exist in departments table
            # Join with departments table to check department names
            from backend_v2.database.models import Department
            invalid_departments = []
            matching_depts = []
            for dept_name in departments_list:
                # Use case-insensitive comparison to find matching department in departments table
                dept = Department.query.filter(
                    func.lower(Department.department_name) == func.lower(dept_name)
                ).first()
                
                if not dept:
                    invalid_departments.append(dept_name)
                else:
                    # Use the exact department name from departments table (to match casing)
                    matching_depts.append(dept.department_name)
            
            if invalid_departments:
                validation_errors.append(f'Row {index + 2}: Department(s) "{", ".join(invalid_departments)}" not found')
                continue
            
            # Use the matching departments from Employee table (to match casing)
            # Get department IDs for all departments
            department_ids = []
            for dept_name in matching_depts:
                # Find or create Department record
                dept = Department.query.filter_by(department_name=dept_name).first()
                if not dept:
                    dept = Department(department_name=dept_name)
                    db.session.add(dept)
                    db.session.flush()
                department_ids.append(dept.department_id)
            
            if not department_ids:
                validation_errors.append(f'Row {index + 2}: No valid departments found')
                continue
            
            kra_data['department_id'] = department_ids
            
            # Handle optional fields
            # Handle Year field
            if 'Year' in df.columns:
                if pd.notna(row['Year']):
                    try:
                        year_value = str(row['Year']).strip()
                        if year_value and year_value.lower() not in ['n/a', 'na', '']:
                            # Try to convert to integer
                            year_int = int(float(year_value))  # Handle cases where year might be stored as float
                            # Validate year is reasonable (e.g., between 2000 and 2100)
                            if 2000 <= year_int <= 2100:
                                kra_data['year'] = year_int
                            else:
                                validation_errors.append(f'Row {index + 2}: Year "{year_value}" is out of valid range (2000-2100)')
                    except (ValueError, TypeError):
                        validation_errors.append(f'Row {index + 2}: Invalid year value "{row["Year"]}". Year must be a number')
                # If Year column exists but is empty/NaN, year will be None (not added to kra_data)
            
            if 'Impact' in df.columns and pd.notna(row['Impact']):
                impact = str(row['Impact']).strip().title()
                if impact in ['Low', 'Medium', 'High']:
                    kra_data['impact'] = impact
                else:
                    validation_errors.append(f'Row {index + 2}: Invalid impact value "{impact}". Must be Low, Medium, or High')
            
            if 'Expectations' in df.columns and pd.notna(row['Expectations']):
                expectations_str = str(row['Expectations']).strip()
                if expectations_str:
                    # Split by semicolon and clean up
                    expectations = [exp.strip() for exp in expectations_str.split(';') if exp.strip()]
                    kra_data['expectations'] = expectations
            
            processed_data.append(kra_data)
            
        except Exception as e:
            validation_errors.append(f'Row {index + 2}: Error processing data - {str(e)}')
            continue
    
    return processed_data, validation_errors
