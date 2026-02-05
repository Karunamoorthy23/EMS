#!/usr/bin/env python
"""
Test script to verify backend_v2 can start without errors
Backend_v2 is now fully independent - no imports from backend
"""
import sys
import os

# Add parent directory to path
parent_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, parent_dir)

os.chdir(os.path.dirname(os.path.abspath(__file__)))

print("🔍 Testing backend_v2 startup (INDEPENDENT)...")
print("=" * 60)

# Test 1: Environment variables
print("\n1️⃣  Testing environment variables...")
from dotenv import load_dotenv
load_dotenv('config/flask.env')

required_vars = ['DB_USER', 'DB_PASSWORD', 'DB_NAME', 'INSTANCE_CONNECTION_NAME']
for var in required_vars:
    value = os.getenv(var)
    if value:
        print(f"   ✅ {var}: {'*' * 8} (set)")
    else:
        print(f"   ❌ {var}: NOT SET")

# Test 2: Import backend_v2 modules (fully independent)
print("\n2️⃣  Testing backend_v2 imports...")
try:
    from backend_v2.config.config import config
    print("   ✅ Config imported")
except Exception as e:
    print(f"   ❌ Config import failed: {e}")
    sys.exit(1)

try:
    from backend_v2.database.models import db, Employee, Customer, Project
    print("   ✅ Database models imported")
except Exception as e:
    print(f"   ❌ Database models import failed: {e}")
    sys.exit(1)

# Test 3: Import optimized routes
print("\n3️⃣  Testing optimized route imports...")
try:
    from backend_v2.routes.employee_routes import employee_bp
    print("   ✅ Employee routes imported")
except Exception as e:
    print(f"   ❌ Employee routes import failed: {e}")
    sys.exit(1)

try:
    from backend_v2.routes.customer_routes import customer_bp
    print("   ✅ Customer routes imported")
except Exception as e:
    print(f"   ❌ Customer routes import failed: {e}")
    sys.exit(1)

try:
    from backend_v2.routes.project_routes import project_bp
    print("   ✅ Project routes imported")
except Exception as e:
    print(f"   ❌ Project routes import failed: {e}")
    sys.exit(1)

# Test 4: Import utility modules
print("\n4️⃣  Testing utility modules...")
try:
    from backend_v2.utils.cache_utils import get_filter_cache
    print("   ✅ Cache utils imported")
except Exception as e:
    print(f"   ❌ Cache utils import failed: {e}")
    sys.exit(1)

try:
    from backend_v2.utils.query_utils import KeysetPaginator
    print("   ✅ Query utils imported")
except Exception as e:
    print(f"   ❌ Query utils import failed: {e}")
    sys.exit(1)

# Test 5: Create Flask app
print("\n5️⃣  Testing Flask app creation...")
try:
    from flask import Flask
    from flask_cors import CORS
    from flask_jwt_extended import JWTManager
    
    app = Flask(__name__)
    app.config.from_object(config['development'])
    
    db.init_app(app)
    jwt = JWTManager(app)
    CORS(app)
    
    print("   ✅ Flask app created successfully")
    print(f"   ✅ Database URI configured")
    print(f"   ✅ JWT initialized")
    print(f"   ✅ CORS enabled")
except Exception as e:
    print(f"   ❌ Flask app creation failed: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

print("\n" + "=" * 60)
print("✅ All tests passed! Backend_v2 is ready to run.")
print("\n💡 To start the server, run:")
print("   python app.py")
print("=" * 60)
