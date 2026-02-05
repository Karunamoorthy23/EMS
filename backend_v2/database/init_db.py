#!/usr/bin/env python3
"""
Database initialization script for Employee Management System
Run this script to create tables and seed initial data
"""

from app import app
from .models import db, User, Employee, Project, ProjectAllocation, Skill, EmployeeSkill, Certificate, CertificateManagement, EmployeeCertificate, Practice, Goal, Milestone, GoalComment
from datetime import date, datetime

def init_database():
    """Initialize database with tables and seed data"""
    with app.app_context():
        # Create all tables
        print("Creating database tables...")
        db.create_all()
        print("[OK] Tables created successfully")
        
        # Check if admin user already exists
        admin_user = User.query.filter_by(email='admin@squareshift.co').first()
        if not admin_user:
            # Create admin user
            admin_user = User(
                email='admin@squareshift.co',
                name='Admin User',
                role='admin'
            )
            admin_user.set_password('admin123')
            db.session.add(admin_user)
            print("[OK] Admin user created")
        else:
            print("[OK] Admin user already exists")
        
        # Check if demo user already exists
        demo_user = User.query.filter_by(email='demo@squareshift.co').first()
        if not demo_user:
            # Create demo user
            demo_user = User(
                email='demo@squareshift.co',
                name='Demo User',
                role='demo'
            )
            demo_user.set_password('demo123')
            db.session.add(demo_user)
            print("[OK] Demo user created")
        else:
            print("[OK] Demo user already exists")
        
        # Create sample employees with comprehensive data
        sample_employees = [
            {
                'zoho_link_id': 'ZH001',
                'employee_id': 'EMP001',
                'first_name': 'John',
                'last_name': 'Doe',
                'email': 'john.doe@squareshift.co',
                'personal_email': 'john.personal@gmail.com',
                'mobile_number': '+65 9123 4567',
                'date_of_birth': date(1990, 5, 15),
                'father_name': 'Robert Doe',
                'gender': 'Male',
                'marital_status': 'Married',
                'blood_group': 'O+',
                'age': 33,
                'department': 'Engineering',
                'designation': 'Senior Software Engineer',
                'zoho_role': 'Developer',
                'work_location_state': 'Singapore',
                'employee_status': 'Active',
                'employment_type': 'Full-time',
                'onboarding_status': 'Completed',
                'date_of_joining': date(2022, 1, 15),
                'current_experience': 2.5,
                'total_experience': 8.0,
                'expertise': 'Python, React, PostgreSQL, Cloud Architecture',
                'passport': 'X1234567',
                'aadhaar': '1234-5678-9012',
                'pan': 'ABCDE1234F'
            },
            {
                'zoho_link_id': 'ZH002',
                'employee_id': 'EMP002',
                'first_name': 'Jane',
                'last_name': 'Smith',
                'email': 'jane.smith@squareshift.co',
                'personal_email': 'jane.smith@outlook.com',
                'mobile_number': '+65 9234 5678',
                'date_of_birth': date(1988, 8, 22),
                'father_name': 'William Smith',
                'gender': 'Female',
                'marital_status': 'Single',
                'blood_group': 'A+',
                'age': 35,
                'department': 'Marketing',
                'designation': 'Marketing Manager',
                'zoho_role': 'Manager',
                'work_location_state': 'Singapore',
                'employee_status': 'Active',
                'employment_type': 'Full-time',
                'onboarding_status': 'Completed',
                'date_of_joining': date(2021, 6, 1),
                'current_experience': 3.0,
                'total_experience': 10.0,
                'expertise': 'Digital Marketing, Brand Strategy, Social Media, Analytics',
                'passport': 'Y7654321',
                'aadhaar': '2345-6789-0123',
                'pan': 'FGHIJ5678K'
            },
            {
                'zoho_link_id': 'ZH003',
                'employee_id': 'EMP003',
                'first_name': 'Mike',
                'last_name': 'Johnson',
                'email': 'mike.johnson@squareshift.co',
                'personal_email': 'mike.j@yahoo.com',
                'mobile_number': '+65 9345 6789',
                'date_of_birth': date(1992, 12, 3),
                'father_name': 'David Johnson',
                'gender': 'Male',
                'marital_status': 'Single',
                'blood_group': 'B+',
                'age': 31,
                'department': 'Human Resources',
                'designation': 'HR Specialist',
                'zoho_role': 'HR',
                'work_location_state': 'Singapore',
                'employee_status': 'Active',
                'employment_type': 'Full-time',
                'onboarding_status': 'Completed',
                'date_of_joining': date(2023, 3, 10),
                'current_experience': 1.0,
                'total_experience': 5.0,
                'expertise': 'Talent Acquisition, Employee Relations, Performance Management',
                'passport': 'Z9876543',
                'aadhaar': '3456-7890-1234',
                'pan': 'KLMNO9012P'
            }
        ]
        
        for emp_data in sample_employees:
            existing_emp = Employee.query.filter_by(employee_id=emp_data['employee_id']).first()
            if not existing_emp:
                employee = Employee(**emp_data)
                db.session.add(employee)
                print(f"[OK] Employee {emp_data['employee_id']} created")
            else:
                print(f"[OK] Employee {emp_data['employee_id']} already exists")
        
        # Commit employees before creating allocations
        db.session.commit()
        
        # Create sample projects
        sample_projects = [
            {
                'name': 'Employee Management System',
                'description': 'Core system for managing employee data and information',
                'status': 'Active',
                'start_date': date(2024, 1, 15),
                'end_date': date(2024, 6, 30),
                'estimated_team_size': 8,
                'progress_percentage': 75,
                'priority': 'High'
            },
            {
                'name': 'SSO Integration',
                'description': 'Single Sign-On implementation for secure authentication',
                'status': 'Active',
                'start_date': date(2024, 2, 1),
                'end_date': date(2024, 4, 30),
                'estimated_team_size': 4,
                'progress_percentage': 90,
                'priority': 'Medium'
            },
            {
                'name': 'Mobile App Development',
                'description': 'Mobile application for employee self-service',
                'status': 'Planning',
                'start_date': date(2024, 5, 1),
                'end_date': date(2024, 12, 31),
                'estimated_team_size': 12,
                'progress_percentage': 10,
                'priority': 'Medium'
            },
            {
                'name': 'Data Analytics Dashboard',
                'description': 'Analytics and reporting dashboard for HR insights',
                'status': 'Completed',
                'start_date': date(2023, 10, 1),
                'end_date': date(2024, 1, 31),
                'estimated_team_size': 6,
                'progress_percentage': 100,
                'priority': 'Low'
            }
        ]
        
        for project_data in sample_projects:
            existing_project = Project.query.filter_by(name=project_data['name']).first()
            if not existing_project:
                project = Project(**project_data)
                db.session.add(project)
                print(f"[OK] Project {project_data['name']} created")
            else:
                print(f"[OK] Project {project_data['name']} already exists")
        
        # Commit projects before creating allocations
        db.session.commit()
        
        # Create sample allocations
        # Get the actual employee IDs for our sample employees
        john_doe = Employee.query.filter_by(employee_id='EMP001').first()
        jane_smith = Employee.query.filter_by(employee_id='EMP002').first()
        mike_johnson = Employee.query.filter_by(employee_id='EMP003').first()
        
        # Get the actual project IDs
        emp_mgmt_project = Project.query.filter_by(name='Employee Management System').first()
        sso_project = Project.query.filter_by(name='SSO Integration').first()
        
        sample_allocations = [
            {
                'employee_id': john_doe.id if john_doe else None,  # John Doe
                'project_id': emp_mgmt_project.id if emp_mgmt_project else None,   # Employee Management System
                'role': 'Lead Developer',
                'allocation_percentage': 100,
                'start_date': date(2024, 1, 15),
                'end_date': date(2024, 6, 30),
                'status': 'Active'
            },
            {
                'employee_id': jane_smith.id if jane_smith else None,  # Jane Smith
                'project_id': emp_mgmt_project.id if emp_mgmt_project else None,   # Employee Management System
                'role': 'Frontend Developer',
                'allocation_percentage': 80,
                'start_date': date(2024, 1, 15),
                'end_date': date(2024, 6, 30),
                'status': 'Active'
            },
            {
                'employee_id': mike_johnson.id if mike_johnson else None,  # Mike Johnson
                'project_id': sso_project.id if sso_project else None,   # SSO Integration
                'role': 'Backend Developer',
                'allocation_percentage': 100,
                'start_date': date(2024, 2, 1),
                'end_date': date(2024, 4, 30),
                'status': 'Active'
            }
        ]
        
        for allocation_data in sample_allocations:
            existing_allocation = ProjectAllocation.query.filter_by(
                employee_id=allocation_data['employee_id'],
                project_id=allocation_data['project_id']
            ).first()
            if not existing_allocation:
                allocation = ProjectAllocation(**allocation_data)
                db.session.add(allocation)
                print(f"[OK] Allocation created for employee {allocation_data['employee_id']}")
            else:
                print(f"[OK] Allocation for employee {allocation_data['employee_id']} already exists")
        
        # Create sample skills with parent categories
        sample_skills = [
        ]
        
        for skill_data in sample_skills:
            existing_skill = Skill.query.filter_by(
                skill_name=skill_data['skill_name'],
                skill_category=skill_data['skill_category']
            ).first()
            if not existing_skill:
                skill = Skill(**skill_data)
                db.session.add(skill)
                print(f"[OK] Skill {skill_data['skill_name']} created")
            else:
                print(f"[OK] Skill {skill_data['skill_name']} already exists")
        
        # Create sample certificates
        sample_certificates = [
        ]
        
        for cert_data in sample_certificates:
            if cert_data['emp_id']:  # Only create if employee exists
                existing_cert = Certificate.query.filter_by(
                    certificate_name=cert_data['certificate_name'],
                    emp_id=cert_data['emp_id']
                ).first()
                if not existing_cert:
                    certificate = Certificate(**cert_data)
                    db.session.add(certificate)
                    print(f"[OK] Certificate {cert_data['certificate_name']} created for employee {cert_data['emp_id']}")
                else:
                    print(f"[OK] Certificate {cert_data['certificate_name']} already exists for employee {cert_data['emp_id']}")
        
        # Create predefined practices
        predefined_practices = [
            'Digital', 'Elastic', 'Data Engineering', 'ML', 'Agents', 
            'Looker', 'Infra', 'GenAI', 'Cloud'
        ]
        
        for practice_name in predefined_practices:
            existing_practice = Practice.query.filter_by(name=practice_name).first()
            if not existing_practice:
                practice = Practice(
                    name=practice_name,
                    is_predefined=True
                )
                db.session.add(practice)
                print(f"[OK] Practice {practice_name} created")
            else:
                print(f"[OK] Practice {practice_name} already exists")
        
        # Commit all changes
        db.session.commit()
        print("\n[SUCCESS] Database initialization completed successfully!")
        print("\nDefault login credentials:")
        print("Admin: admin@squareshift.co / admin123")
        print("Demo: demo@squareshift.co / demo123")

if __name__ == '__main__':
    init_database()
