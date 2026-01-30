"""
Certificate management routes
"""
from flask import Blueprint, request, jsonify, current_app, send_file, abort
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
import os
import uuid
import pandas as pd
from datetime import datetime, date
from werkzeug.utils import secure_filename
from database.models import db, Certificate, CertificateManagement, Employee, EmployeeCertificate
from utils.gcs_utils import gcs_manager
from utils.audit_utils import log_audit_action
from middlewares.permission_middleware import require_permission
from utils.route_logging import log_route_entry, log_route_success, log_route_error, log_route_warning, log_bulk_operation

logger = logging.getLogger(__name__)
certificate_bp = Blueprint('certificates', __name__)

# Configuration for file uploads
ALLOWED_EXTENSIONS = {'pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx'}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10MB

def allowed_file(filename):
    """Check if file extension is allowed"""
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def get_file_extension(filename):
    """Get file extension from filename"""
    return filename.rsplit('.', 1)[1].lower() if '.' in filename else ''

@certificate_bp.route('', methods=['GET'])
@jwt_required()
def get_certificates():
    """Get all certificates with optional filtering"""
    try:
        log_route_entry('GET', 'Certificate', **{k: v for k, v in request.args.items()})
        # Query parameters for filtering
        emp_id = request.args.get('emp_id')
        certificate_name = request.args.get('certificate_name')
        
        query = Certificate.query
        
        if emp_id:
            query = query.filter(Certificate.emp_id == emp_id)
        
        if certificate_name:
            query = query.filter(Certificate.certificate_name.ilike(f'%{certificate_name}%'))
        
        certificates = query.order_by(Certificate.upload_date.desc()).all()
        
        log_route_success('GET', 'Certificate', total_count=len(certificates))
        return jsonify({
            'certificates': [cert.to_dict() for cert in certificates],
            'total': len(certificates)
        })
    except Exception as e:
        log_route_error('GET', 'Certificate', error_message=str(e), error_code='FETCH_ERROR', exception=e)
        return jsonify({
            'error': 'Error fetching certificates',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('', methods=['POST'])
@jwt_required()
def create_certificate():
    """Create a new certificate"""
    try:
        log_route_entry('CREATE', 'Certificate', **{k: v for k, v in request.form.items()})
        # Check if request has file
        if 'certificate_file' not in request.files:
            log_route_error('CREATE', 'Certificate', error_message='No file provided', error_code='NO_FILE')
            return jsonify({
                'error': 'No file provided',
                'code': 'NO_FILE'
            }), 400
        
        file = request.files['certificate_file']
        if file.filename == '':
            return jsonify({
                'error': 'No file selected',
                'code': 'NO_FILE_SELECTED'
            }), 400
        
        if not allowed_file(file.filename):
            return jsonify({
                'error': f'File type not allowed. Allowed types: {", ".join(ALLOWED_EXTENSIONS)}',
                'code': 'INVALID_FILE_TYPE'
            }), 400
        
        # Get form data
        data = request.form
        emp_id = data.get('emp_id')
        certificate_name = data.get('certificate_name')
        
        if not emp_id or not certificate_name:
            return jsonify({
                'error': 'emp_id and certificate_name are required',
                'code': 'MISSING_REQUIRED_FIELDS'
            }), 400
        
        # Verify employee exists
        employee = Employee.query.get(emp_id)
        if not employee:
            return jsonify({
                'error': 'Employee not found',
                'code': 'EMPLOYEE_NOT_FOUND'
            }), 404
        
        # Upload file to Google Cloud Storage
        try:
            upload_result = gcs_manager.upload_file(file, folder_path="uploads/certificates")
            logger.info(f'File uploaded to GCS: {upload_result["public_url"]}')
        except Exception as e:
            logger.error(f'Failed to upload file to GCS: {str(e)}')
            return jsonify({
                'error': 'Failed to upload file to cloud storage',
                'code': 'UPLOAD_ERROR',
                'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
            }), 500
        
        # Create certificate record
        certificate = Certificate(
            emp_id=int(emp_id),
            certificate_name=certificate_name,
            certificate_url=upload_result['public_url'],  # Store GCS public URL
            file_name=secure_filename(file.filename),
            file_extension=upload_result['file_extension'],
            file_size=upload_result['file_size'],
            issued_by=data.get('issued_by'),
            certificate_number=data.get('certificate_number'),
            notes=data.get('notes')
        )
        
        # Handle expiry date
        if data.get('expiry_date'):
            try:
                certificate.expiry_date = datetime.strptime(data.get('expiry_date'), '%Y-%m-%d').date()
            except ValueError:
                return jsonify({
                    'error': 'Invalid expiry date format. Use YYYY-MM-DD',
                    'code': 'INVALID_DATE_FORMAT'
                }), 400
        
        db.session.add(certificate)
        db.session.commit()
        
        logger.info(f'Certificate {certificate.certificate_name} created successfully for employee {emp_id}')
        
        return jsonify({
            'message': 'Certificate uploaded successfully',
            'certificate': certificate.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error creating certificate: {str(e)}')
        return jsonify({
            'error': 'Error creating certificate',
            'code': 'CREATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/management', methods=['POST'])
@jwt_required()
@require_permission('certificate-add')
def create_certificate_management():
    """Create a new certificate for management (without file upload)"""
    try:
        data = request.get_json()
        logger.info(f'Received certificate management data: {data}')
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate required fields
        required_fields = ['certificate_name', 'certificate_category']
        for field in required_fields:
            if field not in data or not data[field]:
                logger.error(f'Missing required field: {field}. Available fields: {list(data.keys())}')
                return jsonify({
                    'error': f'{field} is required',
                    'code': 'MISSING_REQUIRED_FIELD'
                }), 400
        
        # Create certificate management record
        certificate = CertificateManagement(
            certificate_name=data['certificate_name'],
            certificate_category=data['certificate_category'],
            difficulty_level=data.get('difficulty_level', ''),
            issued_by=data.get('issued_by'),
            certificate_number=data.get('certificate_number')
        )
        
        # Handle dates
        if data.get('issue_date'):
            try:
                certificate.issue_date = datetime.strptime(data['issue_date'], '%Y-%m-%d').date()
            except ValueError:
                return jsonify({
                    'error': 'Invalid issue date format. Use YYYY-MM-DD',
                    'code': 'INVALID_DATE_FORMAT'
                }), 400
        
        if data.get('expiry_date'):
            try:
                certificate.expiry_date = datetime.strptime(data['expiry_date'], '%Y-%m-%d').date()
            except ValueError:
                return jsonify({
                    'error': 'Invalid expiry date format. Use YYYY-MM-DD',
                    'code': 'INVALID_DATE_FORMAT'
                }), 400
        
        db.session.add(certificate)
        db.session.commit()
        
        logger.info(f'Certificate {certificate.certificate_name} created successfully for management')
        
        # Log certificate creation
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for CERTIFICATE CREATE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for CERTIFICATE CREATE: {jwt_payload}")
        logger.info(f"Logging certificate creation for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Certificate Management",
                action_performed="CREATE",
                entity_id=certificate.certificate_id,
                entity_name=certificate.certificate_name,
                new_values=certificate.to_dict(),
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        return jsonify({
            'message': 'Certificate created successfully',
            'certificate': certificate.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error creating certificate for management: {str(e)}')
        return jsonify({
            'error': 'Error creating certificate',
            'code': 'CREATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/management', methods=['GET'])
@jwt_required()
def get_certificate_management():
    """Get certificate management records with pagination, search, and optional filtering"""
    try:
        from sqlalchemy import func, or_
        
        # Get pagination parameters
        limit = request.args.get('limit', type=int, default=None)
        offset = request.args.get('offset', type=int, default=0)
        
        # Get search parameter
        search = request.args.get('search', '').strip()
        
        # Query parameters for filtering (legacy single value filters)
        certificate_name = request.args.get('certificate_name')
        certificate_category = request.args.get('certificate_category')
        difficulty_level = request.args.get('difficulty_level')
        
        # New multi-value filter parameters
        parent_category = request.args.get('parent_category')  # Multiple values, comma-separated
        difficulty_levels = request.args.get('difficulty_levels')  # Multiple values, comma-separated
        
        query = CertificateManagement.query
        
        # Apply search filter (searches in certificate_name and issued_by)
        if search:
            search_term = f'%{search}%'
            # Build search conditions - handle NULL values for issued_by
            search_conditions = [
                CertificateManagement.certificate_name.ilike(search_term),
                CertificateManagement.issued_by.ilike(search_term)
            ]
            query = query.filter(or_(*search_conditions))
        
        # Legacy certificate_name filter (for backward compatibility)
        if certificate_name:
            query = query.filter(CertificateManagement.certificate_name.ilike(f'%{certificate_name}%'))
        
        # Apply parent_category filter (supports multiple values)
        if parent_category:
            parent_categories = [cat.strip() for cat in parent_category.split(',') if cat.strip()]
            if parent_categories:
                # Handle 'Others' special case - certificates with categories not in parent categories list
                if 'Others' in parent_categories:
                    parent_categories.remove('Others')
                    # For 'Others', we need to get all parent categories first
                    all_parent_categories = db.session.query(CertificateManagement.certificate_category).distinct().all()
                    all_parent_cat_list = [cat[0] for cat in all_parent_categories if cat[0]]
                    other_categories = [cat for cat in all_parent_cat_list if cat not in parent_categories]
                    if other_categories:
                        query = query.filter(CertificateManagement.certificate_category.in_(other_categories + parent_categories))
                    elif parent_categories:
                        query = query.filter(CertificateManagement.certificate_category.in_(parent_categories))
                else:
                    query = query.filter(CertificateManagement.certificate_category.in_(parent_categories))
        # Legacy certificate_category filter (for backward compatibility)
        elif certificate_category and certificate_category != 'All Categories':
            query = query.filter(CertificateManagement.certificate_category == certificate_category)
        
        # Apply difficulty_level filter (supports multiple values)
        if difficulty_levels:
            difficulty_list = [diff.strip() for diff in difficulty_levels.split(',') if diff.strip()]
            if difficulty_list:
                query = query.filter(CertificateManagement.difficulty_level.in_(difficulty_list))
        # Legacy difficulty_level filter (for backward compatibility)
        elif difficulty_level and difficulty_level != 'All Difficulties':
            query = query.filter(CertificateManagement.difficulty_level == difficulty_level)
        
        # Get total count (only if limit is provided, for pagination)
        total_count = None
        has_more = False
        if limit is not None:
            total_count = query.count()
            # Apply pagination
            certificates = query.order_by(CertificateManagement.created_at.desc()).offset(offset).limit(limit + 1).all()
            # Check if there are more records
            has_more = len(certificates) > limit
            if has_more:
                certificates = certificates[:limit]  # Remove the extra record
        else:
            # No pagination - return all (with safety limit for backward compatibility)
            certificates = query.order_by(CertificateManagement.created_at.desc()).limit(1000).all()
            total_count = len(certificates)
        
        return jsonify({
            'certificates': [cert.to_dict() for cert in certificates],
            'total': total_count if total_count is not None else len(certificates),
            'offset': offset,
            'limit': limit,
            'has_more': has_more
        })
    except Exception as e:
        logger.error(f'Error fetching certificate management records: {str(e)}')
        return jsonify({
            'error': 'Error fetching certificate management records',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/management/minimal', methods=['GET'])
@jwt_required()
def get_certificate_management_minimal():
    """Get certificates with only certificate_name field - OPTIMIZED for Analysis tab"""
    try:
        certificates = CertificateManagement.query.order_by(CertificateManagement.certificate_name).all()
        
        return jsonify({
            'certificates': [{'certificate_id': cert.certificate_id, 'certificate_name': cert.certificate_name} for cert in certificates],
            'total': len(certificates)
        })
    except Exception as e:
        logger.error(f'Error fetching minimal certificates: {str(e)}')
        return jsonify({
            'error': 'Error fetching certificates',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/management/<int:certificate_id>', methods=['PUT'])
@jwt_required()
@require_permission('certificate-edit')
def update_certificate_management(certificate_id):
    """Update a certificate management record"""
    try:
        certificate = CertificateManagement.query.get_or_404(certificate_id)
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Store old values for audit logging
        old_values = certificate.to_dict()
        
        # Update certificate fields
        for field, value in data.items():
            if hasattr(certificate, field) and field not in ['certificate_id', 'created_at', 'updated_at']:
                if field in ['issue_date', 'expiry_date']:
                    if value and value.strip():  # Check if value exists and is not just whitespace
                        try:
                            setattr(certificate, field, datetime.strptime(value, '%Y-%m-%d').date())
                        except ValueError:
                            return jsonify({
                                'error': 'Invalid date format. Use YYYY-MM-DD',
                                'code': 'INVALID_DATE_FORMAT'
                            }), 400
                    else:
                        # Set to None for empty or whitespace-only values
                        setattr(certificate, field, None)
                else:
                    setattr(certificate, field, value)
        
        db.session.commit()
        logger.info(f'Certificate management {certificate_id} updated successfully')
        
        # Log certificate update
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for CERTIFICATE EDIT: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for CERTIFICATE EDIT: {jwt_payload}")
        logger.info(f"Logging certificate edit for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Certificate Management",
                action_performed="EDIT",
                entity_id=certificate.certificate_id,
                entity_name=certificate.certificate_name,
                old_values=old_values,
                new_values=data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        return jsonify({
            'message': 'Certificate updated successfully',
            'certificate': certificate.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating certificate management {certificate_id}: {str(e)}')
        logger.error(f'Error type: {type(e).__name__}')
        logger.error(f'Error details: {str(e)}')
        return jsonify({
            'error': 'Error updating certificate',
            'code': 'UPDATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/management/<int:certificate_id>', methods=['DELETE'])
@jwt_required()
@require_permission('certificate-delete')
def delete_certificate_management(certificate_id):
    """Delete a certificate management record"""
    try:
        certificate = CertificateManagement.query.get_or_404(certificate_id)
        
        # Store certificate info for logging
        certificate_name = certificate.certificate_name
        certificate_data = certificate.to_dict()  # Capture data before deletion
        
        # Check if certificate has any employee assignments
        employee_certificates_count = EmployeeCertificate.query.filter_by(certificate_id=certificate_id).count()
        logger.info(f'Found {employee_certificates_count} employee certificate assignments for certificate {certificate_id}')
        
        # If certificate is assigned to employees, return a specific error
        if employee_certificates_count > 0:
            return jsonify({
                'error': f'Cannot delete certificate "{certificate_name}" because it is assigned to {employee_certificates_count} employee(s). Please remove the certificate from all employees first.',
                'code': 'CERTIFICATE_ASSIGNED_TO_EMPLOYEES',
                'assigned_count': employee_certificates_count,
                'certificate_name': certificate_name
            }), 400
        
        db.session.delete(certificate)
        db.session.commit()
        
        logger.info(f'Certificate management {certificate_id} ({certificate_name}) deleted successfully')
        
        # Log certificate deletion
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for CERTIFICATE DELETE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for CERTIFICATE DELETE: {jwt_payload}")
        logger.info(f"Logging certificate deletion for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Certificate Management",
                action_performed="DELETE",
                entity_id=certificate_id,
                entity_name=certificate_name,
                old_values=certificate_data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        return jsonify({
            'message': 'Certificate deleted successfully'
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error deleting certificate management {certificate_id}: {str(e)}')
        return jsonify({
            'error': 'Error deleting certificate',
            'code': 'DELETE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/<int:certificate_id>', methods=['GET'])
@jwt_required()
def get_certificate(certificate_id):
    """Get a specific certificate"""
    try:
        certificate = Certificate.query.get_or_404(certificate_id)
        return jsonify({
            'certificate': certificate.to_dict()
        })
    except Exception as e:
        logger.error(f'Error fetching certificate {certificate_id}: {str(e)}')
        return jsonify({
            'error': 'Error fetching certificate',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/<int:certificate_id>', methods=['PUT'])
@jwt_required()
def update_certificate(certificate_id):
    """Update a certificate"""
    try:
        certificate = Certificate.query.get_or_404(certificate_id)
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Update certificate fields
        for field, value in data.items():
            if hasattr(certificate, field) and field not in ['certificate_id', 'created_at', 'updated_at']:
                if field == 'expiry_date' and value:
                    try:
                        setattr(certificate, field, datetime.strptime(value, '%Y-%m-%d').date())
                    except ValueError:
                        return jsonify({
                            'error': 'Invalid expiry date format. Use YYYY-MM-DD',
                            'code': 'INVALID_DATE_FORMAT'
                        }), 400
                else:
                    setattr(certificate, field, value)
        
        db.session.commit()
        logger.info(f'Certificate {certificate_id} updated successfully')
        
        return jsonify({
            'message': 'Certificate updated successfully',
            'certificate': certificate.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating certificate {certificate_id}: {str(e)}')
        return jsonify({
            'error': 'Error updating certificate',
            'code': 'UPDATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/<int:certificate_id>', methods=['DELETE'])
@jwt_required()
def delete_certificate(certificate_id):
    """Delete a certificate"""
    try:
        certificate = Certificate.query.get_or_404(certificate_id)
        
        # Delete the file from Google Cloud Storage if it exists
        if certificate.certificate_url:
            try:
                # Extract blob path from GCS URL
                if 'storage.googleapis.com' in certificate.certificate_url:
                    # Extract path from GCS URL: https://storage.googleapis.com/bucket/path
                    url_parts = certificate.certificate_url.split('/')
                    if len(url_parts) >= 5:
                        blob_path = '/'.join(url_parts[4:])  # Everything after bucket name
                        gcs_manager.delete_file(blob_path)
                        logger.info(f'File deleted from GCS: {blob_path}')
                else:
                    # Fallback for local files (legacy support)
                    file_path = os.path.join(current_app.root_path, certificate.certificate_url.lstrip('/'))
                    if os.path.exists(file_path):
                        os.remove(file_path)
                        logger.info(f'Local file deleted: {file_path}')
            except Exception as e:
                logger.warning(f'Could not delete file {certificate.certificate_url}: {str(e)}')
        
        db.session.delete(certificate)
        db.session.commit()
        
        logger.info(f'Certificate {certificate_id} deleted successfully')
        
        return jsonify({
            'message': 'Certificate deleted successfully'
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error deleting certificate {certificate_id}: {str(e)}')
        return jsonify({
            'error': 'Error deleting certificate',
            'code': 'DELETE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/employee/<int:emp_id>', methods=['GET'])
@jwt_required()
def get_employee_certificates(emp_id):
    """Get all certificates for a specific employee"""
    try:
        # Verify employee exists
        employee = Employee.query.get(emp_id)
        if not employee:
            return jsonify({
                'error': 'Employee not found',
                'code': 'EMPLOYEE_NOT_FOUND'
            }), 404
        
        certificates = Certificate.query.filter_by(emp_id=emp_id).order_by(Certificate.upload_date.desc()).all()
        
        return jsonify({
            'certificates': [cert.to_dict() for cert in certificates],
            'total': len(certificates),
            'employee': {
                'id': employee.id,
                'name': f"{employee.first_name} {employee.last_name}",
                'email': employee.email
            }
        })
    except Exception as e:
        logger.error(f'Error fetching certificates for employee {emp_id}: {str(e)}')
        return jsonify({
            'error': 'Error fetching employee certificates',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/<int:certificate_id>/download', methods=['GET'])
@jwt_required()
def download_certificate(certificate_id):
    """Download a certificate file"""
    try:
        certificate = Certificate.query.get_or_404(certificate_id)
        
        # Check if file exists
        if not certificate.certificate_url:
            return jsonify({
                'error': 'Certificate file not found',
                'code': 'FILE_NOT_FOUND'
            }), 404
        
        # Handle Google Cloud Storage URLs
        if 'storage.googleapis.com' in certificate.certificate_url:
            try:
                # Extract blob path from GCS URL
                url_parts = certificate.certificate_url.split('/')
                if len(url_parts) >= 5:
                    blob_path = '/'.join(url_parts[4:])  # Everything after bucket name
                    file_content = gcs_manager.download_file(blob_path)
                    
                    if file_content is None:
                        return jsonify({
                            'error': 'Certificate file not found in cloud storage',
                            'code': 'FILE_NOT_FOUND'
                        }), 404
                    
                    # Create a temporary file-like object
                    from io import BytesIO
                    file_obj = BytesIO(file_content)
                    
                    return send_file(
                        file_obj,
                        as_attachment=True,
                        download_name=f"{certificate.certificate_name}.{certificate.file_extension}",
                        mimetype='application/octet-stream'
                    )
                else:
                    return jsonify({
                        'error': 'Invalid certificate URL format',
                        'code': 'INVALID_URL'
                    }), 400
            except Exception as e:
                logger.error(f'Error downloading from GCS: {str(e)}')
                return jsonify({
                    'error': 'Error downloading certificate from cloud storage',
                    'code': 'DOWNLOAD_ERROR'
                }), 500
        else:
            # Fallback for local files (legacy support)
            file_path = os.path.join(current_app.config['UPLOAD_FOLDER'], 'certificates', certificate.file_name)
            
            # Check if file exists on disk
            if not os.path.exists(file_path):
                return jsonify({
                    'error': 'Certificate file not found on disk',
                    'code': 'FILE_NOT_FOUND'
                }), 404
            
            # Send the file with proper headers for download
            return send_file(
                file_path,
                as_attachment=True,
                download_name=f"{certificate.certificate_name}.{certificate.file_extension}",
                mimetype='application/octet-stream'
            )
        
    except Exception as e:
        logger.error(f'Error downloading certificate {certificate_id}: {str(e)}')
        return jsonify({
            'error': 'Error downloading certificate',
            'code': 'DOWNLOAD_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

# Employee Certificate Management Endpoints

@certificate_bp.route('/employee-certificates', methods=['GET'])
@jwt_required()
def get_employee_certificate_assignments():
    """Get all employee certificate assignments with certificate details"""
    try:
        # Get employee certificate assignments with certificate details
        employee_certificates = db.session.query(EmployeeCertificate, CertificateManagement).join(
            CertificateManagement, EmployeeCertificate.certificate_id == CertificateManagement.certificate_id
        ).all()
        
        # Format the response
        assignments = []
        for ec, cert in employee_certificates:
            assignment_data = ec.to_dict()
            assignment_data['certificate'] = cert.to_dict()
            assignments.append(assignment_data)
        
        return jsonify({
            'employee_certificates': assignments
        }), 200
    except Exception as e:
        logger.error(f'Error fetching employee certificates: {str(e)}')
        return jsonify({
            'error': 'Error fetching employee certificates',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/employee-certificates/employee/<int:emp_id>', methods=['GET'])
@jwt_required()
def get_employee_certificate_assignments_by_employee(emp_id):
    """Get certificate assignments for a specific employee with certificate details"""
    try:
        # Get employee certificate assignments with certificate details
        employee_certificates = db.session.query(EmployeeCertificate, CertificateManagement).join(
            CertificateManagement, EmployeeCertificate.certificate_id == CertificateManagement.certificate_id
        ).filter(EmployeeCertificate.emp_id == emp_id).all()
        
        # Format the response
        assignments = []
        for ec, cert in employee_certificates:
            assignment_data = ec.to_dict()
            assignment_data['certificate'] = cert.to_dict()
            assignments.append(assignment_data)
        
        return jsonify({
            'employee_certificates': assignments,
            'total': len(assignments)
        }), 200
    except Exception as e:
        logger.error(f'Error fetching employee certificates for employee {emp_id}: {str(e)}')
        return jsonify({
            'error': 'Error fetching employee certificates',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/employee-certificates', methods=['POST'])
@jwt_required()
def assign_employee_certificate():
    """Assign a certificate to an employee with status"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate required fields
        if 'emp_id' not in data or 'certificate_id' not in data:
            return jsonify({
                'error': 'emp_id and certificate_id are required',
                'code': 'MISSING_REQUIRED_FIELD'
            }), 400
        
        # Check if assignment already exists
        existing = EmployeeCertificate.query.filter_by(
            emp_id=data['emp_id'],
            certificate_id=data['certificate_id']
        ).first()
        
        if existing:
            return jsonify({
                'error': 'Certificate already assigned to employee',
                'code': 'DUPLICATE_ASSIGNMENT'
            }), 400
        
        # Create new assignment with status
        employee_certificate = EmployeeCertificate(
            emp_id=data['emp_id'],
            certificate_id=data['certificate_id'],
            status=data.get('status', 'In-Progress'),
            start_date=datetime.strptime(data['start_date'], '%Y-%m-%d').date() if data.get('start_date') else None,
            expiry_date=datetime.strptime(data['expiry_date'], '%Y-%m-%d').date() if data.get('expiry_date') else None
        )
        
        db.session.add(employee_certificate)
        db.session.commit()
        
        logger.info(f'Certificate {data["certificate_id"]} assigned to employee {data["emp_id"]} with status {employee_certificate.status}')
        
        # Log audit action
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for Certificates CREATE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for Certificates CREATE: {jwt_payload}")
        logger.info(f"Logging Certificates creation for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Certificates",
                action_performed="CREATE",
                entity_id=employee_certificate.id,
                entity_name=f"Employee {data['emp_id']} -> Certificate {data['certificate_id']}",
                new_values=employee_certificate.to_dict(),
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        return jsonify({
            'message': 'Certificate assigned successfully',
            'certificate_status': employee_certificate.to_dict()
        }), 201
        
    except ValueError as e:
        db.session.rollback()
        logger.error(f'Invalid date format: {str(e)}')
        return jsonify({
            'error': 'Invalid date format. Use YYYY-MM-DD',
            'code': 'INVALID_DATE_FORMAT'
        }), 400
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error assigning certificate: {str(e)}')
        return jsonify({
            'error': 'Error assigning certificate',
            'code': 'ASSIGNMENT_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/employee-certificates/<int:assignment_id>', methods=['PUT'])
@jwt_required()
def update_employee_certificate_status(assignment_id):
    """Update certificate status for an employee"""
    try:
        employee_certificate = EmployeeCertificate.query.get_or_404(assignment_id)
        data = request.get_json()
        
        # Store old values for audit logging
        old_values = employee_certificate.to_dict()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Update certificate status fields
        if 'status' in data:
            employee_certificate.status = data['status']
        
        if 'start_date' in data:
            if data['start_date']:
                try:
                    employee_certificate.start_date = datetime.strptime(data['start_date'], '%Y-%m-%d').date()
                except ValueError:
                    return jsonify({
                        'error': 'Invalid start date format. Use YYYY-MM-DD',
                        'code': 'INVALID_DATE_FORMAT'
                    }), 400
            else:
                employee_certificate.start_date = None
        
        if 'expiry_date' in data:
            if data['expiry_date']:
                try:
                    employee_certificate.expiry_date = datetime.strptime(data['expiry_date'], '%Y-%m-%d').date()
                except ValueError:
                    return jsonify({
                        'error': 'Invalid expiry date format. Use YYYY-MM-DD',
                        'code': 'INVALID_DATE_FORMAT'
                    }), 400
            else:
                employee_certificate.expiry_date = None
        
        db.session.commit()
        
        logger.info(f'Certificate status updated for assignment {assignment_id}')
        
        # Log audit action
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for Certificates EDIT: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for Certificates EDIT: {jwt_payload}")
        logger.info(f"Logging Certificates edit for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Certificates",
                action_performed="EDIT",
                entity_id=assignment_id,
                entity_name=f"Employee {employee_certificate.emp_id} -> Certificate {employee_certificate.certificate_id}",
                old_values=old_values,
                new_values=data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        return jsonify({
            'message': 'Certificate status updated successfully',
            'certificate_status': employee_certificate.to_dict()
        }), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating certificate status: {str(e)}')
        return jsonify({
            'error': 'Error updating certificate status',
            'code': 'UPDATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/employee-certificates/<int:assignment_id>', methods=['DELETE'])
@jwt_required()
def delete_employee_certificate_status(assignment_id):
    """Delete certificate status for an employee"""
    try:
        employee_certificate = EmployeeCertificate.query.get_or_404(assignment_id)
        
        # Store data before deletion for audit logging
        employee_certificate_data = employee_certificate.to_dict()
        
        db.session.delete(employee_certificate)
        db.session.commit()
        
        logger.info(f'Certificate status deleted for assignment {assignment_id}')
        
        # Log audit action
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for Certificates DELETE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for Certificates DELETE: {jwt_payload}")
        logger.info(f"Logging Certificates deletion for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Certificates",
                action_performed="DELETE",
                entity_id=assignment_id,
                entity_name=f"Employee {employee_certificate.emp_id} -> Certificate {employee_certificate.certificate_id}",
                old_values=employee_certificate_data,
                user_name=user_name,
                user_email=user_email
            )
        except Exception as audit_error:
            logger.error(f"Error logging audit action: {str(audit_error)}")
            # Don't fail the main operation if audit logging fails
        
        return jsonify({
            'message': 'Certificate status deleted successfully'
        }), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error deleting certificate status: {str(e)}')
        return jsonify({
            'error': 'Error deleting certificate status',
            'code': 'DELETE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/employee-certificates/<int:emp_id>/<int:certificate_id>', methods=['DELETE'])
@jwt_required()
def unassign_employee_certificate(emp_id, certificate_id):
    """Unassign a certificate from an employee"""
    try:
        employee_certificate = EmployeeCertificate.query.filter_by(
            emp_id=emp_id,
            certificate_id=certificate_id
        ).first()
        
        if not employee_certificate:
            return jsonify({
                'error': 'Certificate assignment not found',
                'code': 'NOT_FOUND'
            }), 404
        
        db.session.delete(employee_certificate)
        db.session.commit()
        
        logger.info(f'Certificate {certificate_id} unassigned from employee {emp_id}')
        return jsonify({
            'message': 'Certificate unassigned successfully'
        }), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error unassigning certificate: {str(e)}')
        return jsonify({
            'error': 'Error unassigning certificate',
            'code': 'UNASSIGNMENT_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/employee-certificates/bulk', methods=['POST'])
@jwt_required()
def bulk_assign_employee_certificates():
    """Bulk assign/unassign certificates for an employee"""
    try:
        data = request.get_json()
        
        if not data or 'emp_id' not in data or 'certificate_assignments' not in data:
            return jsonify({
                'error': 'emp_id and certificate_assignments are required',
                'code': 'MISSING_REQUIRED_FIELD'
            }), 400
        
        emp_id = data['emp_id']
        assignments = data['certificate_assignments']  # {certificate_id: true/false}
        
        # Get current assignments for this employee
        current_assignments = EmployeeCertificate.query.filter_by(emp_id=emp_id).all()
        current_certificate_ids = {ec.certificate_id for ec in current_assignments}
        
        # Process assignments
        for certificate_id, is_assigned in assignments.items():
            certificate_id = int(certificate_id)
            
            if is_assigned and certificate_id not in current_certificate_ids:
                # Assign certificate
                employee_certificate = EmployeeCertificate(
                    emp_id=emp_id,
                    certificate_id=certificate_id
                )
                db.session.add(employee_certificate)
            elif not is_assigned and certificate_id in current_certificate_ids:
                # Unassign certificate
                employee_certificate = EmployeeCertificate.query.filter_by(
                    emp_id=emp_id,
                    certificate_id=certificate_id
                ).first()
                if employee_certificate:
                    db.session.delete(employee_certificate)
        
        db.session.commit()
        
        logger.info(f'Bulk updated certificate assignments for employee {emp_id}')
        return jsonify({
            'message': 'Certificate assignments updated successfully'
        }), 200
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error bulk updating certificate assignments: {str(e)}')
        return jsonify({
            'error': 'Error updating certificate assignments',
            'code': 'BULK_UPDATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/parent-categories', methods=['GET'])
@jwt_required()
def get_parent_certificate_categories():
    """Get unique parent certificate categories dynamically"""
    try:
        # Get all unique certificate_category values that are not null or empty
        parent_categories = db.session.query(CertificateManagement.certificate_category).filter(
            CertificateManagement.certificate_category.isnot(None),
            CertificateManagement.certificate_category != ''
        ).distinct().all()
        
        parent_list = [category[0] for category in parent_categories if category[0]]
        
        # Add predefined categories that should always be available
        predefined_categories = [
            'Web Development', 'Backend Development', 'Mobile Development', 
            'Database Management', 'Elastic', 'Networking', 'Security', 
            'Cloud Technologies', 'AI/ML', 'Data Science', 'Data Engineering', 
            'Data Visualization', 'Game Development', 'Blockchain', 'Cybersecurity'
        ]
        
        # Combine and deduplicate
        all_categories = list(set(predefined_categories + parent_list))
        all_categories.sort()  # Sort alphabetically
        
        return jsonify({
            'parent_categories': all_categories,
            'total': len(all_categories)
        })
    except Exception as e:
        logger.error(f'Error fetching parent certificate categories: {str(e)}')
        return jsonify({
            'error': 'Error fetching parent certificate categories',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@certificate_bp.route('/bulk-import', methods=['POST'])
@jwt_required()
@require_permission('matrix-import')
def bulk_import_certificates():
    """Bulk import employee certificates from Excel file"""
    try:
        # Check if this is an analysis request
        analyze_only = request.args.get('analyze', 'false').lower() == 'true'
        
        # Check if file is present
        if 'file' not in request.files:
            return jsonify({
                'error': 'No file provided',
                'code': 'NO_FILE'
            }), 400
        
        file = request.files['file']
        if file.filename == '':
            return jsonify({
                'error': 'No file selected',
                'code': 'NO_FILE_SELECTED'
            }), 400
        
        # Check file extension
        if not file.filename.lower().endswith(('.xlsx', '.xls')):
            return jsonify({
                'error': 'Only Excel files (.xlsx, .xls) are supported',
                'code': 'INVALID_FILE_TYPE'
            }), 400
        
        logger.info(f'Certificate bulk import started for file: {file.filename} (analyze_only: {analyze_only})')
        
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
        
        # Normalize column names (case-insensitive, remove spaces, handle variations)
        df.columns = df.columns.str.strip().str.lower().str.replace(' ', '_').str.replace('-', '_')
        
        # Map column names to expected keys (handle variations)
        column_mapping = {
            'employee_id': ['employee_id', 'emp_id', 'id', 'employeeid', 'empid', 'employee number'],
            'first_name': ['first_name', 'firstname', 'fname', 'first name', 'firstname'],
            'last_name': ['last_name', 'lastname', 'lname', 'last name', 'lastname'],
            'certificate_name': ['certificate_name', 'certificate', 'cert_name', 'certification_name', 'certification', 'cert_name', 'cert'],
            'category': ['category', 'certificate_category', 'cert_category', 'cert_category'],
            'difficulty_level': ['difficulty_level', 'difficulty', 'level', 'difficulty_level', 'difficultylevel'],
            'issued_by': ['issued_by', 'certificate_issued', 'issuer', 'issued_by', 'issuedby', 'certificate issued'],
            'status': ['status', 'certificate_status', 'cert_status'],
            'start_date': ['start_date', 'startdate', 'start date', 'start'],
            'end_date': ['end_date', 'enddate', 'expiry_date', 'expirydate', 'expiry', 'end_date', 'expiry date', 'end date']
        }
        
        # Find actual column names in the dataframe
        mapped_columns = {}
        for key, variations in column_mapping.items():
            for col in df.columns:
                if col in variations:
                    mapped_columns[key] = col
                    break
        
        # Check required columns
        required_columns = ['employee_id', 'first_name', 'last_name', 'certificate_name', 'category', 'status']
        missing_columns = [col for col in required_columns if col not in mapped_columns]
        
        if missing_columns:
            # Provide helpful mapping information
            mapped_info = {mapped_columns[k]: k for k in mapped_columns.keys()}
            return jsonify({
                'error': f'Missing required columns: {", ".join(missing_columns)}',
                'code': 'MISSING_COLUMNS',
                'available_columns': list(df.columns),
                'mapped_columns': mapped_info,
                'details': f'Found columns in file: {list(df.columns)}. Successfully mapped: {mapped_info}. Missing mappings: {", ".join(missing_columns)}. Please ensure your file has columns matching: {", ".join(required_columns)}'
            }), 400
        
        # Process and validate data
        processed_data = []
        warnings = []
        validation_errors = []
        
        for index, row in df.iterrows():
            row_num = index + 2  # +2 because index is 0-based and header is row 1
            
            try:
                # Extract data using mapped columns
                employee_id = str(row[mapped_columns['employee_id']]).strip() if pd.notna(row[mapped_columns['employee_id']]) else None
                first_name = str(row[mapped_columns['first_name']]).strip() if pd.notna(row[mapped_columns['first_name']]) else None
                last_name = str(row[mapped_columns['last_name']]).strip() if pd.notna(row[mapped_columns['last_name']]) else None
                certificate_name = str(row[mapped_columns['certificate_name']]).strip() if pd.notna(row[mapped_columns['certificate_name']]) else None
                category = str(row[mapped_columns['category']]).strip() if pd.notna(row[mapped_columns['category']]) else None
                status = str(row[mapped_columns['status']]).strip() if pd.notna(row[mapped_columns['status']]) else None
                
                # Optional fields
                difficulty_level = None
                if 'difficulty_level' in mapped_columns:
                    difficulty_val = row[mapped_columns['difficulty_level']]
                    if pd.notna(difficulty_val):
                        difficulty_level = str(difficulty_val).strip() or None
                
                issued_by = None
                if 'issued_by' in mapped_columns:
                    issued_val = row[mapped_columns['issued_by']]
                    if pd.notna(issued_val):
                        issued_by = str(issued_val).strip() or None
                
                start_date = None
                if 'start_date' in mapped_columns:
                    start_val = row[mapped_columns['start_date']]
                    if pd.notna(start_val):
                        try:
                            if isinstance(start_val, str):
                                # Try different date formats
                                for fmt in ['%Y-%m-%d', '%d/%m/%Y', '%d-%m-%Y', '%m/%d/%Y', '%m-%d-%Y']:
                                    try:
                                        start_date = datetime.strptime(start_val.strip(), fmt).date()
                                        break
                                    except:
                                        continue
                                if not start_date:
                                    # Try pandas to_datetime for other formats
                                    start_date = pd.to_datetime(start_val).date()
                            else:
                                # Handle pandas Timestamp or datetime objects
                                if hasattr(start_val, 'date'):
                                    start_date = start_val.date()
                                elif hasattr(start_val, 'to_pydatetime'):
                                    start_date = start_val.to_pydatetime().date()
                                else:
                                    start_date = pd.to_datetime(start_val).date()
                        except Exception as e:
                            warnings.append(f'Row {row_num}: Invalid start_date format "{start_val}", ignoring')
                
                end_date = None
                if 'end_date' in mapped_columns:
                    end_val = row[mapped_columns['end_date']]
                    if pd.notna(end_val):
                        try:
                            if isinstance(end_val, str):
                                # Try different date formats
                                for fmt in ['%Y-%m-%d', '%d/%m/%Y', '%d-%m-%Y', '%m/%d/%Y', '%m-%d-%Y']:
                                    try:
                                        end_date = datetime.strptime(end_val.strip(), fmt).date()
                                        break
                                    except:
                                        continue
                                if not end_date:
                                    # Try pandas to_datetime for other formats
                                    end_date = pd.to_datetime(end_val).date()
                            else:
                                # Handle pandas Timestamp or datetime objects
                                if hasattr(end_val, 'date'):
                                    end_date = end_val.date()
                                elif hasattr(end_val, 'to_pydatetime'):
                                    end_date = end_val.to_pydatetime().date()
                                else:
                                    end_date = pd.to_datetime(end_val).date()
                        except Exception as e:
                            warnings.append(f'Row {row_num}: Invalid end_date format "{end_val}", ignoring')
                
                # Validate required fields
                if not employee_id:
                    validation_errors.append(f'Row {row_num}: Employee ID is required')
                    continue
                if not first_name:
                    validation_errors.append(f'Row {row_num}: First Name is required')
                    continue
                # if not last_name:
                #     validation_errors.append(f'Row {row_num}: Last Name is required')
                #     continue
                if not certificate_name:
                    validation_errors.append(f'Row {row_num}: Certificate Name is required')
                    continue
                if not category:
                    validation_errors.append(f'Row {row_num}: Category is required')
                    continue
                if not status:
                    validation_errors.append(f'Row {row_num}: Status is required')
                    continue
                
                # Validate status
                if status.lower() not in ['completed', 'in-progress']:
                    # Normalize status
                    status_lower = status.lower()
                    if 'complete' in status_lower:
                        status = 'Completed'
                    elif 'progress' in status_lower or 'in progress' in status_lower:
                        status = 'In-Progress'
                    else:
                        validation_errors.append(f'Row {row_num}: Invalid status "{status}". Must be Completed or In-Progress')
                        continue
                
                processed_data.append({
                    'employee_id': employee_id,
                    'first_name': first_name,
                    'last_name': last_name,
                    'certificate_name': certificate_name,
                    'category': category,
                    'difficulty_level': difficulty_level,
                    'issued_by': issued_by,
                    'status': status,
                    'start_date': start_date,
                    'end_date': end_date,
                    'row_num': row_num
                })
                
            except Exception as e:
                validation_errors.append(f'Row {row_num}: Error processing row - {str(e)}')
                logger.error(f'Error processing row {row_num}: {str(e)}')
        
        if validation_errors:
            return jsonify({
                'error': 'Validation errors found in Excel file',
                'code': 'VALIDATION_ERRORS',
                'details': validation_errors,
                'valid_rows': len(processed_data),
                'total_rows': len(df),
                'warnings': warnings
            }), 400
        
        if not processed_data:
            return jsonify({
                'error': 'No valid data found in Excel file',
                'code': 'NO_VALID_DATA'
            }), 400
        
        # Analyze data for preview
        unique_certificates = {}
        assignments_count = len(processed_data)
        new_certificates_count = 0
        
        for item in processed_data:
            cert_key = (item['certificate_name'].lower(), item['category'].lower())
            if cert_key not in unique_certificates:
                unique_certificates[cert_key] = {
                    'certificate_name': item['certificate_name'],
                    'category': item['category'],
                    'difficulty_level': item['difficulty_level'],
                    'issued_by': item['issued_by']
                }
        
        # Check which certificates already exist
        existing_certificates = {}
        cert_names_lower = [cert['certificate_name'].lower() for cert in unique_certificates.values()]
        existing_certs = CertificateManagement.query.filter(
            db.func.lower(CertificateManagement.certificate_name).in_(cert_names_lower)
        ).all()
        for cert in existing_certs:
            existing_certificates[cert.certificate_name.lower()] = cert
        
        for cert_data in unique_certificates.values():
            if cert_data['certificate_name'].lower() not in existing_certificates:
                new_certificates_count += 1
        
        # Prepare analysis result with date strings for preview (all data)
        preview_data = []
        for item in processed_data:
            preview_item = {
                'employee_id': item['employee_id'],
                'first_name': item['first_name'],
                'last_name': item['last_name'],
                'certificate_name': item['certificate_name'],
                'category': item['category'],
                'status': item['status'],
                'difficulty_level': item['difficulty_level'] or '',
                'start_date': item['start_date'].isoformat() if item['start_date'] else '',
                'end_date': item['end_date'].isoformat() if item['end_date'] else ''
            }
            preview_data.append(preview_item)
        
        # Prepare analysis result
        analysis_result = {
            'total_rows': len(df),
            'valid_rows': len(processed_data),
            'new_certificates': new_certificates_count,
            'existing_certificates': len(unique_certificates) - new_certificates_count,
            'assignments': assignments_count,
            'warnings': warnings,
            'preview_data': preview_data
        }
        
        if analyze_only:
            return jsonify(analysis_result)
        
        # Perform actual import
        certificates_created = 0
        assignments_created = 0
        import_errors = []
        
        # Create or get certificates in management table
        certificate_map = {}  # Maps (cert_name_lower, category) to certificate_id
        for item in processed_data:
            cert_name = item['certificate_name']
            category = item['category']
            cert_key = (cert_name.lower(), category.lower())
            
            if cert_key not in certificate_map:
                # Check if certificate exists
                existing_cert = CertificateManagement.query.filter(
                    db.func.lower(CertificateManagement.certificate_name) == cert_name.lower(),
                    CertificateManagement.certificate_category == category
                ).first()
                
                if existing_cert:
                    certificate_map[cert_key] = existing_cert.certificate_id
                else:
                    # Create new certificate
                    new_cert = CertificateManagement(
                        certificate_name=cert_name,
                        certificate_category=category,
                        difficulty_level=item['difficulty_level'] or '',
                        issued_by=item['issued_by']
                    )
                    db.session.add(new_cert)
                    db.session.flush()  # Get the ID
                    certificate_map[cert_key] = new_cert.certificate_id
                    certificates_created += 1
        
        db.session.commit()
        
        # Get employee map by employee_id (employee_id is String field in Employee model)
        employee_ids = list(set([str(item['employee_id']).strip() for item in processed_data]))
        employees = Employee.query.filter(Employee.employee_id.in_(employee_ids)).all()
        employee_map = {emp.employee_id: emp.id for emp in employees}  # employee_id is already string
        
        # Create certificate assignments
        for item in processed_data:
            try:
                # Match employee_id as string (strip for matching)
                employee_id_key = str(item['employee_id']).strip()
                emp_id = employee_map.get(employee_id_key)
                if not emp_id:
                    import_errors.append(f'Row {item["row_num"]}: Employee ID {item["employee_id"]} not found')
                    continue
                
                cert_key = (item['certificate_name'].lower(), item['category'].lower())
                cert_id = certificate_map.get(cert_key)
                
                if not cert_id:
                    import_errors.append(f'Row {item["row_num"]}: Certificate {item["certificate_name"]} not found')
                    continue
                
                # Check if assignment already exists
                existing_assignment = EmployeeCertificate.query.filter_by(
                    emp_id=emp_id,
                    certificate_id=cert_id
                ).first()
                
                if existing_assignment:
                    # Update existing assignment
                    existing_assignment.status = item['status']
                    if item['start_date']:
                        existing_assignment.start_date = item['start_date']
                    if item['end_date']:
                        existing_assignment.expiry_date = item['end_date']
                else:
                    # Create new assignment
                    new_assignment = EmployeeCertificate(
                        emp_id=emp_id,
                        certificate_id=cert_id,
                        status=item['status'],
                        start_date=item['start_date'],
                        expiry_date=item['end_date']
                    )
                    db.session.add(new_assignment)
                    assignments_created += 1
                    
            except Exception as e:
                import_errors.append(f'Row {item["row_num"]}: Error - {str(e)}')
                logger.error(f'Error creating assignment for row {item["row_num"]}: {str(e)}')
        
        try:
            db.session.commit()
            
            # Log audit actions
            current_user_identity = get_jwt_identity()
            jwt_payload = get_jwt()
            user_name = jwt_payload.get('name', current_user_identity)
            user_email = jwt_payload.get('email', current_user_identity)
            
            if certificates_created > 0:
                try:
                    log_audit_action(
                        action_page="Certificate Management",
                        action_performed="BULK_IMPORT",
                        entity_id=None,
                        entity_name=f"{certificates_created} certificates",
                        new_values={'certificates_created': certificates_created},
                        user_name=user_name,
                        user_email=user_email
                    )
                except Exception as audit_error:
                    logger.error(f"Error logging audit action: {str(audit_error)}")
            
            logger.info(f'Certificate bulk import completed: {certificates_created} certificates created, {assignments_created} assignments created')
            
            return jsonify({
                'message': 'Bulk import completed successfully',
                'certificates_created': certificates_created,
                'assignments_created': assignments_created,
                'total_processed': len(processed_data),
                'errors': import_errors if import_errors else None
            })
            
        except Exception as e:
            db.session.rollback()
            logger.error(f'Error committing certificate import: {str(e)}')
            return jsonify({
                'error': 'Error importing certificates',
                'code': 'IMPORT_ERROR',
                'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
            }), 500
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error in bulk certificate import: {str(e)}')
        return jsonify({
            'error': 'Error processing certificate import',
            'code': 'PROCESSING_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500
