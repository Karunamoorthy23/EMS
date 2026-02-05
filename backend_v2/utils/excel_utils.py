"""
Excel processing utility functions
"""
import pandas as pd
import datetime
import re
import math
from decimal import Decimal
from backend_v2.database.models import Employee
from backend_v2.database.excel_column_mapping import (
    EXCEL_TO_DB_MAPPING, 
    SPECIAL_HANDLING_FIELDS, 
    VALIDATION_RULES
)

def parse_date(date_value):
    """
    Parse date from various formats.
    Supported formats:
    - DD-MM-YYYY (e.g., 01-08-2025)
    - DD/MM/YYYY (e.g., 01/08/2025)
    - YYYY-MM-DD (e.g., 2025-08-01)
    - MM/DD/YYYY (e.g., 08/01/2025)
    - And others (via pandas auto-parsing)
    - Excel datetime objects (pandas Timestamp)
    """
    if pd.isna(date_value) or date_value == '':
        return None
    
    try:
        # Handle pandas Timestamp objects (common when reading Excel dates)
        if isinstance(date_value, pd.Timestamp):
            return date_value.date()
        
        # Handle datetime objects
        if isinstance(date_value, datetime.datetime):
            return date_value.date()
        
        # Handle date objects (already parsed)
        if isinstance(date_value, datetime.date):
            return date_value
        
        if isinstance(date_value, str):
            date_str = date_value.strip()
            if not date_str or date_str.lower() in ['nan', 'none', 'null', '']:
                return None
            
            # Try common date formats in order of preference
            # Prioritize DD-MM-YYYY and DD/MM/YYYY as they're common in many regions
            formats = [
                '%d-%m-%Y',   # DD-MM-YYYY (e.g., 01-08-2025)
                '%d/%m/%Y',   # DD/MM/YYYY (e.g., 01/08/2025)
                '%Y-%m-%d',   # YYYY-MM-DD (e.g., 2025-08-01) - ISO format
                '%m/%d/%Y',   # MM/DD/YYYY (e.g., 08/01/2025) - US format
                '%Y/%m/%d',   # YYYY/MM/DD (e.g., 2025/08/01)
                '%d.%m.%Y',   # DD.MM.YYYY (e.g., 01.08.2025)
                '%Y.%m.%d',   # YYYY.MM.DD (e.g., 2025.08.01)
            ]
            
            for fmt in formats:
                try:
                    return datetime.datetime.strptime(date_str, fmt).date()
                except ValueError:
                    continue
            
            # If explicit formats fail, try pandas intelligent date parsing
            # This handles Excel date serial numbers and other formats
            try:
                parsed = pd.to_datetime(date_str, dayfirst=True)
                if isinstance(parsed, pd.Timestamp):
                    return parsed.date()
                return parsed
            except:
                try:
                    parsed = pd.to_datetime(date_str)
                    if isinstance(parsed, pd.Timestamp):
                        return parsed.date()
                    return parsed
                except:
                    pass
                    
            # If all parsing fails, return None
            print(f"Warning: Could not parse date string '{date_str}'")
            return None
        elif hasattr(date_value, 'date'):
            # Already a date/datetime object
            return date_value.date()
        
        # Try to convert numeric values (Excel date serial numbers)
        try:
            if isinstance(date_value, (int, float)):
                # Excel date serial number (days since 1900-01-01)
                if 1 <= date_value <= 100000:  # Reasonable date range
                    excel_epoch = datetime.datetime(1899, 12, 30)  # Excel epoch
                    date_obj = excel_epoch + datetime.timedelta(days=int(date_value))
                    return date_obj.date()
        except:
            pass
        
        return None
    except Exception as e:
        # Log the error for debugging but don't fail
        print(f"Error parsing date '{date_value}' (type: {type(date_value)}): {str(e)}")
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

def parse_age_simple(value):
    """Parse age value exactly as it comes in - no complex processing"""
    if pd.isna(value) or value == '':
        return None
    
    try:
        # Handle spaces around decimal point (e.g., "26 . 5" -> "26.5")
        if isinstance(value, str):
            # Remove spaces around decimal point
            cleaned_value = value.replace(' . ', '.').replace(' .', '.').replace('. ', '.')
            float_value = float(cleaned_value)
        else:
            float_value = float(value)
        return float_value
    except:
        return None

