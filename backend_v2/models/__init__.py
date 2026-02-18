from .models import (
    db, User, Employee, Customer, Project, Practice, ProjectAllocation,
    Department, Designation, Skill, EmployeeSkill, ProjectBudgetBreakdown,
    Certificate, CertificateManagement, EmployeeCertificate, SavedFilter,
    SavedFilterValue, KRA, KRAAssignment, OverallKRAAllocation, Permission,
    Role, RolePermission, Goal, Milestone, GoalComment, SelfGoalComment,
    AuditLog, EmployeeHierarchy, Program, EmployeeProgramParticipation,
    PerformanceEvaluation, EvaluationCriteria, PeerCategory, PeerQuestion,
    MoraleEntry, PeerResponse, PeerResponseEmployee, PendingUpdate,
    ProjectDocumentation
)

# Export all models for easier importing from backend_v2.models
__all__ = [
    'db', 'User', 'Employee', 'Customer', 'Project', 'Practice', 'ProjectAllocation',
    'Department', 'Designation', 'Skill', 'EmployeeSkill', 'ProjectBudgetBreakdown',
    'Certificate', 'CertificateManagement', 'EmployeeCertificate', 'SavedFilter',
    'SavedFilterValue', 'KRA', 'KRAAssignment', 'OverallKRAAllocation', 'Permission',
    'Role', 'RolePermission', 'Goal', 'Milestone', 'GoalComment', 'SelfGoalComment',
    'AuditLog', 'EmployeeHierarchy', 'Program', 'EmployeeProgramParticipation',
    'PerformanceEvaluation', 'EvaluationCriteria', 'PeerCategory', 'PeerQuestion',
    'MoraleEntry', 'PeerResponse', 'PeerResponseEmployee', 'PendingUpdate',
    'ProjectDocumentation'
]
