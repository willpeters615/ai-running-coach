import { config } from '../config/index.js';
import { AnthropicProvider } from './providers/anthropic.js';
import { OpenAIProvider } from './providers/openai.js';
import {
  PlanGenerationInput,
  PlanGenerationOutput,
  CoachChatInput,
  CoachChatResponse,
  LLMProvider,
} from '@ai-running-coach/shared-types';
import { AdaptationInput, AdaptationResponse } from '@ai-running-coach/shared-types';

interface AIProvider {
  generatePlan(input: PlanGenerationInput): Promise<PlanGenerationOutput>;
  generateAdaptation(input: AdaptationInput): Promise<AdaptationResponse>;
  chat(input: CoachChatInput): Promise<CoachChatResponse>;
}

class AIService {
  private anthropic: AnthropicProvider | null = null;
  private openai: OpenAIProvider | null = null;

  private getProvider(provider?: LLMProvider): AIProvider {
    const selectedProvider = provider || config.ai.defaultProvider;

    if (selectedProvider === 'anthropic') {
      if (!this.anthropic) {
        this.anthropic = new AnthropicProvider();
      }
      return this.anthropic;
    }

    if (!this.openai) {
      this.openai = new OpenAIProvider();
    }
    return this.openai;
  }

  async generatePlan(
    input: PlanGenerationInput,
    provider?: LLMProvider
  ): Promise<PlanGenerationOutput> {
    return this.getProvider(provider).generatePlan(input);
  }

  async generateAdaptation(
    input: AdaptationInput,
    provider?: LLMProvider
  ): Promise<AdaptationResponse> {
    return this.getProvider(provider).generateAdaptation(input);
  }

  async chat(
    input: CoachChatInput,
    provider?: LLMProvider
  ): Promise<CoachChatResponse> {
    return this.getProvider(provider).chat(input);
  }
}

export const aiService = new AIService();
