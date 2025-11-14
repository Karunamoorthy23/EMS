# AI Plan Control Logic Implementation

## Backend Changes
- [ ] Modify ai-generate endpoint to update ai_plan_status = "in_progress" after successful generation
- [ ] Verify ai_plan_status is included in project fetch (should already be there)

## Frontend Changes
- [ ] Add ai_plan_status state to ProjectGantt.jsx
- [ ] Fetch ai_plan_status on component mount from project data
- [ ] Update button rendering logic to use ai_plan_status instead of buttonMode
- [ ] Ensure generate API call updates status to "in_progress"
- [ ] Ensure save API call updates status to "completed"
- [ ] Handle reload/navigation behavior correctly (status persists)

## Testing
- [ ] Test button visibility: "not_started" → AI Generate only
- [ ] Test button visibility: "in_progress" → Regenerate + Save
- [ ] Test button visibility: "completed" → hide AI buttons, show Edit
- [ ] Test generate → regenerate/save flow
- [ ] Test save → locked/edit mode
- [ ] Test reload behavior maintains correct button state
