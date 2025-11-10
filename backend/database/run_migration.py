"""
Script to run database migration for project_files column
"""
import sys
import os

# Add parent directory to path first
backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, backend_dir)

# Load environment variables BEFORE importing Config
from dotenv import load_dotenv

# Try loading from config directory first (flask.env)
config_env = os.path.join(backend_dir, 'config', 'flask.env')
if os.path.exists(config_env):
    load_dotenv(config_env)
    print(f"Loaded environment variables from {config_env}")
else:
    print(f"Warning: flask.env file not found at {config_env}")
    # Try loading from backend directory (.env)
    env_file = os.path.join(backend_dir, '.env')
    if os.path.exists(env_file):
        load_dotenv(env_file)
        print(f"Loaded environment variables from {env_file}")
    else:
        print(f"Warning: No .env file found")

# Now import Config after environment variables are loaded
from config.config import Config
import pg8000

def run_migration():
    """Execute the migration to update project_files column size"""
    
    print("Connecting to database...")
    conn = None
    
    try:
        # Get database connection using the same method as the app
        conn = Config.getconn()
        cursor = conn.cursor()
        
        print("Connected successfully. Running migration...")
        
        # Read migration SQL file
        migration_file = os.path.join(os.path.dirname(__file__), 'migration_update_project_files_column.sql')
        with open(migration_file, 'r') as f:
            migration_sql = f.read()
        
        # Split by semicolon and execute each statement
        statements = [s.strip() for s in migration_sql.split(';') if s.strip() and not s.strip().startswith('--')]
        
        for statement in statements:
            print(f"Executing: {statement[:100]}...")
            cursor.execute(statement)
        
        conn.commit()
        print("✅ Migration completed successfully!")
        print("The project_files column has been updated to VARCHAR(500)")
        
        # Verify the change
        cursor.execute("""
            SELECT column_name, data_type, character_maximum_length 
            FROM information_schema.columns 
            WHERE table_name = 'projects' AND column_name = 'project_files'
        """)
        result = cursor.fetchone()
        if result:
            print(f"✅ Verification: project_files is now {result[1]}({result[2]})")
        
        cursor.close()
        return True
        
    except Exception as e:
        print(f"❌ Error running migration: {str(e)}")
        if conn:
            conn.rollback()
        return False
        
    finally:
        if conn:
            conn.close()
            print("Database connection closed.")

if __name__ == '__main__':
    success = run_migration()
    sys.exit(0 if success else 1)