def parse_experience_simple(value):
    """Parse experience value exactly as it comes in - no complex processing or conversion"""
    if pd.isna(value) or value == '':
        return None
    
    try:
        # Check if value is a date/datetime object (Excel might have formatted it as date)
        if isinstance(value, (datetime.datetime, datetime.date)):
            # If it's a date object, check if it looks like a mis-formatted number
            # For example, "3.3" might be interpreted as March 3, 2025
            # If the year is recent (2020-2030) and month/day are reasonable for experience values,
            # it's likely a mis-formatted number
            if hasattr(value, 'year') and hasattr(value, 'month') and hasattr(value, 'day'):
                year = value.year
                month = value.month
                day = value.day
                
                # Check if this looks like a mis-formatted number (e.g., 3.3 -> 3/3/2025, 12.5 -> 12/5/2025)
                # Reasonable experience values are typically 0-50 years
                # If year is recent (2020-2030) and month <= 12 and day <= 12, it might be a mis-formatted number
                if 2020 <= year <= 2030 and 1 <= month <= 12 and 0 <= day <= 12:
                    # Reconstruct the number from month.day (e.g., 3/3 -> 3.3, 12/5 -> 12.5)
                    if day > 0:
                        # Use month.day format (e.g., 3.3 for March 3, 12.5 for December 5)
                        reconstructed = float(f"{month}.{day}")
                    else:
                        # If day is 0, just use month
                        reconstructed = float(month)
                    
                    # Validate: experience should be reasonable (0-50 years typically)
                    if 0 <= reconstructed <= 50:
                        return reconstructed
                
                # If it's a date but doesn't match the pattern above, it's likely a real date
                # Return None as this is not a valid experience value
                return None
        
        # Handle string values
        if isinstance(value, str):
            # Remove spaces around decimal point (e.g., "26 . 5" -> "26.5")
            cleaned_value = value.replace(' . ', '.').replace(' .', '.').replace('. ', '.')
            
            # Check if it's a date string that might be a mis-formatted number
            # Try to parse as date first
            try:
                parsed_date = parse_date(cleaned_value)
                if parsed_date:
                    # If it parsed as a date, check if it looks like a mis-formatted number
                    if 2020 <= parsed_date.year <= 2030 and 1 <= parsed_date.month <= 12 and 0 <= parsed_date.day <= 12:
                        if parsed_date.day > 0:
                            reconstructed = float(f"{parsed_date.month}.{parsed_date.day}")
                        else:
                            reconstructed = float(parsed_date.month)
                        if 0 <= reconstructed <= 50:
                            return reconstructed
                    # Otherwise, it's a real date, not an experience value
                    return None
            except:
                pass
            
            # Try to parse as float
            float_value = float(cleaned_value)
        else:
            # For numeric values, check if it's a date serial number
            # Excel date serial numbers are typically > 1 and < 100000 for reasonable dates
            # But experience values should be 0-50 typically
            numeric_value = float(value)
            
            # If the value is very large (> 1000), it's likely a date serial number, not experience
            if numeric_value > 1000:
                return None
            
            float_value = numeric_value
        
        # Validate: experience should be reasonable (0-50 years typically)
        if 0 <= float_value <= 50:
            return float_value
        else:
            # Value is out of reasonable range for experience
            return None
            
    except Exception as e:
        # Log the error for debugging
        print(f"Error parsing experience value '{value}': {str(e)}")
        return None

def calculate_current_experience(date_of_joining):
    """
    Calculate current experience from date of joining.
    Format: years.months (e.g., 6 months = 0.06, 1 year 1 month = 1.01, 2 years 11 months = 2.11)
    
    Args:
        date_of_joining: Date object or None
        
    Returns:
        float: Experience in years with decimal months (years.months format), or None if date is invalid
    """
    if not date_of_joining:
        return None
    
    try:
        # Ensure we have a date object
        if isinstance(date_of_joining, str):
            date_of_joining = parse_date(date_of_joining)
        
        if not date_of_joining:
            return None
        
        # Get current date
        today = datetime.date.today()
        
        # Calculate the difference
        if date_of_joining > today:
            # Future date, return 0
            return 0.0
        
        # Calculate years and months difference more accurately
        years = today.year - date_of_joining.year
        months = today.month - date_of_joining.month
        
        # Adjust if current month is before joining month (same year)
        if months < 0:
            years -= 1
            months += 12
        
        # Adjust if current day is before joining day (haven't completed current month)
        # Only subtract if we haven't reached the same day in the current month
        if today.day < date_of_joining.day:
            months -= 1
            # If months went negative, borrow from years
            if months < 0:
                years -= 1
                months += 12
        
        # Ensure non-negative
        if years < 0:
            return 0.0
        if months < 0:
            months = 0
        
        # Debug logging with detailed calculation
        print(f"Debug calculate_current_experience:")
        print(f"  hire_date={date_of_joining} (year={date_of_joining.year}, month={date_of_joining.month}, day={date_of_joining.day})")
        print(f"  today={today} (year={today.year}, month={today.month}, day={today.day})")
        print(f"  years={years}, months={months}, experience={years + (months / 100.0)}")
        
        # Format as years.months (e.g., 6 months = 0.06, 1 year 1 month = 1.01, 2 years 11 months = 2.11)
        # Divide by 100 to get two-digit month representation (00-11 months)
        # This ensures: 6 months = 0.06, 1 year 1 month = 1.01, 2 years 11 months = 2.11
        experience = years + (months / 100.0)
        
        # Round to 2 decimal places
        return round(experience, 2)
    except Exception as e:
        print(f"Error calculating current experience: {str(e)}")
        return None

