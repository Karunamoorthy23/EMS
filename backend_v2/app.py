"""
Optimized Flask Application - backend_v2
Reorganized modular structure
"""
import sys
import os
import logging
from flask import Flask, jsonify
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from dotenv import load_dotenv
from elasticapm.contrib.flask import ElasticAPM

# Add parent directory to path for backend_v2 imports
current_dir = os.path.dirname(os.path.abspath(__file__))
parent_dir = os.path.dirname(current_dir)
if parent_dir not in sys.path:
    sys.path.insert(0, parent_dir)

# Load environment variables
load_dotenv(os.path.join(current_dir, 'config/flask.env'))

# Import core modules
from backend_v2.config.config import config
from backend_v2.models import db
from backend_v2.middlewares.error_handlers import register_error_handlers, register_jwt_error_handlers
from backend_v2.middlewares.cors_middleware import handle_preflight
from backend_v2.middlewares.logging_middleware import log_request_info, log_response_info

# Import all route blueprints from the consolidated routes folder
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

logger = logging.getLogger(__name__)
apm = ElasticAPM()

def create_app(config_name=None):
    app = Flask(__name__)
    config_name = config_name or os.getenv('FLASK_ENV', 'development')
    
    # Configure logging
    log_level = os.getenv('LOG_LEVEL', 'INFO').upper()
    logging.basicConfig(level=getattr(logging, log_level, logging.INFO))
    
    # Load configuration
    app.config.from_object(config[config_name])
    
    # Initialize extensions
    apm.init_app(app)
    db.init_app(app)
    jwt = JWTManager(app)
    CORS(app,
         origins=app.config.get('FRONTEND_ORIGINS'),
         supports_credentials=True,
         allow_headers=['Authorization', 'Content-Type', 'Accept'],
         methods=['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']
    )
    
    # Register error handlers
    register_error_handlers(app)
    register_jwt_error_handlers(jwt)
    
    # Register all blueprints
    app.register_blueprint(employee_bp, url_prefix='/api/employees')
    app.register_blueprint(customer_bp, url_prefix='/api/customers')
    app.register_blueprint(project_bp, url_prefix='/api/projects')
    app.register_blueprint(goal_bp, url_prefix='/api')
    app.register_blueprint(kra_assignment_bp, url_prefix='/api')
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
        return jsonify({
            'message': 'Employee Management API - Reorganized (v2)',
            'status': 'running'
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
    app.run(host='0.0.0.0', port=PORT, debug=os.getenv('FLASK_ENV') == 'development')
