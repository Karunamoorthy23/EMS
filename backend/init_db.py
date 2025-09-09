#!/usr/bin/env python3
"""
Database initialization script for Employee Management System
Run this script to create tables and seed initial data
"""

from app import app
from models import db, User, Employee
from datetime import date

def init_database():
    """Initialize database with tables and seed data"""
    with app.app_context():
        # Create all tables
        print("Creating database tables...")
        db.create_all()
        print("✓ Tables created successfully")
        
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
            print("✓ Admin user created")
        else:
            print("✓ Admin user already exists")
        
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
            print("✓ Demo user created")
        else:
            print("✓ Demo user already exists")
        
        # Create sample employees
        sample_employees = [
            {
                'employee_id': 'EMP001',
                'first_name': 'John',
                'last_name': 'Doe',
                'email': 'john.doe@squareshift.co',
                'phone': '+65 9123 4567',
                'department': 'Engineering',
                'position': 'Senior Software Engineer',
                'salary': 8000.00,
                'hire_date': date(2022, 1, 15)
            },
            {
                'employee_id': 'EMP002',
                'first_name': 'Jane',
                'last_name': 'Smith',
                'email': 'jane.smith@squareshift.co',
                'phone': '+65 9234 5678',
                'department': 'Marketing',
                'position': 'Marketing Manager',
                'salary': 7500.00,
                'hire_date': date(2021, 6, 1)
            },
            {
                'employee_id': 'EMP003',
                'first_name': 'Mike',
                'last_name': 'Johnson',
                'email': 'mike.johnson@squareshift.co',
                'phone': '+65 9345 6789',
                'department': 'HR',
                'position': 'HR Specialist',
                'salary': 6000.00,
                'hire_date': date(2023, 3, 10)
            }
        ]
        
        for emp_data in sample_employees:
            existing_emp = Employee.query.filter_by(employee_id=emp_data['employee_id']).first()
            if not existing_emp:
                employee = Employee(**emp_data)
                db.session.add(employee)
                print(f"✓ Employee {emp_data['employee_id']} created")
            else:
                print(f"✓ Employee {emp_data['employee_id']} already exists")
        
        # Commit all changes
        db.session.commit()
        print("\n🎉 Database initialization completed successfully!")
        print("\nDefault login credentials:")
        print("Admin: admin@squareshift.co / admin123")
        print("Demo: demo@squareshift.co / demo123")

if __name__ == '__main__':
    init_database()
