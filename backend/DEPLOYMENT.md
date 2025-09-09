# Flask Backend Deployment Guide

## 🚀 Production Deployment Options

### 1. Traditional Server Deployment

#### Using Gunicorn (Recommended)

```bash
# Install Gunicorn (included in requirements.txt)
pip install gunicorn

# Start with configuration file
gunicorn -c gunicorn.conf.py app:app

# Or with inline options
gunicorn -w 4 -b 0.0.0.0:8080 --timeout 120 app:app
```

#### Using systemd (Linux)

Create `/etc/systemd/system/employee-app-backend.service`:

```ini
[Unit]
Description=Employee App Backend
After=network.target

[Service]
User=www-data
Group=www-data
WorkingDirectory=/path/to/Employee_App/development/backend
Environment=PATH=/path/to/Employee_App/development/backend/venv/bin
ExecStart=/path/to/Employee_App/development/backend/venv/bin/gunicorn -c gunicorn.conf.py app:app
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
# Enable and start service
sudo systemctl enable employee-app-backend
sudo systemctl start employee-app-backend
sudo systemctl status employee-app-backend
```

### 2. Docker Deployment

#### Dockerfile

```dockerfile
FROM python:3.9-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY . .

# Create non-root user
RUN useradd --create-home --shell /bin/bash app && chown -R app:app /app
USER app

# Expose port
EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=30s --start-period=5s --retries=3 \
  CMD python -c "import requests; requests.get('http://localhost:8080/health')"

# Start application
CMD ["gunicorn", "-c", "gunicorn.conf.py", "app:app"]
```

#### docker-compose.yml

```yaml
version: '3.8'

services:
  employee-app-backend:
    build: .
    ports:
      - "8080:8080"
    environment:
      - FLASK_ENV=production
      - JWT_SECRET_KEY=${JWT_SECRET_KEY}
      - GOOGLE_CLIENT_ID=${GOOGLE_CLIENT_ID}
      - ALLOWED_DOMAIN=${ALLOWED_DOMAIN}
      - FRONTEND_ORIGINS=${FRONTEND_ORIGINS}
    volumes:
      - ./logs:/app/logs
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8080/health"]
      interval: 30s
      timeout: 10s
      retries: 3
```

### 3. Cloud Platform Deployment

#### AWS Elastic Beanstalk

Create `application.py` (EB entry point):

```python
from app import app as application

if __name__ == "__main__":
    application.run()
```

Create `.ebextensions/python.config`:

```yaml
option_settings:
  aws:elasticbeanstalk:container:python:
    WSGIPath: application.py
  aws:elasticbeanstalk:environment:proxy:staticfiles:
    /static: static
```

Deploy:

```bash
# Install EB CLI
pip install awsebcli

# Initialize and deploy
eb init
eb create employee-app-backend
eb deploy
```

#### Google Cloud Run

```bash
# Build and push to Container Registry
gcloud builds submit --tag gcr.io/PROJECT-ID/employee-app-backend

# Deploy to Cloud Run
gcloud run deploy employee-app-backend \
    --image gcr.io/PROJECT-ID/employee-app-backend \
    --platform managed \
    --region us-central1 \
    --allow-unauthenticated \
    --set-env-vars FLASK_ENV=production,JWT_SECRET_KEY=your-secret \
    --memory 512Mi \
    --cpu 1
```

#### Heroku

Create `Procfile`:

```
web: gunicorn -c gunicorn.conf.py app:app
```

Deploy:

```bash
# Install Heroku CLI and login
heroku create employee-app-backend

# Set environment variables
heroku config:set FLASK_ENV=production
heroku config:set JWT_SECRET_KEY=your-secret-key
heroku config:set GOOGLE_CLIENT_ID=your-client-id

# Deploy
git push heroku main
```

## 🔧 Production Configuration

### Environment Variables

```bash
# Required Production Variables
export FLASK_ENV=production
export JWT_SECRET_KEY="very-long-secure-random-string-for-production"
export GOOGLE_CLIENT_ID="your-production-client-id.apps.googleusercontent.com"
export ALLOWED_DOMAIN="@yourcompany.com"
export FRONTEND_ORIGINS="https://your-app-domain.com"

# Optional Production Variables
export PORT=8080
export DATABASE_URL="postgresql://user:pass@host:port/dbname"
export REDIS_URL="redis://localhost:6379"
export LOG_LEVEL=INFO
```

### SSL/HTTPS Configuration

#### With Nginx (Reverse Proxy)

```nginx
server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl;
    server_name your-domain.com;

    ssl_certificate /path/to/certificate.crt;
    ssl_certificate_key /path/to/private.key;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

#### Direct SSL with Gunicorn

```bash
gunicorn -c gunicorn.conf.py app:app \
    --keyfile /path/to/private.key \
    --certfile /path/to/certificate.crt \
    --ssl-version TLSv1_2
```

## 📊 Monitoring and Logging

### Application Monitoring

Add to `app.py`:

```python
import logging
from logging.handlers import RotatingFileHandler
import os

