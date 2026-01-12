-- Create RBAC tables for admin functionality
-- This script creates the necessary tables for Role-Based Access Control

-- Create permissions table
CREATE TABLE IF NOT EXISTS permissions (
    id SERIAL PRIMARY KEY,
    permission_name VARCHAR(100) UNIQUE NOT NULL,
    permission_description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create roles table
CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    role_name VARCHAR(100) UNIQUE NOT NULL,
    role_description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create role_permissions junction table
CREATE TABLE IF NOT EXISTS role_permissions (
    id SERIAL PRIMARY KEY,
    role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(role_id, permission_id)
);

-- Create employee_roles table
CREATE TABLE IF NOT EXISTS employee_roles (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    assigned_by VARCHAR(120),
    UNIQUE(employee_id, role_id)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_role_permissions_role_id ON role_permissions(role_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_permission_id ON role_permissions(permission_id);
CREATE INDEX IF NOT EXISTS idx_employee_roles_employee_id ON employee_roles(employee_id);
CREATE INDEX IF NOT EXISTS idx_employee_roles_role_id ON employee_roles(role_id);

-- Insert all system permissions
INSERT INTO permissions (permission_name, permission_description) VALUES
('project-add', 'add new projects'),
('project-edit', 'Edit projects in projects table'),
('project-delete', 'Delete the projects in project table'),
('project-archive', 'Archive the project'),
('project-restore', 'Restore the project'),
('skill-add', 'Add skill set in skills managment'),
('skill-edit', 'Edit the skill set'),
('skill-delete', 'Delete Skill set in skills management'),
('certificate-add', 'Add certificates in certificate management'),
('certificate-edit', 'Edit certificate in certificate management'),
('certificate-delete', 'Delete Certificate in Certificate Management'),
('matrix-import', 'Import skill set from Excel'),
('matrix-export', 'Export skill set to Excel'),
('matrix-table-cells', 'Control onclick functionality for matrix table cells'),
('workforce-employees-add', 'Add new employees to the workforce.'),
('workforce-employees-edit', 'Edit existing employee information'),
('workforce-employees-delete', 'Delete employees from the workforce'),
('workforce-import', 'Bulk import employees from Excel files'),
('workforce-export', 'Export employee data to CSV'),
('utilization-allocations-create', 'Create new allocations'),
('utilization-allocations-edit', 'Edit existing allocations'),
('utilization-allocations-delete', 'Delete allocations'),
('utilization-filters-create', 'Create custom filters'),
('utilization-export', 'Export utilization data'),
('customer-project-add', 'Add customer project'),
('customer-project-edit', 'Edit the customer project'),
('customer-project-delete', 'Delete the customer project')
ON CONFLICT (permission_name) DO NOTHING;

-- Insert some default roles
INSERT INTO roles (role_name, role_description) VALUES
('Admin', 'Full system administrator with all permissions'),
('Manager', 'Manager role with project and employee management permissions'),
('Employee', 'Basic employee role with limited permissions'),
('Lead', 'Team lead role with project management permissions')
ON CONFLICT (role_name) DO NOTHING;

-- Assign permissions to Admin role (all permissions)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.role_name = 'Admin'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- -- Assign permissions to Manager role
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.role_name = 'Manager'
AND p.permission_name IN ('create_project', 'edit_project', 'view_projects', 'create_employee', 'edit_employee', 'view_employees', 'manage_skills', 'view_reports')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- -- Assign permissions to Employee role
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.role_name = 'Employee'
AND p.permission_name IN ('view_projects', 'view_employees', 'view_reports')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- -- Assign permissions to Lead role
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r, permissions p
WHERE r.role_name = 'Lead'
AND p.permission_name IN ('create_project', 'edit_project', 'view_projects', 'view_employees', 'manage_skills', 'view_reports')
ON CONFLICT (role_id, permission_id) DO NOTHING;
