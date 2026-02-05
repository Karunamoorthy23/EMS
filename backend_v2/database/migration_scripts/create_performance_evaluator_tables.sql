-- Create Performance Evaluator tables migration
-- This script creates the performance_evaluations and evaluation_criteria tables

-- Create performance_evaluations table
CREATE TABLE IF NOT EXISTS performance_evaluations (
    evaluation_id SERIAL PRIMARY KEY,
    employee_id INTEGER NOT NULL,
    evaluator_id INTEGER NOT NULL,
    period_month INTEGER NOT NULL CHECK (period_month >= 1 AND period_month <= 12),
    period_year INTEGER NOT NULL,
    talent_segment VARCHAR(50) NOT NULL CHECK (talent_segment IN ('Star', 'High Potential', 'Core', 'Development Zone')),
    role_effectiveness_score NUMERIC(3, 2),
    values_score NUMERIC(3, 2),
    dna_score NUMERIC(3, 2),
    leadership_score NUMERIC(3, 2),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_evaluation_employee 
        FOREIGN KEY (employee_id) 
        REFERENCES employees(id) 
        ON DELETE CASCADE,
    CONSTRAINT fk_evaluation_evaluator 
        FOREIGN KEY (evaluator_id) 
        REFERENCES employees(id),
    CONSTRAINT uk_employee_period 
        UNIQUE (employee_id, period_month, period_year)
);

-- Create evaluation_criteria table
CREATE TABLE IF NOT EXISTS evaluation_criteria (
    id SERIAL PRIMARY KEY,
    evaluation_id INTEGER NOT NULL,
    category VARCHAR(50) NOT NULL CHECK (category IN ('Role Effectiveness', 'Core Values & Work Ethic', 'SquareShift DNA', 'Growth & Leadership')),
    criterion_name VARCHAR(100) NOT NULL,
    score INTEGER CHECK (score >= 1 AND score <= 5),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_criterion_evaluation 
        FOREIGN KEY (evaluation_id) 
        REFERENCES performance_evaluations(evaluation_id) 
        ON DELETE CASCADE,
    CONSTRAINT uk_evaluation_criterion 
        UNIQUE (evaluation_id, criterion_name)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_evaluations_employee ON performance_evaluations(employee_id);
CREATE INDEX IF NOT EXISTS idx_evaluations_period ON performance_evaluations(period_year, period_month);
CREATE INDEX IF NOT EXISTS idx_evaluations_evaluator ON performance_evaluations(evaluator_id);
CREATE INDEX IF NOT EXISTS idx_evaluations_segment ON performance_evaluations(talent_segment);
CREATE INDEX IF NOT EXISTS idx_criteria_evaluation ON evaluation_criteria(evaluation_id);
CREATE INDEX IF NOT EXISTS idx_criteria_category ON evaluation_criteria(category);
CREATE INDEX IF NOT EXISTS idx_criteria_score ON evaluation_criteria(score);

-- Add comments to tables
COMMENT ON TABLE performance_evaluations IS 'Performance evaluations for employees with calculated section scores and talent segmentation';
COMMENT ON TABLE evaluation_criteria IS 'Individual criterion scores (17 per evaluation) for detailed tracking';
COMMENT ON COLUMN performance_evaluations.talent_segment IS 'Automatically determined from calculated overall_score: Star (≥4.5), High Potential (3.8-4.49), Core (3.0-3.79), Development Zone (<3.0)';
COMMENT ON COLUMN performance_evaluations.role_effectiveness_score IS 'Average of 2 criteria in Role Effectiveness category (20% weight)';
COMMENT ON COLUMN performance_evaluations.values_score IS 'Average of 5 criteria in Core Values & Work Ethic category (35% weight)';
COMMENT ON COLUMN performance_evaluations.dna_score IS 'Average of 5 criteria in SquareShift DNA category (30% weight)';
COMMENT ON COLUMN performance_evaluations.leadership_score IS 'Average of 5 criteria in Growth & Leadership category (15% weight)';
COMMENT ON COLUMN evaluation_criteria.score IS 'Rating score: 5=Exceptional, 4=Exceeds, 3=Meets, 2=Development, 1=Critical, NULL=Not Rated';

