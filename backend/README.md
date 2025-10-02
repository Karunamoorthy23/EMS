# Employee Management App - Flask Backend with SSO

A robust Python Flask backend implementing Google OAuth SSO authentication for the Employee Management System.

## 🚀 Features

### Authentication & Security
- **Google OAuth 2.0 SSO** - Complete server-side token verification
- **JWT Token Management** - Secure access token generation and validation
- **Domain Restrictions** - Email domain allowlisting (@squareshift.co)
- **Multi-Authentication** - Support for both SSO and email/password login
- **Token Blacklisting** - JWT token revocation support
- **CORS Protection** - Configurable cross-origin request handling
- **Security Headers** - Built-in security middleware

### API Endpoints
- **SSO Authentication** - `/sso-success` - Handle Google OAuth tokens
- **Email Login** - `/auth/login` - Traditional email/password authentication
- **Token Validation** - `/validate` - Verify JWT token validity
- **Token Refresh** - `/auth/refresh` - Refresh existing tokens
- **User Profile** - `/api/user/profile` - Get current user information
- **Health Check** - `/health` - Server health monitoring

### Development Features
- **Database Authentication** - Secure user authentication with hashed passwords
- **Comprehensive Logging** - Request/response logging
- **Error Handling** - Detailed error responses
- **Configuration Management** - Environment-based settings
- **Unit Tests** - Complete test coverage
- **Development Tools** - Auto-reload and debugging

## 📁 Project Structure

```
backend/
├── app.py                 # Main Flask application
├── config.py              # Configuration management
├── auth_utils.py          # Authentication utilities
├── requirements.txt       # Python dependencies
├── run.py                 # Application runner
├── gunicorn.conf.py       # Production server configuration
├── test_auth.py           # Unit tests
├── flask.env              # Environment variables template
├── package.json           # Project metadata (for compatibility)
└── README.md              # This file
```

## 🛠️ Setup Instructions

### Prerequisites
- Python 3.8+ installed
- pip package manager
- Google Cloud Console access for OAuth setup
- Virtual environment (recommended)

### 1. Environment Setup

```bash
# Create virtual environment
python -m venv venv

# Activate virtual environment
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 2. Configuration

```bash
# Copy environment template
cp flask.env .env

# Edit .env file with your configurations:
# - GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
# - JWT_SECRET_KEY=your-super-secret-jwt-key
# - ALLOWED_DOMAIN=@squareshift.co
```

### 3. Google OAuth Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create/select project and enable Google+ API
3. Create OAuth 2.0 Client ID credentials
4. Add authorized origins:
   ```
   http://localhost:3000
   http://localhost:5173
   http://127.0.0.1:3000
   http://127.0.0.1:5173
   ```
5. Copy Client ID to your `.env` file

### 4. Start the Server

```bash
# Development mode (with auto-reload)
python app.py

# Or using the runner
python run.py

# Production mode with Gunicorn
gunicorn -c gunicorn.conf.py app:app

# Server will start on http://localhost:8080
```

## 🧪 Testing

### Run Unit Tests
```bash
# Run all tests
python -m pytest test_auth.py -v

# Run specific test class
python -m pytest test_auth.py::TestEmailLogin -v

# Run with coverage
pip install pytest-cov
python -m pytest test_auth.py --cov=app
```

### Test Authentication Endpoints

**Health Check:**
```bash
curl http://localhost:8080/health
```

**Email Login:**
```bash
curl -X POST http://localhost:8080/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@squareshift.co","password":"admin123"}'
```

**Token Validation:**
```bash
# First get token from login, then:
curl -X GET http://localhost:8080/validate \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

## 🔐 Database Users

The backend uses secure database authentication with pre-configured test users:

| Email | Password | Role | Department |
|-------|----------|------|------------|
| admin@squareshift.co | admin123 | admin | Administration |
| demo@squareshift.co | demo123 | demo | Demo |

**Note**: Passwords are securely hashed in the database. Run `python database/init_db.py` to initialize the database with these users.

## 📡 API Documentation

### Authentication Endpoints

#### POST `/sso-success`
Handle Google OAuth success and generate service token.

**Request:**
```json
{
  "email": "user@squareshift.co"
}
```

**Headers:**
```
Authorization: Bearer <google_oauth_token>
Content-Type: application/json
```

**Response:**
```json
{
  "token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...",
  "message": "Authentication successful",
  "user": {
    "email": "user@squareshift.co",
    "name": "User Name",
    "picture": "https://...",
    "login_method": "google_sso"
  }
}
```

#### POST `/auth/login`
Traditional email/password authentication.

**Request:**
```json
{
  "email": "admin@squareshift.co",
  "password": "admin123"
}
```

**Response:**
```json
{
  "token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...",
  "user": {
    "email": "admin@squareshift.co",
    "name": "Admin User",
    "login_method": "email_password",
    "role": "admin"
  },
  "message": "Login successful"
}
```

#### GET `/validate`
Validate JWT token (requires Authorization header).

**Headers:**
```
Authorization: Bearer <jwt_token>
```

