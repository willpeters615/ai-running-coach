# AI Running Coach - Comprehensive Improvement Plan

**Generated:** January 16, 2026
**Based on:** PRD review + testing with 5 runner personas

---

## Executive Summary

Tested the app with 5 different runner personas across different skill levels and goals. Found several critical bugs, identified feature gaps vs the PRD, and documented UX improvements needed.

### Test Personas Used

| Persona | Profile | Goal | Result |
|---------|---------|------|--------|
| Mia | Beginner, 20km/wk | Marathon 16wk | Plan created, **race day bug** |
| Dan | Advanced, 80km/wk | Half 10wk | Plan created, **race day correct** |
| Riley | Injury return, 15km/wk | 10K 12wk | Plan created, **race day bug** |
| Sarah | Intermediate, 40km/wk | 5K 8wk | Plan created, race day correct |
| Mike | Casual, 25km/wk | 10K 10wk | Plan created, **race day bug** |

---

## Critical Bugs (P0 - Fix Immediately)

### 1. Race Day Distance Incorrectly Capped
**Severity:** CRITICAL
**Impact:** 3 of 5 test plans affected
**Location:** `apps/api/src/services/planGenerator.ts` - safety validation rules

**Problem:** The safety rule that checks for "excessive_distance" incorrectly caps race day distance based on the athlete's longest training run. For example:
- Mia's marathon race day: 11km instead of 42.195km
- Riley's 10K race day: 5.5km instead of 10km
- Mike's 10K race day: 8.8km instead of 10km

**Fix Required:**
```typescript
// In safety validation, exclude race day from distance progression checks
// Race day should ALWAYS be the full race distance
if (day.title?.includes('RACE') || day.date === goalDate) {
  // Skip distance cap for race day
  return;
}
```

### 2. GET /plans/:id Doesn't Return Days
**Severity:** HIGH
**Impact:** Frontend can't display plan details from single endpoint
**Location:** `apps/api/src/routes/plans.ts:119-143`

**Problem:** The `transformPlan()` function doesn't include the joined `plan_days` data even though it's fetched.

**Fix Required:**
```typescript
function transformPlan(dbPlan: any) {
  return {
    ...existingFields,
    days: (dbPlan.plan_days || []).map(transformPlanDay),
    weeks: (dbPlan.plan_weeks || []).map(transformPlanWeek),
  };
}
```

### 3. Settings Unit Change Not Persisting (Frontend)
**Severity:** HIGH
**Impact:** Users can't change units from settings
**Status:** Was debugging this earlier - needs verification after recent changes

---

## Feature Gaps vs PRD (P1 - High Priority)

### Missing Core Features

| PRD Feature | Status | Priority |
|-------------|--------|----------|
| **Device Integrations (Garmin/COROS/Apple)** | Not implemented | P1 |
| **Workout Export to Watch** | Not implemented | P1 |
| **Daily Check-ins (RPE, sleep, soreness)** | Not implemented | P1 |
| **Adaptation Engine** | Partially implemented (API exists, not wired) | P1 |
| **Coach Chat** | Basic UI exists, limited functionality | P2 |
| **Progress Tab (charts, compliance)** | Not implemented | P2 |
| **Drag-and-drop calendar** | Not implemented | P2 |
| **Push Notifications** | Not implemented | P2 |

### Partially Implemented

| Feature | Current State | Gap |
|---------|---------------|-----|
| Plan Creation | Works | Missing: terrain access, cross-training options |
| Calendar View | Basic display | Missing: week/month toggle, color coding, drag-drop |
| Today View | Shows workout | Missing: Start Workout CTA, safety banners |
| Settings | Basic settings | Missing: device linking, week start day |

---

## UX Improvements (P2)

### Plan Creation Flow
1. **Add progress indicator** - Show which step user is on
2. **Add plan preview** - Show week-by-week summary before confirming
3. **Add training goals text field** - Let users describe goals in their words (exists in questionnaire but not prominently displayed)
4. **Improve unit selection UX** - Confirmation modal added, verify it works

### Calendar/Plan View
1. **Add color legend** - Easy (green), Workout (orange), Long Run (blue), Rest (gray)
2. **Add week summary cards** - Total km, workouts planned
3. **Add workout details modal** - Tap day to see full workout
4. **Add "Today" indicator** - Highlight current day

### Today View
1. **Add "Start Workout" button** - Primary CTA
2. **Add workout breakdown** - Warmup, main set, cooldown visualization
3. **Add pace/HR zone targets** - Based on user's tracking preference
4. **Add safety warnings** - If plan exceeds safe progression

### Settings
1. **Add device connection section** - Garmin, COROS, Apple Health
2. **Add data export option** - Export plan as PDF/calendar
3. **Add plan history** - View archived plans

---

## Technical Debt (P3)

### Code Quality
1. **TypeScript error in PlanCreatingScreen.tsx** - `transition` property not valid in StyleSheet
2. **Inconsistent auth architecture** - Google OAuth uses Supabase directly, email uses custom API
3. **Missing error boundaries** - App can crash on unhandled errors
4. **No loading skeletons** - Jarring loading states

### Testing
1. **No unit tests** - Critical paths untested
2. **No E2E tests** - User flows untested
3. **No API integration tests** - Endpoints untested

### Performance
1. **Large plan data fetches** - 115 days fetched at once for marathon plans
2. **No pagination** - For long plans or history
3. **No caching** - Same data refetched repeatedly

---

## Recommended Roadmap

### Phase 1: Critical Bug Fixes (1 week)
- [ ] Fix race day distance capping bug
- [ ] Fix GET /plans/:id to include days
- [ ] Verify settings unit change works
- [ ] Fix TypeScript error in PlanCreatingScreen

### Phase 2: Core Feature Completion (2-3 weeks)
- [ ] Implement daily check-ins
- [ ] Wire up adaptation engine
- [ ] Add workout export (at least manual for now)
- [ ] Improve calendar view with color coding
- [ ] Add "Start Workout" flow

### Phase 3: Device Integrations (3-4 weeks)
- [ ] Apple Health integration (read workouts)
- [ ] Garmin Connect integration (read/write)
- [ ] COROS integration (read/write)
- [ ] Activity auto-import

### Phase 4: Polish & Analytics (2 weeks)
- [ ] Progress tab with charts
- [ ] Push notifications
- [ ] Coach chat improvements
- [ ] Onboarding improvements

### Phase 5: Advanced Features (Ongoing)
- [ ] Drag-and-drop calendar
- [ ] Plan sharing
- [ ] Multiple goals
- [ ] Weather-aware adaptations

---

## Quick Wins (Can Do Now)

1. **Fix race day bug** - 30 min fix, high impact
2. **Fix plan days response** - 15 min fix
3. **Add color coding to calendar** - 1-2 hours
4. **Add loading skeletons** - 2-3 hours
5. **Add workout detail modal** - 2-3 hours

---

## Metrics to Track

### Activation
- % users completing plan creation
- Time to first plan creation
- Drop-off points in questionnaire

### Engagement
- Daily active users
- Workout completion rate
- Check-in submission rate

### Quality
- Plan completion rate
- Injury reports
- NPS score

---

## Notes from Testing

### What Works Well
- Plan generation produces reasonable training plans
- Safety rules catch dangerous progressions (though overcorrect for race day)
- Mesocycle structure is appropriate
- Workout variety is good (tempo, fartlek, threshold, long runs)
- Volume progression is sensible

### What Needs Work
- Race day handling is broken
- No way to see plan before committing
- Limited customization after plan creation
- No device integrations (major gap)
- Missing daily interaction features (check-ins, adaptations)

---

**End of Improvement Plan**
