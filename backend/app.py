"""
Main Flask application with organized structure
"""
from flask import Flask
from flask_cors import CORS
from flask_jwt_extended import JWTManager
import os
import json
import logging
from dotenv import load_dotenv

# Load environment variables first
load_dotenv('config/flask.env')

# Import configuration
from config.config import config # type: ignore

# Import database
from database.models import db

# Import routes
from routes.auth_routes import auth_bp
from routes.employee_routes import employee_bp
from routes.user_routes import user_bp
from routes.health_routes import health_bp
from routes.project_routes import project_bp
from routes.project_allocation_routes import allocation_bp
from routes.department_routes import department_bp
from routes.skill_routes import skill_bp
from routes.employee_skill_routes import employee_skill_bp
from routes.project_budget_routes import budget_bp
from routes.certificate_routes import certificate_bp
from routes.customer_routes import customer_bp
from routes.saved_filter_routes import saved_filter_bp
from routes.practice_routes import practice_bp
from routes.admin_routes import admin_bp
from routes.kra_routes import kra_bp
from routes.gantt_routes import gantt_bp
from routes.audit_routes import audit_bp
from routes.kra_assignment_routes import kra_assignment_bp
from routes.goal_routes import goal_bp
from routes.ai_routes import ai_bp
from routes.employee_tree_routes import employee_tree_bp

from routes.overall_kra_allocation_routes import overall_kra_bp
from routes.program_routes import program_bp
from routes.performance_evaluator_routes import performance_evaluator_bp
from routes.morale_routes import morale_bp, peer_questions_bp
from routes.zoho_webhook_routes import zoho_webhook_bp
from pythonjsonlogger import jsonlogger
            

# Import middlewares
from middlewares.error_handlers import register_error_handlers, register_jwt_error_handlers
from middlewares.cors_middleware import handle_preflight
from middlewares.logging_middleware import log_request_info, log_response_info

# Import Elastic APM
from elasticapm.contrib.flask import ElasticAPM

# Create Elastic APM instance
apm = ElasticAPM()


class CustomJsonFormatter(jsonlogger.JsonFormatter):
    """Custom JSON formatter that outputs only required fields"""
    def __init__(self, service_name, service_environment, *args, **kwargs):
        self.service_name = service_name
        self.service_environment = service_environment
        super().__init__(*args, **kwargs)
    
    def format(self, record):
        # Get the base JSON log record
        log_data = super().format(record)
        
        # Parse the JSON string to a dict
        log_dict = json.loads(log_data)
        
        # Create the formatted output with only required fields
        formatted_log = {
            'timestamp': log_dict.get('asctime', ''),
            'message': log_dict.get('message', ''),
            'logLevel': log_dict.get('levelname', ''),
            'serviceName': self.service_name,
            'serviceEnvironment': self.service_environment
        }
        
        return json.dumps(formatted_log)