**Response:**
```json
{
  "message": "Token is valid",
  "user": "admin@squareshift.co",
  "claims": { /* JWT claims */ },
  "valid": true
}
```

#### POST `/auth/refresh`
Refresh JWT token (requires Authorization header).

**Response:**
```json
{
  "token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...",
  "message": "Token refreshed successfully"
}
```

#### GET `/api/user/profile`
Get current user profile (requires Authorization header).

**Response:**
```json
{
  "email": "user@squareshift.co",
  "name": "User Name",
  "picture": "https://...",
  "login_method": "google_sso",
  "domain": "squareshift.co",
  "email_verified": true
}
```

### Error Responses

All endpoints return consistent error formats:

```json
{
  "error": "Error description",
  "code": "ERROR_CODE",
  "details": "Additional details (development only)"
}
```

Common error codes:
- `MISSING_EMAIL` - Email parameter required
- `MISSING_CREDENTIALS` - Email and password required
- `INVALID_CREDENTIALS` - Invalid email or password
- `UNAUTHORIZED_DOMAIN` - Email domain not allowed
- `INVALID_GOOGLE_TOKEN` - Google OAuth token verification failed
- `NO_TOKEN` - Authorization token required
- `INVALID_TOKEN` - JWT token invalid or expired
- `TOKEN_EXPIRED` - JWT token has expired

## ⚙️ Configuration

### Environment Variables

**Required:**
- `GOOGLE_CLIENT_ID` - Google OAuth 2.0 Client ID
- `JWT_SECRET_KEY` - Secret key for JWT signing (use strong random string in production)

**Optional:**
- `PORT` - Server port (default: 8080)
- `FLASK_ENV` - Environment (development/production)
- `ALLOWED_DOMAIN` - Allowed email domain (default: @squareshift.co)
- `FRONTEND_ORIGINS` - Comma-separated list of allowed frontend origins

### Production Configuration

For production deployment:

1. **Security:**
   ```env
   FLASK_ENV=production
   JWT_SECRET_KEY=very-long-secure-random-string-for-production
   SESSION_COOKIE_SECURE=True
   ```

2. **CORS:**
   ```env
   FRONTEND_ORIGINS=https://your-app-domain.com
   ```

3. **Database:**
   ```env
   DATABASE_URL=postgresql://user:pass@host:port/dbname
   # Or use SQLite for development (default)
   ```

## 🚀 Deployment

### Using Gunicorn (Recommended)

```bash
# Install gunicorn (included in requirements.txt)
pip install gunicorn

# Start with custom configuration
gunicorn -c gunicorn.conf.py app:app

# Or with inline options
gunicorn -w 4 -b 0.0.0.0:8080 app:app
```

### Using Docker

```dockerfile
FROM python:3.9-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY . .
EXPOSE 8080

CMD ["gunicorn", "-c", "gunicorn.conf.py", "app:app"]
```

### Environment Variables for Production

```env
FLASK_ENV=production
JWT_SECRET_KEY=your-production-secret-key
GOOGLE_CLIENT_ID=your-production-client-id
ALLOWED_DOMAIN=@yourcompany.com
FRONTEND_ORIGINS=https://your-frontend-domain.com
DATABASE_URL=your-production-database-url
```

## 🐛 Troubleshooting

### Common Issues

**"Google token verification failed"**
- Verify `GOOGLE_CLIENT_ID` matches your Google Cloud Console configuration
- Ensure Google+ API is enabled
- Check token format and validity

**"CORS policy violation"**
- Add your frontend URL to `FRONTEND_ORIGINS`
- Ensure no trailing slashes in URLs

**"Unauthorized domain"**
- Check `ALLOWED_DOMAIN` configuration
- Verify email format includes domain correctly

**Import errors**
- Activate virtual environment: `source venv/bin/activate`
- Install requirements: `pip install -r requirements.txt`

### Debug Mode

Set `FLASK_ENV=development` for:
- Auto-reload on code changes
- Detailed error messages
- Debug logging

## 🧪 Testing Integration

The backend includes comprehensive tests covering:
- Authentication endpoints
- Token validation
- Error handling
- Utility functions

Run tests with:
```bash
python -m pytest test_auth.py -v --cov=app
```

## 🔄 Next Steps

This Flask backend provides a solid foundation. Consider adding:

1. **Redis Caching** - Token blacklisting and session management
2. **Rate Limiting** - API request rate limiting
3. **Logging** - Structured logging with rotation
4. **Monitoring** - Health checks and metrics
5. **Additional SSO** - Microsoft, SAML providers
6. **Role-Based Access Control** - Fine-grained permissions
7. **API Documentation** - Swagger/OpenAPI integration
8. **Production Database** - PostgreSQL for production deployment

## 📚 Dependencies

Key dependencies and their purposes:
- `flask` - Web framework
- `flask-cors` - Cross-origin resource sharing
- `flask-jwt-extended` - JWT token management
- `google-auth` - Google OAuth verification
- `python-dotenv` - Environment variable loading
- `gunicorn` - Production WSGI server

The Flask backend is now fully functional and ready for production use! 🚀
