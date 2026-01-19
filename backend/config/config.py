"""
Configuration module for Flask application
"""
import os
import urllib.parse
from datetime import timedelta
from dotenv import load_dotenv
from google.cloud.sql.connector import Connector, IPTypes
import pg8000
import sqlalchemy

load_dotenv()
connector = Connector()


class Config:
    """Base configuration class"""
    
    # Flask settings
    SECRET_KEY = os.getenv('SECRET_KEY', 'dev-secret-key-change-in-production')
    DEBUG = False
    TESTING = False
    
    # JWT settings
    JWT_SECRET_KEY = os.getenv('JWT_SECRET_KEY', 'jwt-secret-key-change-in-production')
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(days=7)
    JWT_ALGORITHM = 'HS256'
    JWT_BLACKLIST_ENABLED = True
    JWT_BLACKLIST_TOKEN_CHECKS = ['access', 'refresh']
    JWT_AUDIENCE = os.getenv('JWT_AUDIENCE', 'employee-app-frontend')
    JWT_ISSUER = os.getenv('JWT_ISSUER', 'employee-app-backend')
    
    # Google OAuth settings
    GOOGLE_CLIENT_ID = os.getenv('GOOGLE_CLIENT_ID')
    
    # AI/LLM settings
    GEMINI_API_KEY = os.getenv('GEMINI_API_KEY')
    
    # Domain settings
    ALLOWED_DOMAIN = os.getenv('ALLOWED_DOMAIN', '@squareshift.co')
    
    # CORS settings
    FRONTEND_ORIGINS = os.getenv('FRONTEND_ORIGINS', 'http://localhost:3000,http://localhost:5173,https://employee-app-475124303668.us-central1.run.app,https://iapps.squareshift.co,https://t-iapps.squareshift.co').split(',')
    
    # Database settings
    # SQLALCHEMY_DATABASE_URI = os.getenv('DATABASE_URL') or (
    #     f"{os.getenv('DB_DRIVER', 'postgresql')}://{os.getenv('DB_USER')}:"
    #     f"{urllib.parse.quote_plus(os.getenv('DB_PASSWORD', ''))}@{os.getenv('DB_HOST')}/{os.getenv('DB_NAME')}"
    #     if all([os.getenv('DB_USER'), os.getenv('DB_PASSWORD'), os.getenv('DB_HOST'), os.getenv('DB_NAME')])
    #     else 'sqlite:///app.db'
    # )


    DB_USER = os.environ["DB_USER"] 
    DB_PASSWORD = os.environ["DB_PASSWORD"]
    DB_NAME = os.environ["DB_NAME"]
    INSTANCE_CONNECTION_NAME = os.environ["INSTANCE_CONNECTION_NAME"]
    DB_DRIVER = os.environ.get("DB_DRIVER", "postgresql")

    
    # Google Cloud SQL connection setup
    # @staticmethod
    # def getconn() -> pg8000.dbapi.Connection:
    #     """Create a connection to Google Cloud SQL"""
    #     connector = Connector()
    #     # ip_type = IPTypes.PUBLIC
        
    #     conn: pg8000.dbapi.Connection = connector.connect(
    #         Config.INSTANCE_CONNECTION_NAME,
    #         "pg8000",
    #         user=Config.DB_USER,
    #         password=Config.DB_PASSWORD,
    #         db=Config.DB_NAME,
    #         # ip_type=ip_type,
    #     )
    #     return conn

    def getconn():
        """Return a connection to Cloud SQL using pg8000"""
        from google.cloud.sql.connector import Connector
        connector = Connector()
        conn = connector.connect(
            os.environ["INSTANCE_CONNECTION_NAME"],
            "pg8000",
            user=os.environ["DB_USER"],
            password=os.environ["DB_PASSWORD"],
            db=os.environ["DB_NAME"]
        )
        return conn
    
    # Use Cloud SQL connection
    SQLALCHEMY_DATABASE_URI = "postgresql+pg8000://"
    SQLALCHEMY_ENGINE_OPTIONS = {
        'creator': getconn,
        'pool_size': 10,
        'max_overflow': 5,
        'pool_pre_ping': True,
        'pool_recycle': 300,
        'pool_timeout': 60,
    }


    SQLALCHEMY_TRACK_MODIFICATIONS = False
    
    # File upload settings
    MAX_CONTENT_LENGTH = int(os.getenv('MAX_CONTENT_LENGTH', 10 * 1024 * 1024))  # 10MB
    UPLOAD_FOLDER = os.getenv('UPLOAD_FOLDER', 'uploads')
    
    # Google Cloud Storage settings
    GCS_BUCKET_NAME = os.getenv('GCS_BUCKET_NAME', 'employee_management_bucket')
    GCS_PROJECT_ID = os.getenv('GCS_PROJECT_ID', 'internal-automation-pocs')
    # Note: GOOGLE_APPLICATION_CREDENTIALS is optional when using Application Default Credentials
    
    # Logging settings
    LOG_LEVEL = os.getenv('LOG_LEVEL', 'INFO')
    
    # Security settings
    SESSION_COOKIE_SECURE = os.getenv('SESSION_COOKIE_SECURE', 'False').lower() == 'true'
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = 'Lax'
    
    # Elastic APM settings - using ELASTIC_APM dictionary format as per official docs
    # https://www.elastic.co/docs/reference/apm/agents/python/flask-support
    ELASTIC_APM = {
        'SERVICE_NAME': os.getenv('ELASTIC_APM_SERVICE_NAME', 'employment_Productivity'),
        'SECRET_TOKEN': os.getenv('ELASTIC_APM_SECRET_TOKEN', 'fVT59KIPHzlQ8b8LxL'),
        'SERVER_URL': os.getenv('ELASTIC_APM_SERVER_URL', 'https://aab1eda3739c437aba73ab33e5a25e0a.apm.us-central1.gcp.cloud.es.io:443'),
        'ENVIRONMENT': os.getenv('ELASTIC_APM_ENVIRONMENT', 'development'),
    }

