# Backend V2 Setup Guide

## Prerequisites

- Python 3.9 or higher
- PostgreSQL database (Google Cloud SQL)
- Google Cloud credentials (for Cloud SQL connector)

## Installation Steps

### 1. Create Virtual Environment

```bash
cd employee_app/backend_v2
python -m venv venv

# Activate virtual environment
# On macOS/Linux:
source venv/bin/activate
# On Windows:
venv\Scripts\activate
```

### 2. Install Dependencies

```bash
pip install -r requirements.txt
```

### 3. Configure Environment Variables

Copy the example environment file and update with your credentials:

```bash
cp .env.example config/flask.env
```

Edit `config/flask.env` with your actual values:

```bash
# Required Configuration
FLASK_ENV=development
PORT=8080

# Database (Google Cloud SQL)
INSTANCE_CONNECTION_NAME=your-project:region:instance-name
DB_USER=your-db-user
DB_PASSWORD=your-db-password
DB_NAME=your-db-name

# JWT Secret (generate a secure random string)
JWT_SECRET_KEY=your-secure-jwt-secret-key

# Google OAuth
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com

# Domain
ALLOWED_DOMAIN=@yourdomain.com

# Frontend Origins
FRONTEND_ORIGINS=http://localhost:3000,http://localhost:5173
```

### 4. Google Cloud Authentication

Set up Google Cloud credentials for Cloud SQL connector:

```bash
# Option 1: Use Application Default Credentials
gcloud auth application-default login

# Option 2: Use Service Account Key
export GOOGLE_APPLICATION_CREDENTIALS="/path/to/service-account-key.json"
```

### 5. Database Setup

The database schema is shared with the original backend. If not already set up:

```bash
# Run from the original backend directory
cd ../backend
python -c "from database.init_db import init_database; init_database()"
```

### 6. Run the Application

```bash
# From backend_v2 directory
python app.py
```

The server will start on `http://localhost:8080`

## Verification

Test the optimized endpoints:

```bash
# Health check
curl http://localhost:8080/health

# Get employees (with keyset pagination)
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  http://localhost:8080/api/employees?limit=20

# Get employees with cursor (next page)
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  http://localhost:8080/api/employees?cursor=CURSOR_FROM_PREVIOUS_RESPONSE

# Get filter options (cached)
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  http://localhost:8080/api/employees/filter-options
```

## Performance Monitoring

### Check Cache Performance

The cache hit rate can be monitored through logs:

```bash
# Look for cache hit/miss messages
tail -f logs/app.log | grep -i cache
```

### Query Performance

Enable SQLAlchemy query logging in development:

```python
# In config/config.py DevelopmentConfig
SQLALCHEMY_ECHO = True  # Logs all SQL queries
```

## Production Deployment

### 1. Update Environment

```bash
FLASK_ENV=production
LOG_LEVEL=WARNING
SESSION_COOKIE_SECURE=True
```

### 2. Use Gunicorn

```bash
gunicorn -w 4 -b 0.0.0.0:8080 app:app
```

Recommended Gunicorn configuration:

```python
# gunicorn.conf.py
workers = 4  # 2-4 x CPU cores
worker_class = 'sync'
worker_connections = 1000
timeout = 30
keepalive = 2
max_requests = 1000
max_requests_jitter = 50
```

### 3. Connection Pool Tuning

For high-traffic production, adjust in `config/config.py`:

```python
SQLALCHEMY_ENGINE_OPTIONS = {
    'pool_size': 20,        # Increase for more concurrent users
    'max_overflow': 10,     # Additional connections under load
    'pool_pre_ping': True,
    'pool_recycle': 300,
    'pool_timeout': 60,
}
```

## Troubleshooting

### Issue: "No module named 'backend'"

**Solution:** The backend_v2 imports from the original backend. Ensure you're running from the correct directory:

```bash
# Run from employee_app/backend_v2/
python app.py
```

### Issue: Database connection fails

**Solution:** Check Google Cloud SQL connector setup:

```bash
# Verify credentials
gcloud auth application-default print-access-token

# Test connection
python -c "from google.cloud.sql.connector import Connector; print('OK')"
```

### Issue: Cache not working

**Solution:** The cache is in-memory and resets on restart. For persistent caching, consider Redis:

```python
# Install redis
pip install redis

# Update cache_utils.py to use Redis backend
```

## Migration from Original Backend

### Option 1: Side-by-Side (Recommended for Testing)

Run both backends simultaneously on different ports:

```bash
# Terminal 1: Original backend
cd backend
python app.py  # Port 8080

# Terminal 2: Optimized backend
cd backend_v2
PORT=8081 python app.py  # Port 8081
```

### Option 2: Direct Replacement

Replace imports in the original `backend/app.py`:

```python
# Change:
from routes.employee_routes import employee_bp
# To:
from backend_v2.routes.employee_routes import employee_bp
```

### Option 3: API Versioning

Register v2 routes with different prefix:

```python
from backend_v2.routes import employee_bp as employee_bp_v2

app.register_blueprint(employee_bp_v2, url_prefix='/api/v2/employees')
```

## Performance Benchmarking

Use Apache Bench to compare performance:

```bash
# Test original backend
ab -n 1000 -c 10 -H "Authorization: Bearer TOKEN" \
  http://localhost:8080/api/employees

# Test optimized backend
ab -n 1000 -c 10 -H "Authorization: Bearer TOKEN" \
  http://localhost:8081/api/employees
```

## Support

For issues or questions:
1. Check the main README.md for optimization details
2. Review logs in `logs/app.log`
3. Enable debug mode: `FLASK_ENV=development LOG_LEVEL=DEBUG`
