import { useCallback, useEffect, useRef, useState } from 'react';
import { useFlatSupabaseData } from '@/hooks/useFlatSupabaseData';
import type {
  FlatConstruction,
  FlatDailyPlan,
  FlatPlanActivity,
  FlatSixWeekPlan,
  FlatTicket,
  FlatWeeklyPlan,
} from '@/types/planner';

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

/**
 * Project-scoped state wrapper for the flat-planning Supabase repository.
 * It deliberately stays outside AppContext so the existing project-plan flow
 * and its current synchronization logic remain unchanged.
 */
export const useFlatTracking = (projectId: string) => {
  const {
    fetchFlatConstructions,
    fetchFlatTickets,
    upsertFlatConstruction,
    createFlatSixWeekPlan,
    replaceFlatPlanActivities,
    updateFlatActivity: updateFlatActivityRecord,
    createFlatWeeklyPlan,
    updateFlatWeeklyPlan,
    assignFlatWeeklyPlan,
    createFlatDailyPlan,
    forwardFlatDailyPlan,
    logFlatDailyTarget: logFlatDailyTargetRecord,
    submitFlatDailyTarget: submitFlatDailyTargetRecord,
    confirmFlatDailyTarget: confirmFlatDailyTargetRecord,
    updateFlatTicket: updateFlatTicketRecord,
  } = useFlatSupabaseData();
  const [flatConstructions, setFlatConstructions] = useState<FlatConstruction[]>([]);
  const [flatTickets, setFlatTickets] = useState<FlatTicket[]>([]);
  const [flatDataLoading, setFlatDataLoading] = useState(true);
  const [flatDataError, setFlatDataError] = useState<string | null>(null);

  const ticketPatchRef = useRef<Record<string, Partial<FlatTicket>>>({});
  const ticketTimerRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const refreshFlatData = useCallback(() => {
    setFlatDataLoading(true);
    setFlatDataError(null);

    void Promise.all([
      fetchFlatConstructions(projectId),
      fetchFlatTickets(projectId),
    ])
      .then(([flats, tickets]) => {
        setFlatConstructions(flats);
        setFlatTickets(tickets);
      })
      .catch(error => {
        setFlatDataError(errorMessage(error, 'Unable to load flat planning data'));
      })
      .finally(() => setFlatDataLoading(false));
  }, [fetchFlatConstructions, fetchFlatTickets, projectId]);

  useEffect(() => {
    refreshFlatData();
  }, [refreshFlatData]);

  useEffect(() => () => {
    Object.values(ticketTimerRef.current).forEach(timer => clearTimeout(timer));
  }, []);

  const runFlatMutation = useCallback((operation: () => Promise<unknown>) => {
    setFlatDataLoading(true);
    setFlatDataError(null);

    void operation()
      .then(() => refreshFlatData())
      .catch(error => {
        setFlatDataError(errorMessage(error, 'Unable to save flat planning data'));
        setFlatDataLoading(false);
      });
  }, [refreshFlatData]);

  const createFlatConstruction = useCallback((flat: FlatConstruction) => {
    runFlatMutation(() => upsertFlatConstruction(flat));
  }, [runFlatMutation, upsertFlatConstruction]);

  const addFlatSixWeekPlan = useCallback((requestedProjectId: string, flatId: string, plan: FlatSixWeekPlan) => {
    if (requestedProjectId !== projectId || plan.projectId !== projectId || plan.flatId !== flatId) {
      setFlatDataError('The flat six-week plan does not match the selected project and flat.');
      return;
    }
    runFlatMutation(() => createFlatSixWeekPlan(plan));
  }, [createFlatSixWeekPlan, projectId, runFlatMutation]);

  const updateFlatSixWeekPlanActivities = useCallback((
    _projectId: string,
    _flatId: string,
    planId: string,
    activities: FlatPlanActivity[],
  ) => {
    runFlatMutation(() => replaceFlatPlanActivities(planId, activities));
  }, [replaceFlatPlanActivities, runFlatMutation]);

  const updateFlatActivity = useCallback((
    _projectId: string,
    _flatId: string,
    planId: string,
    activityId: string,
    patch: Partial<FlatPlanActivity>,
  ) => {
    const plan = flatConstructions
      .flatMap(flat => flat.sixWeekPlans)
      .find(item => item.id === planId);
    const current = plan?.activities.find(item => item.id === activityId);

    if (!current) {
      setFlatDataError('Flat activity was not found.');
      return;
    }

    runFlatMutation(() => updateFlatActivityRecord(activityId, { ...current, ...patch }));
  }, [flatConstructions, runFlatMutation, updateFlatActivityRecord]);

  const addFlatWeeklyPlan = useCallback((
    _projectId: string,
    _flatId: string,
    _planId: string,
    weekly: FlatWeeklyPlan,
  ) => {
    runFlatMutation(() => createFlatWeeklyPlan(weekly));
  }, [createFlatWeeklyPlan, runFlatMutation]);

  const updateFlatWeeklyPlanField = useCallback((
    _projectId: string,
    _flatId: string,
    _planId: string,
    weeklyId: string,
    patch: Partial<FlatWeeklyPlan>,
  ) => {
    runFlatMutation(() => updateFlatWeeklyPlan(weeklyId, patch));
  }, [runFlatMutation, updateFlatWeeklyPlan]);

  const assignFlatWeeklyToEngineer = useCallback((
    _projectId: string,
    _flatId: string,
    _planId: string,
    weeklyId: string,
  ) => {
    runFlatMutation(() => assignFlatWeeklyPlan(weeklyId));
  }, [assignFlatWeeklyPlan, runFlatMutation]);

  const addFlatDailyPlan = useCallback((
    _projectId: string,
    _flatId: string,
    _planId: string,
    _weeklyId: string,
    daily: FlatDailyPlan,
  ) => {
    runFlatMutation(() => createFlatDailyPlan(daily));
  }, [createFlatDailyPlan, runFlatMutation]);

  const forwardFlatDailyToSupervisor = useCallback((
    _projectId: string,
    _flatId: string,
    _planId: string,
    _weeklyId: string,
    dailyId: string,
  ) => {
    runFlatMutation(() => forwardFlatDailyPlan(dailyId));
  }, [forwardFlatDailyPlan, runFlatMutation]);

  const logFlatDailyTarget = useCallback((
    _projectId: string,
    _flatId: string,
    _planId: string,
    _weeklyId: string,
    dailyId: string,
    completedQuantity: number,
    _isDone: boolean,
    supervisorNote: string,
  ) => {
    runFlatMutation(() => logFlatDailyTargetRecord(dailyId, completedQuantity, supervisorNote));
  }, [logFlatDailyTargetRecord, runFlatMutation]);

  const submitFlatDailyTarget = useCallback((
    _projectId: string,
    _flatId: string,
    _planId: string,
    _weeklyId: string,
    dailyId: string,
    constraintLog: string,
  ) => {
    runFlatMutation(() => submitFlatDailyTargetRecord(dailyId, constraintLog));
  }, [runFlatMutation, submitFlatDailyTargetRecord]);

  const confirmFlatDailyTarget = useCallback((
    _projectId: string,
    _flatId: string,
    _planId: string,
    _weeklyId: string,
    dailyId: string,
  ) => {
    runFlatMutation(() => confirmFlatDailyTargetRecord(dailyId));
  }, [confirmFlatDailyTargetRecord, runFlatMutation]);

  const updateFlatTicket = useCallback((ticketId: string, patch: Partial<FlatTicket>) => {
    setFlatTickets(previous => previous.map(ticket =>
      ticket.id === ticketId ? { ...ticket, ...patch } : ticket,
    ));

    ticketPatchRef.current[ticketId] = {
      ...ticketPatchRef.current[ticketId],
      ...patch,
    };

    clearTimeout(ticketTimerRef.current[ticketId]);
    ticketTimerRef.current[ticketId] = setTimeout(() => {
      const pendingPatch = ticketPatchRef.current[ticketId];
      delete ticketPatchRef.current[ticketId];
      delete ticketTimerRef.current[ticketId];

      void updateFlatTicketRecord(ticketId, pendingPatch).catch(error => {
        setFlatDataError(errorMessage(error, 'Unable to update the recovery ticket'));
        refreshFlatData();
      });
    }, 500);
  }, [refreshFlatData, updateFlatTicketRecord]);

  return {
    flatConstructions,
    flatTickets,
    flatDataLoading,
    flatDataError,
    refreshFlatData,
    createFlatConstruction,
    addFlatSixWeekPlan,
    updateFlatSixWeekPlanActivities,
    updateFlatActivity,
    addFlatWeeklyPlan,
    updateFlatWeeklyPlanField,
    assignFlatWeeklyToEngineer,
    addFlatDailyPlan,
    forwardFlatDailyToSupervisor,
    logFlatDailyTarget,
    submitFlatDailyTarget,
    confirmFlatDailyTarget,
    updateFlatTicket,
  };
};
