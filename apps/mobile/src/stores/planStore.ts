import { create } from 'zustand';
import { format, startOfWeek, endOfWeek, parseISO, isToday } from 'date-fns';
import { api } from '../lib/api';
import type { Plan, PlanDay } from '@ai-running-coach/shared-types';

interface PlanState {
  // State
  plans: Plan[];
  activePlan: Plan | null;
  planDays: PlanDay[];
  todayWorkout: PlanDay | null;
  selectedDate: Date;
  isLoading: boolean;
  error: string | null;

  // Actions
  fetchPlans: () => Promise<void>;
  fetchPlan: (id: string) => Promise<void>;
  fetchPlanDays: (from?: string, to?: string) => Promise<void>;
  fetchTodayWorkout: () => Promise<void>;
  fetchWeekDays: (date?: Date) => Promise<void>;
  setSelectedDate: (date: Date) => void;
  updateDay: (dayId: string, updates: Partial<PlanDay>) => Promise<void>;
  moveDay: (dayId: string, toDate: string) => Promise<void>;
  archivePlan: () => Promise<void>;
  clearError: () => void;
}

export const usePlanStore = create<PlanState>((set, get) => ({
  // Initial state
  plans: [],
  activePlan: null,
  planDays: [],
  todayWorkout: null,
  selectedDate: new Date(),
  isLoading: false,
  error: null,

  // Actions
  fetchPlans: async () => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.getPlans();
      const plans = response.data || [];
      const activePlan = plans.find(p => p.status === 'active') || null;
      set({ plans, activePlan, isLoading: false });
    } catch (error) {
      set({ error: (error as Error).message, isLoading: false });
    }
  },

  fetchPlan: async (id: string) => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.getPlan(id);
      set({ activePlan: response.data, isLoading: false });
    } catch (error) {
      set({ error: (error as Error).message, isLoading: false });
    }
  },

  fetchPlanDays: async (from?: string, to?: string) => {
    const { activePlan } = get();
    if (!activePlan) return;

    set({ isLoading: true, error: null });
    try {
      const response = await api.getPlanDays(activePlan.id, from, to);
      set({ planDays: response.data || [], isLoading: false });
    } catch (error) {
      set({ error: (error as Error).message, isLoading: false });
    }
  },

  fetchTodayWorkout: async () => {
    const { activePlan } = get();

    // If no active plan, try to fetch plans first
    if (!activePlan) {
      await get().fetchPlans();
      const { activePlan: newActivePlan } = get();
      if (!newActivePlan) {
        set({ todayWorkout: null });
        return;
      }
    }

    const { activePlan: currentPlan } = get();
    if (!currentPlan) return;

    set({ isLoading: true, error: null });
    try {
      const today = format(new Date(), 'yyyy-MM-dd');
      const response = await api.getPlanDays(currentPlan.id, today, today);
      const todayWorkout = response.data?.[0] || null;
      set({ todayWorkout, isLoading: false });
    } catch (error) {
      set({ error: (error as Error).message, isLoading: false });
    }
  },

  fetchWeekDays: async (date?: Date) => {
    const { activePlan } = get();
    if (!activePlan) return;

    const targetDate = date || get().selectedDate;
    const weekStart = startOfWeek(targetDate, { weekStartsOn: 1 });
    const weekEnd = endOfWeek(targetDate, { weekStartsOn: 1 });

    set({ isLoading: true, error: null });
    try {
      const response = await api.getPlanDays(
        activePlan.id,
        format(weekStart, 'yyyy-MM-dd'),
        format(weekEnd, 'yyyy-MM-dd')
      );
      set({ planDays: response.data || [], isLoading: false });
    } catch (error) {
      set({ error: (error as Error).message, isLoading: false });
    }
  },

  setSelectedDate: (date: Date) => {
    set({ selectedDate: date });
  },

  updateDay: async (dayId: string, updates: Partial<PlanDay>) => {
    const { activePlan, planDays } = get();
    if (!activePlan) return;

    try {
      await api.updatePlanDay(activePlan.id, dayId, updates);

      // Update local state
      const updatedDays = planDays.map(day =>
        day.id === dayId ? { ...day, ...updates } : day
      );
      set({ planDays: updatedDays });

      // Update today's workout if it was the one modified
      const { todayWorkout } = get();
      if (todayWorkout?.id === dayId) {
        set({ todayWorkout: { ...todayWorkout, ...updates } });
      }
    } catch (error) {
      set({ error: (error as Error).message });
    }
  },

  moveDay: async (dayId: string, toDate: string) => {
    const { activePlan } = get();
    if (!activePlan) return;

    try {
      await api.movePlanDay(activePlan.id, dayId, toDate);
      // Refresh the week data after moving
      await get().fetchWeekDays();
    } catch (error) {
      set({ error: (error as Error).message });
    }
  },

  archivePlan: async () => {
    const { activePlan } = get();
    if (!activePlan) return;

    set({ isLoading: true, error: null });
    try {
      await api.archivePlan(activePlan.id);
      // Clear local state
      set({
        activePlan: null,
        planDays: [],
        todayWorkout: null,
        isLoading: false,
      });
      // Refresh plans list
      await get().fetchPlans();
    } catch (error) {
      set({ error: (error as Error).message, isLoading: false });
    }
  },

  clearError: () => set({ error: null }),
}));
