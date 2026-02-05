-- Add KRA Assignment View and Export permissions
-- This script adds the new permissions for KRA Assignment tab visibility and export functionality

-- Insert new permissions
INSERT INTO permissions (permission_name, permission_description, created_at, updated_at) 
VALUES 
    ('kra-assign-view', 'View KRA Assignment tab and manage assignments', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('kra-export', 'Export KRA assignment data', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT (permission_name) DO NOTHING;

-- Assign permissions to admin role
INSERT INTO role_permissions (role_id, permission_id, created_at)
SELECT 
    r.id as role_id,
    p.id as permission_id,
    CURRENT_TIMESTAMP
FROM roles r, permissions p 
WHERE r.role_name = 'admin' 
AND p.permission_name IN ('kra-assign-view', 'kra-export')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Assign permissions to manager role (if exists)
INSERT INTO role_permissions (role_id, permission_id, created_at)
SELECT 
    r.id as role_id,
    p.id as permission_id,
    CURRENT_TIMESTAMP
FROM roles r, permissions p 
WHERE r.role_name = 'manager' 
AND p.permission_name IN ('kra-assign-view', 'kra-export')
ON CONFLICT (role_id, permission_id) DO NOTHING;
