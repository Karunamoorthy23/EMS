# Certificate Status Management - PostgreSQL Queries Reference

## 📊 Database Schema

### Updated `employee_certificates` Table Structure
```sql
CREATE TABLE employee_certificates (
    id SERIAL PRIMARY KEY,
    emp_id INTEGER NOT NULL REFERENCES employees(id),
    certificate_id INTEGER NOT NULL REFERENCES certificate_management(certificate_id),
    status VARCHAR(50) NOT NULL DEFAULT 'Not Started',
    start_date DATE NULL,
    expiry_date DATE NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(emp_id, certificate_id)
);
```

## 🔍 Common Queries

### 1. Get All Certificate Statuses
```sql
SELECT 
    ec.id,
    ec.emp_id,
    e.first_name,
    e.last_name,
    cm.certificate_name,
    ec.status,
    ec.start_date,
    ec.expiry_date,
    ec.created_at
FROM employee_certificates ec
JOIN employees e ON ec.emp_id = e.id
JOIN certificate_management cm ON ec.certificate_id = cm.certificate_id
ORDER BY ec.created_at DESC;
```

### 2. Count Certificates by Status
```sql
SELECT 
    status,
    COUNT(*) as count,
    ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER(), 2) as percentage
FROM employee_certificates
GROUP BY status
ORDER BY 
    CASE status 
        WHEN 'Not Started' THEN 1
        WHEN 'In-Progress' THEN 2
        WHEN 'Completed' THEN 3
    END;
```

### 3. Find Completed Certificates with Expiry Dates
```sql
SELECT 
    ec.id,
    e.first_name,
    e.last_name,
    cm.certificate_name,
    ec.status,
    ec.expiry_date,
    CASE 
        WHEN ec.expiry_date < CURRENT_DATE THEN 'EXPIRED'
        WHEN ec.expiry_date <= CURRENT_DATE + INTERVAL '30 days' THEN 'EXPIRING SOON'
        ELSE 'VALID'
    END as expiry_status
FROM employee_certificates ec
JOIN employees e ON ec.emp_id = e.id
JOIN certificate_management cm ON ec.certificate_id = cm.certificate_id
WHERE ec.status = 'Completed' 
AND ec.expiry_date IS NOT NULL
ORDER BY ec.expiry_date ASC;
```

### 4. Find Completed Certificates without Expiry Dates
```sql
SELECT 
    ec.id,
    e.first_name,
    e.last_name,
    cm.certificate_name,
    ec.status,
    ec.start_date
FROM employee_certificates ec
JOIN employees e ON ec.emp_id = e.id
JOIN certificate_management cm ON ec.certificate_id = cm.certificate_id
WHERE ec.status = 'Completed' 
AND ec.expiry_date IS NULL
ORDER BY ec.start_date DESC;
```

### 5. Employee Certificate Summary
```sql
SELECT 
    e.id,
    e.first_name,
    e.last_name,
    e.department,
    COUNT(ec.id) as total_certificates,
    COUNT(CASE WHEN ec.status = 'Completed' THEN 1 END) as completed,
    COUNT(CASE WHEN ec.status = 'In-Progress' THEN 1 END) as in_progress,
    COUNT(CASE WHEN ec.status = 'Not Started' THEN 1 END) as not_started,
    COUNT(CASE WHEN ec.status = 'Completed' AND ec.expiry_date IS NULL THEN 1 END) as completed_no_expiry,
    COUNT(CASE WHEN ec.status = 'Completed' AND ec.expiry_date IS NOT NULL THEN 1 END) as completed_with_expiry
FROM employees e
LEFT JOIN employee_certificates ec ON e.id = ec.emp_id
GROUP BY e.id, e.first_name, e.last_name, e.department
ORDER BY completed DESC, total_certificates DESC;
```

### 6. Certificate Progress by Department
```sql
SELECT 
    e.department,
    COUNT(ec.id) as total_assignments,
    COUNT(CASE WHEN ec.status = 'Completed' THEN 1 END) as completed,
    COUNT(CASE WHEN ec.status = 'In-Progress' THEN 1 END) as in_progress,
    COUNT(CASE WHEN ec.status = 'Not Started' THEN 1 END) as not_started,
    ROUND(
        COUNT(CASE WHEN ec.status = 'Completed' THEN 1 END) * 100.0 / 
        NULLIF(COUNT(ec.id), 0), 2
    ) as completion_rate
FROM employees e
LEFT JOIN employee_certificates ec ON e.id = ec.emp_id
GROUP BY e.department
ORDER BY completion_rate DESC;
```

### 7. Expiring Certificates (Next 30 Days)
```sql
SELECT 
    ec.id,
    e.first_name,
    e.last_name,
    e.email,
    cm.certificate_name,
    ec.expiry_date,
    ec.expiry_date - CURRENT_DATE as days_until_expiry
FROM employee_certificates ec
JOIN employees e ON ec.emp_id = e.id
JOIN certificate_management cm ON ec.certificate_id = cm.certificate_id
WHERE ec.status = 'Completed'
AND ec.expiry_date IS NOT NULL
AND ec.expiry_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days'
ORDER BY ec.expiry_date ASC;
```

### 8. Recently Updated Certificates
```sql
SELECT 
    ec.id,
    e.first_name,
    e.last_name,
    cm.certificate_name,
    ec.status,
    ec.updated_at,
    ec.start_date,
    ec.expiry_date
FROM employee_certificates ec
JOIN employees e ON ec.emp_id = e.id
JOIN certificate_management cm ON ec.certificate_id = cm.certificate_id
WHERE ec.updated_at >= CURRENT_DATE - INTERVAL '7 days'
ORDER BY ec.updated_at DESC;
```

