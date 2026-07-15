import { useMemo, useState } from 'react';
import { addDays, format, nextSunday } from 'date-fns';
import {
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Plus,
  Send,
  TriangleAlert,
  Trash2,
} from 'lucide-react';
import { useAppContext } from '@/context/AppContext';
import { useFlatTracking } from '@/hooks/useFlatTracking';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { CATEGORIES, CONSTRAINTS, TRADE_ACTIVITIES, UNITS } from '@/types/planner';
import type {
  FlatConstruction,
  FlatDailyPlan,
  FlatPlanActivity,
  FlatSixWeekPlan,
  FlatWeeklyPlan,
} from '@/types/planner';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const emptyActivity = (): FlatPlanActivity => ({
  id: crypto.randomUUID(),
  category: '',
  contractorId: '',
  trade: '',
  tradeActivity: '',
  unit: '',
  estimatedQuantity: 0,
  remainingQuantity: 0,
});

const calculatePlanProgress = (plan: FlatSixWeekPlan) => {
  const dailyPlans = plan.weeklyPlans.flatMap(weekly => weekly.dailyPlans);
  const planned = dailyPlans.reduce((sum, daily) => sum + Number(daily.plannedQuantity || 0), 0);
  const completed = dailyPlans
    .filter(daily => daily.status === 'confirmed')
    .reduce((sum, daily) => sum + Number(daily.completedQuantity || 0), 0);

  return planned > 0 ? Math.min(100, Math.round((completed / planned) * 100)) : 0;
};

interface FlatTrackingTabProps {
  projectId: string;
}

