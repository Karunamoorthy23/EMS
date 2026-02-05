-- Create practices table
CREATE TABLE IF NOT EXISTS practices (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) UNIQUE NOT NULL,
    is_predefined BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Insert predefined practices
INSERT INTO practices (name, is_predefined) VALUES 
('Digital', TRUE),
('Elastic', TRUE),
('Data Engineering', TRUE),
('ML', TRUE),
('Agents', TRUE),
('Looker', TRUE),
('Infra', TRUE),
('GenAI', TRUE),
('Cloud', TRUE)
ON CONFLICT (name) DO NOTHING;

-- Create index on name for faster lookups
CREATE INDEX IF NOT EXISTS idx_practices_name ON practices(name);
