# AI Running Coach — Product Requirements Document (PRD)

_Last updated: 2025-10-29_

## 1) Product Overview
**Vision:** A mobile app where runners get a personalized, adaptive training plan from an AI coach, displayed in a clean calendar/timeline, with seamless sync to GPS watches (Garmin, COROS, Apple Watch) and ongoing adjustments based on completed workouts, fatigue, and goal changes.

**Primary Outcome:** Help runners hit their race goals safely and efficiently by delivering a dynamic, highly usable plan and daily guidance.

**Platforms (v1 scope):** iOS (iPhone + Apple Watch companion); Android (phone; Wear OS later). Web read-only calendar in v1.1.

**Target Users:** Recreational to advanced runners training for 5K–Marathon who use GPS wearables.

## 2) Goals & Non-Goals
**Goals**
1. Generate a complete, editable training plan aligned to a user’s goal (race type/date, target mileage, experience, constraints).
2. Provide a friendly, intuitive calendar that surfaces the day’s workout and context (purpose, pace/HR zones, duration/distance).
3. Sync workouts and completed activities bi-directionally with Garmin, COROS, and Apple Health/Workout; auto-adapt plan.
4. Offer daily check-ins (RPE, sleep, soreness) to inform adjustments.
5. Keep users safe (injury-risk checks, progressive overload caps).

**Non-Goals (v1)**
- Nutrition macros planning; strength video library (add in v1.2+).
- Social feed/leaderboards (explore in v1.3).
- Coach marketplaces.

## 3) Personas
1. **Mia (New Marathoner):** Busy professional, wants a clear, forgiving plan with reminders and guardrails.
2. **Dan (Advanced Competitor):** Runs 60–80 mpw, wants precision, structured workouts to his watch, and plan adaptivity.
3. **Riley (Returning From Injury):** Needs conservative ramp, pain check-ins, safety prompts.

## 4) Key Use Cases & User Stories
- **Create Plan:** “As a runner, I want a 12-week marathon plan with ~60 mpw and 2 workouts/week so I can PR.”
- **Understand Today:** “As a runner, I want to open the app and instantly see what to run and why.”
- **Sync to Device:** “As a runner, I want workouts auto-sent to my Garmin/ COROS/ Apple Watch for guided execution.”
- **Auto-Adaptation:** “As a runner, I want the plan to adjust when I miss, overrun, or feel fatigued.”
- **Edit Constraints:** “As a runner, I want to lock rest days, cap long-run length, or avoid track sessions.”
- **Race Week:** “As a runner, I want taper and race-day strategy packaged and sent to my watch.”

## 5) Success Metrics
- **Activation:** % users who complete onboarding and generate a plan within 24h.
- **Engagement:** Weekly active users; % of days with workout opened; device sync rate.
- **Outcome:** Goal attainment self-report; finish-time vs. target delta; injury-flag rate.
- **Retention:** D30/D60 retention; plan completion rate.
- **NPS/CSAT:** Post-race and monthly pulse.

## 6) Functional Requirements
### 6.1 Plan Creation Flow
- **Questionnaire (required):**
  - Goal race distance (5K/10K/Half/Marathon/Ultra [v1.2])
  - Goal race date
  - Target finish time or target weekly mileage
  - Current weekly mileage (avg over last 4 weeks)
  - Longest long run in last 4 weeks
  - Running experience (Beginner/Intermediate/Advanced)
  - Preferred # workouts/week (0–3) and preferred workout days
  - Days unavailable (work/family) / hard constraints
  - Injury history & current niggles (Y/N + type)
  - Preferred intensity tracking (pace, HR, RPE)
  - Terrain access (track, trails, treadmill)
  - Cross-training availability (bike, elliptical) [optional]
  - Device brand(s) (Garmin/COROS/Apple)
  - Units (mi/km) & time zone
