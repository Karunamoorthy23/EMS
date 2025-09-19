"""
Excel processing utility functions
"""
import pandas as pd
import datetime
import re
from decimal import Decimal
from database.models import Employee
from database.excel_column_mapping import (
    EXCEL_TO_DB_MAPPING, 
    SPECIAL_HANDLING_FIELDS, 
    VALIDATION_RULES
)

def parse_date(date_value):
    """Parse date from various formats"""
    if pd.isna(date_value) or date_value == '':
        return None
    
    try:
        if isinstance(date_value, str):
            # Try common date formats
            for fmt in ['%Y-%m-%d', '%d/%m/%Y', '%m/%d/%Y', '%d-%m-%Y', '%Y/%m/%d']:
                try:
                    return datetime.datetime.strptime(date_value.strip(), fmt).date()
                except ValueError:
                    continue
            # Try pandas date parsing
            return pd.to_datetime(date_value).date()
        elif hasattr(date_value, 'date'):
            return date_value.date()
        return None
    except:
        return None

def parse_numeric(value):
    """Parse numeric value"""
    if pd.isna(value) or value == '':
        return None
    
    try:
        if isinstance(value, str):
            # Remove any non-numeric characters except decimal point
            cleaned = ''.join(c for c in value if c.isdigit() or c == '.')
            return Decimal(cleaned) if cleaned else None
        return Decimal(str(value))
    except:
        return None

def parse_integer(value):
    """Parse integer value"""
    if pd.isna(value) or value == '':
        return None
    
    try:
        if isinstance(value, str):
            # Remove any non-numeric characters
            cleaned = ''.join(c for c in value if c.isdigit())
            return int(cleaned) if cleaned else None
        return int(value)
    except:
        return None

def parse_age_from_text(value):
    """Parse age from text format like '11 year(s) 10 month(s)' or '2 year(s)'"""
    if pd.isna(value) or value == '':
        return None
    
    try:
        if isinstance(value, str):
            # Check if it contains year/month text
            if 'year' in value.lower() or 'month' in value.lower():
                # Extract years and months from text
                years_match = re.search(r'(\d+)\s*year', value.lower())
                months_match = re.search(r'(\d+)\s*month', value.lower())
                
                years = int(years_match.group(1)) if years_match else 0
                months = int(months_match.group(1)) if months_match else 0
                
                # Convert to total months
                total_months = years * 12 + months
                
                # Convert months to years for age (assuming age should be in years)
                age_in_years = total_months / 12
                return int(age_in_years) if age_in_years > 0 else None
            else:
                # Try to extract just the number
                cleaned = ''.join(c for c in value if c.isdigit())
                return int(cleaned) if cleaned else None
        return int(value)
    except:
        return None

def parse_experience_from_text(value):
    """Parse experience from text format like '11 year(s) 10 month(s)' or '2 year(s)' and convert to months"""
    if pd.isna(value) or value == '':
        return None
    
    try:
        if isinstance(value, str):
            # Check if it contains year/month text
            if 'year' in value.lower() or 'month' in value.lower():
                # Extract years and months from text
                years_match = re.search(r'(\d+)\s*year', value.lower())
                months_match = re.search(r'(\d+)\s*month', value.lower())
                
                years = int(years_match.group(1)) if years_match else 0
                months = int(months_match.group(1)) if months_match else 0
                
                # Convert to total months
                total_months = years * 12 + months
                return Decimal(str(total_months))
            else:
                # Try to parse as a number and assume it's years, convert to months
                try:
                    years_value = float(value)
                    return Decimal(str(int(years_value * 12)))
                except:
                    return None
        # If it's already a number, assume it's years and convert to months
        return Decimal(str(int(float(value) * 12)))
    except:
        return None

def lookup_employee_by_name_or_id(value):
    """Look up employee by name or ID"""
    if pd.isna(value) or value == '':
        return None
    
    try:
        # First try to find by employee_id
        employee = Employee.query.filter_by(employee_id=str(value)).first()
        if employee:
            return employee.id
        
        # If not found, try to find by name (first_name + last_name)
        if isinstance(value, str):
            name_parts = value.strip().split()
            if len(name_parts) >= 2:
                first_name = name_parts[0]
                last_name = ' '.join(name_parts[1:])
                employee = Employee.query.filter_by(
                    first_name=first_name,
                    last_name=last_name
                ).first()
                if employee:
                    return employee.id
        
        return None
    except:
        return None

def resolve_manager_name(value):
    """Resolve manager name to manager ID"""
    if pd.isna(value) or value == '':
        return None
    
    try:
        # Try to find by name (first_name + last_name)
        if isinstance(value, str):
            name_parts = value.strip().split()
            if len(name_parts) >= 2:
                first_name = name_parts[0]
                last_name = ' '.join(name_parts[1:])
                employee = Employee.query.filter_by(
                    first_name=first_name,
                    last_name=last_name
                ).first()
                if employee:
                    return employee.id
        
        return None
    except:
        return None

