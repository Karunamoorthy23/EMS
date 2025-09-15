"""
Employee management routes
"""
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
import pandas as pd
import logging
from database.models import db, Employee
from utils.excel_utils import process_excel_data

logger = logging.getLogger(__name__)
employee_bp = Blueprint('employees', __name__)

@employee_bp.route('/bulk-import', methods=['POST'])
@jwt_required()
def bulk_import_employees():
    """Bulk import employees from Excel file"""
    try:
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
        
        logger.info(f'Bulk import started for file: {file.filename}')
        
        # Read Excel file
        try:
            # Try different engines based on file extension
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
        processed_data, validation_errors = process_excel_data(df)
        
        if validation_errors:
            return jsonify({
                'error': 'Validation errors found',
                'code': 'VALIDATION_ERRORS',
                'details': validation_errors,
                'valid_rows': len(processed_data),
                'total_rows': len(df)
            }), 400
        
        if not processed_data:
            return jsonify({
                'error': 'No valid data found in Excel file',
                'code': 'NO_VALID_DATA'
            }), 400
        
        # Import employees to database
        imported_count = 0
        skipped_count = 0
        import_errors = []
        
        for employee_data in processed_data:
            try:
                # Check if employee already exists
                existing_employee = None
                if employee_data.get('employee_id'):
                    existing_employee = Employee.query.filter_by(
                        employee_id=employee_data['employee_id']
                    ).first()
                elif employee_data.get('email'):
                    existing_employee = Employee.query.filter_by(
                        email=employee_data['email']
                    ).first()
                
                if existing_employee:
                    skipped_count += 1
                    continue
                
                # Create new employee
                employee = Employee(**employee_data)
                db.session.add(employee)
                imported_count += 1
                
            except Exception as e:
                logger.error(f'Error importing employee: {str(e)}')
                import_errors.append(f"Error importing employee: {str(e)}")
                continue
        
        # Commit all changes
        try:
            db.session.commit()
            logger.info(f'Bulk import completed: {imported_count} imported, {skipped_count} skipped')
            
            return jsonify({
                'message': 'Bulk import completed successfully',
                'imported_count': imported_count,
                'skipped_count': skipped_count,
                'total_processed': len(processed_data),
                'errors': import_errors if import_errors else None
            })
            
        except Exception as e:
            db.session.rollback()
            logger.error(f'Database error during bulk import: {str(e)}')
            return jsonify({
                'error': 'Database error during import',
                'code': 'DATABASE_ERROR',
                'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
            }), 500
        
    except Exception as e:
        logger.error(f'Bulk import error: {str(e)}')
        return jsonify({
            'error': 'Internal server error during bulk import',
            'code': 'BULK_IMPORT_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_bp.route('', methods=['POST'])
@jwt_required()
def create_employee():
    """Create a new employee"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Validate required fields
        required_fields = ['first_name', 'last_name', 'email', 'employee_id']
        for field in required_fields:
            if not data.get(field):
                return jsonify({
                    'error': f'{field} is required',
                    'code': 'MISSING_FIELD'
                }), 400
        
        # Check if employee with same email or employee_id already exists
        existing_employee = Employee.query.filter(
            (Employee.email == data['email']) | 
            (Employee.employee_id == data['employee_id'])
        ).first()
        
        if existing_employee:
            return jsonify({
                'error': 'Employee with this email or employee ID already exists',
                'code': 'DUPLICATE_EMPLOYEE'
            }), 400
        
        # Create new employee
        employee = Employee(**data)
        db.session.add(employee)
        db.session.commit()
        
        logger.info(f'Employee {employee.employee_id} created successfully')
        
        return jsonify({
            'message': 'Employee created successfully',
            'employee': employee.to_dict()
        }), 201
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error creating employee: {str(e)}')
        return jsonify({
            'error': 'Error creating employee',
            'code': 'CREATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_bp.route('', methods=['GET'])
@jwt_required()
def get_employees():
    """Get all employees"""
    try:
        employees = Employee.query.all()
        return jsonify({
            'employees': [employee.to_dict() for employee in employees],
            'total': len(employees)
        })
    except Exception as e:
        logger.error(f'Error fetching employees: {str(e)}')
        return jsonify({
            'error': 'Error fetching employees',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_bp.route('/<int:employee_id>', methods=['GET'])
@jwt_required()
def get_employee(employee_id):
    """Get a specific employee by ID"""
    try:
        employee = Employee.query.get_or_404(employee_id)
        return jsonify({
            'employee': employee.to_dict()
        })
    except Exception as e:
        logger.error(f'Error fetching employee {employee_id}: {str(e)}')
        return jsonify({
            'error': 'Employee not found',
            'code': 'EMPLOYEE_NOT_FOUND',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 404

@employee_bp.route('/roles', methods=['GET'])
@jwt_required()
def get_employee_roles():
    """Get unique employee roles/designations"""
    try:
        # Get unique designations from employees table
        roles = db.session.query(Employee.designation).filter(
            Employee.designation.isnot(None),
            Employee.designation != ''
        ).distinct().all()
        
        # Extract role names and sort them
        role_list = sorted([role[0] for role in roles if role[0]])
        
        return jsonify({
            'roles': role_list,
            'total': len(role_list)
        })
    except Exception as e:
        logger.error(f'Error fetching employee roles: {str(e)}')
        return jsonify({
            'error': 'Error fetching employee roles',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_bp.route('/locations', methods=['GET'])
@jwt_required()
def get_work_locations():
    """Get unique work locations from work_location_state field"""
    try:
        # Get unique work locations from employees table
        locations = db.session.query(Employee.work_location_state).filter(
            Employee.work_location_state.isnot(None),
            Employee.work_location_state != ''
        ).distinct().all()
        
        # Extract location names and sort them alphabetically
        location_list = sorted([location[0] for location in locations if location[0]], key=str.lower)
        
        return jsonify({
            'locations': location_list,
            'total': len(location_list)
        })
    except Exception as e:
        logger.error(f'Error fetching work locations: {str(e)}')
        return jsonify({
            'error': 'Error fetching work locations',
            'code': 'FETCH_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_bp.route('/<int:employee_id>', methods=['PUT'])
@jwt_required()
def update_employee(employee_id):
    """Update an employee"""
    try:
        employee = Employee.query.get_or_404(employee_id)
        data = request.get_json()
        
        if not data:
            return jsonify({
                'error': 'No data provided',
                'code': 'NO_DATA'
            }), 400
        
        # Update employee fields
        for field, value in data.items():
            if hasattr(employee, field) and field != 'id':
                setattr(employee, field, value)
        
        db.session.commit()
        logger.info(f'Employee {employee_id} updated successfully')
        
        return jsonify({
            'message': 'Employee updated successfully',
            'employee': employee.to_dict()
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error updating employee {employee_id}: {str(e)}')
        return jsonify({
            'error': 'Error updating employee',
            'code': 'UPDATE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500

@employee_bp.route('/<int:employee_id>', methods=['DELETE'])
@jwt_required()
def delete_employee(employee_id):
    """Delete an employee"""
    try:
        employee = Employee.query.get_or_404(employee_id)
        
        # Store employee info for logging
        employee_name = f"{employee.first_name} {employee.last_name}"
        
        db.session.delete(employee)
        db.session.commit()
        
        logger.info(f'Employee {employee_id} ({employee_name}) deleted successfully')
        
        return jsonify({
            'message': 'Employee deleted successfully',
            'deleted_employee_id': employee_id
        })
        
    except Exception as e:
        db.session.rollback()
        logger.error(f'Error deleting employee {employee_id}: {str(e)}')
        return jsonify({
            'error': 'Error deleting employee',
            'code': 'DELETE_ERROR',
            'details': str(e) if request.environ.get('FLASK_ENV') == 'development' else None
        }), 500