- **AI Plan Generation:**
  - Output a week-by-week plan with daily entries: type, description, distance/time, target pace/HR, warmup/cooldown, notes.
  - Respect constraints: rest day locks, max long-run %, ramp rate caps (≤10%/week unless under low mileage), overall intensity distribution (80/20 polarised default).
  - Provide microcycles (7-day) and mesocycles (3–4 weeks + cutback) structure.

### 6.2 Calendar & Daily View
- **Calendar (month + week toggle)**
  - Colors/labels for Easy, Workout, Long Run, Rest, Cross-Train.
  - Tap day → opens detail with: purpose, targets, route suggestions [v1.1], export to watch.
  - Drag-and-drop to move a workout; AI prompts to rebalance week if a hard workout moves.
- **Daily Card**
  - Start Workout (push structured workout to paired device or start phone-based guidance v1.1)
  - Targets: warmup, reps/sets, intervals, recoveries, cool down
  - Safety banner if plan exceeds ramp/acute:chronic threshold

### 6.3 Device Integrations
- **Garmin Health & Training API**
  - OAuth linking; push structured workouts (FIT) to calendar; pull completed activities (pace/HR/cadence/GPS, laps, splits, workout name).
- **COROS Training Hub API**
  - OAuth linking; push workouts; pull completed.
- **Apple Health/Workout**
  - HealthKit permissions; read workouts; write planned workouts to Calendar/Reminders [optional]; Apple Watch app to deliver steps.
- **Strava (optional v1.1)** for additional read/write.

### 6.4 Adaptation Engine
- Inputs: Completed workout deltas vs. plan (volume, intensity), HR drift, RPE, sleep, soreness.
- Outputs: Adjust subsequent week volume (+/−5–15%), replace workout types (e.g., threshold → tempo), insert rest.
- Rules: Progressive overload; polarized intensity; taper heuristics for target race.
- User control: “Auto-adapt on/off,” “Ask me each time,” and manual edit acceptance.

### 6.5 Notifications & Coaching
- Pre-run prep, post-run reflection (RPE, soreness), weekly preview, missed-workout recovery suggestions, race-week tips.

### 6.6 Safety & Guardrails
- Volume caps from baseline (ramp ≤10%/week typical, beginner stricter).
- Hard stop prompts if pain increases across 3 consecutive sessions.
- Heat/humidity advisory (if weather data v1.1).

## 7) AI/ML Requirements
### 7.1 LLM Responsibilities
- Transform questionnaire → structured training plan JSON.
- Generate human-readable workout descriptions.
- Explain rationale succinctly.
- Propose adaptations given telemetry.

### 7.2 Deterministic Rule Layer (pre/post LLM)
- Enforce guardrails: ramp caps, cutback weeks, taper weeks, long-run % of weekly volume, min recovery after workouts.
- Validate schema; reject out-of-bounds outputs with corrective prompts.

### 7.3 Model I/O Schema
**Plan JSON (per day)**
```json
{
  "date": "2026-03-02",
  "type": "WORKOUT|EASY|LONG_RUN|REST|XT",
  "title": "Threshold Repeats",
  "description": "3 x 10 min @ T pace, 2 min jog",
  "target": {
    "metric": "pace|hr|rpe",
    "zones": [
      {"name": "T", "from": 4.05, "to": 4.20, "unit": "min/km"}
    ]
  },
  "distance_km": 16.0,
  "duration_min": 90,
  "warmup_min": 15,
  "cooldown_min": 10,
  "structured_steps": [
    {"type":"warmup","duration_min":15,"intensity":"Z1-Z2"},
    {"type":"interval","reps":3,"work_min":10,"work_intensity":"T","recover_min":2,"recover_intensity":"Z1"},
    {"type":"cooldown","duration_min":10,"intensity":"Z1"}
  ],
  "notes": "Stay relaxed; even effort.",
  "export": {
    "garmin_fit": true,
    "coros": true,
    "apple_workout": true
  }
}
```

**Adaptation Request**
```json
{
  "athlete": {"experience":"advanced","baseline_weekly_km":96},
  "week_summary": {
    "planned_km": 96,
    "completed_km": 82,
    "workout_outcomes": [
      {"day":"Tue","planned":"VO2","completed":"Tempo","rpe":8,"hr_drift":0.06}
    ],
    "checkins": {"sleep":"poor","soreness":3}
  },
  "upcoming_week": [ /* array of day objects as above */ ]
}
```

