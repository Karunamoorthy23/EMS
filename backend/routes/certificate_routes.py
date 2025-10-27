"""
Certificate management routes
"""
from flask import Blueprint, request, jsonify, current_app, send_file, abort
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
import logging
import os
import uuid
from datetime import datetime, date
from werkzeug.utils import secure_filename
from database.models import db, Certificate, CertificateManagement, Employee, EmployeeCertificate
from utils.gcs_utils import gcs_manager
from utils.audit_utils import log_audit_action
from middlewares.permission_middleware import require_permission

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
        # Query parameters for filtering
        emp_id = request.args.get('emp_id')
        certificate_name = request.args.get('certificate_name')
        
        query = Certificate.query
        
        if emp_id:
            query = query.filter(Certificate.emp_id == emp_id)
        
        if certificate_name:
            query = query.filter(Certificate.certificate_name.ilike(f'%{certificate_name}%'))
        
        certificates = query.order_by(Certificate.upload_date.desc()).all()
        
        return jsonify({
            'certificates': [cert.to_dict() for cert in certificates],
            'total': len(certificates)
        })
    except Exception as e:
        logger.error(f'Error fetching certificates: {str(e)}')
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
        # Check if request has file
        if 'certificate_file' not in request.files:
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
        required_fields = ['certificate_name', 'certificate_category', 'difficulty_level']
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
            difficulty_level=data['difficulty_level'],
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
    """Get all certificate management records with optional filtering"""
    try:
        # Query parameters for filtering
        certificate_name = request.args.get('certificate_name')
        certificate_category = request.args.get('certificate_category')
        difficulty_level = request.args.get('difficulty_level')
        
        query = CertificateManagement.query
        
        if certificate_name:
            query = query.filter(CertificateManagement.certificate_name.ilike(f'%{certificate_name}%'))
        
        if certificate_category and certificate_category != 'All Categories':
            query = query.filter(CertificateManagement.certificate_category == certificate_category)
        
        if difficulty_level and difficulty_level != 'All Difficulties':
            query = query.filter(CertificateManagement.difficulty_level == difficulty_level)
        
        certificates = query.order_by(CertificateManagement.created_at.desc()).all()
        
        return jsonify({
            'certificates': [cert.to_dict() for cert in certificates],
            'total': len(certificates)
        })
    except Exception as e:
        logger.error(f'Error fetching certificate management records: {str(e)}')
        return jsonify({
            'error': 'Error fetching certificate management records',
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
            status=data.get('status', 'Not Started'),
            start_date=datetime.strptime(data['start_date'], '%Y-%m-%d').date() if data.get('start_date') else None,
            expiry_date=datetime.strptime(data['expiry_date'], '%Y-%m-%d').date() if data.get('expiry_date') else None
        )
        
        db.session.add(employee_certificate)
        db.session.commit()
        
        logger.info(f'Certificate {data["certificate_id"]} assigned to employee {data["emp_id"]} with status {employee_certificate.status}')
        
        # Log audit action
        current_user_identity = get_jwt_identity()
        logger.info(f"Current user identity for CERTIFICATE MATRIX CREATE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for CERTIFICATE MATRIX CREATE: {jwt_payload}")
        logger.info(f"Logging certificate matrix creation for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Certificate Matrix",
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
        logger.info(f"Current user identity for CERTIFICATE MATRIX EDIT: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for CERTIFICATE MATRIX EDIT: {jwt_payload}")
        logger.info(f"Logging certificate matrix edit for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Certificate Matrix",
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
        logger.info(f"Current user identity for CERTIFICATE MATRIX DELETE: {current_user_identity}")
        
        # Get user info from JWT payload
        jwt_payload = get_jwt()
        user_name = jwt_payload.get('name', current_user_identity)
        user_email = jwt_payload.get('email', current_user_identity)
        
        logger.info(f"JWT payload for CERTIFICATE MATRIX DELETE: {jwt_payload}")
        logger.info(f"Logging certificate matrix deletion for user: {user_name} ({user_email})")
        
        try:
            log_audit_action(
                action_page="Certificate Matrix",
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