def calculate_age(date_of_birth):
    """
    Calculate age from date of birth.
    
    Args:
        date_of_birth: Date object or None
        
    Returns:
        float: Age in years with decimal months, or None if date is invalid
    """
    if not date_of_birth:
        return None
    
    try:
        # Ensure we have a date object
        if isinstance(date_of_birth, str):
            date_of_birth = parse_date(date_of_birth)
        
        if not date_of_birth:
            return None
        
        # Get current date
        today = datetime.date.today()
        
        # Calculate age
        if date_of_birth > today:
            # Future date, return None
            return None
        
        # Calculate years and months
        years = today.year - date_of_birth.year
        months = today.month - date_of_birth.month
        
        # Adjust if current month is before birth month
        if months < 0:
            years -= 1
            months += 12
        
        # Adjust if current day is before birth day
        if today.day < date_of_birth.day:
            months -= 1
            if months < 0:
                years -= 1
                months += 12
        
        # Format as years.months (e.g., 26 years 6 months = 26.06, 20 years 11 months = 20.11)
        # Divide by 100 to get two-digit month representation
        age = years + (months / 100.0)
        
        # Round to 2 decimal places
        return round(age, 2)
    except Exception as e:
        print(f"Error calculating age: {str(e)}")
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

def resolve_manager_employee_id(value):
    """
    Resolve reporting manager employee_id to database employee.id
    
    Handles two formats:
    1. Just employee_id: "SQSHFT001" -> extracts "SQSHFT001"
    2. Name + employee_id: "Aananth Solaiyappan SQSHFT001" -> extracts "SQSHFT001" (last word)
    
    This is more efficient than name-based lookup as employee_id is indexed and unique.
    """
    if pd.isna(value) or value == '':
        return None
    
    try:
        # Convert to string and strip whitespace
        value_str = str(value).strip()
        if not value_str or value_str.lower() in ['nan', 'none', 'null', '']:
            return None
        
        # Extract employee_id from the string
        # If the string contains multiple words, take the last word as employee_id
        # Example: "Aananth Solaiyappan SQSHFT001" -> "SQSHFT001"
        parts = value_str.split()
        if len(parts) > 1:
            # Multiple words - take the last word as employee_id
            employee_id_str = parts[-1].strip()
        else:
            # Single word - use it as employee_id
            employee_id_str = value_str.strip()
        
        if not employee_id_str:
            return None
        
        # Look up employee by employee_id (this should be fast as employee_id is indexed)
        employee = Employee.query.filter_by(employee_id=employee_id_str).first()
        if employee:
            print(f"Successfully resolved manager: '{value_str}' -> employee_id '{employee_id_str}' -> db_id {employee.id}")
            return employee.id
        
        # If not found with last word, try the whole string as employee_id (in case it's just an ID)
        if employee_id_str != value_str:
            employee = Employee.query.filter_by(employee_id=value_str).first()
            if employee:
                print(f"Successfully resolved manager: '{value_str}' -> employee_id '{value_str}' -> db_id {employee.id}")
                return employee.id
        
        # If not found, return None (don't fail the import, just set manager to None)
        print(f"Warning: Reporting manager with employee_id '{employee_id_str}' (extracted from '{value_str}') not found in database")
        return None
    except Exception as e:
        print(f"Error resolving manager employee_id '{value}': {str(e)}")
        import traceback
        traceback.print_exc()
        return None

def resolve_manager_name(value):
    """
    Legacy function for backward compatibility.
    Now delegates to resolve_manager_employee_id since we expect employee_id in the sheet.
    """
    return resolve_manager_employee_id(value)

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
        from backend_v2.database.models import Department
        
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
                from backend_v2.database.models import db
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
                from backend_v2.database.models import db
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
            from backend_v2.database.models import db
            db.session.add(new_dept)
            db.session.flush()  # Get the ID without committing
            return new_dept.department_id
    except Exception as e:
        print(f"Error resolving department '{department_name}': {str(e)}")
        return None