**Adaptation Response**
```json
{
  "actions": [
    {"op":"swap","date":"2026-03-10","from":"VO2","to":"Tempo"},
    {"op":"reduce_volume","percent":10},
    {"op":"insert_rest","date":"2026-03-13"}
  ],
  "rationale": "High fatigue and missed quality suggest volume reduction and lower-intensity quality."
}
```

### 7.4 Prompting & Guardrails
- **System Prompt (abbrev):** “You are an expert running coach. Output valid JSON matching the schema. Obey constraints and safety rules. Use polarized distribution unless instructed otherwise.”
- **Validators:** JSON schema validation; rule-engine checks; automatic reprompt with diff hints when invalid.

### 7.5 Personalization Signals
- Power/pace/HR zones (derived from recent races/threshold tests), surface preference (trail/road), heat acclimation proxy.

## 8) UX/UI Requirements
### 8.1 Information Architecture
- **Tabs:** Today, Plan (Calendar), Progress, Coach, Settings.
- **Today:** Big CTA to start the day’s workout; shows warmup → blocks.
- **Plan:** Month/Week; drag-and-drop; color legend; microcycle summaries.
- **Progress:** Volume charts, workout compliance, HR trends, fatigue proxy.
- **Coach:** Chat with AI; quick actions ("Adjust long run", "Shift workouts").

### 8.2 Accessibility
- Dynamic Type, VoiceOver/ TalkBack labels, high-contrast theme, haptic confirmations.

### 8.3 Copy Tone
- Supportive, concise, jargon-light with optional “learn more”.

## 9) Data Model (High-Level)
**Entities**: User, DeviceLink, Plan, Week, Day, WorkoutStep, CheckIn, ActivityImport, Adaptation, IntegrationJob.

**Sample Tables**
- `users(id, email, units, tz, created_at)`
- `device_links(id, user_id, provider, oauth_token_ref, status)`
- `plans(id, user_id, goal_distance, goal_date, target_mileage, experience, created_at, status)`
- `days(id, plan_id, date, type, json_blob)`
- `check_ins(id, user_id, date, rpe, soreness, sleep_quality)`
- `activities(id, user_id, source, started_at, duration_s, distance_m, hr_avg, laps_json)`
- `adaptations(id, plan_id, week_start, actions_json, rationale)`

## 10) APIs (App ↔ Backend)
### 10.1 REST (v1)
- `POST /plans` Create plan (body: questionnaire)
- `GET /plans/{id}` Fetch plan summary
- `GET /plans/{id}/days?from=&to=`
- `PATCH /plans/{id}/days/{dayId}` Modify a day (move, edit)
- `POST /plans/{id}/adaptations` Request adaptation
- `POST /checkins` Daily check-in
- `POST /integrations/{provider}/link` Start OAuth
- `POST /workouts/export` Push structured workout to provider
- `POST /webhooks/{provider}` Receive activity data

### 10.2 Authentication
- OAuth 2.0 (mobile PKCE). Token per provider stored server-side; minimal scopes.

## 11) 3rd-Party Integrations (Scopes/Events)
**Garmin**
- Scopes: read workouts, read health/activity, write workouts.
- Webhooks: activity uploaded, device linked, workout executed.

**COROS**
- Scopes: read/write workouts, read activities.

**Apple HealthKit**
- Permissions: HKWorkoutType read/write; HR, VO2max (read).
- Apple Watch app receives workout steps via WorkoutKit/HealthKit.

**(Optional) Strava**
- Scopes: `activity:read_all`, `activity:write` for backup sync.

## 12) Calendar Export & Structured Workouts
- **Export formats:** FIT (Garmin), COROS workout JSON, Apple WorkoutKit steps.
- **ICS (v1.1):** Optional calendar layer for external calendar.
- **Naming convention:** `GoalDist-WeekX-DayY-[Type]`.

