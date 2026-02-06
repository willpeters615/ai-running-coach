import { create } from 'zustand';
import { api } from '../lib/api';
import { usePlanStore } from './planStore';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  actions?: CoachAction[];
}

interface CoachAction {
  type: 'swap' | 'reduce_volume' | 'insert_rest' | 'adjust_pace' | 'apply_adaptation';
  label: string;
  description: string;
  data: any;
  adaptationId?: string;
}

interface CoachState {
  messages: Message[];
  isLoading: boolean;
  error: string | null;

  // Actions
  sendMessage: (content: string) => Promise<void>;
  applyAction: (action: CoachAction) => Promise<void>;
  clearMessages: () => void;
  clearError: () => void;
}

export const useCoachStore = create<CoachState>((set, get) => ({
  messages: [
    {
      id: '1',
      role: 'assistant',
      content: "Hi! I'm your AI running coach. I can help you with questions about your training, adjust your plan, or provide guidance on pacing and recovery. What would you like to know?",
      timestamp: new Date(),
    },
  ],
  isLoading: false,
  error: null,

  sendMessage: async (content: string) => {
    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content,
      timestamp: new Date(),
    };

    const history = get().messages.map(m => ({
      role: m.role,
      content: m.content,
    }));

    set(state => ({
      messages: [...state.messages, userMessage],
      isLoading: true,
      error: null,
    }));

    try {
      const response = await api.sendCoachMessage(content, history);
      const assistantContent =
        response.data?.message ||
        response.data?.response ||
        "I'm sorry, I couldn't process that request.";

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: assistantContent,
        timestamp: new Date(),
        actions: response.data?.actions || response.data?.suggestedActions,
      };

      set(state => ({
        messages: [...state.messages, assistantMessage],
        isLoading: false,
      }));
    } catch (error) {
      set({
        error: (error as Error).message,
        isLoading: false,
      });

      // Add error message
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: "I'm having trouble connecting right now. Please try again in a moment.",
        timestamp: new Date(),
      };

      set(state => ({
        messages: [...state.messages, errorMessage],
      }));
    }
  },

  applyAction: async (action: CoachAction) => {
    set({ isLoading: true });

    try {
      if (action.type === 'apply_adaptation' && action.adaptationId) {
        // Apply the adaptation via API
        await api.applyAdaptation(action.adaptationId);

        // Refresh plan data to reflect changes
        await Promise.all([
          usePlanStore.getState().fetchTodayWorkout(),
          usePlanStore.getState().fetchWeekDays(),
        ]);

        // Add success message
        const successMessage: Message = {
          id: Date.now().toString(),
          role: 'assistant',
          content: `✅ I've applied the adaptation to your plan. Your training has been adjusted based on your recent feedback.`,
          timestamp: new Date(),
        };

        set(state => ({
          messages: [...state.messages, successMessage],
          isLoading: false,
        }));
      } else {
        // Handle other action types if needed
        const message: Message = {
          id: Date.now().toString(),
          role: 'assistant',
          content: `Action "${action.label}" is being processed...`,
          timestamp: new Date(),
        };

        set(state => ({
          messages: [...state.messages, message],
          isLoading: false,
        }));
      }
    } catch (error) {
      set({ isLoading: false });

      const errorMessage: Message = {
        id: Date.now().toString(),
        role: 'assistant',
        content: `Sorry, I couldn't apply that change. ${(error as Error).message}`,
        timestamp: new Date(),
      };

      set(state => ({
        messages: [...state.messages, errorMessage],
      }));
    }
  },

  clearMessages: () => {
    set({
      messages: [
        {
          id: '1',
          role: 'assistant',
          content: "Hi! I'm your AI running coach. I can help you with questions about your training, adjust your plan, or provide guidance on pacing and recovery. What would you like to know?",
          timestamp: new Date(),
        },
      ],
    });
  },

  clearError: () => set({ error: null }),
}));
