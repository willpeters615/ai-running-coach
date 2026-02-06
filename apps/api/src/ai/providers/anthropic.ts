import Anthropic from '@anthropic-ai/sdk';
import { config } from '../../config/index.js';
import {
  PlanGenerationInput,
  PlanGenerationOutput,
  ChatMessage,
  CoachChatInput,
  CoachChatResponse,
  PLAN_GENERATION_SYSTEM_PROMPT,
  ADAPTATION_SYSTEM_PROMPT,
  COACH_CHAT_SYSTEM_PROMPT,
} from '@ai-running-coach/shared-types';
import { AdaptationInput, AdaptationResponse } from '@ai-running-coach/shared-types';
import { loggers } from '../../utils/logger.js';

const log = loggers.ai;

export class AnthropicProvider {
  private client: Anthropic;
  private model = 'claude-sonnet-4-20250514';

  constructor() {
    if (!config.ai.anthropicApiKey) {
      throw new Error('ANTHROPIC_API_KEY is required');
    }
    this.client = new Anthropic({
      apiKey: config.ai.anthropicApiKey,
    });
  }

  async generatePlan(input: PlanGenerationInput): Promise<PlanGenerationOutput> {
    const userPrompt = this.buildPlanPrompt(input);

    // Build the complete request object for logging
    const requestPayload = {
      model: this.model,
      max_tokens: 32000,
      messages: [
        {
          role: 'user' as const,
          content: userPrompt,
        },
      ],
      system: PLAN_GENERATION_SYSTEM_PROMPT,
    };

    // Avoid logging full prompts (may contain PII / sensitive training data).
    log.info('Anthropic request (generatePlan)', {
      model: requestPayload.model,
      max_tokens: requestPayload.max_tokens,
      system_prompt_length: requestPayload.system.length,
      user_prompt_length: userPrompt.length,
    });

    log.aiRequest('generatePlan', {
      model: this.model,
      maxTokens: 32000,
      promptLength: userPrompt.length,
      goalDistance: input.questionnaire.goalDistance,
      weeksCount: input.mesocycleStructure?.length,
    });

    const response = await this.client.messages.create(requestPayload);

    const content = response.content[0];
    if (content.type !== 'text') {
      log.error('Unexpected response type', null, { contentType: content.type });
      throw new Error('Unexpected response type from Anthropic');
    }

    log.aiResponse('generatePlan', {
      stopReason: response.stop_reason,
      responseLength: content.text.length,
      inputTokens: response.usage?.input_tokens,
      outputTokens: response.usage?.output_tokens,
    });

    // Check if response was truncated
    if (response.stop_reason === 'max_tokens') {
      log.error('AI response truncated', null, {
        responseLength: content.text.length,
        outputTokens: response.usage?.output_tokens,
      });
      throw new Error('Training plan too large - response was truncated');
    }

    try {
      // Extract JSON from response (handle potential markdown code blocks)
      const jsonStr = this.extractJSON(content.text);
      const parsed = JSON.parse(jsonStr);

      log.info('Plan parsed successfully', {
        daysCount: parsed.days?.length,
        hasSummary: !!parsed.summary,
      });

      return parsed as PlanGenerationOutput;
    } catch (err) {
      log.error('Failed to parse AI response', err, {
        responsePreview: content.text.substring(0, 500),
        responseEnd: content.text.substring(content.text.length - 200),
        stopReason: response.stop_reason,
        responseLength: content.text.length,
      });
      throw new Error('Failed to parse AI response as valid plan');
    }
  }