## 13) Training Logic (Deterministic)
- **Mesocycle:** Base → Build 1 → Build 2 → Peak → Taper (2–3 weeks for Marathon).
- **Cutback:** Every 3–4 weeks drop volume 15–25%.
- **Long Run:** 25–35% of weekly volume (cap by experience).
- **Intensity Distribution:** ~80% Z1/Z2, 15–20% Z3/Z4, Z5 sparingly for 5K/10K.
- **Beginner Caps:** Max ramp 5–8%/week; fewer intense sessions.
- **Advanced Example (user asked):** 12 weeks, ~60 mpw, 2 workouts/week + long run. Include threshold/tempo, marathon-pace blocks, occasional VO2 early.

## 14) Example Generated Week (Advanced Marathon ~60 mpw)
**Week 5 (Build)**
- Mon: Rest or 30–45min XT (Z1)
- Tue: Workout — 3×10min @ T (2min jog), + warmup/cooldown (total ~10–12mi)
- Wed: Easy 8mi (Z1/Z2)
- Thu: Medium Long 12mi w/ last 4mi @ M pace
- Fri: Easy 6mi + strides
- Sat: Easy 6–8mi
- Sun: Long 16–18mi (last 20–30min @ M)  

_All steps exported with structured cues._

## 15) Error States & Edge Cases
- No device linked → allow phone-based guidance; show prompt to connect.
- Missed key workout → auto-suggest reschedule vs. drop.
- Over-target volume for ≥2 weeks → prompt cutback.
- Conflicting constraints (e.g., 3 workouts but only 2 available days) → wizard highlights conflict with solutions.
- Time zone travel → plan shifts with local time; race date is fixed by location.

## 16) Privacy & Security
- Store minimal health data; encrypt at rest; PII tokenized.
- Clear consent flows; data deletion API.
- No sharing without explicit authorization.

## 17) Monetization
- **Freemium:** Basic plan generation + calendar.
- **Pro ($7–12/mo):** Adaptation engine, device exports, advanced analytics, race plans, multi-goal.
- Annual discount; student pricing later.

## 18) Release Plan
- **Alpha (8 weeks):** iOS only, Apple Health + manual import, limited Garmin push.
- **Beta (12 weeks):** Full Garmin/COROS; adaptation v1; onboarding polish.
- **GA:** Android parity; web read-only; growth loops.

## 19) QA & Acceptance Criteria (Examples)
- Creating a 12-week marathon plan with 60 mpw and 2 workouts/week produces:
  - Valid JSON schema; week volumes within ±10% of target; mesocycle with at least one cutback; taper of 2 weeks; long-run ≤35% weekly volume.
- Moving a Tuesday workout to Wednesday rebalances the week (no >2 hard days back-to-back) and updates export payloads.
- Completed Garmin activity pulls within 5 minutes of upload and marks day complete.
- Turning “Auto-adapt” on results in a logged Adaptation with rationale and user approval UI.

## 20) Analytics & Observability
- Events: plan_created, device_linked, workout_exported, activity_imported, day_completed, adaptation_applied, plan_edited.
- Logs for integration webhooks; retries with backoff; dead-letter queue.

## 21) Open Questions
- Should users specify target pace zones by threshold test or by recent race equivalency calculator (vDOT)?
- Weather-aware adaptation priority and data vendor.
- How conservative should injury flags be for advanced users who accept risk?

## 22) Appendices
### A) Full Questionnaire (v1)
- See Section 6.1; include optional fields: weekly time budget, treadmill availability, race elevation profile.

### B) JSON Schemas (abridged)
- `PlanDay` / `AdaptationRequest` / `AdaptationResponse` as above; full schemas to be hosted in backend repo.

### C) Example Prompt (detailed, truncated)
```
SYSTEM: You are an expert running coach that outputs only valid JSON for training plans. Respect the constraints below...
USER: {questionnaire json}
ASSISTANT: {plan days json array}
```

---
**End of PRD**

