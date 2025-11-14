# Certificate Status Update - Deployment Checklist

## 🚀 Pre-Deployment Checklist

### Database Preparation
- [ ] **Backup Database**: Create full backup of production database
- [ ] **Test Migration**: Run migration on staging environment first
- [ ] **Verify Schema**: Confirm current table structure
- [ ] **Check Dependencies**: Ensure PostgreSQL version compatibility

### Code Preparation
- [ ] **Code Review**: All changes reviewed and approved
- [ ] **Testing**: Unit tests and integration tests passed
- [ ] **Documentation**: Release notes and migration guide ready
- [ ] **Rollback Plan**: Rollback procedure documented and tested

## 📦 Deployment Steps

### Step 1: Database Migration
```bash
# 1. Connect to production database
psql -h [HOST] -U [USER] -d [DATABASE]

# 2. Run migration script
\i Release Guide/database_migration_certificate_status.sql

# 3. Verify migration success
SELECT column_name FROM information_schema.columns 
WHERE table_name = 'employee_certificates' 
AND column_name IN ('status', 'start_date', 'expiry_date');
```

### Step 2: Backend Deployment
```bash
# 1. Stop current backend service
sudo systemctl stop employee-management-backend

# 2. Deploy new code
git pull origin main
cd backend
pip install -r requirements.txt

# 3. Restart backend service
sudo systemctl start employee-management-backend
sudo systemctl status employee-management-backend
```

### Step 3: Frontend Deployment
```bash
# 1. Build new frontend
cd frontend
npm install
npm run build

# 2. Deploy to web server
# (Copy build files to web server directory)

# 3. Clear browser cache
# (Inform users to clear browser cache)
```

## ✅ Post-Deployment Verification

### Database Verification
- [ ] **New Columns Exist**: status, start_date, expiry_date columns present
- [ ] **Default Values**: Existing records have 'Not Started' status
- [ ] **Indexes Created**: Performance indexes are in place
- [ ] **Data Integrity**: No data corruption or loss

### Backend Verification
- [ ] **API Endpoints**: All new endpoints responding correctly
- [ ] **Database Connection**: Backend can connect to updated database
- [ ] **Error Handling**: Proper error responses for invalid data
- [ ] **Logging**: Application logs show no critical errors

### Frontend Verification
- [ ] **Page Loads**: Skills page loads without errors
- [ ] **Certificate Matrix**: Matrix displays with new status badges
- [ ] **Modal Functionality**: Certificate status modal works correctly
- [ ] **Filtering**: Certificate filter shows all status types
- [ ] **Mobile Responsive**: Works correctly on mobile devices

### User Acceptance Testing
- [ ] **Create Status**: Can create new certificate status
- [ ] **Update Status**: Can update existing certificate status
- [ ] **Delete Status**: Can delete certificate status
- [ ] **View Status**: Status displays correctly in matrix
- [ ] **Filter Works**: Certificate filter shows all employees

## 🔧 Troubleshooting

### Common Issues

#### Database Migration Fails
```bash
# Check database connection
psql -h [HOST] -U [USER] -d [DATABASE] -c "SELECT version();"

# Check if columns already exist
psql -h [HOST] -U [USER] -d [DATABASE] -c "
SELECT column_name FROM information_schema.columns 
WHERE table_name = 'employee_certificates' 
AND column_name IN ('status', 'start_date', 'expiry_date');"
```

#### Backend Won't Start
```bash
# Check logs
sudo journalctl -u employee-management-backend -f

# Check Python dependencies
cd backend && pip list | grep -E "(flask|sqlalchemy|psycopg2)"

# Test database connection
python -c "from app import app; from database.models import db; app.app_context().push(); print('DB OK')"
```

#### Frontend Errors
```bash
# Check browser console for errors
# Check network tab for failed API calls
# Verify API endpoints are accessible
curl http://localhost:5000/api/certificates/employee-certificates
```

## 🔄 Rollback Procedure

### If Issues Occur
```bash
# 1. Stop services
sudo systemctl stop employee-management-backend

# 2. Rollback database (if needed)
psql -h [HOST] -U [USER] -d [DATABASE] -c "
ALTER TABLE employee_certificates DROP COLUMN IF EXISTS expiry_date;
ALTER TABLE employee_certificates DROP COLUMN IF EXISTS start_date;
ALTER TABLE employee_certificates DROP COLUMN IF EXISTS status;"

# 3. Deploy previous code version
git checkout [PREVIOUS_COMMIT]
cd backend && pip install -r requirements.txt
cd frontend && npm install && npm run build

# 4. Restart services
sudo systemctl start employee-management-backend
```

## 📊 Performance Monitoring

### Key Metrics to Monitor
- [ ] **Database Performance**: Query execution times
- [ ] **API Response Times**: Certificate endpoints response time
- [ ] **Frontend Load Time**: Skills page load performance
- [ ] **Error Rates**: 4xx and 5xx error rates
- [ ] **User Activity**: Certificate status creation/updates

### Monitoring Commands
```bash
# Check database performance
psql -h [HOST] -U [USER] -d [DATABASE] -c "
SELECT query, mean_time, calls 
FROM pg_stat_statements 
WHERE query LIKE '%employee_certificates%' 
ORDER BY mean_time DESC;"

# Check application logs
sudo journalctl -u employee-management-backend --since "1 hour ago" | grep ERROR

# Check API health
curl -s http://localhost:5000/api/health | jq .
```

## 📞 Support Contacts

### Technical Issues
- **Database**: [DBA Contact]
- **Backend**: [Backend Developer Contact]
- **Frontend**: [Frontend Developer Contact]
- **DevOps**: [DevOps Contact]

### Business Issues
- **Product Owner**: [Product Owner Contact]
- **Project Manager**: [PM Contact]

## 📋 Sign-off

### Deployment Team
- [ ] **Database Admin**: Migration completed successfully
- [ ] **Backend Developer**: Backend deployment verified
- [ ] **Frontend Developer**: Frontend deployment verified
- [ ] **QA Lead**: All tests passed
- [ ] **Product Owner**: Feature approved for production

### Deployment Details
- **Deployment Date**: ___________
- **Deployment Time**: ___________
- **Deployed By**: ___________
- **Version**: v1.0.0
- **Rollback Time**: ___________

---

**Checklist Version**: 1.0  
**Last Updated**: October 2024  
**Next Review**: After deployment completion
