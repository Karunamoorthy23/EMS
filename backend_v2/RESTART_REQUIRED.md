# ⚠️ Configuration Updated - Restart Required

## What Changed:
✅ Updated `config/flask.env` with correct Google Client ID:
- Old: `your-google-client-id.apps.googleusercontent.com`
- New: `475124303668-jvqtrojokg2pkc8inn08hj2e1866k9k0.apps.googleusercontent.com`

## Action Required:
**Restart the backend server** to load the new configuration.

### Steps:
1. Stop the current backend server (Ctrl+C in the terminal)
2. Restart it:
   ```bash
   cd backend_v2
   source venv/bin/activate
   python app.py
   ```
   Or use:
   ```bash
   ./run.sh
   ```

## What This Fixes:
- ✅ Google SSO authentication will now work correctly
- ✅ Token verification will use the correct client ID
- ✅ Users can successfully log in via Google OAuth

## Verification:
After restart, try the SSO login again. The authentication error should be resolved.

---
*You can delete this file after restarting the server.*