  async generateAdaptation(input: AdaptationInput): Promise<AdaptationResponse> {
    const userPrompt = JSON.stringify(input, null, 2);

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 2000,
      messages: [
        {
          role: 'user',
          content: `Analyze this training data and recommend plan adaptations:\n\n${userPrompt}`,
        },
      ],
      system: ADAPTATION_SYSTEM_PROMPT,
    });

    const content = response.content[0];
    if (content.type !== 'text') {
      throw new Error('Unexpected response type');
    }

    try {
      const jsonStr = this.extractJSON(content.text);
      return JSON.parse(jsonStr) as AdaptationResponse;
    } catch (err) {
      console.error('Failed to parse adaptation response:', content.text);
      throw new Error('Failed to parse AI adaptation response');
    }
  }

  async chat(input: CoachChatInput): Promise<CoachChatResponse> {
    const systemPrompt = this.buildCoachSystemPrompt(input);

    const messages: Anthropic.MessageParam[] = input.messages
      .filter(m => m.role !== 'system')
      .map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 1000,
      messages,
      system: systemPrompt,
    });

    const content = response.content[0];
    if (content.type !== 'text') {
      throw new Error('Unexpected response type');
    }

    // Try to parse as JSON (for suggested actions), otherwise return as plain message
    try {
      const parsed = JSON.parse(this.extractJSON(content.text));
      return parsed as CoachChatResponse;
    } catch {
      return { message: content.text };
    }
  }

  private buildPlanPrompt(input: PlanGenerationInput): string {
    const { questionnaire, mesocycleStructure } = input;

    // Get workouts per week range if available
    const workoutsRange = (questionnaire as any).workoutsPerWeekRange;
    const workoutsPerWeekDisplay = workoutsRange
      ? `${workoutsRange.min}-${workoutsRange.max} (flexible range)`
      : `${questionnaire.workoutsPerWeek}`;

    // Calculate goal pace if target time is specified
    let goalPaceInfo = '';
    if (questionnaire.goalTimeSeconds) {
      const distanceKm: Record<string, number> = {
        '5k': 5,
        '10k': 10,
        'half': 21.0975,
        'marathon': 42.195,
        'ultra': 50,
      };
      const km = distanceKm[questionnaire.goalDistance] || 10;
      const paceSecondsPerKm = questionnaire.goalTimeSeconds / km;
      const paceMin = Math.floor(paceSecondsPerKm / 60);
      const paceSec = Math.round(paceSecondsPerKm % 60);
      goalPaceInfo = `\n- Goal race pace: ${paceMin}:${paceSec.toString().padStart(2, '0')} per km (IMPORTANT: use this to set appropriate workout paces)`;
    }

    return `Generate a complete training plan based on the following:

## Athlete Profile
- Goal race: ${questionnaire.goalDistance.toUpperCase()} on ${questionnaire.goalDate}
- Target finish time: ${questionnaire.goalTimeSeconds ? this.formatTime(questionnaire.goalTimeSeconds) : 'Not specified (create plan based on current fitness)'}${goalPaceInfo}
- Current weekly volume: ${questionnaire.currentWeeklyKm}km
- Longest recent run: ${questionnaire.longestLongRunKm}km
- Experience level: ${questionnaire.experienceLevel}
- Preferred intensity tracking: ${questionnaire.intensityTracking}
- Running days per week: ${workoutsPerWeekDisplay}
- Preferred workout days: ${questionnaire.preferredWorkoutDays.map(d => this.dayName(d)).join(', ')}
- Unavailable days: ${questionnaire.unavailableDays.length > 0 ? questionnaire.unavailableDays.map(d => this.dayName(d)).join(', ') : 'None'}
- Injury history: ${questionnaire.injuryHistory?.hasInjuries ? 'Yes - proceed cautiously' : 'None'}
- Current niggles: ${questionnaire.injuryHistory?.currentNiggles ? 'Yes - be conservative' : 'None'}
${(questionnaire as any).trainingGoals ? `\n## Athlete's Training Goals (IMPORTANT - incorporate these into the plan)\n${(questionnaire as any).trainingGoals}` : ''}

## Mesocycle Structure (follow this exactly)
${JSON.stringify(mesocycleStructure, null, 2)}

## Requirements
1. Generate a "days" array with one entry per day from plan start to race day
2. Each day must include: date, type, title, description, purpose, target_distance_km, structured_steps (for workouts)
3. Respect the weekly volume targets in the mesocycle structure
4. Place quality sessions on preferred workout days when possible
5. Never schedule runs on unavailable days
6. IMPORTANT: For quality sessions with structured_steps, include EXACTLY ONE warmup at the start and EXACTLY ONE cooldown at the end - never repeat these blocks
7. Long run should typically be on Sunday or Saturday
8. Include strides (4-6x100m) on some easy days in build phases

## Output Format
{
  "days": [
    {
      "date": "2026-01-06",
      "type": "easy|workout|long_run|rest|cross_train",
      "title": "Easy Run",
      "description": "Easy aerobic running at conversational pace",
      "purpose": "Build aerobic base and promote recovery",
      "target_distance_km": 8,
      "target_duration_min": 50,
      "warmup_min": null,
      "cooldown_min": null,
      "target_metric": "pace|hr|rpe",
      "target_zones": [{"name": "Easy", "from": 5.5, "to": 6.0, "unit": "min/km"}],
      "structured_steps": null,
      "notes": "Keep effort very easy"
    }
  ],
  "summary": "Brief summary of the training plan approach"
}

For workout days, include structured_steps like:
"structured_steps": [
  {"type": "warmup", "duration_min": 15, "intensity": "Z1-Z2"},
  {"type": "interval", "reps": 6, "work_min": 3, "work_intensity": "Threshold", "recover_min": 2, "recover_intensity": "Z1"},
  {"type": "cooldown", "duration_min": 10, "intensity": "Z1"}
]

Output ONLY valid JSON, no explanations.`;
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
      context += `- Today's workout: ${userContext.todaysWorkout.title} (${userContext.todaysWorkout.targetDistanceKm}km)\n`;
    }

    context += `- Current fatigue score: ${userContext.fatigueScore}/100\n`;

    if (userContext.recentWorkouts.length > 0) {
      context += '\n## Recent Activity\n';
      userContext.recentWorkouts.slice(0, 5).forEach(w => {
        context += `- ${w.date}: ${w.type} ${w.completed ? '✓' : '✗'}${w.rpe ? ` (RPE: ${w.rpe})` : ''}\n`;
      });
    }

    return context;
  }

  private extractJSON(text: string): string {
    // Remove markdown code blocks if present
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      return jsonMatch[1].trim();
    }
    // Try to find JSON object directly
    const objectMatch = text.match(/\{[\s\S]*\}/);
    if (objectMatch) {
      return objectMatch[0];
    }
    return text;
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
