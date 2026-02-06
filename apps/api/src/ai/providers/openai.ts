import OpenAI from 'openai';
import { config } from '../../config/index.js';
import {
  PlanGenerationInput,
  PlanGenerationOutput,
  CoachChatInput,
  CoachChatResponse,
  PLAN_GENERATION_SYSTEM_PROMPT,
  ADAPTATION_SYSTEM_PROMPT,
  COACH_CHAT_SYSTEM_PROMPT,
} from '@ai-running-coach/shared-types';
import { AdaptationInput, AdaptationResponse } from '@ai-running-coach/shared-types';

export class OpenAIProvider {
  private client: OpenAI;
  private model = 'gpt-4-turbo-preview';

  constructor() {
    if (!config.ai.openaiApiKey) {
      throw new Error('OPENAI_API_KEY is required');
    }
    this.client = new OpenAI({
      apiKey: config.ai.openaiApiKey,
    });
  }

  async generatePlan(input: PlanGenerationInput): Promise<PlanGenerationOutput> {
    const userPrompt = this.buildPlanPrompt(input);

    const response = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: 8000,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: PLAN_GENERATION_SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No response from OpenAI');
    }

    try {
      return JSON.parse(content) as PlanGenerationOutput;
    } catch (err) {
      console.error('Failed to parse plan generation response:', content);
      throw new Error('Failed to parse AI response as valid plan');
    }
  }

  async generateAdaptation(input: AdaptationInput): Promise<AdaptationResponse> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: 2000,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: ADAPTATION_SYSTEM_PROMPT },
        {
          role: 'user',
          content: `Analyze this training data and recommend plan adaptations:\n\n${JSON.stringify(input, null, 2)}`,
        },
      ],
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No response from OpenAI');
    }

    try {
      return JSON.parse(content) as AdaptationResponse;
    } catch (err) {
      console.error('Failed to parse adaptation response:', content);
      throw new Error('Failed to parse AI adaptation response');
    }
  }

  async chat(input: CoachChatInput): Promise<CoachChatResponse> {
    const systemPrompt = this.buildCoachSystemPrompt(input);

    const messages: OpenAI.ChatCompletionMessageParam[] = [
      { role: 'system', content: systemPrompt },
      ...input.messages
        .filter(m => m.role !== 'system')
        .map(m => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        })),
    ];

    const response = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: 1000,
      messages,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No response from OpenAI');
    }

    // Try to parse as JSON (for suggested actions), otherwise return as plain message
    try {
      return JSON.parse(content) as CoachChatResponse;
    } catch {
      return { message: content };
    }
  }

  private buildPlanPrompt(input: PlanGenerationInput): string {
    const { questionnaire, mesocycleStructure } = input;

    return `Generate a complete training plan based on the following:

## Athlete Profile
- Goal: ${questionnaire.goalDistance} on ${questionnaire.goalDate}
- Target time: ${questionnaire.goalTimeSeconds ? this.formatTime(questionnaire.goalTimeSeconds) : 'Not specified'}
- Current weekly volume: ${questionnaire.currentWeeklyKm}km
- Longest recent run: ${questionnaire.longestLongRunKm}km
- Experience level: ${questionnaire.experienceLevel}
- Preferred intensity tracking: ${questionnaire.intensityTracking}
- Quality sessions per week: ${questionnaire.workoutsPerWeek}
- Preferred workout days: ${questionnaire.preferredWorkoutDays.map(d => this.dayName(d)).join(', ')}
- Unavailable days: ${questionnaire.unavailableDays.length > 0 ? questionnaire.unavailableDays.map(d => this.dayName(d)).join(', ') : 'None'}
- Injury history: ${questionnaire.injuryHistory.hasInjuries ? 'Yes - proceed cautiously' : 'None'}

## Mesocycle Structure (follow this exactly)
${JSON.stringify(mesocycleStructure, null, 2)}

## Requirements
Generate a JSON object with:
1. "days" array with one entry per day from plan start to race day
2. Each day: date, type (easy/workout/long_run/rest/cross_train), title, description, purpose, target_distance_km, structured_steps (for workouts)
3. Respect weekly volume targets in mesocycle structure
4. Place quality sessions on preferred workout days when possible
5. Never schedule runs on unavailable days
6. Include warmup (10-15min) and cooldown (10min) for quality sessions
7. Long run typically on Sunday or Saturday
8. "summary" field with brief plan overview

Output valid JSON only.`;
  }

  private buildCoachSystemPrompt(input: CoachChatInput): string {
    const { userContext } = input;
    let context = COACH_CHAT_SYSTEM_PROMPT + '\n\n## Current Context\n';

    if (userContext.currentPlan) {
      context += `- Training for: ${userContext.currentPlan.goalDistance}\n`;
      context += `- Race date: ${userContext.currentPlan.goalDate}\n`;
      context += `- Current week: ${userContext.currentPlan.currentWeek}\n`;
      context += `- Current phase: ${userContext.currentPlan.phase}\n`;
    }

    if (userContext.todaysWorkout) {
      context += `- Today's workout: ${userContext.todaysWorkout.title}\n`;
    }

    context += `- Fatigue score: ${userContext.fatigueScore}/100\n`;

    return context;
  }

  private formatTime(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) {
      return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  private dayName(day: number): string {
    return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][day];
  }
}
