-- Create KRA table migration
-- This script creates the KRA table with proper foreign key relationships

CREATE TABLE IF NOT EXISTS kras (
    id SERIAL PRIMARY KEY,
    kra_title VARCHAR(255) NOT NULL,
    department_id INTEGER NOT NULL REFERENCES departments(department_id),
    role VARCHAR(255) NOT NULL,
    impact VARCHAR(20) NOT NULL CHECK (impact IN ('Low', 'Medium', 'High')),
    details JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(255),
    updated_by VARCHAR(255)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_kras_department_id ON kras(department_id);
CREATE INDEX IF NOT EXISTS idx_kras_role ON kras(role);
CREATE INDEX IF NOT EXISTS idx_kras_impact ON kras(impact);
CREATE INDEX IF NOT EXISTS idx_kras_created_at ON kras(created_at);

-- Add comment to table
COMMENT ON TABLE kras IS 'Key Result Areas (KRAs) for different departments and roles';
COMMENT ON COLUMN kras.details IS 'JSONB field containing description and expectations';
COMMENT ON COLUMN kras.impact IS 'Impact level: Low, Medium, or High';
