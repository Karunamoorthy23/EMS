"""
Optimized Flask Application - backend_v2

This is the optimized version of the Flask application with the following
performance improvements:

PERFORMANCE OPTIMIZATIONS:
==========================

1. DATABASE QUERY OPTIMIZATION:
   - Eager loading with joinedload/selectinload eliminates N+1 queries
   - Batch fetching for bulk operations
   - Subqueries for efficient filtering
   - Column projection with load_only() reduces memory footprint

2. PAGINATION OPTIMIZATION:
   - Keyset (cursor-based) pagination for O(1) performance on large datasets
   - Smart offset pagination that skips count on subsequent pages
   - Consistent ordering for stable pagination

3. CACHING:
   - Thread-safe in-memory cache with TTL for filter options
   - 5-minute cache for static/semi-static data (departments, designations, etc.)
   - Cache invalidation on data changes

4. CODE OPTIMIZATION:
   - Guard clauses reduce cyclomatic complexity
   - Set-based lookups instead of list iterations
   - List comprehensions for faster serialization
   - Generator expressions for memory efficiency

5. CONCURRENCY CONSIDERATIONS:
   - Thread-safe cache implementation
   - Connection pooling configuration
   - Async-ready patterns (can be migrated to async/await)

USAGE:
======
This application can be run standalone or the optimized routes can be
imported into the existing application:

    # Option 1: Run standalone
    python backend_v2/app.py

    # Option 2: Import optimized routes into existing app
    from backend_v2.routes import employee_bp as employee_bp_v2
    app.register_blueprint(employee_bp_v2, url_prefix='/api/v2/employees')

API COMPATIBILITY:
==================
All API endpoints maintain the same:
- URL paths
- Request/response JSON structures
- HTTP methods and status codes
- Authentication requirements

The only changes are internal optimizations.
"""
import sys
import os
import logging
from dotenv import load_dotenv

# Add parent directory to path for backend_v2 imports
parent_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, parent_dir)

# Load environment variables - try multiple locations
env_loaded = load_dotenv('config/flask.env')
if not env_loaded:
    env_loaded = load_dotenv('.env')
if not env_loaded:
    env_loaded = load_dotenv('../backend/config/flask.env')

# Verify critical environment variables
required_vars = ['DB_USER', 'DB_PASSWORD', 'DB_NAME', 'INSTANCE_CONNECTION_NAME']
missing_vars = [var for var in required_vars if not os.getenv(var)]
if missing_vars:
    print(f"⚠️  Warning: Missing environment variables: {', '.join(missing_vars)}")
    print(f"📝 Please create config/flask.env with required database credentials")
    print(f"💡 You can copy from .env.example and update with your values")

from flask import Flask
from flask_cors import CORS
from flask_jwt_extended import JWTManager

# Import from backend_v2 (fully independent)
from backend_v2.config.config import config
from backend_v2.database.models import db
from backend_v2.middlewares.error_handlers import register_error_handlers, register_jwt_error_handlers
from backend_v2.middlewares.cors_middleware import handle_preflight
from backend_v2.middlewares.logging_middleware import log_request_info, log_response_info

# Import Elastic APM
from elasticapm.contrib.flask import ElasticAPM

logger = logging.getLogger(__name__)
apm = ElasticAPM()


