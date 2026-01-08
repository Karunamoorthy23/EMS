"""
Excel column mapping configuration for employee data import
Maps Excel column names to database field names and defines validation rules
Based on actual Excel sheet columns provided by user
"""

# Mapping from Excel column names to database field names
# Only includes columns that exist in the Excel sheet and have corresponding database fields
EXCEL_TO_DB_MAPPING = {
    # Core Identity Fields (from Excel sheet)
    'ZOHO_LINK_ID': 'zoho_link_id',
    'First Name': 'first_name',
    'Last Name': 'last_name',
    'Employee ID': 'employee_id',
    'Email address': 'email',
    'Personal Email Address': 'personal_email',
    'Mobile Number': 'mobile_number',
    
    # Personal Information (from Excel sheet)
    'Date of Birth': 'date_of_birth',
    'Father\'s Name': 'father_name',
    'Gender': 'gender',
    'Marital Status': 'marital_status',
    'Blood Group': 'blood_group',
    'Age': 'age',
    
    # Work Information (from Excel sheet)
    'Parent Department': 'parent_department',
    'Department': 'department',
    'Designation': 'designation',
    'Zoho Role': 'zoho_role',
    'Work Location (State)': 'work_location_state',
    'City': 'city',
    'State': 'state', 
    'Country': 'country',
    'Employee Status': 'employee_status',
    'Employment Type': 'employment_type',
    'Onboarding Status': 'onboarding_status',
    
    # Dates (from Excel sheet) - multiple name variations
    'Date of Joining': 'date_of_joining',
    'Date of Joining ': 'date_of_joining',  # With trailing space
    'Hire Date': 'date_of_joining',
    'DOJ': 'date_of_joining',
    'Joining Date': 'date_of_joining',
    'Date of Exit': 'date_of_exit',
    'Exit Date': 'date_of_exit',
    'DOB': 'date_of_birth',  # Alternative for Date of Birth
    'Birth Date': 'date_of_birth',  # Alternative for Date of Birth
    
    # Experience and Skills (from Excel sheet)
    'Current Experience': 'current_experience',
    'Total Experience': 'total_experience',
    'About Me': 'expertise',  # Mapping "About Me" to expertise field
    'Ask me about/Expertise': 'expertise',  # Alternative mapping
    
    # Documents (from Excel sheet)
    'Photo': 'photo',
    'Passport': 'passport',
    'Aadhaar': 'aadhaar',
    'PAN': 'pan',
    
    # Relationships (from Excel sheet - these will need special handling)
    'Reporting Manager': 'reporting_manager_id',  # Will be resolved to manager ID
    'Reporting Manager Name': 'reporting_manager_id',  # Alternative column name (will be resolved to manager ID)
    'reporting_manager_name': 'reporting_manager_id',  # Lowercase with underscores variant (will be resolved to manager ID)
    'Project Manager': 'project_manager_id',      # Will need to resolve to ID
    
    # Emergency Contact (from Excel sheet - these don't have direct DB fields)
    # 'Emergency Contact (phone)': 'emergency_contact_phone',  # Not in current DB schema
    # 'Emergency Contact Person': 'emergency_contact_person',   # Not in current DB schema
    # 'Emergency Contact Relationship': 'emergency_contact_relationship', # Not in current DB schema
    # Add these lines to the EXCEL_TO_DB_MAPPING dictionary (around line 35, after work_location_state)
   
}

# Fields that require special handling during import
SPECIAL_HANDLING_FIELDS = {
    'date_of_birth': 'parse_date',
    'date_of_joining': 'parse_date',
    'date_of_exit': 'parse_date',
    'current_experience': 'parse_experience_simple',
    'total_experience': 'parse_experience_simple',
    'age': 'parse_age_simple',
    'reporting_manager_id': 'resolve_manager_employee_id',    # Custom handler to resolve employee_id to database ID
    'project_manager_id': 'resolve_manager_employee_id',    # Custom handler to resolve employee_id to database ID
}

