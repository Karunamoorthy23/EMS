from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.dialects.postgresql import ARRAY
from datetime import datetime
from werkzeug.security import generate_password_hash, check_password_hash
from argon2 import PasswordHasher

db = SQLAlchemy()
ph = PasswordHasher()

# Constants for foreign key references to avoid duplicated string literals
EMPLOYEES_TABLE_ID = 'employees.id'
PROJECTS_TABLE_ID = 'projects.id'
GOALS_TABLE_ID = 'goals.id'

class User(db.Model):
    __tablename__ = 'users'
    
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=True)  # Nullable for SSO users
    name = db.Column(db.String(100), nullable=False)
    role = db.Column(db.String(50), nullable=False, default='user')
    google_id = db.Column(db.String(100), unique=True, nullable=True)
    is_active = db.Column(db.Boolean, default=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    def set_password(self, password):
        """Hash and set password"""
        self.password_hash = generate_password_hash(password)
    
    def check_password(self, password):
        """Check if provided password matches hash"""
        if not self.password_hash:
            return False
        return check_password_hash(self.password_hash, password)
    
    def to_dict(self):
        """Convert user to dictionary for JSON serialization"""
        return {
            'id': self.id,
            'email': self.email,
            'name': self.name,
            'role': self.role,
            'is_active': self.is_active,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }

class EmployeeLogin(db.Model):
    __tablename__ = 'employee_login'
    
    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=False, unique=True)
    password_hash = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    def set_password(self, password):
        """Hash and set password using Argon2"""
        self.password_hash = ph.hash(password)
        
    def check_password(self, password):
        """Verify password using Argon2"""
        try:
            return ph.verify(self.password_hash, password)
        except Exception:
            return False

class OTPRecord(db.Model):
    __tablename__ = 'otp_records'
    
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(120), nullable=False, index=True)
    otp_code = db.Column(db.String(6), nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)
    is_used = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)


class Employee(db.Model):
    __tablename__ = 'employees'
    
    id = db.Column(db.Integer, primary_key=True)
    
    # Core Identity Fields
    zoho_link_id = db.Column(db.String(100), nullable=True, index=True)
    employee_id = db.Column(db.String(50), unique=True, nullable=False, index=True)
    first_name = db.Column(db.String(100), nullable=False)
    last_name = db.Column(db.String(100), nullable=False)
    
    # Contact Information
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)  # Work email
    personal_email = db.Column(db.String(120), nullable=True)
    mobile_number = db.Column(db.String(20), nullable=True)
    
    # Personal Information
    date_of_birth = db.Column(db.Date, nullable=True)
    father_name = db.Column(db.String(100), nullable=True)
    gender = db.Column(db.String(20), nullable=True)
    marital_status = db.Column(db.String(20), nullable=True)
    blood_group = db.Column(db.String(10), nullable=True)
    age = db.Column(db.Numeric(5, 2), nullable=True)  # Allow 2 decimal places like 1.25, 2.00
    
    # Work Information
    parent_department = db.Column(db.String(100), nullable=True)
    # department = db.Column(db.String(100), nullable=True)  # REMOVED: Use department_id FK only
    department_id = db.Column(db.Integer, db.ForeignKey('departments.department_id'), nullable=True)
    # designation = db.Column(db.String(100), nullable=True)  # REMOVED: Use designation_id FK only
    designation_id = db.Column(db.Integer, db.ForeignKey('designations.designation_id'), nullable=True)
    zoho_role = db.Column(db.String(100), nullable=True)
    user_role = db.Column(db.Integer, db.ForeignKey('roles.id'), nullable=True)  # Direct role assignment
    work_location_state = db.Column(db.String(50), nullable=True)
    # Location Information
    city = db.Column(db.String(100), nullable=True)
    state = db.Column(db.String(100), nullable=True)
    country = db.Column(db.String(100), nullable=True)
    employee_status = db.Column(db.String(50), nullable=True)
    employment_type = db.Column(db.String(50), nullable=True)
    onboarding_status = db.Column(db.String(50), nullable=True)
    
    # Dates
    date_of_joining = db.Column(db.Date, nullable=True)
    date_of_exit = db.Column(db.Date, nullable=True)
    
    # Experience and Skills
    current_experience = db.Column(db.Numeric(6, 2), nullable=True)  # Store exactly as input with 2 decimal places (e.g., 1.25, 2.00)
    total_experience = db.Column(db.Numeric(6, 2), nullable=True)  # Store exactly as input with 2 decimal places (e.g., 1.25, 2.00)
    expertise = db.Column(db.Text, nullable=True)  # Ask me about / Expertise field
    
    # NEW COLUMNS FROM HTML SCHEMA
    billing_rate_per_hour = db.Column(db.Numeric(8, 2), nullable=True, default=0.00)  # Hourly billing rate
    # Note: location column removed - using work_location_state instead
    
    # Relationships (Foreign Keys)
    # reporting_manager_name = db.Column(db.String(100), nullable=True)  # REMOVED: Use reporting_manager_id FK only
    reporting_manager_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=True)
    project_manager_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=True)
    
    # Documents and Files
    photo = db.Column(db.String(255), nullable=True)  # URL or file path
    passport = db.Column(db.String(50), nullable=True)
    aadhaar = db.Column(db.String(20), nullable=True)
    pan = db.Column(db.String(20), nullable=True)
    
    # System fields
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    reporting_manager = db.relationship(
        'Employee',
        remote_side=[id],
        foreign_keys=[reporting_manager_id],
        backref='direct_reports'
    )
    project_manager = db.relationship(
        'Employee', 
        remote_side=[id], 
        foreign_keys=[project_manager_id],
        backref='team_members'
    )
    department_rel = db.relationship('Department', foreign_keys=[department_id], backref='employees')
    designation_rel = db.relationship('Designation', foreign_keys=[designation_id], backref='employees')
    role = db.relationship('Role', foreign_keys=[user_role], backref='employees_with_role')
    
    def to_dict(self):
        """Convert employee to dictionary for JSON serialization"""
        # Get department name from relationship if department_id exists
        department_name = None
        if self.department_id and self.department_rel:
            department_name = self.department_rel.department_name
        
        # Get designation name from relationship if designation_id exists
        designation_name = None
        if self.designation_id and self.designation_rel:
            designation_name = self.designation_rel.designation_name
        
        # Get reporting manager name from relationship if reporting_manager_id exists
        reporting_manager_name = None
        if self.reporting_manager_id and self.reporting_manager:
            reporting_manager_name = f"{self.reporting_manager.first_name} {self.reporting_manager.last_name}".strip()
        
        return {
            'id': self.id,
            'zoho_link_id': self.zoho_link_id,
            'employee_id': self.employee_id,
            'first_name': self.first_name,
            'last_name': self.last_name,
            'email': self.email,
            'personal_email': self.personal_email,
            'mobile_number': self.mobile_number,
            'date_of_birth': self.date_of_birth.isoformat() if self.date_of_birth else None,
            'father_name': self.father_name,
            'gender': self.gender,
            'marital_status': self.marital_status,
            'blood_group': self.blood_group,
            'age': self.age,
            'parent_department': self.parent_department,
            'department': department_name,  # Get from relationship, not stored column
            'department_id': self.department_id,
            'designation': designation_name,  # Get from relationship, not stored column
            'designation_id': self.designation_id,
            'zoho_role': self.zoho_role,
            'user_role': self.user_role,
            'work_location_state': self.work_location_state,
            'city': self.city,
            'state': self.state,
            'country': self.country,
            'employee_status': self.employee_status,
            'employment_type': self.employment_type,
            'onboarding_status': self.onboarding_status,
            'date_of_joining': self.date_of_joining.isoformat() if self.date_of_joining else None,
            'date_of_exit': self.date_of_exit.isoformat() if self.date_of_exit else None,
            'current_experience': float(self.current_experience) if self.current_experience else None,
            'total_experience': float(self.total_experience) if self.total_experience else None,
            'expertise': self.expertise,
            'billing_rate_per_hour': float(self.billing_rate_per_hour) if self.billing_rate_per_hour else 0.00,
            'reporting_manager_name': reporting_manager_name,  # Get from relationship, not stored column
            'reporting_manager_id': self.reporting_manager_id,
            'project_manager_id': self.project_manager_id,
            'photo': self.photo,
            'passport': self.passport,
            'aadhaar': self.aadhaar,
            'pan': self.pan,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'role': self.role.to_dict() if self.role else None
        }
    
    def to_dict_list(self):
        """Lightweight dict for list views - includes all fields needed for edit form"""
        # Get department name from relationship if already loaded
        department_name = None
        if self.department_id and self.department_rel:
            department_name = self.department_rel.department_name
        
        # Get designation name from relationship if already loaded
        designation_name = None
        if self.designation_id and self.designation_rel:
            designation_name = self.designation_rel.designation_name
        
        # Get reporting manager name from relationship if already loaded
        reporting_manager_name = None
        if self.reporting_manager_id and self.reporting_manager:
            reporting_manager_name = f"{self.reporting_manager.first_name} {self.reporting_manager.last_name}".strip()
        
        return {
            'id': self.id,
            'employee_id': self.employee_id,
            'first_name': self.first_name,
            'last_name': self.last_name,
            'email': self.email,
            'mobile_number': self.mobile_number,
            'date_of_birth': self.date_of_birth.isoformat() if self.date_of_birth else None,
            'parent_department': self.parent_department,
            'department': department_name,
            'department_id': self.department_id,
            'designation': designation_name,
            'designation_id': self.designation_id,
            'city': self.city,
            'employee_status': self.employee_status,
            'employment_type': self.employment_type,
            'photo': self.photo,
            'total_experience': float(self.total_experience) if self.total_experience else None,
            'current_experience': float(self.current_experience) if self.current_experience else None,
            'date_of_joining': self.date_of_joining.isoformat() if self.date_of_joining else None,
            'reporting_manager_id': self.reporting_manager_id,
            'reporting_manager_name': reporting_manager_name,
        }


