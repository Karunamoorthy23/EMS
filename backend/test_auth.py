"""
Unit tests for authentication endpoints
"""
import json
import pytest
from unittest.mock import patch, MagicMock
from app import app
from auth_utils import AuthService

@pytest.fixture
def client():
    """Create test client"""
    app.config['TESTING'] = True
    app.config['JWT_SECRET_KEY'] = 'test-secret'
    with app.test_client() as client:
        yield client

@pytest.fixture
def auth_service():
    """Create auth service instance"""
    return AuthService(
        google_client_id='test-client-id',
        allowed_domain='@squareshift.co'
    )

class TestHealthCheck:
    """Test health check endpoint"""
    
    def test_health_check(self, client):
        """Test health check endpoint returns 200"""
        response = client.get('/health')
        assert response.status_code == 200
        
        data = json.loads(response.data)
        assert data['status'] == 'healthy'
        assert 'timestamp' in data

class TestEmailLogin:
    """Test email/password login"""
    
    def test_successful_login(self, client):
        """Test successful email login"""
        response = client.post('/auth/login', json={
            'email': 'admin@squareshift.co',
            'password': 'admin123'
        })
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert 'token' in data
        assert data['message'] == 'Login successful'
        assert data['user']['email'] == 'admin@squareshift.co'
    
    def test_invalid_credentials(self, client):
        """Test login with invalid credentials"""
        response = client.post('/auth/login', json={
            'email': 'admin@squareshift.co',
            'password': 'wrongpassword'
        })
        
        assert response.status_code == 401
        data = json.loads(response.data)
        assert data['code'] == 'INVALID_CREDENTIALS'
    
    def test_missing_credentials(self, client):
        """Test login with missing credentials"""
        response = client.post('/auth/login', json={
            'email': 'admin@squareshift.co'
        })
        
        assert response.status_code == 400
        data = json.loads(response.data)
        assert data['code'] == 'MISSING_CREDENTIALS'
    
    def test_unauthorized_domain(self, client):
        """Test login with unauthorized domain"""
        response = client.post('/auth/login', json={
            'email': 'user@unauthorized.com',
            'password': 'password'
        })
        
        assert response.status_code == 403
        data = json.loads(response.data)
        assert data['code'] == 'UNAUTHORIZED_DOMAIN'

class TestSSOLogin:
    """Test SSO login functionality"""
    
    @patch('app.verify_google_token')
    def test_successful_sso_login(self, mock_verify, client):
        """Test successful SSO login"""
        # Mock Google token verification
        mock_verify.return_value = {
            'email': 'user@squareshift.co',
            'name': 'Test User',
            'picture': 'https://example.com/photo.jpg',
            'sub': 'google_sub_123',
            'email_verified': True
        }
        
        response = client.post('/sso-success', 
                             json={'email': 'user@squareshift.co'},
                             headers={'Authorization': 'Bearer fake_google_token'})
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert 'token' in data
        assert data['message'] == 'Authentication successful'
        assert data['user']['email'] == 'user@squareshift.co'
    
    def test_missing_email_sso(self, client):
        """Test SSO login with missing email"""
        response = client.post('/sso-success', json={})
        
        assert response.status_code == 400
        data = json.loads(response.data)
        assert data['code'] == 'MISSING_EMAIL'

class TestTokenValidation:
    """Test token validation"""
    
    def test_valid_token_access(self, client):
        """Test accessing protected endpoint with valid token"""
        # First login to get token
        login_response = client.post('/auth/login', json={
            'email': 'admin@squareshift.co',
            'password': 'admin123'
        })
        
        token = json.loads(login_response.data)['token']
        
        # Test protected endpoint
        response = client.get('/validate',
                            headers={'Authorization': f'Bearer {token}'})
        
        assert response.status_code == 200
        data = json.loads(response.data)
        assert data['valid'] is True
    
    def test_missing_token_access(self, client):
        """Test accessing protected endpoint without token"""
        response = client.get('/validate')
        
        assert response.status_code == 401
        data = json.loads(response.data)
        assert data['code'] == 'NO_TOKEN'

class TestAuthService:
    """Test AuthService utility class"""
    
    def test_validate_email_domain_valid(self, auth_service):
        """Test email domain validation with valid domain"""
        assert auth_service.validate_email_domain('user@squareshift.co') is True
    
    def test_validate_email_domain_invalid(self, auth_service):
        """Test email domain validation with invalid domain"""
        assert auth_service.validate_email_domain('user@invalid.com') is False
    
    def test_authenticate_user_success(self, auth_service):
        """Test user authentication success"""
        user = auth_service.authenticate_user('admin@squareshift.co', 'admin123')
        assert user is not None
        assert user['email'] == 'admin@squareshift.co'
        assert 'password' not in user  # Password should be removed
    
    def test_authenticate_user_failure(self, auth_service):
        """Test user authentication failure"""
        user = auth_service.authenticate_user('admin@squareshift.co', 'wrongpass')
        assert user is None
    
    def test_create_user_payload(self, auth_service):
        """Test user payload creation"""
        payload = auth_service.create_user_payload(
            email='test@squareshift.co',
            name='Test User',
            login_method='google_sso'
        )
        
        assert payload['email'] == 'test@squareshift.co'
        assert payload['name'] == 'Test User'
        assert payload['login_method'] == 'google_sso'
        assert payload['domain'] == 'squareshift.co'
        assert 'iat' in payload

if __name__ == '__main__':
    pytest.main([__file__])
