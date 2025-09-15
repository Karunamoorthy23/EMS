#!/usr/bin/env python3
"""
Database Migration Script Runner
This script safely applies the schema changes to your existing database.
"""

import os
import sys
from pathlib import Path

def run_migration():
    """Run the migration script on the database"""
    
    # Get database connection details from environment variables
    db_host = os.getenv('DB_HOST', 'localhost')
    db_port = os.getenv('DB_PORT', '5432')
    db_name = os.getenv('DB_NAME', 'employee_management')
    db_user = os.getenv('DB_USER', 'postgres')
    db_password = os.getenv('DB_PASSWORD', '')
    
    print(f"Connecting to database: {db_name} on {db_host}:{db_port}")
    
    if not all([db_host, db_name, db_user, db_password]):
        print("❌ Missing database connection details. Please set these environment variables:")
        print("  DB_HOST=your_host")
        print("  DB_PORT=5432") 
        print("  DB_NAME=your_database")
        print("  DB_USER=your_username")
        print("  DB_PASSWORD=your_password")
        return False
    
    # Read the migration script
    migration_file = Path(__file__).parent / "database" / "migration_script.sql"
    
    if not migration_file.exists():
        print(f"❌ Migration file not found: {migration_file}")
        return False
    
    try:
        import psycopg2
        from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT
        
        # Connect to database
        conn = psycopg2.connect(
            host=db_host,
            port=db_port,
            database=db_name,
            user=db_user,
            password=db_password
        )
        conn.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT)
        
        cursor = conn.cursor()
        
        # Read and execute migration script
        with open(migration_file, 'r', encoding='utf-8') as f:
            migration_sql = f.read()
        
        print("🔄 Running migration script...")
        cursor.execute(migration_sql)
        
        print("✅ Migration completed successfully!")
        print("\n📋 Summary of changes:")
        print("  ✓ Added new columns to existing tables")
        print("  ✓ Created new tables: departments, skills, employee_skills, project_budget_breakdown")
        print("  ✓ Added constraints and indexes")
        print("  ✓ Inserted sample data")
        
        cursor.close()
        conn.close()
        
        return True
        
    except ImportError:
        print("❌ psycopg2 not installed. Install it with:")
        print("  pip install psycopg2-binary")
        return False
        
    except psycopg2.Error as e:
        print(f"❌ Database error: {e}")
        return False
    except Exception as e:
        print(f"❌ Error: {e}")
        return False

if __name__ == "__main__":
    print("🚀 Employee Management Database Migration")
    print("=" * 50)
    
    success = run_migration()
    
    if success:
        print("\n🎉 Migration completed successfully!")
        print("Your database now includes all the new features from the HTML schema.")
    else:
        print("\n❌ Migration failed. Please check the errors above.")
        sys.exit(1)
