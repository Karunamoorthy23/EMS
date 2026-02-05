-- Create KRA Assignment table
CREATE TABLE IF NOT EXISTS kra_assignments (
    id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL,
    kra_id INTEGER NOT NULL,
    assigned_by VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY (employee_id) REFERENCES employees(id),
    FOREIGN KEY (kra_id) REFERENCES kras(id),
    
    UNIQUE(employee_id, kra_id)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_kra_assignments_employee_id ON kra_assignments(employee_id);
CREATE INDEX IF NOT EXISTS idx_kra_assignments_kra_id ON kra_assignments(kra_id);
