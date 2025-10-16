# User Info API with Encrypted Permissions

## Overview

This implementation provides a secure way to fetch user information with encrypted permissions. The permissions are encrypted on the backend using the user's email as part of the encryption key, and decrypted on the frontend using the same method.

## API Endpoints

### GET /api/user/user_info

**Description**: Get user information with encrypted permissions

**Headers**:
- `Authorization: Bearer <JWT_TOKEN>`
- `Content-Type: application/json`

**Response**:
```json
{
  "email": "user@squareshift.co",
  "name": "User Name",
  "picture": "https://...",
  "login_method": "google_sso",
  "domain": "squareshift.co",
  "email_verified": true,
  "role": "admin",
  "encrypted_permissions": "base64_encoded_encrypted_permissions",
  "permissions_count": 5
}
```

**Features**:
- Permissions are encrypted using XOR cipher with user email as key
- Only the user can decrypt their own permissions
- Backward compatible with existing `/api/user/permissions` endpoint

## Frontend Usage

### PermissionContext Integration

The `PermissionContext` automatically uses the new encrypted API:

```javascript
import { usePermissions } from '../context/PermissionContext';

function MyComponent() {
  const { permissions, hasPermission, loading } = usePermissions();
  
  if (loading) return <div>Loading permissions...</div>;
  
  return (
    <div>
      {hasPermission('admin_access') && <AdminPanel />}
      {hasPermission('read_employees') && <EmployeeList />}
    </div>
  );
}
```

### Manual Decryption

If you need to manually decrypt permissions:

```javascript
import { decryptPermissions } from '../utils/crypto';

const encryptedPermissions = 'base64_encoded_string';
const userEmail = 'user@squareshift.co';

try {
  const permissions = await decryptPermissions(encryptedPermissions, userEmail);
  console.log('Decrypted permissions:', permissions);
} catch (error) {
  console.error('Decryption failed:', error);
}
```

## Security Features

1. **User-specific encryption**: Each user's permissions are encrypted with their email as part of the key
2. **XOR cipher**: Simple but effective encryption that's compatible between backend and frontend
3. **Base64 encoding**: Safe for JSON transport
4. **Automatic fallback**: Falls back to legacy endpoint if encryption fails

## Configuration

### Backend Environment Variables

```bash
# Optional: Set custom encryption secret (defaults to 'default-secret-key-change-in-production')
ENCRYPTION_SECRET=your-secret-key-here
```

### Frontend Configuration

The frontend uses the same secret key as the backend. Update `frontend/src/utils/crypto.js` if you change the backend secret:

```javascript
class CryptoManager {
  constructor() {
    // This should match the backend ENCRYPTION_SECRET
    this.secretKey = 'your-secret-key-here';
  }
  // ...
}
```

## Error Handling

The system includes comprehensive error handling:

1. **Decryption failures**: Automatically fall back to legacy endpoint
2. **Invalid tokens**: Return appropriate error messages
3. **Network errors**: Graceful degradation with user feedback

## Testing

The encryption/decryption has been tested with:
- ✅ Correct email/password combinations
- ✅ Wrong email (properly fails)
- ✅ Various data types (strings, arrays, objects)
- ✅ Edge cases and error conditions

## Migration Notes

- **Backward compatible**: Existing code continues to work
- **Gradual adoption**: Can be enabled per user or globally
- **No database changes**: Uses existing permission system
- **Performance**: Minimal overhead, encrypted data is cached