### 9. Certificate Statistics Dashboard
```sql
WITH certificate_stats AS (
    SELECT 
        COUNT(*) as total_assignments,
        COUNT(CASE WHEN status = 'Completed' THEN 1 END) as completed,
        COUNT(CASE WHEN status = 'In-Progress' THEN 1 END) as in_progress,
        COUNT(CASE WHEN status = 'Not Started' THEN 1 END) as not_started,
        COUNT(CASE WHEN status = 'Completed' AND expiry_date IS NULL THEN 1 END) as completed_no_expiry,
        COUNT(CASE WHEN status = 'Completed' AND expiry_date IS NOT NULL THEN 1 END) as completed_with_expiry,
        COUNT(CASE WHEN status = 'Completed' AND expiry_date < CURRENT_DATE THEN 1 END) as expired
    FROM employee_certificates
)
SELECT 
    total_assignments,
    completed,
    in_progress,
    not_started,
    completed_no_expiry,
    completed_with_expiry,
    expired,
    ROUND(completed * 100.0 / NULLIF(total_assignments, 0), 2) as completion_percentage,
    ROUND(in_progress * 100.0 / NULLIF(total_assignments, 0), 2) as in_progress_percentage,
    ROUND(not_started * 100.0 / NULLIF(total_assignments, 0), 2) as not_started_percentage
FROM certificate_stats;
```

### 10. Top Performing Certificates
```sql
SELECT 
    cm.certificate_name,
    cm.certificate_category,
    COUNT(ec.id) as total_assignments,
    COUNT(CASE WHEN ec.status = 'Completed' THEN 1 END) as completed,
    ROUND(
        COUNT(CASE WHEN ec.status = 'Completed' THEN 1 END) * 100.0 / 
        NULLIF(COUNT(ec.id), 0), 2
    ) as completion_rate,
    AVG(CASE WHEN ec.status = 'Completed' AND ec.start_date IS NOT NULL 
        THEN ec.expiry_date - ec.start_date END) as avg_days_to_complete
FROM certificate_management cm
LEFT JOIN employee_certificates ec ON cm.certificate_id = ec.certificate_id
GROUP BY cm.certificate_id, cm.certificate_name, cm.certificate_category
HAVING COUNT(ec.id) > 0
ORDER BY completion_rate DESC, completed DESC;
```

## 🔧 Maintenance Queries

### 1. Clean Up Orphaned Records
```sql
-- Find orphaned certificate assignments
SELECT ec.* 
FROM employee_certificates ec
LEFT JOIN employees e ON ec.emp_id = e.id
LEFT JOIN certificate_management cm ON ec.certificate_id = cm.certificate_id
WHERE e.id IS NULL OR cm.certificate_id IS NULL;

-- Delete orphaned records (run with caution)
DELETE FROM employee_certificates 
WHERE emp_id NOT IN (SELECT id FROM employees)
OR certificate_id NOT IN (SELECT certificate_id FROM certificate_management);
```

### 2. Update Timestamps
```sql
-- Update updated_at for recently modified records
UPDATE employee_certificates 
SET updated_at = CURRENT_TIMESTAMP 
WHERE updated_at < created_at;
```

### 3. Add Missing Indexes
```sql
-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_employee_certificates_status 
ON employee_certificates(status);

CREATE INDEX IF NOT EXISTS idx_employee_certificates_expiry_date 
ON employee_certificates(expiry_date);

CREATE INDEX IF NOT EXISTS idx_employee_certificates_emp_status 
ON employee_certificates(emp_id, status);

CREATE INDEX IF NOT EXISTS idx_employee_certificates_updated_at 
ON employee_certificates(updated_at);
```

## 📈 Performance Monitoring

### 1. Query Performance Analysis
```sql
-- Check slow queries
SELECT 
    query,
    calls,
    total_time,
    mean_time,
    rows
FROM pg_stat_statements 
WHERE query LIKE '%employee_certificates%'
ORDER BY mean_time DESC
LIMIT 10;
```

### 2. Table Statistics
```sql
-- Table size and statistics
SELECT 
    schemaname,
    tablename,
    attname,
    n_distinct,
    correlation
FROM pg_stats 
WHERE tablename = 'employee_certificates';
```

### 3. Index Usage
```sql
-- Check index usage
SELECT 
    indexname,
    idx_tup_read,
    idx_tup_fetch
FROM pg_stat_user_indexes 
WHERE relname = 'employee_certificates';
```

## 🚨 Emergency Queries

### 1. Quick Status Check
```sql
-- Quick overview of all certificate statuses
SELECT 
    status,
    COUNT(*) as count,
    MIN(created_at) as first_created,
    MAX(updated_at) as last_updated
FROM employee_certificates
GROUP BY status;
```

### 2. Data Integrity Check
```sql
-- Check for data integrity issues
SELECT 
    'Missing Employee' as issue_type,
    COUNT(*) as count
FROM employee_certificates ec
LEFT JOIN employees e ON ec.emp_id = e.id
WHERE e.id IS NULL

UNION ALL

SELECT 
    'Missing Certificate' as issue_type,
    COUNT(*) as count
FROM employee_certificates ec
LEFT JOIN certificate_management cm ON ec.certificate_id = cm.certificate_id
WHERE cm.certificate_id IS NULL

UNION ALL

SELECT 
    'Invalid Status' as issue_type,
    COUNT(*) as count
FROM employee_certificates
WHERE status NOT IN ('Not Started', 'In-Progress', 'Completed');
```

---

**Query Reference Version**: 1.0  
**Last Updated**: October 2024  
**Database**: PostgreSQL 12+  
**Compatibility**: Employee Management System v1.0