# Validation rules for employee data
VALIDATION_RULES = {
    'employee_id': {
        'required': True,
        'type': 'string',
        'min_length': 1,
        'max_length': 50,
        'unique': True
    },
    'first_name': {
        'required': True,
        'type': 'string',
        'min_length': 1,
        'max_length': 100
    },
    'last_name': {
        'required': True,
        'type': 'string',
        'min_length': 1,
        'max_length': 100
    },
    'email': {
        'required': True,
        'type': 'email',
        'max_length': 120,
        'unique': True
    },
    'personal_email': {
        'required': False,
        'type': 'email',
        'max_length': 120
    },
    'mobile_number': {
        'required': False,
        'type': 'string',
        'max_length': 20
    },
    'age': {
        'required': False,
        'type': 'integer',
        'min_value': 1,
        'max_value': 150
    },
    'current_experience': {
        'required': False,
        'type': 'numeric',
        'min_value': 0
    },
    'total_experience': {
        'required': False,
        'type': 'numeric',
        'min_value': 0
    },
    'employee_status': {
        'required': False,
        'type': 'string',
        'allowed_values': ['Active', 'Inactive', 'On Leave', 'Terminated']
    },
    'employment_type': {
        'required': False,
        'type': 'string',
        'allowed_values': ['Full-time', 'Part-time', 'Contract', 'Intern']
    },
    'gender': {
        'required': False,
        'type': 'string',
        'allowed_values': ['Male', 'Female', 'Other', 'Prefer not to say']
    },
    'marital_status': {
        'required': False,
        'type': 'string',
        'allowed_values': ['Single', 'Married', 'Divorced', 'Widowed']
    },
    'city': {
    'required': False,
    'type': 'string',
    'max_length': 100
    },
    'state': {
        'required': False,
        'type': 'string',
        'max_length': 100
    },
    'country': {
        'required': False,
        'type': 'string',
        'max_length': 100
    }
}

# Required fields that must be present in the Excel file
REQUIRED_FIELDS = [
    'employee_id',
    'first_name', 
    'last_name',
    'email'
]

# Optional fields that can be present in the Excel file
OPTIONAL_FIELDS = [
    'zoho_link_id',
    'personal_email',
    'mobile_number',
    'date_of_birth',
    'father_name',
    'gender',
    'marital_status',
    'blood_group',
    'age',
    'parent_department',
    'department',
    'designation',
    'zoho_role',
    'work_location_state',
    'city',
    'state',
    'country',
    'employee_status',
    'employment_type',
    'onboarding_status',
    'date_of_joining',
    'date_of_exit',
    'current_experience',
    'total_experience',
    'expertise',
    'photo',
    'passport',
    'aadhaar',
    'pan',
    'reporting_manager_id',
    'project_manager_id'
]

# Fields that exist in Excel but don't have direct database mappings
UNMAPPED_FIELDS = [
    'Emergency Contact (phone)',
    'Emergency Contact Person', 
    'Emergency Contact Relationship'
]

# Field descriptions for user guidance
FIELD_DESCRIPTIONS = {
    'zoho_link_id': 'Zoho system link ID',
    'employee_id': 'Unique employee identifier (required)',
    'first_name': 'Employee first name (required)',
    'last_name': 'Employee last name (required)',
    'email': 'Official work email address (required)',
    'personal_email': 'Personal email address',
    'mobile_number': 'Primary mobile/phone number',
    'date_of_birth': 'Date of birth (YYYY-MM-DD format)',
    'father_name': 'Father\'s name',
    'gender': 'Gender (Male/Female/Other/Prefer not to say)',
    'marital_status': 'Marital status (Single/Married/Divorced/Widowed)',
    'blood_group': 'Blood group',
    'age': 'Age in years (1-150)',
    'parent_department': 'Parent department name',
    'department': 'Department name',
    'designation': 'Job designation/title',
    'zoho_role': 'Role in Zoho system',
    'work_location_state': 'Work location state',
    'employee_status': 'Employment status (Active/Inactive/On Leave/Terminated)',
    'employment_type': 'Type of employment (Full-time/Part-time/Contract/Intern)',
    'onboarding_status': 'Onboarding status',
    'date_of_joining': 'Date of joining (YYYY-MM-DD format)',
    'date_of_exit': 'Date of exit (YYYY-MM-DD format)',
    'current_experience': 'Current experience in months',
    'total_experience': 'Total experience in months',
    'expertise': 'Skills and expertise description',
    'photo': 'Photo URL or file path',
    'passport': 'Passport number',
    'aadhaar': 'Aadhaar number',
    'pan': 'PAN number',
    'reporting_manager_id': 'ID of reporting manager (resolved from employee_id like SQSHFT0200)',
    'project_manager_id': 'Name of project manager (will be resolved to ID)',
    'city': 'City name',
    'state': 'State/Province name',
    'country': 'Country name',
}

# Excel columns that should be removed/ignored (not needed for database)
COLUMNS_TO_IGNORE = [
    'Emergency Contact (phone)',
    'Emergency Contact Person',
    'Emergency Contact Relationship'
]