class Customer(db.Model):
    __tablename__ = 'customers'
    
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    customer_location = db.Column(db.String(255), nullable=True)
    domain_account = db.Column(db.String(255), nullable=True)
    # account_manager_name = db.Column(db.String(255), nullable=True)  # REMOVED: Use account_manager_id FK only
    account_manager_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=True)
    account_status = db.Column(db.String(50), nullable=False, default='Planning')
    expiry_date = db.Column(db.Date, nullable=True)
    description = db.Column(db.Text, nullable=True)
    
    # System fields
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    projects = db.relationship('Project', backref='customer', lazy='dynamic')
    account_manager = db.relationship('Employee', foreign_keys=[account_manager_id], backref='managed_customers')
    
    def to_dict(self):
        """Convert customer to dictionary for JSON serialization"""
        # Get account manager name from relationship if account_manager_id exists
        account_manager_name = None
        if self.account_manager_id and self.account_manager:
            account_manager_name = self.account_manager.first_name
        
        return {
            'id': self.id,
            'name': self.name,
            'customer_location': self.customer_location,
            'domain_account': self.domain_account,
            'account_manager_name': account_manager_name,  # Get from relationship, not stored column
            'account_manager_id': self.account_manager_id,
            'account_status': self.account_status,
            'expiry_date': self.expiry_date.isoformat() if self.expiry_date else None,
            'description': self.description,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class Project(db.Model):
    __tablename__ = 'projects'
    
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(255), nullable=False)
    description = db.Column(db.Text, nullable=True)
    status = db.Column(db.String(50), nullable=False, default='Planning')
    start_date = db.Column(db.Date, nullable=True)
    end_date = db.Column(db.Date, nullable=True)
    estimated_team_size = db.Column(db.Integer, default=1)
    progress_percentage = db.Column(db.Integer, default=0)
    budget = db.Column(db.Numeric(12, 2), nullable=True)
    priority = db.Column(db.String(20), default='Medium')
    project_manager_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=True)
    
    # Customer relationship
    customer_id = db.Column(db.Integer, db.ForeignKey('customers.id'), nullable=True)
    
    # NEW COLUMNS FROM HTML SCHEMA
    spent_budget = db.Column(db.Numeric(12, 2), nullable=True)  # Amount already spent
    project_type = db.Column(db.String(50), nullable=True)  # Type of project
    custom_project_type = db.Column(db.String(50), nullable=True)  # Custom project type for Customer Projects (Staff Augmented or SOW)
    practice = db.Column(db.String(255), nullable=True)  # Practice name
    project_tab = db.Column(db.String(20), nullable=False, default='active')  # active or archive
    project_files = db.Column(db.String(500), nullable=True)  # File path for uploaded project files
    project_file_contents = db.Column(db.JSON, nullable=True)  # JSON array of parsed document contents

    # AI Plan fields
    ai_plan = db.Column(db.JSON, nullable=True)  # Stored AI-generated project plan
    ai_plan_status = db.Column(db.String(20), nullable=False, default='inprogress')  # 'inprogress' or 'completed'

    # System fields
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    project_manager = db.relationship('Employee', foreign_keys=[project_manager_id], backref='managed_projects')
    allocations = db.relationship('ProjectAllocation', backref='project', cascade='all, delete-orphan')
    
    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'description': self.description,
            'status': self.status,
            'start_date': self.start_date.isoformat() if self.start_date else None,
            'end_date': self.end_date.isoformat() if self.end_date else None,
            'estimated_team_size': self.estimated_team_size,
            'progress_percentage': self.progress_percentage,
            'budget': float(self.budget) if self.budget else None,
            'priority': self.priority,
            'project_manager_id': self.project_manager_id,
            'customer_id': self.customer_id,
            'customer': self.customer.to_dict() if self.customer else None,
            'spent_budget': float(self.spent_budget) if self.spent_budget else None,
            'project_type': self.project_type,
            'custom_project_type': self.custom_project_type,
            'practice': self.practice,
            'project_tab': self.project_tab or 'active',
            'project_files': self.project_files,
            'project_file_contents': self.project_file_contents,
            'ai_plan': self.ai_plan,
            'ai_plan_status': self.ai_plan_status,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class Practice(db.Model):
    __tablename__ = 'practices'
    
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(255), unique=True, nullable=False)
    is_predefined = db.Column(db.Boolean, default=False)  # True for predefined practices like 'Digital', 'Elastic', etc.
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'is_predefined': self.is_predefined,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class ProjectAllocation(db.Model):
    __tablename__ = 'project_allocations'
    
    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=False)
    project_id = db.Column(db.Integer, db.ForeignKey(PROJECTS_TABLE_ID), nullable=False)
    
    # Allocation details
    role = db.Column(db.String(100), nullable=False)
    allocation_percentage = db.Column(db.Integer, nullable=False, default=100)
    status = db.Column(db.String(50), nullable=False, default='Active')
    start_date = db.Column(db.Date, nullable=False)
    end_date = db.Column(db.Date, nullable=True)
    
    # Additional tracking
    billable = db.Column(db.Boolean, default=True)
    # Note: notes, allocated_by, and role_in_project columns removed as per requirements
    
    # System fields
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    employee = db.relationship('Employee', foreign_keys=[employee_id], backref='project_allocations')
    # Note: allocated_by_employee relationship removed as allocated_by column was removed
    
    # Constraints
    __table_args__ = (
        # Allow multiple allocations per employee-project pair for different time periods
        # but prevent exact duplicates (same employee, project, start_date, end_date)
        db.UniqueConstraint('employee_id', 'project_id', 'start_date', 'end_date', name='unique_employee_project_period'),
        db.CheckConstraint('allocation_percentage > 0 AND allocation_percentage <= 100', name='chk_allocation_percentage'),
        db.CheckConstraint("status IN ('Planning', 'Active', 'Completed', 'On Hold', 'Inactive')", name='chk_allocation_status'),
        db.CheckConstraint("end_date IS NULL OR end_date >= start_date", name='chk_allocation_dates'),
        db.Index('ix_project_allocation_employee_id', 'employee_id'),
        db.Index('ix_project_allocation_project_id', 'project_id'),
    )
    
    def to_dict(self):
        return {
            'id': self.id,
            'employee_id': self.employee_id,
            'project_id': self.project_id,
            'role': self.role,
            'allocation_percentage': self.allocation_percentage,
            'status': self.status,
            'start_date': self.start_date.isoformat() if self.start_date else None,
            'end_date': self.end_date.isoformat() if self.end_date else None,
            'billable': self.billable,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            # Related data will be loaded separately when needed
        }


