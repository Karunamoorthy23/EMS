-- SQL Query for creating project_documentation table
-- This table stores project documentation details with JSON columns for flexible data storage

CREATE TABLE IF NOT EXISTS project_documentation (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL UNIQUE,
    
    -- Owners - JSON format: {"project_owner_id": 1, "product_owner_id": 2, "technical_owner_id": 3}
    owners JSONB,
    
    -- Document sections - each stored as JSON with sub-values
    -- Each section contains sub-fields with values that can be date, "N/A", or link (URL)
    ideation_and_discovery JSONB,  -- Vision/BRD, Market Research, GTM Strategy
    planning JSONB,  -- Product Roadmap, Project Planner, Scope Changes, RTM, Risk Assessment
    design_architecture JSONB,  -- Architecture Document, Architecture Review, HLD/LLD, UI/UX, Cloud Cost
    data_foundation_setup JSONB,  -- Golden Dataset, Edge Case Data, Data Reset
    mvp_build_phase JSONB,  -- MVP/Prototype, Feature Development, API Documentation
    engineering_quality_process JSONB,  -- Sprint Artifacts, Code Review, CI/CD, Environment Setup
    testing_validation JSONB,  -- Test Cases, Unit/Integration Testing, QA Validation, QA Failure, UAT
    release_closure JSONB,  -- Sprint Review, Release Notes
    launch_enablement JSONB,  -- Feature Deck, Product Documentation, Marketing Material
    
    -- System fields
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key constraint
    CONSTRAINT fk_project_documentation_project 
        FOREIGN KEY (project_id) 
        REFERENCES projects(id) 
        ON DELETE CASCADE
);

-- Create index on project_id for faster lookups
CREATE INDEX IF NOT EXISTS idx_project_documentation_project_id ON project_documentation(project_id);

-- Add comment to table
COMMENT ON TABLE project_documentation IS 'Stores project documentation details with JSON columns for flexible data storage';

-- Add comments to columns
COMMENT ON COLUMN project_documentation.owners IS 'JSON format: {"project_owner_id": 1, "product_owner_id": 2, "technical_owner_id": 3} - references employees.id';
COMMENT ON COLUMN project_documentation.ideation_and_discovery IS 'JSON format: {"vision_brd_problem_statement": "date/N/A/link", "market_user_research": "date/N/A/link", "gtm_strategy": "date/N/A/link"}';
COMMENT ON COLUMN project_documentation.planning IS 'JSON format: {"product_roadmap": "date/N/A/link", "project_planner_release_roadmap": "date/N/A/link", "scope_changes": "date/N/A/link", "rtm": "date/N/A/link", "technical_pm_risk_assessment": "date/N/A/link"}';
COMMENT ON COLUMN project_documentation.design_architecture IS 'JSON format: {"architecture_document": "date/N/A/link", "architecture_review": "date/N/A/link", "hld_lld_document": "date/N/A/link", "ui_ux_wireframes": "date/N/A/link", "cloud_cost_estimate": "date/N/A/link"}';
COMMENT ON COLUMN project_documentation.data_foundation_setup IS 'JSON format: {"golden_dataset_creation": "date/N/A/link", "edge_case_data_coverage": "date/N/A/link", "data_reset_mechanism": "date/N/A/link"}';
COMMENT ON COLUMN project_documentation.mvp_build_phase IS 'JSON format: {"mvp_prototype": "date/N/A/link", "feature_development": "date/N/A/link", "api_integration_documentation": "date/N/A/link"}';
COMMENT ON COLUMN project_documentation.engineering_quality_process IS 'JSON format: {"sprint_artifacts_dod_acceptance_criteria": "date/N/A/link", "code_review": "date/N/A/link", "cicd_pipeline_setup": "date/N/A/link", "environment_setup": "date/N/A/link"}';
COMMENT ON COLUMN project_documentation.testing_validation IS 'JSON format: {"test_case_preparation": "date/N/A/link", "unit_integration_testing": "date/N/A/link", "qa_validation": "date/N/A/link", "qa_failure_handling": "date/N/A/link", "uat_testing": "date/N/A/link"}';
COMMENT ON COLUMN project_documentation.release_closure IS 'JSON format: {"sprint_review_retrospective": "date/N/A/link", "release_notes": "date/N/A/link"}';
COMMENT ON COLUMN project_documentation.launch_enablement IS 'JSON format: {"feature_deck": "date/N/A/link", "product_documentation": "date/N/A/link", "marketing_material": "date/N/A/link"}';