class DevelopmentConfig(Config):
    """Development configuration"""
    DEBUG = True
    FLASK_ENV = 'development'
    # Enable detailed error responses in development
    SHOW_DETAILED_ERRORS = True
    # Elastic APM configuration for development
    # Note: Set DEBUG=True in ELASTIC_APM to force sending data in debug mode
    ELASTIC_APM = {
        'SERVICE_NAME': os.getenv('ELASTIC_APM_SERVICE_NAME', 'employment_productivity'),
        'SECRET_TOKEN': os.getenv('ELASTIC_APM_SECRET_TOKEN', 'fVT59KIPHzlQ8b8LxL'),
        'SERVER_URL': os.getenv('ELASTIC_APM_SERVER_URL', 'https://aab1eda3739c437aba73ab33e5a25e0a.apm.us-central1.gcp.cloud.es.io:443'),
        'ENVIRONMENT': 'development',
        'DEBUG': True,  # Force sending data even in Flask debug mode
    }


class ProductionConfig(Config):
    """Production configuration"""
    DEBUG = False
    FLASK_ENV = 'production'
    # Never show detailed errors in production
    SHOW_DETAILED_ERRORS = False
    SESSION_COOKIE_SECURE = True
    SESSION_COOKIE_SAMESITE = 'Strict'
    # Elastic APM configuration for production
    ELASTIC_APM = {
        'SERVICE_NAME': os.getenv('ELASTIC_APM_SERVICE_NAME', 'employment_Productivity'),
        'SECRET_TOKEN': os.getenv('ELASTIC_APM_SECRET_TOKEN', 'fVT59KIPHzlQ8b8LxL'),
        'SERVER_URL': os.getenv('ELASTIC_APM_SERVER_URL', 'https://aab1eda3739c437aba73ab33e5a25e0a.apm.us-central1.gcp.cloud.es.io:443'),
        'ENVIRONMENT': 'production',
    }

class TestingConfig(Config):
    """Testing configuration"""
    TESTING = True
    FLASK_ENV = 'testing'
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(minutes=5)  # Shorter expiry for tests
    # Elastic APM configuration for testing
    ELASTIC_APM = {
        'SERVICE_NAME': os.getenv('ELASTIC_APM_SERVICE_NAME', 'employment_Productivity'),
        'SECRET_TOKEN': os.getenv('ELASTIC_APM_SECRET_TOKEN', 'fVT59KIPHzlQ8b8LxL'),
        'SERVER_URL': os.getenv('ELASTIC_APM_SERVER_URL', 'https://aab1eda3739c437aba73ab33e5a25e0a.apm.us-central1.gcp.cloud.es.io:443'),
        'ENVIRONMENT': 'testing',
    }


# Configuration dictionary
config = {
    'development': DevelopmentConfig,
    'production': ProductionConfig,
    'testing': TestingConfig,
    'default': DevelopmentConfig
}