# =============================================
# NEW MODELS FROM HTML SCHEMA
# =============================================

class Department(db.Model):
    __tablename__ = 'departments'
    
    department_id = db.Column(db.Integer, primary_key=True)
    department_name = db.Column(db.String(100), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    def to_dict(self):
        return {
            'department_id': self.department_id,
            'department_name': self.department_name,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


class Designation(db.Model):
    __tablename__ = 'designations'
    
    designation_id = db.Column(db.Integer, primary_key=True)
    designation_name = db.Column(db.String(100), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    def to_dict(self):
        return {
            'designation_id': self.designation_id,
            'designation_name': self.designation_name,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


class Skill(db.Model):
    __tablename__ = 'skills'
    
    skill_id = db.Column(db.Integer, primary_key=True)
    skill_name = db.Column(db.String(100), nullable=False)
    skill_category = db.Column(db.String(50), nullable=False)
    parent_skill = db.Column(db.String(100), nullable=True)
    
    def to_dict(self):
        return {
            'skill_id': self.skill_id,
            'skill_name': self.skill_name,
            'skill_category': self.skill_category,
            'parent_skill': self.parent_skill
        }


class EmployeeSkill(db.Model):
    __tablename__ = 'employee_skills'
    
    employee_skill_id = db.Column(db.Integer, primary_key=True)
    emp_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=False)
    skill_id = db.Column(db.Integer, db.ForeignKey('skills.skill_id'), nullable=False)
    proficiency_level = db.Column(db.String(20), nullable=False)
    certified = db.Column(db.Boolean, default=False)
    certification_name = db.Column(db.String(200), nullable=True)
    certification_date = db.Column(db.Date, nullable=True)
    start_date = db.Column(db.Date, nullable=True)
    expiry_date = db.Column(db.Date, nullable=True)
    last_assessed = db.Column(db.Date, nullable=True)
    description_note = db.Column(db.Text, nullable=True)
    
    # Relationships
    employee = db.relationship('Employee', foreign_keys=[emp_id], backref='employee_skills')
    skill = db.relationship('Skill', foreign_keys=[skill_id], backref='employee_skills')
    
    # Constraints
    __table_args__ = (
        db.UniqueConstraint('emp_id', 'skill_id', name='unique_employee_skill'),
        db.CheckConstraint("proficiency_level IN ('Beginner', 'Intermediate', 'Advanced', 'Expert')", name='chk_proficiency_level'),
        db.Index('ix_employee_skill_emp_id', 'emp_id'),
        db.Index('ix_employee_skill_skill_id', 'skill_id'),
    )
    
    def to_dict(self):
        return {
            'employee_skill_id': self.employee_skill_id,
            'emp_id': self.emp_id,
            'skill_id': self.skill_id,
            'proficiency_level': self.proficiency_level,
            'certified': self.certified,
            'certification_name': self.certification_name,
            'certification_date': self.certification_date.isoformat() if self.certification_date else None,
            'start_date': getattr(self, 'start_date', None).isoformat() if getattr(self, 'start_date', None) else None,
            'expiry_date': self.expiry_date.isoformat() if self.expiry_date else None,
            'last_assessed': self.last_assessed.strftime('%Y-%m') if self.last_assessed else None,
            'description_note': self.description_note
        }


class ProjectBudgetBreakdown(db.Model):
    __tablename__ = 'project_budget_breakdown'
    
    breakdown_id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey(PROJECTS_TABLE_ID), nullable=False)
    department_or_role = db.Column(db.String(100), nullable=False)
    allocated_budget = db.Column(db.Numeric(12, 2), nullable=False)
    spent_budget = db.Column(db.Numeric(12, 2), default=0)
    percentage_of_total = db.Column(db.Numeric(5, 2), nullable=False)
    
    # Relationships
    project = db.relationship('Project', foreign_keys=[project_id], backref='budget_breakdowns')
    
    # Constraints
    __table_args__ = (
        db.CheckConstraint('allocated_budget >= 0', name='chk_allocated_budget_positive'),
        db.CheckConstraint('spent_budget >= 0', name='chk_spent_budget_positive'),
        db.CheckConstraint('percentage_of_total >= 0 AND percentage_of_total <= 100', name='chk_percentage_valid'),
        db.CheckConstraint('spent_budget <= allocated_budget', name='chk_spent_not_exceed_allocated')
    )
    
    def to_dict(self):
        return {
            'breakdown_id': self.breakdown_id,
            'project_id': self.project_id,
            'department_or_role': self.department_or_role,
            'allocated_budget': float(self.allocated_budget) if self.allocated_budget else None,
            'spent_budget': float(self.spent_budget) if self.spent_budget else None,
            'percentage_of_total': float(self.percentage_of_total) if self.percentage_of_total else None
        }


class Certificate(db.Model):
    __tablename__ = 'certificates'
    
    certificate_id = db.Column(db.Integer, primary_key=True)
    emp_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=False)
    certificate_name = db.Column(db.String(200), nullable=False)
    certificate_url = db.Column(db.String(500), nullable=True)  # File path/URL
    file_name = db.Column(db.String(255), nullable=True)  # Original filename
    file_extension = db.Column(db.String(10), nullable=True)  # File extension
    file_size = db.Column(db.Integer, nullable=True)  # File size in bytes
    issued_by = db.Column(db.String(200), nullable=True)  # Issuing authority
    certificate_number = db.Column(db.String(100), nullable=True)  # Certificate number
    expiry_date = db.Column(db.Date, nullable=True)  # Expiry date
    notes = db.Column(db.Text, nullable=True)  # Additional notes
    
    # System fields
    upload_date = db.Column(db.DateTime, default=datetime.utcnow)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    employee = db.relationship('Employee', foreign_keys=[emp_id], backref='certificates')
    
    def to_dict(self):
        return {
            'certificate_id': self.certificate_id,
            'emp_id': self.emp_id,
            'certificate_name': self.certificate_name,
            'certificate_url': self.certificate_url,
            'file_name': self.file_name,
            'file_extension': self.file_extension,
            'file_size': self.file_size,
            'issued_by': self.issued_by,
            'certificate_number': self.certificate_number,
            'expiry_date': self.expiry_date.isoformat() if self.expiry_date else None,
            'notes': self.notes,
            'upload_date': self.upload_date.isoformat() if self.upload_date else None,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class CertificateManagement(db.Model):
    __tablename__ = 'certificate_management'
    
    certificate_id = db.Column(db.Integer, primary_key=True)
    certificate_name = db.Column(db.String(200), nullable=False)
    certificate_category = db.Column(db.String(100), nullable=False)
    difficulty_level = db.Column(db.String(50), nullable=False)
    issued_by = db.Column(db.String(200), nullable=True)
    certificate_number = db.Column(db.String(100), nullable=True)
    issue_date = db.Column(db.Date, nullable=True)
    expiry_date = db.Column(db.Date, nullable=True)
    
    # System fields
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    def to_dict(self):
        return {
            'certificate_id': self.certificate_id,
            'certificate_name': self.certificate_name,
            'certificate_category': self.certificate_category,
            'difficulty_level': self.difficulty_level,
            'issued_by': self.issued_by,
            'certificate_number': self.certificate_number,
            'issue_date': self.issue_date.isoformat() if self.issue_date else None,
            'expiry_date': self.expiry_date.isoformat() if self.expiry_date else None,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }

class EmployeeCertificate(db.Model):
    __tablename__ = 'employee_certificates'
    
    id = db.Column(db.Integer, primary_key=True)
    emp_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=False)
    certificate_id = db.Column(db.Integer, db.ForeignKey('certificate_management.certificate_id'), nullable=False)
    
    # Certificate status fields
    status = db.Column(db.String(50), nullable=False, default='Not Started')  # Not Started, In-Progress, Completed
    start_date = db.Column(db.Date, nullable=True)
    expiry_date = db.Column(db.Date, nullable=True)
    
    # System fields
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    employee = db.relationship('Employee', foreign_keys=[emp_id], backref='employee_certificates')
    certificate = db.relationship('CertificateManagement', foreign_keys=[certificate_id], backref='employee_certificates')
    
    # Unique constraint to prevent duplicate entries
    __table_args__ = (db.UniqueConstraint('emp_id', 'certificate_id', name='unique_employee_certificate'),)
    
    def to_dict(self):
        return {
            'id': self.id,
            'emp_id': self.emp_id,
            'certificate_id': self.certificate_id,
            'status': self.status,
            'start_date': self.start_date.isoformat() if self.start_date else None,
            'expiry_date': self.expiry_date.isoformat() if self.expiry_date else None,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


# =============================================
# SAVED FILTERS MODELS
# =============================================

class SavedFilter(db.Model):
    __tablename__ = 'saved_filters'

    id = db.Column(db.Integer, primary_key=True)
    user_email = db.Column(db.String(120), nullable=False)
    filter_name = db.Column(db.String(100), nullable=False)
    page_context = db.Column(db.String(50), nullable=False, default='overall_utilization')
    is_default = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    filter_values = db.relationship('SavedFilterValue', backref='saved_filter', cascade='all, delete-orphan', lazy='joined')

    # Unique constraint
    __table_args__ = (
        db.UniqueConstraint('user_email', 'filter_name', 'page_context', name='unique_user_filter_name'),
    )
    
    def to_dict(self):
        return {
            'id': self.id,
            'user_email': self.user_email,
            'filter_name': self.filter_name,
            'page_context': self.page_context,
            'is_default': self.is_default,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'filter_values': [fv.to_dict() for fv in self.filter_values] if self.filter_values else []
        }


class SavedFilterValue(db.Model):
    __tablename__ = 'saved_filter_values'
    
    id = db.Column(db.Integer, primary_key=True)
    saved_filter_id = db.Column(db.Integer, db.ForeignKey('saved_filters.id'), nullable=False)
    filter_key = db.Column(db.String(100), nullable=False)
    filter_value = db.Column(db.Text, nullable=True)  # Store as JSON string
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    def to_dict(self):
        import json
        # Try to parse JSON, if it fails return as string
        try:
            parsed_value = json.loads(self.filter_value) if self.filter_value else None
        except (json.JSONDecodeError, TypeError):
            parsed_value = self.filter_value
            
        return {
            'id': self.id,
            'saved_filter_id': self.saved_filter_id,
            'filter_key': self.filter_key,
            'filter_value': parsed_value,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


# =============================================
# KRA MODELS
# =============================================

class KRA(db.Model):
    __tablename__ = 'kras'
    
    id = db.Column(db.Integer, primary_key=True)
    kra_title = db.Column(db.String(255), nullable=False)
    department_id = db.Column(ARRAY(db.Integer), nullable=False)  # Changed to array of integers
    role = db.Column(ARRAY(db.String(255)), nullable=False)  # Changed to array of strings
    impact = db.Column(db.String(20), nullable=False)
    year = db.Column(db.Integer, nullable=True)  # Year field for KRA batch
    details = db.Column(db.JSON, nullable=True)  # JSONB for description and expectations
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_by = db.Column(db.String(255), nullable=True)
    updated_by = db.Column(db.String(255), nullable=True)
    
    # Note: Removed department relationship since we now have multiple departments
    # If needed, we can add a many-to-many relationship or query departments separately
    
    # Constraints
    __table_args__ = (
        db.CheckConstraint("impact IN ('Low', 'Medium', 'High')", name='chk_kra_impact'),
    )
    
    def to_dict(self):
        # Get department names from department IDs
        department_names = []
        if self.department_id:
            for dept_id in self.department_id:
                dept = Department.query.get(dept_id)
                if dept:
                    department_names.append(dept.department_name)
        
        return {
            'id': self.id,
            'kra_title': self.kra_title,
            'department_id': self.department_id if self.department_id else [],
            'department': department_names[0] if department_names else None,  # First department for backward compatibility
            'departments': department_names,  # All department names
            'role': self.role if self.role else [],
            'impact': self.impact,
            'year': self.year,
            'description': self.details.get('description') if self.details else None,
            'expectations': self.details.get('expectations') if self.details else [],
            'details': self.details,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'created_by': self.created_by,
            'updated_by': self.updated_by
        }


class KRAAssignment(db.Model):
    __tablename__ = 'kra_assignments'
    
    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=False)
    kra_id = db.Column(db.Integer, db.ForeignKey('kras.id'), nullable=False)
    assigned_by = db.Column(db.String(255), nullable=True)
    display_order = db.Column(db.Integer, nullable=True)  # Order for display purposes
    
    # System fields
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    employee = db.relationship('Employee', foreign_keys=[employee_id], backref='kra_assignments')
    kra = db.relationship('KRA', foreign_keys=[kra_id], backref='assignments')
    
    # Constraints
    __table_args__ = (
        db.UniqueConstraint('employee_id', 'kra_id', name='unique_employee_kra_assignment'),
        db.Index('ix_kra_assignment_employee_id', 'employee_id'),
        db.Index('ix_kra_assignment_kra_id', 'kra_id'),
    )
    
    def to_dict(self):
        return {
            'id': self.id,
            'employee_id': self.employee_id,
            'kra_id': self.kra_id,
            'employee': self.employee.to_dict() if self.employee else None,
            'kra': self.kra.to_dict() if self.kra else None,
            'assigned_by': self.assigned_by,
            'display_order': self.display_order,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class OverallKRAAllocation(db.Model):
    __tablename__ = 'overallkraallocations'
    
    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=False)
    year = db.Column(db.Integer, nullable=False)
    
    # JSON structure (normalized - stores only IDs):
    # {
    #   "kra_allocations": [
    #     {
    #       "kra_id": 1,
    #       "goal_ids": [1, 2, 3]
    #     }
    #   ]
    # }
    # Full details are fetched from KRA and Goal tables when needed via enrich_allocation_data()
    allocation_data = db.Column(db.JSON, nullable=False)
    
    # System fields
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_by = db.Column(db.String(255), nullable=True)
    updated_by = db.Column(db.String(255), nullable=True)
    
    # Relationships
    employee = db.relationship('Employee', foreign_keys=[employee_id], backref='overall_kra_allocations')
    
    # Constraints
    __table_args__ = (
        db.UniqueConstraint('employee_id', 'year', name='unique_employee_year_allocation'),
    )
    
    def to_dict(self):
        return {
            'id': self.id,
            'employee_id': self.employee_id,
            'employee': self.employee.to_dict() if self.employee else None,
            'year': self.year,
            'allocation_data': self.allocation_data,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'created_by': self.created_by,
            'updated_by': self.updated_by
        }


# =============================================
# RBAC MODELS
# =============================================

class Permission(db.Model):
    __tablename__ = 'permissions'
    
    id = db.Column(db.Integer, primary_key=True)
    permission_name = db.Column(db.String(100), unique=True, nullable=False)
    permission_description = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    role_permissions = db.relationship('RolePermission', backref='permission', cascade='all, delete-orphan')
    
    def to_dict(self):
        return {
            'id': self.id,
            'permission_name': self.permission_name,
            'permission_description': self.permission_description,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class Role(db.Model):
    __tablename__ = 'roles'
    
    id = db.Column(db.Integer, primary_key=True)
    role_name = db.Column(db.String(100), unique=True, nullable=False)
    role_description = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    role_permissions = db.relationship('RolePermission', backref='role', cascade='all, delete-orphan')
    
    def to_dict(self):
        return {
            'id': self.id,
            'role_name': self.role_name,
            'role_description': self.role_description,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class RolePermission(db.Model):
    __tablename__ = 'role_permissions'
    
    id = db.Column(db.Integer, primary_key=True)
    role_id = db.Column(db.Integer, db.ForeignKey('roles.id'), nullable=False)
    permission_id = db.Column(db.Integer, db.ForeignKey('permissions.id'), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    # Unique constraint to prevent duplicate role-permission pairs
    __table_args__ = (
        db.UniqueConstraint('role_id', 'permission_id', name='unique_role_permission'),
    )
    
    def to_dict(self):
        return {
            'id': self.id,
            'role_id': self.role_id,
            'permission_id': self.permission_id,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


class Goal(db.Model):
    __tablename__ = 'goals'
    
    id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=False)
    kra_id = db.Column(db.Integer, db.ForeignKey('kras.id'), nullable=False)
    description = db.Column(db.Text, nullable=False)
    priority = db.Column(db.String(20), nullable=False, default='medium')
    weightage = db.Column(db.Integer, nullable=False, default=0)
    start_date = db.Column(db.Date, nullable=False)
    target_date = db.Column(db.Date, nullable=False)
    actual_end_date = db.Column(db.Date, nullable=True)
    status = db.Column(db.String(20), nullable=False, default='backlog')
    rating = db.Column(db.Integer, nullable=True)  # 1-5 star rating
    rating_given_by = db.Column(db.String(255), nullable=True)  # Name of the person who gave the rating
    self_rating = db.Column(db.Integer, nullable=True)  # 1-5 star self rating by goal owner
    live_or_archived = db.Column(db.String(20), nullable=False, default='live')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_by = db.Column(db.String(255), nullable=True)
    updated_by = db.Column(db.String(255), nullable=True)
    
    # Relationships
    employee = db.relationship('Employee', backref='goals')
    kra = db.relationship('KRA', backref='goals')
    milestones = db.relationship('Milestone', backref='goal', cascade='all, delete-orphan')
    comments = db.relationship('GoalComment', backref='goal', cascade='all, delete-orphan')
    self_comments = db.relationship('SelfGoalComment', backref='goal', cascade='all, delete-orphan')

    # Indexes for FK columns
    __table_args__ = (
        db.Index('ix_goal_employee_id', 'employee_id'),
        db.Index('ix_goal_kra_id', 'kra_id'),
    )
    
    def to_dict(self):
        return {
            'id': self.id,
            'employee_id': self.employee_id,
            'kra_id': self.kra_id,
            'description': self.description,
            'priority': self.priority,
            'weightage': self.weightage,
            'start_date': self.start_date.isoformat() if self.start_date else None,
            'target_date': self.target_date.isoformat() if self.target_date else None,
            'actual_end_date': self.actual_end_date.isoformat() if self.actual_end_date else None,
            'status': self.status,
            'rating': self.rating,
            'rating_given_by': self.rating_given_by,
            'self_rating': self.self_rating,
            'live_or_archived': self.live_or_archived,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'created_by': self.created_by,
            'updated_by': self.updated_by
        }


class Milestone(db.Model):
    __tablename__ = 'milestones'
    
    id = db.Column(db.Integer, primary_key=True)
    goal_id = db.Column(db.Integer, db.ForeignKey(GOALS_TABLE_ID), nullable=False)
    description = db.Column(db.Text, nullable=False)
    priority = db.Column(db.String(20), nullable=False, default='medium')
    start_date = db.Column(db.Date, nullable=False)
    target_date = db.Column(db.Date, nullable=False)
    actual_end_date = db.Column(db.Date, nullable=True)
    status = db.Column(db.String(20), nullable=False, default='this_weeks_plan')
    live_or_archived = db.Column(db.String(20), nullable=False, default='live')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_by = db.Column(db.String(255), nullable=True)
    updated_by = db.Column(db.String(255), nullable=True)
    
    # Relationships
    comments = db.relationship('GoalComment', backref='milestone', cascade='all, delete-orphan')
    
    def to_dict(self):
        return {
            'id': self.id,
            'goal_id': self.goal_id,
            'description': self.description,
            'priority': self.priority,
            'start_date': self.start_date.isoformat() if self.start_date else None,
            'target_date': self.target_date.isoformat() if self.target_date else None,
            'actual_end_date': self.actual_end_date.isoformat() if self.actual_end_date else None,
            'status': self.status,
            'live_or_archived': self.live_or_archived,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'created_by': self.created_by,
            'updated_by': self.updated_by
        }


class GoalComment(db.Model):
    __tablename__ = 'goal_comments'
    
    id = db.Column(db.Integer, primary_key=True)
    goal_id = db.Column(db.Integer, db.ForeignKey(GOALS_TABLE_ID), nullable=True)
    milestone_id = db.Column(db.Integer, db.ForeignKey('milestones.id'), nullable=True)
    comment_text = db.Column(db.Text, nullable=False)
    author = db.Column(db.String(255), nullable=False)
    comment_type = db.Column(db.String(20), nullable=False, default='user')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'goal_id': self.goal_id,
            'milestone_id': self.milestone_id,
            'comment_text': self.comment_text,
            'author': self.author,
            'comment_type': self.comment_type,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


class SelfGoalComment(db.Model):
    __tablename__ = 'self_goal_comments'
    
    id = db.Column(db.Integer, primary_key=True)
    goal_id = db.Column(db.Integer, db.ForeignKey(GOALS_TABLE_ID), nullable=False)
    comment_text = db.Column(db.Text, nullable=False)
    author = db.Column(db.String(255), nullable=False)  # Employee ID or email of the goal owner
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    def to_dict(self):
        return {
            'id': self.id,
            'goal_id': self.goal_id,
            'comment_text': self.comment_text,
            'author': self.author,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


# =============================================
# AUDIT LOG MODELS
# =============================================

class AuditLog(db.Model):
    __tablename__ = 'audit_logs'
    
    id = db.Column(db.Integer, primary_key=True)
    user_name = db.Column(db.String(255), nullable=False)
    user_email = db.Column(db.String(255), nullable=False)
    action_page = db.Column(db.String(100), nullable=False)  # Main page (Project, Employee, Skill, etc.)
    action_performed = db.Column(db.String(50), nullable=False)  # CREATE, DELETE, EDIT
    entity_id = db.Column(db.Integer, nullable=True)  # ID of the affected entity
    entity_name = db.Column(db.String(255), nullable=True)  # Name/title of the affected entity
    old_values = db.Column(db.JSON, nullable=True)  # Previous values (for EDIT operations)
    new_values = db.Column(db.JSON, nullable=True)  # New values (for CREATE/EDIT operations)
    timestamp = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
    ip_address = db.Column(db.String(45), nullable=True)  # IPv4 or IPv6
    user_agent = db.Column(db.Text, nullable=True)  # Browser/client information
    
    # Indexes for better query performance
    __table_args__ = (
        db.Index('idx_audit_user_email', 'user_email'),
        db.Index('idx_audit_timestamp', 'timestamp'),
        db.Index('idx_audit_action_page', 'action_page'),
        db.Index('idx_audit_action_performed', 'action_performed'),
    )
    
    def to_dict(self):
        return {
            'id': self.id,
            'user_name': self.user_name,
            'user_email': self.user_email,
            'action_page': self.action_page,
            'action_performed': self.action_performed,
            'entity_id': self.entity_id,
            'entity_name': self.entity_name,
            'old_values': self.old_values,
            'new_values': self.new_values,
            'timestamp': self.timestamp.isoformat() if self.timestamp else None,
            'ip_address': self.ip_address,
            'user_agent': self.user_agent
        }


class EmployeeHierarchy(db.Model):
    """Employee hierarchy table - allows same employee under multiple managers"""
    __tablename__ = 'employee_hierarchy'
    
    id = db.Column(db.Integer, primary_key=True)
    manager_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=False, index=True)
    employee_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=False, index=True)
    
    # System fields
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    manager = db.relationship('Employee', foreign_keys=[manager_id], backref='managed_employees')
    employee = db.relationship('Employee', foreign_keys=[employee_id], backref='hierarchy_managers')
    
    # Index for faster lookups
    __table_args__ = (
        db.Index('idx_manager_employee', 'manager_id', 'employee_id'),
    )
    
    def to_dict(self):
        """Convert hierarchy entry to dictionary"""
        return {
            'id': self.id,
            'manager_id': self.manager_id,
            'employee_id': self.employee_id,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class Program(db.Model):
    __tablename__ = 'programs'
    
    program_id = db.Column(db.Integer, primary_key=True)
    program_name = db.Column(db.String(255), nullable=False)
    program_type = db.Column(db.String(50), nullable=False)  # 'Training' or 'Certification'
    version = db.Column(db.String(50), nullable=True)  # Required when program_type = 'Certification'
    certificate_id = db.Column(db.Integer, db.ForeignKey('certificate_management.certificate_id'), nullable=True)
    description = db.Column(db.Text, nullable=True)
    category_tags = db.Column(db.String(500), nullable=True)  # Comma-separated tags or single category
    estimated_duration = db.Column(db.String(100), nullable=True)  # e.g., "6 weeks", "3 months"
    modules = db.Column(db.JSON, nullable=True)  # JSONB: Stores modules with sub-modules, start dates, end dates, and URLs
    owners = db.Column(db.JSON, nullable=True)  # JSONB: Array of owner employee IDs [10, 15, 20]
    resources = db.Column(db.JSON, nullable=True)  # JSONB: Array of program-level resources
    participants = db.Column(db.JSON, nullable=True)  # JSONB: Array of participant employee IDs (optional)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_by = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=False)
    last_modified_by = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=True)
    
    # Relationships
    certificate = db.relationship('CertificateManagement', foreign_keys=[certificate_id], backref='programs')
    creator = db.relationship('Employee', foreign_keys=[created_by], backref='created_programs')
    modifier = db.relationship('Employee', foreign_keys=[last_modified_by], backref='modified_programs')
    
    # Constraints
    __table_args__ = (
        db.CheckConstraint("program_type IN ('Training', 'Certification')", name='chk_program_type'),
        db.CheckConstraint(
            "(program_type = 'Certification' AND version IS NOT NULL) OR (program_type = 'Training' AND version IS NULL)",
            name='chk_certification_version'
        ),
        db.CheckConstraint(
            "(program_type = 'Certification' AND certificate_id IS NOT NULL) OR (program_type = 'Training' AND certificate_id IS NULL)",
            name='chk_certification_certificate'
        ),
    )
    
    def to_dict(self):
        """Convert program to dictionary for JSON serialization"""
        return {
            'program_id': self.program_id,
            'program_name': self.program_name,
            'program_type': self.program_type,
            'version': self.version,
            'certificate_id': self.certificate_id,
            'description': self.description,
            'category_tags': self.category_tags,
            'estimated_duration': self.estimated_duration,
            'modules': self.modules,
            'owners': self.owners,
            'resources': self.resources,
            'participants': self.participants,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'created_by': self.created_by,
            'last_modified_by': self.last_modified_by
        }


class EmployeeProgramParticipation(db.Model):
    __tablename__ = 'employee_program_participation'
    
    id = db.Column(db.Integer, primary_key=True)
    program_id = db.Column(db.Integer, db.ForeignKey('programs.program_id', ondelete='CASCADE'), nullable=False)
    employee_id = db.Column(db.Integer, db.ForeignKey('employees.id', ondelete='CASCADE'), nullable=False)
    
    # Calculated employee-level values (derived from modules/submodules)
    start_date = db.Column(db.Date, nullable=True)
    end_date = db.Column(db.Date, nullable=True)
    progress = db.Column(db.Integer, default=0)  # 0-100
    status = db.Column(db.String(20), default='Not Started')  # Derived from progress, but stored for quick access
    total_change_count = db.Column(db.Integer, default=0)
    
    # JSONB columns for storing nested data
    module_data = db.Column(db.JSON, nullable=False, default=list)  # Stores modules with submodules and changes
    date_change_history = db.Column(db.JSON, nullable=False, default=list)  # Stores date change history
    comment = db.Column(db.JSON, nullable=False, default=list)  # Stores comments: [{id, text, author_id, author_name, created_at, updated_at}, ...]
    base_date = db.Column(db.JSON, nullable=True, default=dict)  # Stores base dates: {moduleId: {submoduleId: {startDate, endDate}, ...}, ...}
    
    # Metadata
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_by = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=True)
    last_modified_by = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=True)
    
    # Relationships
    program = db.relationship('Program', foreign_keys=[program_id], backref='participations')
    employee = db.relationship('Employee', foreign_keys=[employee_id], backref='program_participations')
    creator = db.relationship('Employee', foreign_keys=[created_by], backref='created_participations')
    modifier = db.relationship('Employee', foreign_keys=[last_modified_by], backref='modified_participations')
    
    # Constraints
    __table_args__ = (
        db.UniqueConstraint('program_id', 'employee_id', name='unique_program_employee'),
        db.CheckConstraint("progress >= 0 AND progress <= 100", name='chk_progress_range'),
        db.CheckConstraint("status IN ('Not Started', 'In Progress', 'Completed')", name='chk_status_values'),
    )
    
    def to_dict(self):
        """Convert participation to dictionary for JSON serialization"""
        return {
            'id': self.id,
            'program_id': self.program_id,
            'employee_id': self.employee_id,
            'start_date': self.start_date.isoformat() if self.start_date else None,
            'end_date': self.end_date.isoformat() if self.end_date else None,
            'progress': self.progress,
            'status': self.status,
            'total_change_count': self.total_change_count,
            'module_data': self.module_data if self.module_data else [],
            'date_change_history': self.date_change_history if self.date_change_history else [],
            'comment': self.comment if self.comment else [],
            'base_date': self.base_date if self.base_date else {},
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'created_by': self.created_by,
            'last_modified_by': self.last_modified_by
        }
# =============================================
# PERFORMANCE EVALUATION MODELS
# =============================================

class PerformanceEvaluation(db.Model):
    __tablename__ = 'performance_evaluations'
    
    evaluation_id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=False)
    evaluator_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=False)
    period_month = db.Column(db.Integer, nullable=False)
    period_year = db.Column(db.Integer, nullable=False)
    talent_segment = db.Column(db.String(50), nullable=False)
    role_effectiveness_score = db.Column(db.Numeric(3, 2), nullable=True)
    values_score = db.Column(db.Numeric(3, 2), nullable=True)
    dna_score = db.Column(db.Numeric(3, 2), nullable=True)
    leadership_score = db.Column(db.Numeric(3, 2), nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    
    # Relationships
    employee = db.relationship('Employee', foreign_keys=[employee_id], backref='performance_evaluations')
    evaluator = db.relationship('Employee', foreign_keys=[evaluator_id], backref='evaluations_created')
    
    # Constraints
    __table_args__ = (
        db.CheckConstraint('period_month >= 1 AND period_month <= 12', name='chk_period_month'),
        db.CheckConstraint("talent_segment IN ('Star', 'High Potential', 'Core', 'Development Zone')", name='chk_talent_segment'),
        db.UniqueConstraint('employee_id', 'period_month', 'period_year', name='uk_employee_period'),
    )
    
    def to_dict(self):
        """Convert evaluation to dictionary, calculating overall_score on-the-fly"""
        # Calculate overall weighted score
        overall_score = None
        if all([self.role_effectiveness_score, self.values_score, self.dna_score, self.leadership_score]):
            overall_score = float(
                (float(self.role_effectiveness_score) * 0.20) +
                (float(self.values_score) * 0.35) +
                (float(self.dna_score) * 0.30) +
                (float(self.leadership_score) * 0.15)
            )
        
        return {
            'evaluation_id': self.evaluation_id,
            'employee_id': self.employee_id,
            'evaluator_id': self.evaluator_id,
            'period_month': self.period_month,
            'period_year': self.period_year,
            'overall_score': round(overall_score, 2) if overall_score else None,
            'talent_segment': self.talent_segment,
            'role_effectiveness_score': float(self.role_effectiveness_score) if self.role_effectiveness_score else None,
            'values_score': float(self.values_score) if self.values_score else None,
            'dna_score': float(self.dna_score) if self.dna_score else None,
            'leadership_score': float(self.leadership_score) if self.leadership_score else None,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'employee': self.employee.to_dict() if self.employee else None,
            'evaluator': self.evaluator.to_dict() if self.evaluator else None
        }


class EvaluationCriteria(db.Model):
    __tablename__ = 'evaluation_criteria'
    
    id = db.Column(db.Integer, primary_key=True)
    evaluation_id = db.Column(db.Integer, db.ForeignKey('performance_evaluations.evaluation_id', ondelete='CASCADE'), nullable=False)
    category = db.Column(db.String(50), nullable=False)
    criterion_name = db.Column(db.String(100), nullable=False)
    score = db.Column(db.Integer, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)
    
    # Relationships
    evaluation = db.relationship('PerformanceEvaluation', foreign_keys=[evaluation_id], backref='criteria')
    
    # Constraints
    __table_args__ = (
        db.CheckConstraint('score >= 1 AND score <= 5', name='chk_score_range'),
        db.CheckConstraint("category IN ('Role Effectiveness', 'Core Values & Work Ethic', 'SquareShift DNA', 'Growth & Leadership')", name='chk_category'),
        db.UniqueConstraint('evaluation_id', 'criterion_name', name='uk_evaluation_criterion'),
    )
    
    def to_dict(self):
        return {
            'id': self.id,
            'evaluation_id': self.evaluation_id,
            'category': self.category,
            'criterion_name': self.criterion_name,
            'score': self.score,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


# ============================================================================
# MORALE TRACKER MODELS
# ============================================================================

class PeerCategory(db.Model):
    """Reference table for 6 peer recognition question categories"""
    __tablename__ = 'peer_categories'
    
    category_id = db.Column(db.Integer, primary_key=True)
    category_name = db.Column(db.String(100), nullable=False)
    
    def to_dict(self):
        return {
            'category_id': self.category_id,
            'category_name': self.category_name
        }


class PeerQuestion(db.Model):
    """Reference table for 12 peer recognition questions"""
    __tablename__ = 'peer_questions'
    
    question_id = db.Column(db.Integer, primary_key=True)
    category_id = db.Column(db.Integer, db.ForeignKey('peer_categories.category_id'), nullable=False)
    question_number = db.Column(db.String(10), nullable=False, unique=True)  # Q1-Q12
    question_text = db.Column(db.Text, nullable=False)
    is_red_flags = db.Column(db.Boolean, nullable=False, default=False)  # True for Q9, Q10, Q11
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    # Relationships
    category = db.relationship('PeerCategory', backref='questions')
    
    def to_dict(self):
        return {
            'question_id': self.question_id,
            'category_id': self.category_id,
            'question_number': self.question_number,
            'question_text': self.question_text,
            'is_red_flags': self.is_red_flags,
            'is_active': self.is_active,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


class MoraleEntry(db.Model):
    """Main entry table for morale tracker - one entry per employee per period"""
    __tablename__ = 'morale_entries'
    
    entry_id = db.Column(db.Integer, primary_key=True)
    employee_id = db.Column(db.Integer, db.ForeignKey('employees.id', ondelete='CASCADE'), nullable=False)
    evaluator_id = db.Column(db.Integer, db.ForeignKey(EMPLOYEES_TABLE_ID), nullable=False)
    period_month = db.Column(db.Integer, nullable=False)  # 1-12
    period_year = db.Column(db.Integer, nullable=False)
    morale_score = db.Column(db.Integer, nullable=False)  # 1-5
    engagement_score = db.Column(db.Integer, nullable=False)  # 1-5
    enps_score = db.Column(db.Integer, nullable=False)  # 0-10
    assessment_notes = db.Column(db.Text, nullable=False)  # Required
    session_notes = db.Column(db.Text, nullable=True)  # Optional
    one_on_one_occurred = db.Column(db.Boolean, nullable=False, default=False)
    skip_level_occurred = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    employee = db.relationship('Employee', foreign_keys=[employee_id], backref='morale_entries')
    evaluator = db.relationship('Employee', foreign_keys=[evaluator_id])
    
    # Unique constraint: one entry per employee per period
    __table_args__ = (
        db.UniqueConstraint('employee_id', 'period_month', 'period_year', name='uk_morale_employee_period'),
    )
    
    def to_dict(self):
        return {
            'entry_id': self.entry_id,
            'employee_id': self.employee_id,
            'evaluator_id': self.evaluator_id,
            'period_month': self.period_month,
            'period_year': self.period_year,
            'morale_score': self.morale_score,
            'engagement_score': self.engagement_score,
            'enps_score': self.enps_score,
            'assessment_notes': self.assessment_notes,
            'session_notes': self.session_notes,
            'one_on_one_occurred': self.one_on_one_occurred,
            'skip_level_occurred': self.skip_level_occurred,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class PeerResponse(db.Model):
    """Stores peer recognition question responses in JSONB format - only 3 enabled questions per entry"""
    __tablename__ = 'peer_responses'
    
    id = db.Column(db.Integer, primary_key=True)
    entry_id = db.Column(db.Integer, db.ForeignKey('morale_entries.entry_id', ondelete='CASCADE'), nullable=False, unique=True)
    enabled_questions = db.Column(db.JSON, nullable=False)  # JSONB: {"Q1": {employee_ids: [], who_response: "", why_response: "..."}, ...}
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    entry = db.relationship('MoraleEntry', backref='peer_response')
    
    def to_dict(self):
        return {
            'id': self.id,
            'entry_id': self.entry_id,
            'enabled_questions': self.enabled_questions,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }
    
    def get_question_ids(self):
        """Extract question_number keys from JSONB and map to question_id"""
        if not self.enabled_questions:
            return {}
        question_numbers = list(self.enabled_questions.keys())
        questions = PeerQuestion.query.filter(PeerQuestion.question_number.in_(question_numbers)).all()
        return {qn.question_number: qn.question_id for qn in questions}


class PeerResponseEmployee(db.Model):
    """Junction table storing Employee IDs referenced in peer responses"""
    __tablename__ = 'peer_response_employees'
    
    id = db.Column(db.Integer, primary_key=True)
    response_id = db.Column(db.Integer, db.ForeignKey('peer_responses.id', ondelete='CASCADE'), nullable=False)
    employee_id = db.Column(db.Integer, db.ForeignKey('employees.id', ondelete='CASCADE'), nullable=False)
    question_id = db.Column(db.Integer, db.ForeignKey('peer_questions.question_id', ondelete='CASCADE'), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    # Relationships
    response = db.relationship('PeerResponse', backref='employee_mentions')
    employee = db.relationship('Employee', backref='peer_mentions')
    question = db.relationship('PeerQuestion', backref='employee_mentions')
    
    # Unique constraint: prevent duplicate employee mentions for same question in same response
    __table_args__ = (
        db.UniqueConstraint('response_id', 'employee_id', 'question_id', name='uk_response_employee_question'),
    )
    
    def to_dict(self):
        return {
            'id': self.id,
            'response_id': self.response_id,
            'employee_id': self.employee_id,
            'question_id': self.question_id,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


class PendingUpdate(db.Model):
    """Stores employee updates from Zoho webhooks pending admin approval"""
    __tablename__ = 'pending_updates'
    
    id = db.Column(db.Integer, primary_key=True)
    
    # Zoho employee identification
    zoho_link_id = db.Column(db.String(100), nullable=False, index=True)  # zoho_id from webhook
    
    # Employee matching fields
    employee_id = db.Column(db.String(50), nullable=True, index=True)  # Existing employee_id if update
    email = db.Column(db.String(120), nullable=True, index=True)  # For matching existing employees
    
    # Update metadata
    update_type = db.Column(db.String(20), nullable=False, default='UPDATE')  # 'CREATE' or 'UPDATE'
    status = db.Column(db.String(20), nullable=False, default='PENDING')  # 'PENDING', 'APPROVED', 'REJECTED'
    
    # Payload storage
    normalized_data = db.Column(db.JSON, nullable=False)  # Transformed employee data ready to apply
    
    # Review information
    reviewed_by = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=True)
    
    # System fields
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    reviewer = db.relationship('User', foreign_keys=[reviewed_by], backref='reviewed_updates')
    
    def to_dict(self):
        """Convert pending update to dictionary for JSON serialization"""
        return {
            'id': self.id,
            'zoho_link_id': self.zoho_link_id,
            'employee_id': self.employee_id,
            'email': self.email,
            'update_type': self.update_type,
            'status': self.status,
            'normalized_data': self.normalized_data,
            'reviewed_by': self.reviewed_by,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class ProjectDocumentation(db.Model):
    """Project documentation table - stores project documentation details"""
    __tablename__ = 'project_documentation'
    
    id = db.Column(db.Integer, primary_key=True)
    project_id = db.Column(db.Integer, db.ForeignKey('projects.id', ondelete='CASCADE'), nullable=False, unique=True)
    
    # Owners - JSON format: {"project_owner_id": 1, "product_owner_id": 2, "technical_owner_id": 3}
    owners = db.Column(db.JSON, nullable=True)
    
    # Document sections - each stored as JSON with sub-values
    ideation_and_discovery = db.Column(db.JSON, nullable=True)  # Vision/BRD, Market Research, GTM Strategy
    planning = db.Column(db.JSON, nullable=True)  # Product Roadmap, Project Planner, Scope Changes, RTM, Risk Assessment
    design_architecture = db.Column(db.JSON, nullable=True)  # Architecture Document, Architecture Review, HLD/LLD, UI/UX, Cloud Cost
    data_foundation_setup = db.Column(db.JSON, nullable=True)  # Golden Dataset, Edge Case Data, Data Reset
    mvp_build_phase = db.Column(db.JSON, nullable=True)  # MVP/Prototype, Feature Development, API Documentation
    engineering_quality_process = db.Column(db.JSON, nullable=True)  # Sprint Artifacts, Code Review, CI/CD, Environment Setup
    testing_validation = db.Column(db.JSON, nullable=True)  # Test Cases, Unit/Integration Testing, QA Validation, QA Failure, UAT
    release_closure = db.Column(db.JSON, nullable=True)  # Sprint Review, Release Notes
    launch_enablement = db.Column(db.JSON, nullable=True)  # Feature Deck, Product Documentation, Marketing Material
    
    # System fields
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    project = db.relationship('Project', foreign_keys=[project_id], backref='documentation')
    
    def to_dict(self):
        return {
            'id': self.id,
            'project_id': self.project_id,
            'owners': self.owners,
            'ideation_and_discovery': self.ideation_and_discovery,
            'planning': self.planning,
            'design_architecture': self.design_architecture,
            'data_foundation_setup': self.data_foundation_setup,
            'mvp_build_phase': self.mvp_build_phase,
            'engineering_quality_process': self.engineering_quality_process,
            'testing_validation': self.testing_validation,
            'release_closure': self.release_closure,
            'launch_enablement': self.launch_enablement,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }




