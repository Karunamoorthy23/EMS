# AI Plan Save Functionality Implementation

## Backend Changes
- [ ] Update Project model in models.py to include ai_plan and ai_plan_status columns
- [ ] Modify /api/gantt/ai-generate/<project_id> to accept user_feedback and save ai_plan with status 'inprogress'
- [ ] Add new endpoint /api/gantt/save-ai-plan/<project_id> to save plan with status 'completed'
- [ ] Update timeline endpoint to load saved ai_plan when status is 'completed'

## Frontend Changes
- [ ] Add button state management ('generate', 'regenerate_save', 'locked')
- [ ] Add regenerate feedback modal component
- [ ] Update handleAIGenerate to handle user feedback
- [ ] Add handleSave function
- [ ] Load saved AI plan on component mount
- [ ] Update UI to show appropriate buttons based on plan status

## Testing
- [ ] Test AI generate flow
- [ ] Test regenerate with feedback
- [ ] Test save functionality
- [ ] Test loading saved plan on reopen