def create_app(config_name=None):
    """Application factory pattern"""
    app = Flask(__name__)
    config_name = config_name or os.getenv('FLASK_ENV', 'development')

    # Configure logging first (important for Cloud Run/Gunicorn)
    log_level = os.getenv('LOG_LEVEL', 'INFO').upper()
    handler = logging.StreamHandler()

    # Use human-readable format for development, JSON format for production
    if config_name == 'development':
        # Human-readable formatter for development
        formatter = logging.Formatter(
            '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
        )
    else:
        # JSON formatter for production
        try:
            formatter = CustomJsonFormatter(
                '%(asctime)s %(name)s %(levelname)s %(message)s %(pathname)s %(lineno)d'
            )
        except ImportError:
            # Fallback to standard formatter if json logger not available
            formatter = logging.Formatter(
                '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
            )

    handler.setFormatter(formatter)
    logging.basicConfig(
        level=getattr(logging, log_level, logging.INFO),
        handlers=[handler]
    )

    # Set logging level for all existing loggers
    logging.getLogger().setLevel(getattr(logging, log_level, logging.INFO))
    
    # Configure Elastic APM logger to output logs in development
    if config_name == 'development':
        # Enable Elastic APM logging in development
        # Create a separate handler for APM logs to ensure they're formatted correctly
        apm_handler = logging.StreamHandler()
        apm_handler.setFormatter(formatter)
        apm_logger = logging.getLogger('elasticapm')
        apm_logger.setLevel(logging.INFO)
        apm_logger.addHandler(apm_handler)
        apm_logger.propagate = False  # Prevent duplicate logs

    # Load configuration
    app.config.from_object(config[config_name])
    
    # Initialize Elastic APM using init_app pattern
    # The ELASTIC_APM dictionary from config.py will be automatically used
    # Reference: https://www.elastic.co/docs/reference/apm/agents/python/flask-support
    apm.init_app(app)
    
    # Initialize extensions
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
    
    # Register blueprints
    app.register_blueprint(health_bp)
    app.register_blueprint(auth_bp, url_prefix='/auth')
    app.register_blueprint(employee_bp, url_prefix='/api/employees')
    app.register_blueprint(user_bp, url_prefix='/api/user')
    app.register_blueprint(project_bp, url_prefix='/api/projects')
    app.register_blueprint(allocation_bp, url_prefix='/api/allocations')
    app.register_blueprint(department_bp, url_prefix='/api/departments')
    app.register_blueprint(skill_bp, url_prefix='/api/skills')
    app.register_blueprint(employee_skill_bp, url_prefix='/api/employee-skills')
    app.register_blueprint(budget_bp, url_prefix='/api/project-budgets')
    app.register_blueprint(certificate_bp, url_prefix='/api/certificates')
    app.register_blueprint(customer_bp, url_prefix='/api/customers')
    app.register_blueprint(saved_filter_bp, url_prefix='/api/saved-filters')
    app.register_blueprint(practice_bp, url_prefix='/api/practices')
    app.register_blueprint(kra_bp, url_prefix='/api')
    app.register_blueprint(audit_bp, url_prefix='/api')
    app.register_blueprint(kra_assignment_bp, url_prefix='/api')
    app.register_blueprint(goal_bp, url_prefix='/api')
    app.register_blueprint(overall_kra_bp, url_prefix='/api')
    app.register_blueprint(admin_bp, url_prefix='/admin')
    app.register_blueprint(ai_bp, url_prefix='/api/ai')
    app.register_blueprint(employee_tree_bp, url_prefix='/api')
    app.register_blueprint(program_bp, url_prefix='/api/programs')
    app.register_blueprint(performance_evaluator_bp, url_prefix='/api/culture/performance-evaluations')
    app.register_blueprint(morale_bp, url_prefix='/api/culture/morale-entries')
    app.register_blueprint(peer_questions_bp, url_prefix='/api/culture')
    
    app.register_blueprint(gantt_bp, url_prefix='/api/gantt')
    app.register_blueprint(zoho_webhook_bp)  # Routes: /onboarding/zoho
    
    # Root route - serve frontend or API info
    @app.route('/')
    def root():
        """Root endpoint - serves frontend or API information"""
        from flask import send_from_directory, jsonify
        import os
        
        # Try to serve the frontend index.html if it exists
        static_dir = os.path.join(os.path.dirname(__file__), 'static')
        index_path = os.path.join(static_dir, 'index.html')
        
        if os.path.exists(index_path):
            return send_from_directory(static_dir, 'index.html')
        else:
            # If no frontend build, return API information
            return jsonify({
                'message': 'Employee Management API',
                'version': '1.0.0',
                'status': 'running',
                'endpoints': {
                    'health': '/health',
                    'auth': '/auth/*',
                    'employees': '/api/employees/*',
                    'projects': '/api/projects/*',
                    'allocations': '/api/allocations/*',
                    'departments': '/api/departments/*',
                    'skills': '/api/skills/*',
                    'employee-skills': '/api/employee-skills/*',
                    'project-budgets': '/api/project-budgets/*',
                    'certificates': '/api/certificates/*',
                    'user': '/api/user/*',
                    'admin': '/admin/*'
                },
                'documentation': 'This is the backend API for the Employee Management System'
            })
    
    # Serve uploaded certificate files
    @app.route('/uploads/certificates/<filename>')
    def serve_certificate(filename):
        """Serve uploaded certificate files"""
        from flask import send_from_directory, abort, current_app
        import os
        
        uploads_dir = os.path.join(os.path.dirname(__file__), 'uploads', 'certificates')
        file_path = os.path.join(uploads_dir, filename)
        
        # Debug logging
        current_app.logger.info(f'Serving certificate: {filename}')
        current_app.logger.info(f'Uploads directory: {uploads_dir}')
        current_app.logger.info(f'File path: {file_path}')
        current_app.logger.info(f'File exists: {os.path.exists(file_path)}')
        
        if os.path.exists(file_path):
            # Determine MIME type based on file extension
            file_extension = filename.split('.')[-1].lower()
            mime_types = {
                'pdf': 'application/pdf',
                'jpg': 'image/jpeg',
                'jpeg': 'image/jpeg',
                'png': 'image/png',
                'doc': 'application/msword',
                'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            }
            mimetype = mime_types.get(file_extension, 'application/octet-stream')
            
            return send_from_directory(uploads_dir, filename, mimetype=mimetype)
        else:
            current_app.logger.error(f'Certificate file not found: {file_path}')
            abort(404)
    
    # Serve static files from frontend build
    @app.route('/<path:filename>')
    def serve_static(filename):
        """Serve static files from the frontend build"""
        from flask import send_from_directory, abort
        import os
        
        static_dir = os.path.join(os.path.dirname(__file__), 'static')
        
        # Check if it's a static asset (JS, CSS, images, etc.)
        if os.path.exists(os.path.join(static_dir, filename)):
            return send_from_directory(static_dir, filename)
        else:
            # For SPA routing, serve index.html for any unmatched routes
            index_path = os.path.join(static_dir, 'index.html')
            if os.path.exists(index_path):
                return send_from_directory(static_dir, 'index.html')
            else:
                abort(404)
    
    # Register middleware
    app.before_request(handle_preflight)
    app.before_request(log_request_info)
    app.after_request(log_response_info)
    
    return app

# Create the app instance
app = create_app()

if __name__ == '__main__':
    # Note: Logging is already configured in create_app()
    logger = logging.getLogger(__name__)
    
    PORT = int(os.getenv('PORT', 8080))
    ENVIRONMENT = os.getenv('FLASK_ENV', 'development')
    ALLOWED_DOMAIN = os.getenv('ALLOWED_DOMAIN', '@squareshift.co')
    GOOGLE_CLIENT_ID = os.getenv('GOOGLE_CLIENT_ID')
    
    logger.info(f'🚀 Employee App Backend Server starting on port {PORT}')
    logger.info(f'📍 Environment: {ENVIRONMENT}')
    logger.info(f'🔐 Allowed domain: {ALLOWED_DOMAIN}')
    logger.info(f'🔑 Google SSO: {"Enabled" if GOOGLE_CLIENT_ID else "Disabled (no client ID)"}')
    logger.info(f'⚡ Health check: http://localhost:{PORT}/health')
    
    app.run(
        host='0.0.0.0',
        port=PORT,
        debug=ENVIRONMENT == 'development'
    )
