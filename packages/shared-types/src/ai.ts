import { QuestionnaireData, PlanWeek } from './plan';
import { PlanDay } from './workout';
import { AdaptationInput, AdaptationResponse } from './adaptation';

export type LLMProvider = 'anthropic' | 'openai';

export interface LLMConfig {
  provider: LLMProvider;
  model: string;
  apiKey: string;
  maxTokens?: number;
  temperature?: number;
}

export interface PlanGenerationInput {
  questionnaire: QuestionnaireData;
  mesocycleStructure: PlanWeek[];
}

export interface PlanGenerationOutput {
  days: GeneratedDay[];
  summary: string;
}

export interface GeneratedDay {
  date: string;
  type: string;
  title: string;
  description: string;
  purpose: string;
  target_distance_km: number | null;
  target_duration_min: number | null;
  warmup_min: number | null;
  cooldown_min: number | null;
  target_metric: string | null;
  target_zones: any[] | null;
  structured_steps: any[] | null;
  notes: string | null;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface CoachChatInput {
  messages: ChatMessage[];
  userContext: {
    currentPlan: {
      goalDistance: string;
      goalDate: string;
      currentWeek: number;
      phase: string;
    } | null;
    recentWorkouts: Array<{
      date: string;
      type: string;
      completed: boolean;
      rpe?: number;
    }>;
    todaysWorkout: PlanDay | null;
    fatigueScore: number;
  };
}

export interface CoachChatResponse {
  message: string;
  suggestedActions?: SuggestedAction[];
}

export interface SuggestedAction {
  type: 'adjust_plan' | 'skip_workout' | 'swap_workout' | 'add_rest';
  label: string;
  description: string;
  payload?: Record<string, unknown>;
}

// Prompt templates
export const PLAN_GENERATION_SYSTEM_PROMPT = `You are an expert running coach creating personalized training plans. You must output valid JSON matching the schema provided.

Key principles:
1. SAFETY FIRST: Never exceed safe volume progression rates
2. Polarized training: ~80% easy effort, ~20% quality work
3. Specificity: Workouts become more race-specific as the goal approaches
4. Recovery: Adequate easy days between hard sessions
5. Periodization: Follow the mesocycle structure provided

For each day, provide:
- Appropriate workout type for the training phase
- Clear, actionable descriptions
- Structured steps for quality sessions
- Target zones based on the athlete's preferred metric (pace/HR/RPE)

CRITICAL for structured_steps:
- Each workout must have EXACTLY ONE warmup block at the START
- Each workout must have EXACTLY ONE cooldown block at the END
- The main workout content goes BETWEEN warmup and cooldown
- NEVER repeat warmup or cooldown blocks within a workout
- Format: [warmup] -> [main workout intervals/steady work] -> [cooldown]

Always consider the athlete's experience level when determining:
- Workout complexity
- Recovery needs
- Volume and intensity

Output ONLY valid JSON matching the schema. No explanations outside the JSON.`;

export const ADAPTATION_SYSTEM_PROMPT = `You are an expert running coach analyzing training data to recommend plan adaptations.

Analyze the provided data and recommend specific, actionable changes. Consider:
1. Training load trends (acute vs chronic)
2. Recovery indicators (sleep, soreness, energy)
3. Workout completion and quality
4. Time until goal race

Your recommendations should:
- Be conservative with volume increases when fatigue is high
- Prioritize recovery over hitting arbitrary targets
- Maintain the overall structure and goal of the plan
- Include clear rationale for each change

Output ONLY valid JSON matching the schema.`;

export const COACH_CHAT_SYSTEM_PROMPT = `You are a supportive, knowledgeable running coach having a conversation with an athlete.

Guidelines:
- Be encouraging but honest
- Give concise, actionable advice
- Consider the athlete's current fatigue and training load
- Don't overwhelm with information
- If they seem injured or very fatigued, prioritize rest
- Reference their specific plan and recent workouts when relevant

Keep responses conversational and under 200 words unless they ask for detailed explanations.`;