def create_app(config_name=None):
    """
    Application factory with optimized configuration.
    
    OPTIMIZATION: Connection pooling is configured in config.py with:
    - pool_size: 10 (concurrent connections)
    - max_overflow: 5 (additional connections under load)
    - pool_pre_ping: True (connection health check)
    - pool_recycle: 300 (recycle connections every 5 min)
    """
    app = Flask(__name__)
    config_name = config_name or os.getenv('FLASK_ENV', 'development')
    
    # Configure logging
    log_level = os.getenv('LOG_LEVEL', 'INFO').upper()
    handler = logging.StreamHandler()
    
    if config_name == 'development':
        formatter = logging.Formatter(
            '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
        )
    else:
        from pythonjsonlogger import jsonlogger
        formatter = jsonlogger.JsonFormatter(
            '%(asctime)s %(name)s %(levelname)s %(message)s'
        )
    
    handler.setFormatter(formatter)
    logging.basicConfig(
        level=getattr(logging, log_level, logging.INFO),
        handlers=[handler]
    )
    
    # Load configuration
    app.config.from_object(config[config_name])
    
    # Initialize extensions
    apm.init_app(app)
    db.init_app(app)
    jwt = JWTManager(app)
    CORS(app,
         origins=app.config.get('FRONTEND_ORIGINS', ['http://localhost:3000', 'http://localhost:5173','https://employee-app-475124303668.us-central1.run.app','https://iapps.squareshift.co','https://t-iapps.squareshift.co']),
         supports_credentials=True,
         allow_headers=['Authorization', 'Content-Type', 'Accept'],
         methods=['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']
    )
    
    # Register error handlers
    register_error_handlers(app)
    register_jwt_error_handlers(jwt)
    
    # IMPORTANT: Import routes AFTER app and db are initialized to avoid SQLAlchemy context issues
    from backend_v2.routes.employee_routes import employee_bp
    from backend_v2.routes.customer_routes import customer_bp
    from backend_v2.routes.project_routes import project_bp
    from backend_v2.routes.goal_routes import goal_bp
    from backend_v2.routes.kra_assignment_routes import kra_assignment_bp
    
    from backend_v2.routes.auth_routes import auth_bp
    from backend_v2.routes.user_routes import user_bp
    from backend_v2.routes.health_routes import health_bp
    from backend_v2.routes.project_allocation_routes import allocation_bp
    from backend_v2.routes.department_routes import department_bp
    from backend_v2.routes.skill_routes import skill_bp
    from backend_v2.routes.employee_skill_routes import employee_skill_bp
    from backend_v2.routes.project_budget_routes import budget_bp
    from backend_v2.routes.certificate_routes import certificate_bp
    from backend_v2.routes.saved_filter_routes import saved_filter_bp
    from backend_v2.routes.practice_routes import practice_bp
    from backend_v2.routes.admin_routes import admin_bp
    from backend_v2.routes.kra_routes import kra_bp
    from backend_v2.routes.gantt_routes import gantt_bp
    from backend_v2.routes.audit_routes import audit_bp
    from backend_v2.routes.ai_routes import ai_bp
    from backend_v2.routes.employee_tree_routes import employee_tree_bp
    from backend_v2.routes.overall_kra_allocation_routes import overall_kra_bp
    from backend_v2.routes.program_routes import program_bp
    from backend_v2.routes.performance_evaluator_routes import performance_evaluator_bp
    from backend_v2.routes.morale_routes import morale_bp, peer_questions_bp
    from backend_v2.routes.zoho_webhook_routes import zoho_webhook_bp
    
    # Register routes
    app.register_blueprint(employee_bp, url_prefix='/api/employees')
    app.register_blueprint(customer_bp, url_prefix='/api/customers')
    app.register_blueprint(project_bp, url_prefix='/api/projects')
    app.register_blueprint(goal_bp, url_prefix='/api')
    app.register_blueprint(kra_assignment_bp, url_prefix='/api')
    
    # Register other routes
    app.register_blueprint(health_bp)
    app.register_blueprint(auth_bp, url_prefix='/auth')
    app.register_blueprint(user_bp, url_prefix='/api/user')
    app.register_blueprint(allocation_bp, url_prefix='/api/allocations')
    app.register_blueprint(department_bp, url_prefix='/api/departments')
    app.register_blueprint(skill_bp, url_prefix='/api/skills')
    app.register_blueprint(employee_skill_bp, url_prefix='/api/employee-skills')
    app.register_blueprint(budget_bp, url_prefix='/api/project-budgets')
    app.register_blueprint(certificate_bp, url_prefix='/api/certificates')
    app.register_blueprint(saved_filter_bp, url_prefix='/api/saved-filters')
    app.register_blueprint(practice_bp, url_prefix='/api/practices')
    app.register_blueprint(kra_bp, url_prefix='/api')
    app.register_blueprint(audit_bp, url_prefix='/api')
    app.register_blueprint(overall_kra_bp, url_prefix='/api')
    app.register_blueprint(admin_bp, url_prefix='/admin')
    app.register_blueprint(ai_bp, url_prefix='/api/ai')
    app.register_blueprint(employee_tree_bp, url_prefix='/api')
    app.register_blueprint(program_bp, url_prefix='/api/programs')
    app.register_blueprint(performance_evaluator_bp, url_prefix='/api/culture/performance-evaluations')
    app.register_blueprint(morale_bp, url_prefix='/api/culture/morale-entries')
    app.register_blueprint(peer_questions_bp, url_prefix='/api/culture')
    app.register_blueprint(gantt_bp, url_prefix='/api/gantt')
    app.register_blueprint(zoho_webhook_bp)
    
    # Root route
    @app.route('/')
    def root():
        from flask import jsonify
        return jsonify({
            'message': 'Employee Management API - Optimized (v2)',
            'version': '2.0.0',
            'status': 'running',
            'optimizations': [
                'Keyset pagination for O(1) page navigation',
                'Eager loading eliminates N+1 queries',
                'Thread-safe caching for filter options',
                'Guard clauses reduce complexity',
                'Batch operations for bulk imports'
            ]
        })
    
    # Register middleware
    app.before_request(handle_preflight)
    app.before_request(log_request_info)
    app.after_request(log_response_info)
    
    return app


# Create app instance
app = create_app()

if __name__ == '__main__':
    PORT = int(os.getenv('PORT', 8080))
    ENVIRONMENT = os.getenv('FLASK_ENV', 'development')
    
    logger.info(f'🚀 Employee App Backend (Optimized v2) starting on port {PORT}')
    logger.info(f'📍 Environment: {ENVIRONMENT}')
    logger.info(f'⚡ Health check: http://localhost:{PORT}/health')
    logger.info(f'🔧 Optimizations: Keyset pagination, Eager loading, Caching')
    
    app.run(
        host='0.0.0.0',
        port=PORT,
        debug=ENVIRONMENT == 'development'
    )