const FlatTrackingTab = ({ projectId }: FlatTrackingTabProps) => {
  const { role, contractors } = useAppContext();
  const {
    flatConstructions,
    flatTickets,
    flatDataLoading,
    flatDataError,
    refreshFlatData,
    createFlatConstruction,
    addFlatSixWeekPlan,
    addFlatWeeklyPlan,
    assignFlatWeeklyToEngineer,
    addFlatDailyPlan,
    forwardFlatDailyToSupervisor,
    logFlatDailyTarget,
    submitFlatDailyTarget,
    confirmFlatDailyTarget,
    updateFlatTicket,
  } = useFlatTracking(projectId);

  const projectFlats = useMemo(
    () => flatConstructions.filter(flat => flat.projectId === projectId),
    [flatConstructions, projectId],
  );

  const [selectedFlatId, setSelectedFlatId] = useState('');
  const selectedFlat = projectFlats.find(flat => flat.id === selectedFlatId) || projectFlats[0];

  const [showCreateFlat, setShowCreateFlat] = useState(false);
  const [tower, setTower] = useState('');
  const [floor, setFloor] = useState('');
  const [flatNumber, setFlatNumber] = useState('');
  const [flatType, setFlatType] = useState('');
  const [area, setArea] = useState('');

  const [showCreatePlan, setShowCreatePlan] = useState(false);
  const [planName, setPlanName] = useState('');
  const [planStartDate, setPlanStartDate] = useState('');
  const [planActivities, setPlanActivities] = useState<FlatPlanActivity[]>([emptyActivity()]);

  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null);
  const [expandedWeeklyId, setExpandedWeeklyId] = useState<string | null>(null);

  const [showCreateWeekly, setShowCreateWeekly] = useState<string | null>(null);
  const [weeklyActivityId, setWeeklyActivityId] = useState('');
  const [weeklyNumber, setWeeklyNumber] = useState('1');
  const [weeklyQuantity, setWeeklyQuantity] = useState('');
  const [weeklyConstraint, setWeeklyConstraint] = useState('');

  const [showCreateDaily, setShowCreateDaily] = useState<{ planId: string; weeklyId: string } | null>(null);
  const [dailyDay, setDailyDay] = useState('1');
  const [dailyDate, setDailyDate] = useState('');
  const [dailyQuantity, setDailyQuantity] = useState('');
  const [dailyConstraint, setDailyConstraint] = useState('');
  const [dailyNote, setDailyNote] = useState('');

  const [supervisorRows, setSupervisorRows] = useState<Record<string, { quantity: string; note: string }>>({});
  const [engineerConstraints, setEngineerConstraints] = useState<Record<string, string>>({});
  const [showTickets, setShowTickets] = useState(false);
  const [ticketTab, setTicketTab] = useState<'open' | 'in-progress' | 'closed'>('open');

  const planEndDate = useMemo(() => {
    if (!planStartDate) return '';
    const start = new Date(`${planStartDate}T00:00:00`);
    const sixWeeksOut = addDays(start, 41);
    const end = sixWeeksOut.getDay() === 0 ? sixWeeksOut : nextSunday(sixWeeksOut);
    return format(end, 'yyyy-MM-dd');
  }, [planStartDate]);

  const selectedPlanForWeekly = selectedFlat?.sixWeekPlans.find(plan => plan.id === showCreateWeekly);
  const selectedActivityForWeekly = selectedPlanForWeekly?.activities.find(activity => activity.id === weeklyActivityId);

  const selectedPlanForDaily = selectedFlat?.sixWeekPlans.find(plan => plan.id === showCreateDaily?.planId);
  const selectedWeeklyForDaily = selectedPlanForDaily?.weeklyPlans.find(weekly => weekly.id === showCreateDaily?.weeklyId);

  const flatDailyPlans = useMemo(() => {
    if (!selectedFlat) return [];

    return selectedFlat.sixWeekPlans.flatMap(plan =>
      plan.weeklyPlans.flatMap(weekly =>
        weekly.dailyPlans.map(daily => ({
          ...daily,
          flatId: selectedFlat.id,
          flatNumber: selectedFlat.flatNumber,
          planId: plan.id,
          planName: plan.name,
          weeklyId: weekly.id,
          weekNumber: weekly.weekNumber,
          taskId: weekly.taskId,
          tradeActivity: weekly.tradeActivity,
          contractorId: weekly.contractorId,
        })),
      ),
    );
  }, [selectedFlat]);

  const selectedFlatTickets = flatTickets.filter(
    ticket => ticket.projectId === projectId && (!selectedFlat || ticket.flatId === selectedFlat.id),
  );

  const assignedWeeklyPlans = selectedFlat
    ? selectedFlat.sixWeekPlans.flatMap(plan =>
        plan.weeklyPlans
          .filter(weekly => weekly.assignedToEngineer)
          .map(weekly => ({ ...weekly, planId: plan.id, planName: plan.name })),
      )
    : [];

  const flatPlanCount = selectedFlat?.sixWeekPlans.length || 0;
  const flatWeeklyCount = selectedFlat?.sixWeekPlans.reduce((sum, plan) => sum + plan.weeklyPlans.length, 0) || 0;
  const flatDailyCount = selectedFlat?.sixWeekPlans.reduce(
    (sum, plan) => sum + plan.weeklyPlans.reduce((weeklySum, weekly) => weeklySum + weekly.dailyPlans.length, 0),
    0,
  ) || 0;
  const confirmedDailyCount = flatDailyPlans.filter(daily => daily.status === 'confirmed').length;
  const overallProgress = flatDailyCount > 0 ? Math.round((confirmedDailyCount / flatDailyCount) * 100) : 0;

  const getContractorName = (contractorId: string) =>
    contractors.find(contractor => contractor.id === contractorId)?.name || contractorId;

  const resetFlatForm = () => {
    setTower('');
    setFloor('');
    setFlatNumber('');
    setFlatType('');
    setArea('');
  };

  const resetPlanForm = () => {
    setPlanName('');
    setPlanStartDate('');
    setPlanActivities([emptyActivity()]);
  };

  const resetWeeklyForm = () => {
    setWeeklyActivityId('');
    setWeeklyNumber('1');
    setWeeklyQuantity('');
    setWeeklyConstraint('');
  };

  const resetDailyForm = () => {
    setDailyDay('1');
    setDailyDate('');
    setDailyQuantity('');
    setDailyConstraint('');
    setDailyNote('');
  };

  const handleCreateFlat = () => {
    if (!tower.trim() || !floor.trim() || !flatNumber.trim()) return;

    const duplicate = projectFlats.some(flat =>
      flat.tower.trim().toLowerCase() === tower.trim().toLowerCase()
      && flat.floor.trim().toLowerCase() === floor.trim().toLowerCase()
      && flat.flatNumber.trim().toLowerCase() === flatNumber.trim().toLowerCase(),
    );

    if (duplicate) {
      alert('This flat already exists for the selected tower and floor.');
      return;
    }

    const flat: FlatConstruction = {
      id: crypto.randomUUID(),
      projectId,
      tower: tower.trim(),
      floor: floor.trim(),
      flatNumber: flatNumber.trim(),
      flatType: flatType.trim() || undefined,
      area: area ? Number(area) : undefined,
      createdAt: new Date().toISOString(),
      sixWeekPlans: [],
    };

    createFlatConstruction(flat);
    setSelectedFlatId(flat.id);
    setShowCreateFlat(false);
    resetFlatForm();
  };

  const updatePlanActivity = (index: number, field: keyof FlatPlanActivity, value: string | number) => {
    setPlanActivities(previous => previous.map((activity, activityIndex) =>
      activityIndex === index ? { ...activity, [field]: value } : activity,
    ));
  };

  const addPlanActivityRow = () => {
    setPlanActivities(previous => [...previous, emptyActivity()]);
  };

  const removePlanActivityRow = (index: number) => {
    setPlanActivities(previous => previous.filter((_, activityIndex) => activityIndex !== index));
  };

  const handleCreatePlan = () => {
    if (!selectedFlat || !planName.trim() || !planStartDate || !planEndDate) return;

    const validActivities = planActivities
      .filter(activity =>
        activity.category
        && activity.contractorId
        && activity.trade
        && activity.tradeActivity.trim()
        && activity.unit
        && Number(activity.estimatedQuantity) > 0,
      )
      .map(activity => ({
        ...activity,
        tradeActivity: activity.tradeActivity.trim(),
        estimatedQuantity: Number(activity.estimatedQuantity),
        remainingQuantity: Number(activity.estimatedQuantity),
      }));

    if (validActivities.length === 0) {
      alert('Add at least one complete activity.');
      return;
    }

    const plan: FlatSixWeekPlan = {
      id: crypto.randomUUID(),
      projectId,
      flatId: selectedFlat.id,
      name: planName.trim(),
      startDate: planStartDate,
      endDate: planEndDate,
      createdAt: new Date().toISOString(),
      activities: validActivities,
      weeklyPlans: [],
    };

    addFlatSixWeekPlan(projectId, selectedFlat.id, plan);
    setExpandedPlanId(plan.id);
    setShowCreatePlan(false);
    resetPlanForm();
  };

  const handleCreateWeekly = () => {
    if (!selectedFlat || !selectedPlanForWeekly || !selectedActivityForWeekly) return;

    const quantity = Number(weeklyQuantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      alert('Weekly quantity must be greater than zero.');
      return;
    }

    if (quantity > selectedActivityForWeekly.remainingQuantity) {
      alert(`Weekly quantity cannot exceed ${selectedActivityForWeekly.remainingQuantity} ${selectedActivityForWeekly.unit}.`);
      return;
    }

    const weekly: FlatWeeklyPlan = {
      id: crypto.randomUUID(),
      flatSixWeekPlanId: selectedPlanForWeekly.id,
      activityId: selectedActivityForWeekly.id,
      weekNumber: Number(weeklyNumber),
      taskId: `FLT-${selectedFlat.flatNumber}-W${weeklyNumber}-${Date.now().toString().slice(-5)}`,
      category: selectedActivityForWeekly.category,
      contractorId: selectedActivityForWeekly.contractorId,
      trade: selectedActivityForWeekly.trade,
      tradeActivity: selectedActivityForWeekly.tradeActivity,
      unit: selectedActivityForWeekly.unit,
      estimatedQuantity: quantity,
      remainingQuantity: quantity,
      constraint: weeklyConstraint,
      status: 'pending',
      assignedToEngineer: false,
      dailyPlans: [],
    };

    // The Supabase RPC inserts the weekly plan and deducts the activity
    // remaining quantity in one database transaction.
    addFlatWeeklyPlan(projectId, selectedFlat.id, selectedPlanForWeekly.id, weekly);

    setExpandedWeeklyId(weekly.id);
    setShowCreateWeekly(null);
    resetWeeklyForm();
  };

  const handleCreateDaily = () => {
    if (!selectedFlat || !selectedPlanForDaily || !selectedWeeklyForDaily || !dailyDate) return;

    const quantity = Number(dailyQuantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      alert('Daily quantity must be greater than zero.');
      return;
    }

    if (quantity > selectedWeeklyForDaily.remainingQuantity) {
      alert(`Daily quantity cannot exceed ${selectedWeeklyForDaily.remainingQuantity} ${selectedWeeklyForDaily.unit}.`);
      return;
    }

    const duplicateDate = selectedWeeklyForDaily.dailyPlans.some(daily => daily.date === dailyDate);
    if (duplicateDate) {
      alert('A daily plan already exists for this date.');
      return;
    }

    const daily: FlatDailyPlan = {
      id: crypto.randomUUID(),
      flatWeeklyPlanId: selectedWeeklyForDaily.id,
      dayNumber: Number(dailyDay),
      date: dailyDate,
      plannedQuantity: quantity,
      unit: selectedWeeklyForDaily.unit,
      constraint: dailyConstraint,
      engineerNote: dailyNote.trim() || undefined,
      status: 'pending',
    };

    // The Supabase RPC inserts the daily plan and deducts the weekly
    // remaining quantity atomically.
    addFlatDailyPlan(projectId, selectedFlat.id, selectedPlanForDaily.id, selectedWeeklyForDaily.id, daily);

    setShowCreateDaily(null);
    resetDailyForm();
  };

  const handleSupervisorLog = (daily: (typeof flatDailyPlans)[number]) => {
    if (!selectedFlat) return;

    const row = supervisorRows[daily.id] || { quantity: '', note: '' };
    const quantity = Number(row.quantity);

    if (!Number.isFinite(quantity) || quantity < 0 || quantity > daily.plannedQuantity) {
      alert(`Completed quantity must be between 0 and ${daily.plannedQuantity} ${daily.unit}.`);
      return;
    }

    if (quantity < daily.plannedQuantity && !row.note.trim()) {
      alert('Enter an ROV/constraint note when the target is not completed.');
      return;
    }

    logFlatDailyTarget(
      projectId,
      selectedFlat.id,
      daily.planId,
      daily.weeklyId,
      daily.id,
      quantity,
      quantity >= daily.plannedQuantity,
      row.note.trim(),
    );

    setSupervisorRows(previous => ({ ...previous, [daily.id]: { quantity: '', note: '' } }));
  };

  if (projectFlats.length === 0) {
    return (
      <div className="space-y-4">
        {flatDataError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm">
            <span className="text-destructive">{flatDataError}</span>
            <Button size="sm" variant="outline" onClick={refreshFlatData}>Retry</Button>
          </div>
        )}
        {flatDataLoading && (
          <p className="text-sm text-muted-foreground">Loading flat planning data…</p>
        )}

        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Flat Six-Week Planning</h2>
            <p className="text-sm text-muted-foreground">
              Use the same six-week, weekly and daily execution process for individual flats.
            </p>
          </div>
          {role === 'admin' && (
            <Button onClick={() => setShowCreateFlat(true)}>
              <Plus className="h-4 w-4" /> Add Flat
            </Button>
          )}
        </div>

        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <Building2 className="h-10 w-10 text-muted-foreground" />
            <div>
              <p className="font-medium">No flats have been added</p>
              <p className="text-sm text-muted-foreground">Admin must add a flat before creating its six-week plan.</p>
            </div>
            {role === 'admin' && (
              <Button variant="outline" onClick={() => setShowCreateFlat(true)}>
                <Plus className="h-4 w-4" /> Add First Flat
              </Button>
            )}
          </CardContent>
        </Card>

        <CreateFlatDialog
          open={showCreateFlat}
          onOpenChange={setShowCreateFlat}
          tower={tower}
          setTower={setTower}
          floor={floor}
          setFloor={setFloor}
          flatNumber={flatNumber}
          setFlatNumber={setFlatNumber}
          flatType={flatType}
          setFlatType={setFlatType}
          area={area}
          setArea={setArea}
          onCreate={handleCreateFlat}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {flatDataError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm">
          <span className="text-destructive">{flatDataError}</span>
          <Button size="sm" variant="outline" onClick={refreshFlatData}>Retry</Button>
        </div>
      )}
      {flatDataLoading && (
        <p className="text-sm text-muted-foreground">Loading flat planning data…</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Flat Six-Week Planning</h2>
          <p className="text-sm text-muted-foreground">
            Separate flat workflow with the same Admin → Engineer → Supervisor → Engineer → Admin process.
          </p>
        </div>
        {role === 'admin' && (
          <Button onClick={() => setShowCreateFlat(true)}>
            <Plus className="h-4 w-4" /> Add Flat
          </Button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {projectFlats.map(flat => {
          const flatProgressValues = flat.sixWeekPlans.map(calculatePlanProgress);
          const progress = flatProgressValues.length
            ? Math.round(flatProgressValues.reduce((sum, value) => sum + value, 0) / flatProgressValues.length)
            : 0;

          return (
            <button
              key={flat.id}
              type="button"
              onClick={() => setSelectedFlatId(flat.id)}
              className={`rounded-lg border p-4 text-left transition-colors ${
                selectedFlat?.id === flat.id ? 'border-primary bg-primary/5' : 'bg-card hover:bg-muted/40'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">Flat {flat.flatNumber}</p>
                  <p className="text-xs text-muted-foreground">{flat.tower} · {flat.floor}</p>
                </div>
                <span className="text-sm font-semibold text-primary">{progress}%</span>
              </div>
              <Progress value={progress} className="mt-3 h-2" />
              <p className="mt-2 text-xs text-muted-foreground">{flat.sixWeekPlans.length} six-week plan(s)</p>
            </button>
          );
        })}
      </div>

      {selectedFlat && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Building2 className="h-5 w-5" /> Flat {selectedFlat.flatNumber}
                </CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  {selectedFlat.tower} · {selectedFlat.floor}
                  {selectedFlat.flatType ? ` · ${selectedFlat.flatType}` : ''}
                  {selectedFlat.area ? ` · ${selectedFlat.area} sq. ft.` : ''}
                </p>
              </div>
              {role === 'admin' && (
                <Button onClick={() => setShowCreatePlan(true)}>
                  <Plus className="h-4 w-4" /> 6 Week Plan
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border p-3">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <ClipboardList className="h-4 w-4" /> Six-week plans
                </div>
                <p className="mt-1 text-2xl font-bold">{flatPlanCount}</p>
              </div>
              <div className="rounded-lg border p-3">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CalendarDays className="h-4 w-4" /> Weekly plans
                </div>
                <p className="mt-1 text-2xl font-bold">{flatWeeklyCount}</p>
              </div>
              <div className="rounded-lg border p-3">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Check className="h-4 w-4" /> Confirmed daily plans
                </div>
                <p className="mt-1 text-2xl font-bold">{confirmedDailyCount}/{flatDailyCount}</p>
              </div>
              <div className="rounded-lg border p-3">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <TriangleAlert className="h-4 w-4" /> Recovery tickets
                </div>
                <p className="mt-1 text-2xl font-bold">{selectedFlatTickets.length}</p>
                <Progress value={overallProgress} className="mt-2 h-2" />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {selectedFlat && role === 'admin' && (
        <AdminFlatPlans
          flat={selectedFlat}
          tickets={selectedFlatTickets}
          contractors={contractors}
          expandedPlanId={expandedPlanId}
          setExpandedPlanId={setExpandedPlanId}
          expandedWeeklyId={expandedWeeklyId}
          setExpandedWeeklyId={setExpandedWeeklyId}
          onCreateWeekly={planId => {
            resetWeeklyForm();
            setShowCreateWeekly(planId);
          }}
          onAssignWeekly={(planId, weeklyId) =>
            assignFlatWeeklyToEngineer(projectId, selectedFlat.id, planId, weeklyId)
          }
          onConfirmDaily={(planId, weeklyId, dailyId) =>
            confirmFlatDailyTarget(projectId, selectedFlat.id, planId, weeklyId, dailyId)
          }
          getContractorName={getContractorName}
        />
      )}

      {selectedFlat && role === 'engineer' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold">Assigned Flat Weekly Plans</h3>
            <Button variant="outline" size="sm" onClick={() => setShowTickets(true)}>
              View Tickets ({selectedFlatTickets.length})
            </Button>
          </div>

          {assignedWeeklyPlans.length === 0 ? (
            <Card className="border-dashed"><CardContent className="py-10 text-center text-sm text-muted-foreground">No flat weekly plans assigned.</CardContent></Card>
          ) : (
            assignedWeeklyPlans.map(weekly => (
              <Card key={weekly.id}>
                <CardHeader
                  className="cursor-pointer pb-2"
                  onClick={() => setExpandedWeeklyId(expandedWeeklyId === weekly.id ? null : weekly.id)}
                >
                  <CardTitle className="flex items-center justify-between text-base">
                    <span className="flex items-center gap-2">
                      {expandedWeeklyId === weekly.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      {weekly.tradeActivity} · Week {weekly.weekNumber}
                    </span>
                    <StatusBadge status={weekly.status} />
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Flat {selectedFlat.flatNumber} · {weekly.planName} · {weekly.estimatedQuantity} {weekly.unit}
                  </p>
                </CardHeader>

                {expandedWeeklyId === weekly.id && (
                  <CardContent className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 p-3 text-sm">
                      <span>Remaining daily allocation: <strong>{weekly.remainingQuantity} {weekly.unit}</strong></span>
                      <Button
                        size="sm"
                        disabled={weekly.remainingQuantity <= 0}
                        onClick={() => {
                          resetDailyForm();
                          setShowCreateDaily({ planId: weekly.planId, weeklyId: weekly.id });
                        }}
                      >
                        <Plus className="h-4 w-4" /> Add Daily Plan
                      </Button>
                    </div>

                    {weekly.dailyPlans.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No daily plans created.</p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border">
                        <Table>
                          <TableHeader><TableRow>
                            <TableHead>Date</TableHead><TableHead>Day</TableHead><TableHead>Target</TableHead>
                            <TableHead>Completed</TableHead><TableHead>Constraint</TableHead><TableHead>Status</TableHead><TableHead>Action</TableHead>
                          </TableRow></TableHeader>
                          <TableBody>
                            {weekly.dailyPlans.map(daily => (
                              <TableRow key={daily.id}>
                                <TableCell>{daily.date}</TableCell>
                                <TableCell>{DAY_NAMES[daily.dayNumber - 1]}</TableCell>
                                <TableCell>{daily.plannedQuantity} {daily.unit}</TableCell>
                                <TableCell>{daily.completedQuantity ?? '—'}</TableCell>
                                <TableCell>{daily.constraintLog || daily.constraint || '—'}</TableCell>
                                <TableCell><StatusBadge status={daily.status} /></TableCell>
                                <TableCell>
                                  {daily.status === 'pending' && (
                                    <Button size="sm" variant="outline" onClick={() =>
                                      forwardFlatDailyToSupervisor(projectId, selectedFlat.id, weekly.planId, weekly.id, daily.id)
                                    }>
                                      <Send className="h-3 w-3" /> Forward
                                    </Button>
                                  )}
                                  {daily.status === 'logged' && (
                                    <div className="flex min-w-[250px] gap-2">
                                      <Select
                                        value={engineerConstraints[daily.id] || ''}
                                        onValueChange={value => setEngineerConstraints(previous => ({ ...previous, [daily.id]: value }))}
                                      >
                                        <SelectTrigger><SelectValue placeholder="Constraint log" /></SelectTrigger>
                                        <SelectContent>{CONSTRAINTS.map(item => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
                                      </Select>
                                      <Button size="sm" onClick={() => {
                                        submitFlatDailyTarget(
                                          projectId,
                                          selectedFlat.id,
                                          weekly.planId,
                                          weekly.id,
                                          daily.id,
                                          engineerConstraints[daily.id] || '',
                                        );
                                      }}>
                                        Submit
                                      </Button>
                                    </div>
                                  )}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {selectedFlat && role === 'supervisor' && (
        <div className="space-y-3">
          <h3 className="font-semibold">Flat Daily Task Logs</h3>
          {flatDailyPlans.filter(daily => daily.status === 'forwarded' || daily.status === 'logged').length === 0 ? (
            <Card className="border-dashed"><CardContent className="py-10 text-center text-sm text-muted-foreground">No flat daily tasks forwarded to the supervisor.</CardContent></Card>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Plan / Activity</TableHead><TableHead>Date</TableHead><TableHead>Target</TableHead>
                  <TableHead>Completed</TableHead><TableHead>ROV / Note</TableHead><TableHead>Status</TableHead><TableHead>Action</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {flatDailyPlans
                    .filter(daily => daily.status === 'forwarded' || daily.status === 'logged')
                    .map(daily => {
                      const row = supervisorRows[daily.id] || { quantity: '', note: '' };
                      return (
                        <TableRow key={daily.id}>
                          <TableCell>
                            <p className="font-medium">{daily.tradeActivity}</p>
                            <p className="text-xs text-muted-foreground">{daily.planName} · Week {daily.weekNumber}</p>
                          </TableCell>
                          <TableCell>{daily.date}</TableCell>
                          <TableCell>{daily.plannedQuantity} {daily.unit}</TableCell>
                          <TableCell>
                            {daily.status === 'forwarded' ? (
                              <Input
                                type="number"
                                min={0}
                                max={daily.plannedQuantity}
                                value={row.quantity}
                                onChange={event => setSupervisorRows(previous => ({
                                  ...previous,
                                  [daily.id]: { ...row, quantity: event.target.value },
                                }))}
                                className="w-24"
                              />
                            ) : `${daily.completedQuantity ?? 0} ${daily.unit}`}
                          </TableCell>
                          <TableCell>
                            {daily.status === 'forwarded' ? (
                              <Input
                                value={row.note}
                                onChange={event => setSupervisorRows(previous => ({
                                  ...previous,
                                  [daily.id]: { ...row, note: event.target.value },
                                }))}
                                placeholder="Required for shortfall"
                                className="min-w-[210px]"
                              />
                            ) : daily.supervisorNote || '—'}
                          </TableCell>
                          <TableCell><StatusBadge status={daily.status} /></TableCell>
                          <TableCell>
                            {daily.status === 'forwarded' && (
                              <Button size="sm" onClick={() => handleSupervisorLog(daily)}>Log Target</Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}

      <CreateFlatDialog
        open={showCreateFlat}
        onOpenChange={setShowCreateFlat}
        tower={tower}
        setTower={setTower}
        floor={floor}
        setFloor={setFloor}
        flatNumber={flatNumber}
        setFlatNumber={setFlatNumber}
        flatType={flatType}
        setFlatType={setFlatType}
        area={area}
        setArea={setArea}
        onCreate={handleCreateFlat}
      />

      <Dialog open={showCreatePlan} onOpenChange={setShowCreatePlan}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
          <DialogHeader><DialogTitle>Create Flat Six-Week Plan</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label>Plan Name</Label>
                <Input value={planName} onChange={event => setPlanName(event.target.value)} placeholder="Flat finishing plan" className="mt-1" />
              </div>
              <div>
                <Label>Start Date</Label>
                <Input type="date" value={planStartDate} onChange={event => setPlanStartDate(event.target.value)} className="mt-1" />
              </div>
              <div>
                <Label>End Date</Label>
                <Input type="date" value={planEndDate} readOnly className="mt-1 bg-muted" />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Flat Activities</p>
                  <p className="text-xs text-muted-foreground">No floor-unit selection is required because this plan belongs to one flat.</p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={addPlanActivityRow}>
                  <Plus className="h-4 w-4" /> Activity
                </Button>
              </div>

              {planActivities.map((activity, index) => (
                <div key={activity.id} className="rounded-lg border p-3">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-sm font-semibold">Activity {index + 1}</p>
                    {planActivities.length > 1 && (
                      <Button type="button" variant="ghost" size="icon" onClick={() => removePlanActivityRow(index)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <Label>Category</Label>
                      <Select value={activity.category} onValueChange={value => updatePlanActivity(index, 'category', value)}>
                        <SelectTrigger className="mt-1"><SelectValue placeholder="Select category" /></SelectTrigger>
                        <SelectContent>{CATEGORIES.map(item => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Contractor</Label>
                      <Select value={activity.contractorId} onValueChange={value => updatePlanActivity(index, 'contractorId', value)}>
                        <SelectTrigger className="mt-1"><SelectValue placeholder="Select contractor" /></SelectTrigger>
                        <SelectContent>{contractors.map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Trade</Label>
                      <Select value={activity.trade} onValueChange={value => updatePlanActivity(index, 'trade', value)}>
                        <SelectTrigger className="mt-1"><SelectValue placeholder="Select trade" /></SelectTrigger>
                        <SelectContent>{TRADE_ACTIVITIES.map(item => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Trade Activity</Label>
                      <Input value={activity.tradeActivity} onChange={event => updatePlanActivity(index, 'tradeActivity', event.target.value)} placeholder="Internal plaster" className="mt-1" />
                    </div>
                    <div>
                      <Label>Unit</Label>
                      <Select value={activity.unit} onValueChange={value => updatePlanActivity(index, 'unit', value)}>
                        <SelectTrigger className="mt-1"><SelectValue placeholder="Select unit" /></SelectTrigger>
                        <SelectContent>{UNITS.map(item => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Estimated Quantity</Label>
                      <Input type="number" min={1} value={activity.estimatedQuantity || ''} onChange={event => updatePlanActivity(index, 'estimatedQuantity', Number(event.target.value))} className="mt-1" />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <Button className="w-full" onClick={handleCreatePlan}>Initiate Flat Planned Activity</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(showCreateWeekly)} onOpenChange={() => setShowCreateWeekly(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle>Create Flat Sub-Week Plan</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Activity</Label>
              <Select value={weeklyActivityId} onValueChange={value => {
                setWeeklyActivityId(value);
                setWeeklyQuantity('');
              }}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Choose activity" /></SelectTrigger>
                <SelectContent>
                  {selectedPlanForWeekly?.activities.map(activity => (
                    <SelectItem key={activity.id} value={activity.id} disabled={activity.remainingQuantity <= 0}>
                      {activity.tradeActivity} · Remaining {activity.remainingQuantity} {activity.unit}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Week</Label>
                <Select value={weeklyNumber} onValueChange={setWeeklyNumber}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>{[1, 2, 3, 4, 5, 6].map(week => <SelectItem key={week} value={String(week)}>Week {week}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label>Weekly Quantity</Label>
                <Input type="number" min={1} max={selectedActivityForWeekly?.remainingQuantity} value={weeklyQuantity} onChange={event => setWeeklyQuantity(event.target.value)} className="mt-1" />
              </div>
            </div>
            <div>
              <Label>Constraint</Label>
              <Select value={weeklyConstraint} onValueChange={setWeeklyConstraint}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Select constraint (optional)" /></SelectTrigger>
                <SelectContent>{CONSTRAINTS.map(item => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <Button className="w-full" onClick={handleCreateWeekly} disabled={!weeklyActivityId || !weeklyQuantity}>
              <Plus className="h-4 w-4" /> Add Weekly Plan
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(showCreateDaily)} onOpenChange={() => setShowCreateDaily(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle>Add Flat Daily Plan</DialogTitle></DialogHeader>
          {selectedWeeklyForDaily && (
            <div className="rounded-lg border bg-muted/20 p-3 text-sm">
              <p className="font-medium">{selectedWeeklyForDaily.tradeActivity}</p>
              <p className="text-muted-foreground">
                Weekly target {selectedWeeklyForDaily.estimatedQuantity} {selectedWeeklyForDaily.unit} · Remaining {selectedWeeklyForDaily.remainingQuantity} {selectedWeeklyForDaily.unit}
              </p>
            </div>
          )}
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Day</Label>
                <Select value={dailyDay} onValueChange={setDailyDay}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>{DAY_NAMES.map((day, index) => <SelectItem key={day} value={String(index + 1)}>{day}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label>Date</Label>
                <Input type="date" value={dailyDate} onChange={event => setDailyDate(event.target.value)} className="mt-1" />
              </div>
            </div>
            <div>
              <Label>Daily Planned Quantity ({selectedWeeklyForDaily?.unit})</Label>
              <Input type="number" min={1} max={selectedWeeklyForDaily?.remainingQuantity} value={dailyQuantity} onChange={event => setDailyQuantity(event.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>Constraint</Label>
              <Select value={dailyConstraint} onValueChange={setDailyConstraint}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Select constraint (optional)" /></SelectTrigger>
                <SelectContent>{CONSTRAINTS.map(item => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Engineer Note</Label>
              <Input value={dailyNote} onChange={event => setDailyNote(event.target.value)} placeholder="Optional note" className="mt-1" />
            </div>
            <Button className="w-full" onClick={handleCreateDaily} disabled={!dailyDate || !dailyQuantity}>
              <Plus className="h-4 w-4" /> Add Daily Plan
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showTickets} onOpenChange={setShowTickets}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader><DialogTitle>Flat Recovery Tickets</DialogTitle></DialogHeader>
          <Tabs value={ticketTab} onValueChange={value => setTicketTab(value as typeof ticketTab)}>
            <TabsList>
              <TabsTrigger value="open">Open ({selectedFlatTickets.filter(ticket => ticket.status === 'open').length})</TabsTrigger>
              <TabsTrigger value="in-progress">In Progress ({selectedFlatTickets.filter(ticket => ticket.status === 'in-progress').length})</TabsTrigger>
              <TabsTrigger value="closed">Closed ({selectedFlatTickets.filter(ticket => ticket.status === 'closed').length})</TabsTrigger>
            </TabsList>
            {(['open', 'in-progress', 'closed'] as const).map(status => (
              <TabsContent key={status} value={status} className="space-y-3">
                {selectedFlatTickets.filter(ticket => ticket.status === status).length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">No {status} tickets.</p>
                ) : selectedFlatTickets.filter(ticket => ticket.status === status).map(ticket => (
                  <Card key={ticket.id}>
                    <CardContent className="space-y-3 pt-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold">{ticket.tradeName}</p>
                          <p className="text-xs text-muted-foreground">{ticket.recoveryId} · {ticket.date}</p>
                        </div>
                        <StatusBadge status={ticket.status} />
                      </div>
                      <div className="grid gap-2 text-sm sm:grid-cols-3">
                        <div className="rounded border p-2">Target: <strong>{ticket.targetQuantity} {ticket.unit}</strong></div>
                        <div className="rounded border p-2">Completed: <strong>{ticket.completedQuantity} {ticket.unit}</strong></div>
                        <div className="rounded border p-2">Shortfall: <strong>{ticket.shortfallQuantity} {ticket.unit}</strong></div>
                      </div>
                      <p className="text-sm"><span className="text-muted-foreground">ROV:</span> {ticket.rov || '—'}</p>
                      {status !== 'closed' && (
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <Label>Recovery Deadline</Label>
                            <Input type="date" value={ticket.recoveryDeadline || ''} onChange={event => updateFlatTicket(ticket.id, { recoveryDeadline: event.target.value })} className="mt-1" />
                          </div>
                          <div>
                            <Label>Contractor Statement</Label>
                            <Textarea value={ticket.contractorStatement || ''} onChange={event => updateFlatTicket(ticket.id, { contractorStatement: event.target.value })} className="mt-1" />
                          </div>
                        </div>
                      )}
                      <div className="flex justify-end gap-2">
                        {status === 'open' && <Button variant="outline" size="sm" onClick={() => updateFlatTicket(ticket.id, { status: 'in-progress' })}>Start Recovery</Button>}
                        {status === 'in-progress' && <Button size="sm" onClick={() => updateFlatTicket(ticket.id, { status: 'closed' })}>Close Ticket</Button>}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </TabsContent>
            ))}
          </Tabs>
        </DialogContent>
      </Dialog>
    </div>
  );
};

interface CreateFlatDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tower: string;
  setTower: (value: string) => void;
  floor: string;
  setFloor: (value: string) => void;
  flatNumber: string;
  setFlatNumber: (value: string) => void;
  flatType: string;
  setFlatType: (value: string) => void;
  area: string;
  setArea: (value: string) => void;
  onCreate: () => void;
}

const CreateFlatDialog = ({
  open,
  onOpenChange,
  tower,
  setTower,
  floor,
  setFloor,
  flatNumber,
  setFlatNumber,
  flatType,
  setFlatType,
  area,
  setArea,
  onCreate,
}: CreateFlatDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader><DialogTitle>Add Flat</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Tower</Label><Input value={tower} onChange={event => setTower(event.target.value)} placeholder="Tower A" className="mt-1" /></div>
          <div><Label>Floor</Label><Input value={floor} onChange={event => setFloor(event.target.value)} placeholder="5th Floor" className="mt-1" /></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Flat Number</Label><Input value={flatNumber} onChange={event => setFlatNumber(event.target.value)} placeholder="A-501" className="mt-1" /></div>
          <div><Label>Flat Type</Label><Input value={flatType} onChange={event => setFlatType(event.target.value)} placeholder="2 BHK" className="mt-1" /></div>
        </div>
        <div><Label>Area (sq. ft.)</Label><Input type="number" min={0} value={area} onChange={event => setArea(event.target.value)} className="mt-1" /></div>
        <Button className="w-full" onClick={onCreate} disabled={!tower.trim() || !floor.trim() || !flatNumber.trim()}>
          <Plus className="h-4 w-4" /> Add Flat
        </Button>
      </div>
    </DialogContent>
  </Dialog>
);

interface AdminFlatPlansProps {
  flat: FlatConstruction;
  tickets: import('@/types/planner').FlatTicket[];
  contractors: ReturnType<typeof useAppContext>['contractors'];
  expandedPlanId: string | null;
  setExpandedPlanId: (id: string | null) => void;
  expandedWeeklyId: string | null;
  setExpandedWeeklyId: (id: string | null) => void;
  onCreateWeekly: (planId: string) => void;
  onAssignWeekly: (planId: string, weeklyId: string) => void;
  onConfirmDaily: (planId: string, weeklyId: string, dailyId: string) => void;
  getContractorName: (id: string) => string;
}

const AdminFlatPlans = ({
  flat,
  tickets,
  expandedPlanId,
  setExpandedPlanId,
  expandedWeeklyId,
  setExpandedWeeklyId,
  onCreateWeekly,
  onAssignWeekly,
  onConfirmDaily,
  getContractorName,
}: AdminFlatPlansProps) => (
  <div className="space-y-4">
    {flat.sixWeekPlans.length === 0 ? (
      <Card className="border-dashed"><CardContent className="py-10 text-center text-sm text-muted-foreground">No six-week plan created for this flat.</CardContent></Card>
    ) : flat.sixWeekPlans.map(plan => (
      <Card key={plan.id}>
        <CardHeader className="cursor-pointer pb-2" onClick={() => setExpandedPlanId(expandedPlanId === plan.id ? null : plan.id)}>
          <CardTitle className="flex items-center justify-between text-base">
            <span className="flex items-center gap-2">
              {expandedPlanId === plan.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              {plan.name}
            </span>
            <span className="text-xs font-normal text-muted-foreground">{plan.startDate} → {plan.endDate}</span>
          </CardTitle>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span>{plan.activities.length} activities</span>
            <span>{plan.weeklyPlans.length} weekly plans</span>
            <span>{calculatePlanProgress(plan)}% confirmed progress</span>
          </div>
        </CardHeader>

        {expandedPlanId === plan.id && (
          <CardContent className="space-y-4">
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Activity</TableHead><TableHead>Category</TableHead><TableHead>Contractor</TableHead>
                  <TableHead>Trade</TableHead><TableHead>Unit</TableHead><TableHead>Estimated</TableHead><TableHead>Unallocated</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {plan.activities.map(activity => (
                    <TableRow key={activity.id}>
                      <TableCell className="font-medium">{activity.tradeActivity}</TableCell>
                      <TableCell>{activity.category}</TableCell>
                      <TableCell>{getContractorName(activity.contractorId)}</TableCell>
                      <TableCell>{activity.trade}</TableCell>
                      <TableCell>{activity.unit}</TableCell>
                      <TableCell>{activity.estimatedQuantity}</TableCell>
                      <TableCell>{activity.remainingQuantity}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex justify-end">
              <Button size="sm" onClick={() => onCreateWeekly(plan.id)} disabled={!plan.activities.some(activity => activity.remainingQuantity > 0)}>
                <Plus className="h-4 w-4" /> Sub-Week Plan
              </Button>
            </div>

            {plan.weeklyPlans.length > 0 && (
              <div className="space-y-2">
                {plan.weeklyPlans.map(weekly => (
                  <div key={weekly.id} className="rounded-lg border">
                    <div
                      className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-3 hover:bg-muted/30"
                      onClick={() => setExpandedWeeklyId(expandedWeeklyId === weekly.id ? null : weekly.id)}
                    >
                      <div className="flex items-center gap-2">
                        {expandedWeeklyId === weekly.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        <div>
                          <p className="font-medium">Week {weekly.weekNumber}: {weekly.tradeActivity}</p>
                          <p className="text-xs text-muted-foreground">{weekly.taskId} · {weekly.estimatedQuantity} {weekly.unit}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={weekly.status} />
                        {!weekly.assignedToEngineer && (
                          <Button size="sm" onClick={event => {
                            event.stopPropagation();
                            onAssignWeekly(plan.id, weekly.id);
                          }}>
                            <Send className="h-3 w-3" /> Assign Engineer
                          </Button>
                        )}
                      </div>
                    </div>

                    {expandedWeeklyId === weekly.id && (
                      <div className="border-t p-3">
                        {weekly.dailyPlans.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No daily plans added by the engineer.</p>
                        ) : (
                          <div className="overflow-x-auto">
                            <Table>
                              <TableHeader><TableRow>
                                <TableHead>Date</TableHead><TableHead>Target</TableHead><TableHead>Completed</TableHead>
                                <TableHead>ROV / Constraint</TableHead><TableHead>Status</TableHead><TableHead>Action</TableHead>
                              </TableRow></TableHeader>
                              <TableBody>
                                {weekly.dailyPlans.map(daily => (
                                  <TableRow key={daily.id}>
                                    <TableCell>{daily.date}</TableCell>
                                    <TableCell>{daily.plannedQuantity} {daily.unit}</TableCell>
                                    <TableCell>{daily.completedQuantity ?? '—'}</TableCell>
                                    <TableCell>{daily.constraintLog || daily.supervisorNote || daily.constraint || '—'}</TableCell>
                                    <TableCell><StatusBadge status={daily.status} /></TableCell>
                                    <TableCell>
                                      {daily.status === 'submitted' && (
                                        <Button size="sm" onClick={() => onConfirmDaily(plan.id, weekly.id, daily.id)}>
                                          <Check className="h-3 w-3" /> Confirm
                                        </Button>
                                      )}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        )}
      </Card>
    ))}

    {tickets.length > 0 && (
      <Card>
        <CardHeader><CardTitle className="text-base">Flat Recovery Tickets ({tickets.length})</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Ticket</TableHead><TableHead>Activity</TableHead><TableHead>Date</TableHead>
                <TableHead>Target</TableHead><TableHead>Completed</TableHead><TableHead>Shortfall</TableHead><TableHead>Status</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {tickets.map(ticket => (
                  <TableRow key={ticket.id}>
                    <TableCell>{ticket.recoveryId}</TableCell>
                    <TableCell>{ticket.tradeName}</TableCell>
                    <TableCell>{ticket.date}</TableCell>
                    <TableCell>{ticket.targetQuantity} {ticket.unit}</TableCell>
                    <TableCell>{ticket.completedQuantity} {ticket.unit}</TableCell>
                    <TableCell>{ticket.shortfallQuantity} {ticket.unit}</TableCell>
                    <TableCell><StatusBadge status={ticket.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    )}
  </div>
);

export default FlatTrackingTab;
