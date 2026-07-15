/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type {
  FlatConstruction,
  FlatDailyPlan,
  FlatPlanActivity,
  FlatSixWeekPlan,
  FlatTicket,
  FlatWeeklyPlan,
} from '@/types/planner';

// The user's generated Supabase Database type may not include the new tables
// until `supabase gen types` is run. Keep the cast local to this new module.
const db = supabase as any;

const assertNoError = (error: { message?: string } | null) => {
  if (error) throw new Error(error.message || 'Supabase request failed');
};

const asNumber = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toFlatActivity = (row: any): FlatPlanActivity => ({
  id: row.id,
  category: row.category,
  contractorId: row.contractor_id || '',
  trade: row.trade,
  tradeActivity: row.trade_activity,
  unit: row.unit,
  estimatedQuantity: asNumber(row.estimated_quantity),
  remainingQuantity: asNumber(row.remaining_quantity),
});

const toFlatDailyPlan = (row: any): FlatDailyPlan => ({
  id: row.id,
  flatWeeklyPlanId: row.flat_weekly_plan_id,
  dayNumber: asNumber(row.day_number),
  date: row.date,
  plannedQuantity: asNumber(row.planned_quantity),
  unit: row.unit,
  constraint: row.constraint_text || '',
  engineerNote: row.engineer_note || undefined,
  completedQuantity: row.completed_quantity == null ? undefined : asNumber(row.completed_quantity),
  remainingQuantity: row.remaining_quantity == null ? undefined : asNumber(row.remaining_quantity),
  isDone: row.is_done ?? undefined,
  supervisorNote: row.supervisor_note || undefined,
  constraintLog: row.constraint_log || undefined,
  validatedByEngineer: Boolean(row.validated_by_engineer),
  confirmedByAdmin: Boolean(row.confirmed_by_admin),
  status: row.status,
});

const toFlatWeeklyPlan = (row: any, dailyPlans: FlatDailyPlan[]): FlatWeeklyPlan => ({
  id: row.id,
  flatSixWeekPlanId: row.flat_six_week_plan_id,
  activityId: row.activity_id,
  weekNumber: asNumber(row.week_number),
  taskId: row.task_id,
  category: row.category,
  contractorId: row.contractor_id || '',
  trade: row.trade,
  tradeActivity: row.trade_activity,
  unit: row.unit,
  estimatedQuantity: asNumber(row.estimated_quantity),
  remainingQuantity: asNumber(row.remaining_quantity),
  constraint: row.constraint_text || '',
  status: row.status,
  assignedToEngineer: Boolean(row.assigned_to_engineer),
  dailyPlans,
});

const toFlatSixWeekPlan = (
  row: any,
  activities: FlatPlanActivity[],
  weeklyPlans: FlatWeeklyPlan[],
): FlatSixWeekPlan => ({
  id: row.id,
  projectId: row.project_id,
  flatId: row.flat_id,
  name: row.name,
  startDate: row.start_date,
  endDate: row.end_date,
  createdAt: row.created_at,
  activities,
  weeklyPlans,
});

const toFlatConstruction = (row: any, plans: FlatSixWeekPlan[]): FlatConstruction => ({
  id: row.id,
  projectId: row.project_id,
  tower: row.tower,
  floor: row.floor,
  flatNumber: row.flat_number,
  flatType: row.flat_type || undefined,
  area: row.area == null ? undefined : asNumber(row.area),
  createdAt: row.created_at,
  sixWeekPlans: plans,
});

const toFlatTicket = (row: any): FlatTicket => ({
  id: row.id,
  projectId: row.project_id,
  flatId: row.flat_id,
  flatSixWeekPlanId: row.flat_six_week_plan_id,
  flatWeeklyPlanId: row.flat_weekly_plan_id,
  flatDailyPlanId: row.flat_daily_plan_id,
  tradeName: row.trade_name,
  taskId: row.task_id,
  date: row.date,
  targetQuantity: asNumber(row.target_quantity),
  completedQuantity: asNumber(row.completed_quantity),
  shortfallQuantity: asNumber(row.shortfall_quantity),
  recoveryId: row.recovery_id,
  contractorId: row.contractor_id || '',
  unit: row.unit,
  rov: row.rov || '',
  recoveryDeadline: row.recovery_deadline || undefined,
  contractorStatement: row.contractor_statement || undefined,
  assignedTo: 'engineer',
  status: row.status,
});

const activityPayload = (activity: FlatPlanActivity) => ({
  id: activity.id,
  category: activity.category,
  contractorId: activity.contractorId,
  trade: activity.trade,
  tradeActivity: activity.tradeActivity,
  unit: activity.unit,
  estimatedQuantity: activity.estimatedQuantity,
  remainingQuantity: activity.remainingQuantity,
});