def validate_employee_data(row_data, row_index):
    """Validate employee data according to validation rules"""
    errors = []
    
    for field, rules in VALIDATION_RULES.items():
        value = row_data.get(field)
        
        # Check required fields
        if rules.get('required') and (pd.isna(value) or value == ''):
            errors.append(f"Row {row_index + 2}: {field} is required")
            continue
        
        if pd.isna(value) or value == '':
            continue
        
        # Type validation
        if rules.get('type') == 'integer':
            try:
                int(value)
            except:
                errors.append(f"Row {row_index + 2}: {field} must be an integer")
        
        elif rules.get('type') == 'numeric':
            try:
                float(value)
            except:
                errors.append(f"Row {row_index + 2}: {field} must be a number")
        
        # Format validation
        if rules.get('format') == 'email':
            if '@' not in str(value):
                errors.append(f"Row {row_index + 2}: {field} must be a valid email address")
        
        # Length validation
        if rules.get('min_length') and len(str(value)) < rules['min_length']:
            errors.append(f"Row {row_index + 2}: {field} must be at least {rules['min_length']} characters")
        
        # Range validation
        if rules.get('min') is not None:
            try:
                num_value = float(value)
                if num_value < rules['min']:
                    errors.append(f"Row {row_index + 2}: {field} must be at least {rules['min']}")
            except:
                pass
        
        if rules.get('max') is not None:
            try:
                num_value = float(value)
                if num_value > rules['max']:
                    errors.append(f"Row {row_index + 2}: {field} must be at most {rules['max']}")
            except:
                pass
    
    return errors

def resolve_department_name_to_id(department_name):
    """Resolve department name to department_id"""
    try:
        from database.models import Department
        
        # Handle various forms of empty/null values including 'nan' string
        if (pd.isna(department_name) or 
            department_name == '' or 
            department_name is None or
            str(department_name).lower() in ['nan', 'none', 'null', '']):
            
            # Create or find the "NaN" department for employees with no department
            nan_dept = Department.query.filter_by(department_name='NaN').first()
            if nan_dept:
                return nan_dept.department_id
            else:
                # Create the "NaN" department if it doesn't exist
                nan_dept = Department(department_name='NaN')
                from database.models import db
                db.session.add(nan_dept)
                db.session.flush()  # Get the ID without committing
                return nan_dept.department_id
        
        # Clean and normalize the department name
        dept_name = str(department_name).strip()
        
        # Skip if the cleaned name is empty
        if not dept_name:
            # Use NaN department for empty names too
            nan_dept = Department.query.filter_by(department_name='NaN').first()
            if nan_dept:
                return nan_dept.department_id
            else:
                nan_dept = Department(department_name='NaN')
                from database.models import db
                db.session.add(nan_dept)
                db.session.flush()
                return nan_dept.department_id
            
        # Try to find existing department by name
        existing_dept = Department.query.filter_by(department_name=dept_name).first()
        if existing_dept:
            return existing_dept.department_id
        else:
            # Create new department if it doesn't exist
            new_dept = Department(department_name=dept_name)
            from database.models import db
            db.session.add(new_dept)
            db.session.flush()  # Get the ID without committing
            return new_dept.department_id
    except Exception as e:
        print(f"Error resolving department '{department_name}': {str(e)}")
        return None

def process_excel_data(df):
    """Process Excel data according to column mapping"""
    processed_data = []
    all_errors = []
    
    # Get the columns that exist in the Excel file
    excel_columns = df.columns.tolist()
    
    for row_index, row in df.iterrows():
        row_data = {}
        row_errors = []
        
        # Map Excel columns to database fields
        for excel_col, db_field in EXCEL_TO_DB_MAPPING.items():
            if excel_col in excel_columns:
                value = row[excel_col]
                
                # Apply special handling if needed
                if db_field in SPECIAL_HANDLING_FIELDS:
                    handler = SPECIAL_HANDLING_FIELDS[db_field]
                    if handler == 'parse_date':
                        value = parse_date(value)
                    elif handler == 'parse_numeric':
                        value = parse_numeric(value)
                    elif handler == 'parse_integer':
                        value = parse_integer(value)
                    elif handler == 'parse_age_from_text':
                        value = parse_age_from_text(value)
                    elif handler == 'parse_experience_from_text':
                        value = parse_experience_from_text(value)
                    elif handler == 'lookup_employee_by_name_or_id':
                        value = lookup_employee_by_name_or_id(value)
                    elif handler == 'resolve_manager_name':
                        value = resolve_manager_name(value)
                
                row_data[db_field] = value
        
        # Set default values for optional fields if missing
        if not row_data.get('employee_status'):
            row_data['employee_status'] = 'Active'
        
        # Handle department resolution - if department is provided, resolve to department_id
        if row_data.get('department') and not row_data.get('department_id'):
            department_id = resolve_department_name_to_id(row_data['department'])
            if department_id:
                row_data['department_id'] = department_id
                # If the original department was 'nan' or empty, set the department name to 'NaN'
                if (pd.isna(row_data['department']) or 
                    row_data['department'] == '' or 
                    row_data['department'] is None or
                    str(row_data['department']).lower() in ['nan', 'none', 'null', '']):
                    row_data['department'] = 'NaN'
            else:
                # This should rarely happen now since we create departments as needed
                row_errors.append(f"Row {row_index + 2}: Could not resolve department '{row_data['department']}'")
        
        # Validate the row data
        validation_errors = validate_employee_data(row_data, row_index)
        row_errors.extend(validation_errors)
        
        if not row_errors:
            processed_data.append(row_data)
        else:
            all_errors.extend(row_errors)
    
    return processed_data, all_errors