if not app.debug:
    if not os.path.exists('logs'):
        os.mkdir('logs')
    
    file_handler = RotatingFileHandler('logs/employee-app.log', 
                                       maxBytes=10240, backupCount=10)
    file_handler.setFormatter(logging.Formatter(
        '%(asctime)s %(levelname)s: %(message)s [in %(pathname)s:%(lineno)d]'
    ))
    file_handler.setLevel(logging.INFO)
    app.logger.addHandler(file_handler)
    app.logger.setLevel(logging.INFO)
    app.logger.info('Employee App Backend startup')
```

### Health Check Monitoring

```python
# Enhanced health check
@app.route('/health/detailed')
def detailed_health_check():
    checks = {
        'database': check_database_connection(),
        'redis': check_redis_connection(),
        'google_oauth': bool(GOOGLE_CLIENT_ID),
        'jwt_config': bool(app.config['JWT_SECRET_KEY'])
    }
    
    status = 'healthy' if all(checks.values()) else 'degraded'
    
    return jsonify({
        'status': status,
        'checks': checks,
        'timestamp': datetime.datetime.utcnow().isoformat(),
        'version': '1.0.0'
    })
```

## 🔐 Security Best Practices

### Production Security Checklist

- [ ] Use strong JWT secret key (64+ characters)
- [ ] Enable HTTPS/SSL certificates
- [ ] Set secure cookie flags
- [ ] Configure CORS properly
- [ ] Use environment variables for secrets
- [ ] Enable request rate limiting
- [ ] Set up proper logging
- [ ] Use non-root user in containers
- [ ] Keep dependencies updated
- [ ] Enable security headers

### Rate Limiting

```python
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address

limiter = Limiter(
    app,
    key_func=get_remote_address,
    default_limits=["100 per hour"]
)

@app.route('/auth/login', methods=['POST'])
@limiter.limit("5 per minute")
def auth_login():
    # Authentication logic
    pass
```

### Security Headers

```python
@app.after_request
def after_request(response):
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['X-Frame-Options'] = 'DENY'
    response.headers['X-XSS-Protection'] = '1; mode=block'
    response.headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains'
    return response
```

## 📈 Performance Optimization

### Gunicorn Optimization

```python
# gunicorn.conf.py
import multiprocessing

# Worker processes
workers = multiprocessing.cpu_count() * 2 + 1
worker_class = "gevent"  # For high concurrency
worker_connections = 1000

# Performance tuning
max_requests = 1000
max_requests_jitter = 100
preload_app = True
keepalive = 2
timeout = 120
```

### Database Connection Pooling

```python
from sqlalchemy import create_engine
from sqlalchemy.pool import QueuePool

engine = create_engine(
    DATABASE_URL,
    poolclass=QueuePool,
    pool_size=10,
    max_overflow=20,
    pool_pre_ping=True
)
```

## 🧪 Testing in Production

### Smoke Tests

```bash
#!/bin/bash
# smoke-test.sh

BASE_URL="https://your-api-domain.com"

# Test health check
curl -f "$BASE_URL/health" || exit 1

# Test authentication endpoints
curl -f -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"test"}' || exit 1

echo "Smoke tests passed!"
```

### Load Testing

```bash
# Install Apache Bench
sudo apt-get install apache2-utils

# Basic load test
ab -n 1000 -c 10 https://your-api-domain.com/health

# Authentication load test
ab -n 100 -c 5 -p login-data.json -T application/json \
   https://your-api-domain.com/auth/login
```

## 🔄 Backup and Recovery

### Database Backups

```bash
#!/bin/bash
# backup.sh

BACKUP_DIR="/var/backups/employee-app"
DATE=$(date +%Y%m%d_%H%M%S)

# Create backup directory
mkdir -p $BACKUP_DIR

# Backup database
pg_dump $DATABASE_URL > "$BACKUP_DIR/db_backup_$DATE.sql"

# Cleanup old backups (keep 30 days)
find $BACKUP_DIR -name "db_backup_*.sql" -mtime +30 -delete
```

### Configuration Backups

```bash
# Backup environment configuration
cp .env "$BACKUP_DIR/env_backup_$DATE"
cp gunicorn.conf.py "$BACKUP_DIR/gunicorn_conf_backup_$DATE.py"
```

## 📋 Maintenance Tasks

### Regular Maintenance

```bash
#!/bin/bash
# maintenance.sh

# Update dependencies
pip install --upgrade -r requirements.txt

# Clear old logs
find logs/ -name "*.log" -mtime +7 -delete

# Restart application
sudo systemctl restart employee-app-backend

# Run health check
curl -f http://localhost:8080/health || echo "Health check failed!"
```

### Database Migrations

```python
# migrations/migrate.py
from flask_migrate import Migrate, upgrade

def run_migrations():
    upgrade()
    print("Database migrations completed")

if __name__ == '__main__':
    run_migrations()
```

The Flask backend is now production-ready with comprehensive deployment options and monitoring! 🚀