export const useFlatSupabaseData = () => {
  const fetchFlatConstructions = useCallback(async (projectId?: string): Promise<FlatConstruction[]> => {
    let flatQuery = db.from('flat_constructions').select('*').order('created_at', { ascending: true });
    if (projectId) flatQuery = flatQuery.eq('project_id', projectId);

    const { data: flatRows, error: flatError } = await flatQuery;
    assertNoError(flatError);
    if (!flatRows?.length) return [];

    const flatIds = flatRows.map((row: any) => row.id);
    const { data: planRows, error: planError } = await db
      .from('flat_six_week_plans')
      .select('*')
      .in('flat_id', flatIds)
      .order('start_date', { ascending: false });
    assertNoError(planError);

    const planIds = (planRows || []).map((row: any) => row.id);
    let activityRows: any[] = [];
    let weeklyRows: any[] = [];

    if (planIds.length) {
      const [activityResult, weeklyResult] = await Promise.all([
        db.from('flat_plan_activities').select('*').in('flat_six_week_plan_id', planIds),
        db.from('flat_weekly_plans').select('*').in('flat_six_week_plan_id', planIds).order('week_number'),
      ]);
      assertNoError(activityResult.error);
      assertNoError(weeklyResult.error);
      activityRows = activityResult.data || [];
      weeklyRows = weeklyResult.data || [];
    }

    const weeklyIds = weeklyRows.map(row => row.id);
    let dailyRows: any[] = [];
    if (weeklyIds.length) {
      const { data, error } = await db
        .from('flat_daily_plans')
        .select('*')
        .in('flat_weekly_plan_id', weeklyIds)
        .order('date');
      assertNoError(error);
      dailyRows = data || [];
    }

    const dailyByWeekly = new Map<string, FlatDailyPlan[]>();
    for (const row of dailyRows) {
      const list = dailyByWeekly.get(row.flat_weekly_plan_id) || [];
      list.push(toFlatDailyPlan(row));
      dailyByWeekly.set(row.flat_weekly_plan_id, list);
    }

    const weeklyByPlan = new Map<string, FlatWeeklyPlan[]>();
    for (const row of weeklyRows) {
      const list = weeklyByPlan.get(row.flat_six_week_plan_id) || [];
      list.push(toFlatWeeklyPlan(row, dailyByWeekly.get(row.id) || []));
      weeklyByPlan.set(row.flat_six_week_plan_id, list);
    }

    const activitiesByPlan = new Map<string, FlatPlanActivity[]>();
    for (const row of activityRows) {
      const list = activitiesByPlan.get(row.flat_six_week_plan_id) || [];
      list.push(toFlatActivity(row));
      activitiesByPlan.set(row.flat_six_week_plan_id, list);
    }

    const plansByFlat = new Map<string, FlatSixWeekPlan[]>();
    for (const row of planRows || []) {
      const list = plansByFlat.get(row.flat_id) || [];
      list.push(toFlatSixWeekPlan(
        row,
        activitiesByPlan.get(row.id) || [],
        weeklyByPlan.get(row.id) || [],
      ));
      plansByFlat.set(row.flat_id, list);
    }

    return flatRows.map((row: any) => toFlatConstruction(row, plansByFlat.get(row.id) || []));
  }, []);

  const fetchFlatTickets = useCallback(async (projectId?: string): Promise<FlatTicket[]> => {
    let query = db.from('flat_recovery_tickets').select('*').order('created_at', { ascending: false });
    if (projectId) query = query.eq('project_id', projectId);
    const { data, error } = await query;
    assertNoError(error);
    return (data || []).map(toFlatTicket);
  }, []);

const upsertFlatConstruction = useCallback(
  async (flat: FlatConstruction) => {
    const { error } = await db
      .from("flat_constructions")
      .insert({
        id: flat.id,
        project_id: flat.projectId,
        tower: flat.tower.trim(),
        floor: flat.floor.trim(),
        flat_number: flat.flatNumber.trim(),
        flat_type: flat.flatType?.trim() || null,
        area: flat.area ?? null,
      });

    assertNoError(error);
  },
  [],
);

  const createFlatSixWeekPlan = useCallback(async (plan: FlatSixWeekPlan) => {
    const { error } = await db.rpc('create_flat_six_week_plan', {
      p_id: plan.id,
      p_project_id: plan.projectId,
      p_flat_id: plan.flatId,
      p_name: plan.name,
      p_start_date: plan.startDate,
      p_end_date: plan.endDate,
      p_activities: plan.activities.map(activityPayload),
    });
    assertNoError(error);
  }, []);

  const replaceFlatPlanActivities = useCallback(async (planId: string, activities: FlatPlanActivity[]) => {
    const { error } = await db.rpc('replace_flat_plan_activities', {
      p_plan_id: planId,
      p_activities: activities.map(activityPayload),
    });
    assertNoError(error);
  }, []);

  const updateFlatActivity = useCallback(async (activityId: string, activity: FlatPlanActivity) => {
    const { error } = await db.rpc('update_flat_plan_activity', {
      p_activity_id: activityId,
      p_category: activity.category,
      p_contractor_id: activity.contractorId || null,
      p_trade: activity.trade,
      p_trade_activity: activity.tradeActivity,
      p_unit: activity.unit,
      p_estimated_quantity: activity.estimatedQuantity,
    });
    assertNoError(error);
  }, []);

  const createFlatWeeklyPlan = useCallback(async (weekly: FlatWeeklyPlan) => {
    const { error } = await db.rpc('create_flat_weekly_plan', {
      p_id: weekly.id,
      p_flat_six_week_plan_id: weekly.flatSixWeekPlanId,
      p_activity_id: weekly.activityId,
      p_week_number: weekly.weekNumber,
      p_task_id: weekly.taskId,
      p_category: weekly.category,
      p_contractor_id: weekly.contractorId || null,
      p_trade: weekly.trade,
      p_trade_activity: weekly.tradeActivity,
      p_unit: weekly.unit,
      p_estimated_quantity: weekly.estimatedQuantity,
      p_constraint: weekly.constraint || '',
    });
    assertNoError(error);
  }, []);

  const updateFlatWeeklyPlan = useCallback(async (weeklyId: string, patch: Partial<FlatWeeklyPlan>) => {
    const payload: Record<string, unknown> = {};
    if (patch.constraint !== undefined) payload.constraint_text = patch.constraint;
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.assignedToEngineer !== undefined) payload.assigned_to_engineer = patch.assignedToEngineer;

    if (!Object.keys(payload).length) return;
    const { error } = await db.from('flat_weekly_plans').update(payload).eq('id', weeklyId);
    assertNoError(error);
  }, []);

  const assignFlatWeeklyPlan = useCallback(async (weeklyId: string) => {
    const { error } = await db.rpc('assign_flat_weekly_plan', { p_weekly_id: weeklyId });
    assertNoError(error);
  }, []);

  const createFlatDailyPlan = useCallback(async (daily: FlatDailyPlan) => {
    const { error } = await db.rpc('create_flat_daily_plan', {
      p_id: daily.id,
      p_flat_weekly_plan_id: daily.flatWeeklyPlanId,
      p_day_number: daily.dayNumber,
      p_date: daily.date,
      p_planned_quantity: daily.plannedQuantity,
      p_unit: daily.unit,
      p_constraint: daily.constraint || '',
      p_engineer_note: daily.engineerNote || null,
    });
    assertNoError(error);
  }, []);

  const forwardFlatDailyPlan = useCallback(async (dailyId: string) => {
    const { error } = await db.rpc('forward_flat_daily_plan', { p_daily_id: dailyId });
    assertNoError(error);
  }, []);

  const logFlatDailyTarget = useCallback(async (
    dailyId: string,
    completedQuantity: number,
    supervisorNote: string,
  ) => {
    const { error } = await db.rpc('log_flat_daily_target', {
      p_daily_id: dailyId,
      p_completed_quantity: completedQuantity,
      p_supervisor_note: supervisorNote,
    });
    assertNoError(error);
  }, []);

  const submitFlatDailyTarget = useCallback(async (dailyId: string, constraintLog: string) => {
    const { error } = await db.rpc('submit_flat_daily_plan', {
      p_daily_id: dailyId,
      p_constraint_log: constraintLog,
    });
    assertNoError(error);
  }, []);

  const confirmFlatDailyTarget = useCallback(async (dailyId: string) => {
    const { error } = await db.rpc('confirm_flat_daily_plan', { p_daily_id: dailyId });
    assertNoError(error);
  }, []);

  const updateFlatTicket = useCallback(async (ticketId: string, patch: Partial<FlatTicket>) => {
    const payload: Record<string, unknown> = {};
    if (patch.recoveryDeadline !== undefined) payload.recovery_deadline = patch.recoveryDeadline || null;
    if (patch.contractorStatement !== undefined) payload.contractor_statement = patch.contractorStatement || null;
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.rov !== undefined) payload.rov = patch.rov;

    if (!Object.keys(payload).length) return;
    const { error } = await db.from('flat_recovery_tickets').update(payload).eq('id', ticketId);
    assertNoError(error);
  }, []);

  return {
    fetchFlatConstructions,
    fetchFlatTickets,
    upsertFlatConstruction,
    createFlatSixWeekPlan,
    replaceFlatPlanActivities,
    updateFlatActivity,
    createFlatWeeklyPlan,
    updateFlatWeeklyPlan,
    assignFlatWeeklyPlan,
    createFlatDailyPlan,
    forwardFlatDailyPlan,
    logFlatDailyTarget,
    submitFlatDailyTarget,
    confirmFlatDailyTarget,
    updateFlatTicket,
  };
};
