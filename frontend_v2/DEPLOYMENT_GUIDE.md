# Frontend v2 Deployment Guide

## Quick Start

### 1. Install Dependencies
```bash
cd frontend_v2
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env
```

Edit `.env` with your configuration:
```env
VITE_GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
VITE_BACKEND_BASE_URL=http://localhost:8080
VITE_ALLOWED_DOMAIN=squareshift.co
VITE_NODE_ENV=development
```

### 3. Run Development Server
```bash
npm run dev
```

Application will be available at: **http://localhost:3001**

### 4. Build for Production
```bash
npm run build
```

Output will be in `dist/` directory.

## Running Alongside v1

Both versions can run simultaneously:

```bash
# Terminal 1 - Original Frontend (v1)
cd frontend
npm run dev  # Runs on port 3000

# Terminal 2 - Refactored Frontend (v2)
cd frontend_v2
npm run dev  # Runs on port 3001
```

Both connect to the same backend on port 8080.

## Verification Steps

### 1. Check Server is Running
- Visit http://localhost:3001
- You should see the login page

### 2. Test Login
- Click "Sign in with Google" or use email/password
- Should redirect to dashboard after successful login

### 3. Test Employee Directory
- Navigate to Directory
- Should see employee list with filters
- Check Network tab - API calls should be cached by React Query

### 4. Verify API Endpoints
All endpoints match the original frontend:
- Auth: `/auth/*` (no `/api/` prefix)
- Employees: `/api/employees`
- Projects: `/api/projects`
- Allocations: `/api/allocations`
- Departments: `/api/departments`

## Backend Requirements

Frontend v2 requires the same backend as v1:
- Backend should be running on port 8080 (or configured URL)
- All existing API endpoints must be available
- No backend changes required

## Environment Variables

### Required
- `VITE_GOOGLE_CLIENT_ID` - Google OAuth client ID
- `VITE_BACKEND_BASE_URL` - Backend API URL

### Optional
- `VITE_ALLOWED_DOMAIN` - Email domain restriction (default: squareshift.co)
- `VITE_NODE_ENV` - Environment (development/production)
- `VITE_ELASTIC_APM_SERVER_URL` - APM monitoring (optional)

## Production Deployment

### Build
```bash
npm run build
```

### Deploy to Static Hosting
The `dist/` folder can be deployed to:
- Netlify
- Vercel
- AWS S3 + CloudFront
- Google Cloud Storage
- Any static hosting service

### Environment Variables for Production
Set these in your hosting platform:
```env
VITE_BACKEND_BASE_URL=https://your-backend-url.com
VITE_APP_ENV=production
VITE_GOOGLE_CLIENT_ID=your-production-client-id
```

## Troubleshooting

### Port Already in Use
If port 3001 is in use, modify `vite.config.js`:
```javascript
server: {
  port: 3002, // Change to any available port
}
```

### API Connection Issues
1. Check backend is running: `curl http://localhost:8080/health`
2. Verify CORS is enabled on backend
3. Check browser console for errors
4. Verify environment variables are set correctly

### Google OAuth Not Working
1. Verify `VITE_GOOGLE_CLIENT_ID` is set
2. Check Google Console for authorized origins
3. Add `http://localhost:3001` to authorized JavaScript origins

### Build Errors
1. Clear node_modules: `rm -rf node_modules && npm install`
2. Clear cache: `rm -rf dist .vite`
3. Check Node version: `node --version` (should be 18+)

## Performance Monitoring

### React Query DevTools
Available in development mode:
- Click the React Query icon in bottom-right corner
- View cached queries, mutations, and their states
- Monitor refetch behavior

### Network Tab
Check for:
- ✅ Reduced API calls (React Query caching)
- ✅ No duplicate requests
- ✅ Fast response times with cache hits

## Migration from v1

### Gradual Migration
1. Keep v1 running on port 3000
2. Run v2 on port 3001
3. Test features in v2
4. Gradually move users to v2
5. Deprecate v1 when ready

### Feature Parity
Current v2 implementation includes:
- ✅ Authentication (Google OAuth + Email/Password)
- ✅ Dashboard
- ✅ Employee Directory with filters
- ✅ Employee Detail view
- ⏳ Projects (API ready, UI pending)
- ⏳ Skills (API ready, UI pending)
- ⏳ KRA (pending)

## Support

For issues or questions:
1. Check browser console for errors
2. Check Network tab for failed requests
3. Review `ENDPOINT_VALIDATION.md` for API endpoint reference
4. Check `REFACTOR_SUMMARY.md` for architecture details