def resolve_designation_name_to_id(designation_name):
    """Resolve designation name to designation_id"""
    try:
        from backend_v2.database.models import Designation
        from sqlalchemy import func
        
        # Handle various forms of empty/null values including 'nan' string
        if (pd.isna(designation_name) or 
            designation_name == '' or 
            designation_name is None or
            str(designation_name).lower() in ['nan', 'none', 'null', '']):
            return None
        
        # Clean and normalize the designation name
        desig_name = str(designation_name).strip()
        
        # Skip if the cleaned name is empty
        if not desig_name:
            return None
            
        # Try to find existing designation by name (case-insensitive)
        existing_desig = Designation.query.filter(
            func.lower(func.trim(Designation.designation_name)) == func.lower(func.trim(desig_name))
        ).first()
        if existing_desig:
            return existing_desig.designation_id
        else:
            # Create new designation if it doesn't exist
            new_desig = Designation(designation_name=desig_name)
            from backend_v2.database.models import db
            db.session.add(new_desig)
            db.session.flush()  # Get the ID without committing
            return new_desig.designation_id
    except Exception as e:
        print(f"Error resolving designation '{designation_name}': {str(e)}")
        return None

def normalize_value(value, field_name=None):
    """Normalize values: convert pandas NaN to None, and None/empty to 'N/A' for string fields"""
    # First check if it's pandas NaN
    if pd.isna(value):
        value = None
    
    # Handle string representation of NaN
    if isinstance(value, str):
        value_lower = value.lower().strip()
        if value_lower in ['nan', 'none', 'null', '']:
            value = None
    
    # Handle float NaN
    if isinstance(value, float):
        try:
            if math.isnan(value):
                value = None
        except:
            pass
    
    # For string/text fields, convert None/empty to 'N/A'
    # Define which fields should store 'N/A' vs None
    string_fields_that_use_n_a = [
        'city', 'state', 'country', 'department', 'designation',
        'work_location_state', 'personal_email',
        'mobile_number', 'gender', 'marital_status', 'blood_group',
        'father_name', 'expertise', 'zoho_role', 'onboarding_status',
        'passport', 'aadhaar', 'pan', 'photo'
    ]
    
    # If the field is a string field and value is None/empty, convert to 'N/A'
    if field_name in string_fields_that_use_n_a:
        if value is None or value == '':
            return 'N/A'
    
    return value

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
        # Skip 'Current Experience' and 'Age' columns as they will be auto-calculated
        fields_to_ignore = ['Current Experience', 'Age']
        
        # Create a case-insensitive mapping for Excel columns
        excel_columns_lower = {col.lower().strip(): col for col in excel_columns}
        
        # Debug: Print available columns
        if row_index == 0:  # Only print once for first row
            print(f"Debug: Available Excel columns: {excel_columns}")
            print(f"Debug: Looking for date columns: 'Date of Joining', 'Hire Date', 'DOJ', 'Date of Birth', 'DOB'")
        
        for excel_col, db_field in EXCEL_TO_DB_MAPPING.items():
            # Skip if this column should be ignored (auto-calculated)
            if excel_col in fields_to_ignore:
                continue
            
            # Try exact match first
            matched_col = None
            if excel_col in excel_columns:
                matched_col = excel_col
            else:
                # Try case-insensitive match
                excel_col_lower = excel_col.lower().strip()
                if excel_col_lower in excel_columns_lower:
                    matched_col = excel_columns_lower[excel_col_lower]
            
            if matched_col:
                value = row[matched_col]
                
                # Debug logging for date fields
                if db_field in ['date_of_joining', 'date_of_birth', 'date_of_exit']:
                    print(f"Row {row_index + 2}: Found column '{matched_col}' for '{db_field}', raw value: {value} (type: {type(value)})")
                
                # Apply special handling if needed
                if db_field in SPECIAL_HANDLING_FIELDS:
                    handler = SPECIAL_HANDLING_FIELDS[db_field]
                    if handler == 'parse_date':
                        value = parse_date(value)
                        if db_field in ['date_of_joining', 'date_of_birth', 'date_of_exit']:
                            print(f"Row {row_index + 2}: Parsed date for '{db_field}': {value}")
                    elif handler == 'parse_numeric':
                        value = parse_numeric(value)
                    elif handler == 'parse_integer':
                        value = parse_integer(value)
                    elif handler == 'parse_age_simple':
                        value = parse_age_simple(value)
                    elif handler == 'parse_experience_simple':
                        value = parse_experience_simple(value)
                    elif handler == 'lookup_employee_by_name_or_id':
                        value = lookup_employee_by_name_or_id(value)
                    elif handler == 'resolve_manager_name':
                        # Legacy handler - kept for backward compatibility
                        value = resolve_manager_name(value)
                    elif handler == 'resolve_manager_employee_id':
                        value = resolve_manager_employee_id(value)
                        # Debug logging for manager resolution
                        if db_field == 'reporting_manager_id':
                            print(f"Row {row_index + 2}: Resolved reporting manager from '{row[matched_col]}' to ID: {value}")
                
                # Normalize the value (convert NaN to None, and None to 'N/A' for string fields)
                # Note: reporting_manager_id is an integer, so don't normalize to 'N/A'
                value = normalize_value(value, db_field)
                
                row_data[db_field] = value
        
        # Auto-calculate current_experience from date_of_joining
        # Always calculate, even if the column exists in Excel (will overwrite any manual values)
        if 'date_of_joining' in row_data and row_data['date_of_joining']:
            calculated_experience = calculate_current_experience(row_data['date_of_joining'])
            if calculated_experience is not None:
                row_data['current_experience'] = calculated_experience
                print(f"Row {row_index + 2}: Auto-calculated current_experience = {calculated_experience} from date_of_joining = {row_data['date_of_joining']}")
            else:
                print(f"Row {row_index + 2}: Warning: Could not calculate current_experience from date_of_joining = {row_data['date_of_joining']}")
        else:
            print(f"Row {row_index + 2}: Warning: date_of_joining missing or empty, cannot calculate current_experience")
        
        # Auto-calculate age from date_of_birth
        # Always calculate, even if the column exists in Excel (will overwrite any manual values)
        if 'date_of_birth' in row_data and row_data['date_of_birth']:
            calculated_age = calculate_age(row_data['date_of_birth'])
            if calculated_age is not None:
                row_data['age'] = calculated_age
                print(f"Row {row_index + 2}: Auto-calculated age = {calculated_age} from date_of_birth = {row_data['date_of_birth']}")
            else:
                print(f"Row {row_index + 2}: Warning: Could not calculate age from date_of_birth = {row_data['date_of_birth']}")
        else:
            print(f"Row {row_index + 2}: Warning: date_of_birth missing or empty, cannot calculate age")
        
        # Set default values for optional fields if missing
        if not row_data.get('employee_status'):
            row_data['employee_status'] = 'Active'
        
        # Handle department resolution - if department is provided, resolve to department_id
        if row_data.get('department') and not row_data.get('department_id'):
            # Resolve department name to department_id
            department_id = resolve_department_name_to_id(row_data['department'])
            if department_id:
                row_data['department_id'] = department_id
            # Remove department string from data - only store department_id
            row_data.pop('department', None)
        
        # Handle designation resolution - if designation is provided, resolve to designation_id
        if row_data.get('designation') and not row_data.get('designation_id'):
            # Resolve designation name to designation_id
            designation_id = resolve_designation_name_to_id(row_data['designation'])
            if designation_id:
                row_data['designation_id'] = designation_id
            # Remove designation string from data - only store designation_id
            row_data.pop('designation', None)
        elif row_data.get('department_id'):
            # If department_id is provided directly, remove department string if present
            row_data.pop('department', None)
        else:
            # No department provided, ensure department_id is None
            row_data['department_id'] = None
            row_data.pop('department', None)
        
        # Remove reporting_manager_name if it exists (should only have reporting_manager_id)
        row_data.pop('reporting_manager_name', None)
        
        # Ensure reporting_manager_id is explicitly set if Reporting Manager column exists in Excel
        # Check for various column name formats (case-insensitive)
        reporting_manager_cols = ['Reporting Manager', 'Reporting Manager Name', 'reporting_manager_name']
        has_reporting_manager_col = any(
            col.lower().strip() in excel_columns_lower 
            for col in reporting_manager_cols
        )
        
        if has_reporting_manager_col and 'reporting_manager_id' not in row_data:
            # Column exists but wasn't processed (likely empty or invalid)
            # Set to None explicitly
            row_data['reporting_manager_id'] = None
        
        # Validate the row data
        validation_errors = validate_employee_data(row_data, row_index)
        row_errors.extend(validation_errors)
        
        if not row_errors:
            processed_data.append(row_data)
        else:
            all_errors.extend(row_errors)
    
    return processed_data, all_errors


