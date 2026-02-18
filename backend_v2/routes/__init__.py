"""
Consolidated route exports for backend_v2.
"""
from .employee_routes import employee_bp
from .customer_routes import customer_bp
from .project_routes import project_bp
from .goal_routes import goal_bp
from .kra_assignment_routes import kra_assignment_bp
from .auth_routes import auth_bp
from .user_routes import user_bp
from .health_routes import health_bp
from .project_allocation_routes import allocation_bp
from .department_routes import department_bp
from .skill_routes import skill_bp
from .employee_skill_routes import employee_skill_bp
from .project_budget_routes import budget_bp
from .certificate_routes import certificate_bp
from .saved_filter_routes import saved_filter_bp
from .practice_routes import practice_bp
from .admin_routes import admin_bp
from .kra_routes import kra_bp
from .gantt_routes import gantt_bp
from .audit_routes import audit_bp
from .ai_routes import ai_bp
from .employee_tree_routes import employee_tree_bp
from .overall_kra_allocation_routes import overall_kra_bp
from .program_routes import program_bp
from .performance_evaluator_routes import performance_evaluator_bp
from .morale_routes import morale_bp, peer_questions_bp
from .zoho_webhook_routes import zoho_webhook_bp

__all__ = [
    'employee_bp', 'customer_bp', 'project_bp', 'goal_bp', 'kra_assignment_bp',
    'auth_bp', 'user_bp', 'health_bp', 'allocation_bp', 'department_bp', 'skill_bp',
    'employee_skill_bp', 'budget_bp', 'certificate_bp', 'saved_filter_bp',
    'practice_bp', 'admin_bp', 'kra_bp', 'gantt_bp', 'audit_bp', 'ai_bp',
    'employee_tree_bp', 'overall_kra_bp', 'program_bp', 'performance_evaluator_bp',
    'morale_bp', 'peer_questions_bp', 'zoho_webhook_bp'
]
