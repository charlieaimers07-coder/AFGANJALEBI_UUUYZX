
import { useEffect, useMemo, useState } from 'react';
import {
  Activity, Check, ChevronLeft, ChevronRight, Flame, Target, Plus, X
} from 'lucide-react';

type Habit = { id: string; label: string };

const HABITS: Habit[] = [
  { id: 'study', label: 'Study session' },
  { id: 'lecture', label: 'Watch lectures' },
  { id: 'revision', label: 'Revision' },
  { id: 'practice', label: 'Practice questions' },
];

const pad = (n: number) => String(n).padStart(2, '0');

const dateKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const monthLabel = (date: Date) =>
  date.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

interface HabitTrackerProps {
  userId?: string;
}

export const HabitTracker = ({
  userId = 'local',
}: HabitTrackerProps) => {
  const storageKey = `LEO_habits_${userId}`;

  const [records, setRecords] = useState<Record<string, string[]>>({});
  const [loaded, setLoaded] = useState(false);

  // Custom tasks exist only in React state. They are never written to localStorage or Supabase.
  const [customTasks, setCustomTasks] = useState<Habit[]>([]);
  const [customCompleted, setCustomCompleted] = useState<string[]>([]);
  const [newTaskLabel, setNewTaskLabel] = useState('');

  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );

  const today = new Date();
  const todayKey = dateKey(today);

  useEffect(() => {
    setLoaded(false);

    try {
      const saved = localStorage.getItem(storageKey);
      setRecords(saved ? JSON.parse(saved) : {});
    } catch {
      setRecords({});
    }

    setLoaded(true);
  }, [storageKey]);

  useEffect(() => {
    if (!loaded) return;

    try {
      localStorage.setItem(storageKey, JSON.stringify(records));
    } catch {
      // Browser storage unavailable.
    }
  }, [records, storageKey, loaded]);

  const daysInMonth = new Date(
    month.getFullYear(),
    month.getMonth() + 1,
    0
  ).getDate();

  const firstWeekday = new Date(
    month.getFullYear(),
    month.getMonth(),
    1
  ).getDay();

  const monthDays = useMemo(
    () =>
      Array.from(
        { length: daysInMonth },
        (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1)
      ),
    [month, daysInMonth]
  );

  const completedToday = records[todayKey] || [];
  const totalTodayTasks = HABITS.length + customTasks.length;
  const completedTodayCount = completedToday.length + customCompleted.length;

  const monthStats = useMemo(() => {
    const possible = daysInMonth * HABITS.length;

    const completed = monthDays.reduce(
      (sum, day) => sum + (records[dateKey(day)] || []).length,
      0
    );

    const activeDays = monthDays.filter(
      day => (records[dateKey(day)] || []).length > 0
    ).length;

    return {
      completed,
      activeDays,
      consistency: possible
        ? Math.round((completed / possible) * 100)
        : 0,
    };
  }, [daysInMonth, monthDays, records]);

  const graphPoints = monthDays.map((day, index) => {
    const rate =
      ((records[dateKey(day)] || []).length / HABITS.length) * 100;

    return {
      x: 12 + (index * 276) / Math.max(1, daysInMonth - 1),
      y: 82 - rate * 0.62,
    };
  });

  const graphPath = graphPoints
    .map(
      (point, index) =>
        `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`
    )
    .join(' ');

  const addCustomTask = () => {
    const label = newTaskLabel.trim();
    if (!label) return;

    const task = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      label,
    };

    setCustomTasks(previous => [...previous, task]);
    setNewTaskLabel('');
  };

  const toggleCustomTask = (taskId: string) => {
    setCustomCompleted(previous =>
      previous.includes(taskId)
        ? previous.filter(id => id !== taskId)
        : [...previous, taskId]
    );
  };

  const removeCustomTask = (taskId: string) => {
    setCustomTasks(previous => previous.filter(task => task.id !== taskId));
    setCustomCompleted(previous => previous.filter(id => id !== taskId));
  };

  const toggleHabit = (habitId: string) => {
    setRecords(previous => {
      const current = previous[todayKey] || [];

      const next = current.includes(habitId)
        ? current.filter(id => id !== habitId)
        : [...current, habitId];

      return {
        ...previous,
        [todayKey]: next,
      };
    });
  };

  const changeMonth = (offset: number) => {
    setMonth(current =>
      new Date(
        current.getFullYear(),
        current.getMonth() + offset,
        1
      )
    );
  };

  const isCurrentMonth =
    month.getFullYear() === today.getFullYear() &&
    month.getMonth() === today.getMonth();

  const isFutureMonth =
    month.getFullYear() > today.getFullYear() ||
    (month.getFullYear() === today.getFullYear() &&
      month.getMonth() > today.getMonth());

  return (
    <section className="max-w-4xl mx-auto w-full rounded-xl border border-orange-900/45 bg-[var(--leo-surface-alt)]/65 p-3 sm:p-4 text-left shadow-xl backdrop-blur-sm">

      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">

        <div>
          <div className="flex items-center gap-1.5 text-amber-400 font-mono text-[9px] tracking-[0.2em]">
            <Target className="w-3 h-3" />
            DAILY DISCIPLINE
          </div>

          <h2 className="font-cinzel text-lg sm:text-xl font-bold text-white mt-0.5">
            Build your consistency
          </h2>

          <p className="text-[10px] text-zinc-500 mt-0.5">
            Small steps, repeated every day.
          </p>
        </div>

        <div className="rounded-lg border border-orange-900/50 bg-black/25 px-3 py-1.5 text-right">
          <div className="text-xl font-cinzel font-bold text-amber-400">
            {completedTodayCount}/{totalTodayTasks}
          </div>
          <div className="text-[9px] text-zinc-500 font-mono">
            TODAY'S TASKS
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-[0.9fr_1.1fr] gap-3">

        {/* Daily Habits */}
        <div className="rounded-lg border border-orange-950/65 bg-black/10 p-3">

          <div className="flex items-center justify-between mb-2">
            <div className="font-mono text-[10px] text-zinc-300">
              TODAY · {today.toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
              })}
            </div>

            <Flame className="w-3.5 h-3.5 text-orange-400" />
          </div>

          <div className="space-y-1.5">
            {HABITS.map(habit => {
              const checked = completedToday.includes(habit.id);

              return (
                <button
                  key={habit.id}
                  onClick={() => toggleHabit(habit.id)}
                  className={`w-full flex items-center gap-2.5 rounded-md border px-2.5 py-2 text-left transition-all ${
                    checked
                      ? 'border-amber-500/50 bg-orange-950/40 text-amber-200'
                      : 'border-zinc-800/80 bg-zinc-950/30 text-zinc-300 hover:border-orange-700/70'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded flex items-center justify-center border ${
                      checked
                        ? 'border-amber-400 bg-amber-400 text-black'
                        : 'border-zinc-600'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3" />}
                  </span>

                  <span className="text-xs">{habit.label}</span>

                  {checked && (
                    <span className="ml-auto text-[8px] font-mono tracking-wider text-amber-400">
                      DONE
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {customTasks.length > 0 && (
            <div className="space-y-1.5 mt-2 pt-2 border-t border-orange-950/60">
              <div className="text-[9px] font-mono tracking-wider text-amber-400/80">YOUR CUSTOM TASKS · SESSION ONLY</div>
              {customTasks.map(task => {
                const checked = customCompleted.includes(task.id);
                return (
                  <div key={task.id} className={`flex items-center gap-2 rounded-md border px-2.5 py-2 transition-all ${checked ? 'border-amber-500/50 bg-orange-950/30 text-amber-200' : 'border-zinc-800/70 bg-zinc-950/20 text-zinc-300'}`}>
                    <button type="button" onClick={() => toggleCustomTask(task.id)} aria-label={`Mark ${task.label} ${checked ? 'incomplete' : 'complete'}`} className={`w-4 h-4 shrink-0 rounded flex items-center justify-center border ${checked ? 'border-amber-400 bg-amber-400 text-black' : 'border-zinc-600'}`}>
                      {checked && <Check className="w-3 h-3" />}
                    </button>
                    <span className={`text-xs flex-1 min-w-0 break-words ${checked ? 'line-through opacity-70' : ''}`}>{task.label}</span>
                    <button type="button" onClick={() => removeCustomTask(task.id)} aria-label={`Remove ${task.label}`} className="p-1 text-zinc-500 hover:text-red-300" title="Remove task">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <form onSubmit={event => { event.preventDefault(); addCustomTask(); }} className="flex gap-1.5 mt-2">
            <input
              value={newTaskLabel}
              onChange={event => setNewTaskLabel(event.target.value)}
              placeholder="Add a new task..."
              aria-label="New task name"
              maxLength={80}
              className="min-w-0 flex-1 rounded-md border border-orange-950/70 bg-black/25 px-2.5 py-2 text-xs text-white placeholder:text-zinc-600 outline-none focus:border-amber-500/60"
            />
            <button type="submit" disabled={!newTaskLabel.trim()} className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-[10px] font-semibold text-amber-300 transition hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-40">
              <Plus className="w-3 h-3" /> Add
            </button>
          </form>

          <p className="text-[9px] text-zinc-500/90 mt-2">
            Built-in habit progress is saved in this browser. Custom tasks stay in this session only and are not uploaded or stored.
          </p>
        </div>

        {/* Monthly Overview */}
        <div className="rounded-lg border border-orange-950/65 bg-black/10 p-3">

          <div className="flex items-center justify-between gap-1 mb-2">

            <div className="font-mono text-[10px] text-zinc-300">
              MONTHLY OVERVIEW
            </div>

            <div className="flex items-center gap-1.5">

              <button
                onClick={() => changeMonth(-1)}
                aria-label="Previous month"
                className="p-1 rounded text-zinc-400 hover:text-amber-300 hover:bg-orange-950/40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <span className="min-w-24 text-center text-[10px] font-semibold text-amber-300">
                {monthLabel(month)}
              </span>

              <button
                onClick={() => changeMonth(1)}
                disabled={isFutureMonth}
                aria-label="Next month"
                className="p-1 rounded text-zinc-400 hover:text-amber-300 disabled:opacity-30"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

            </div>
          </div>

          {/* Weekdays */}
          <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(
              (day, i) => (
                <span
                  key={`${day}-${i}`}
                  className="text-[9px] text-zinc-500 py-1"
                >
                  {day}
                </span>
              )
            )}
          </div>

          {/* Calendar - no individual date background boxes */}
          <div className="grid grid-cols-7 gap-y-1 gap-x-0.5">

            {Array.from(
              { length: firstWeekday },
              (_, i) => <span key={`blank-${i}`} />
            )}

            {monthDays.map(day => {
              const count = (records[dateKey(day)] || []).length;
              const todayCell = dateKey(day) === todayKey;
              const fullyCompleted = count === HABITS.length;
              const partiallyCompleted = count > 0 && !fullyCompleted;

              return (
                <div
                  key={dateKey(day)}
                  title={`${dateKey(day)} · ${count}/${HABITS.length} habits`}
                  className={`relative aspect-square min-h-7 flex items-center justify-center text-[10px] font-mono transition-all ${
                    fullyCompleted
                      ? 'text-orange-300'
                      : partiallyCompleted
                      ? 'text-amber-400'
                      : 'text-zinc-500'
                  } ${
                    todayCell
                      ? 'ring-1 ring-amber-400/70 rounded-full'
                      : ''
                  }`}
                >

                  {fullyCompleted ? (
                    <span className="relative flex items-center justify-center w-full h-full">
                      <Flame
                        className="absolute w-7 h-7 text-orange-500 fill-orange-500/30 animate-pulse drop-shadow-[0_0_7px_color-mix(in_srgb,_var(--leo-accent)_90%,_transparent)]"
                        strokeWidth={1.5}
                      />

                      <span className="relative z-10 text-[9px] font-bold text-white drop-shadow-[0_0_4px_color-mix(in_srgb,_var(--leo-accent)_100%,_transparent)]">
                        {day.getDate()}
                      </span>
                    </span>
                  ) : (
                    <span className={`relative ${
                      partiallyCompleted
                        ? 'font-bold'
                        : ''
                    }`}>
                      {day.getDate()}

                      {partiallyCompleted && (
                        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-orange-400" />
                      )}
                    </span>
                  )}

                </div>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex items-center justify-center gap-3 mt-2 text-[8px] text-zinc-500">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-600" />
              No activity
            </span>

            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              Partial
            </span>

            <span className="flex items-center gap-1">
              <Flame className="w-3 h-3 text-orange-500" />
              All complete
            </span>
          </div>

          {/* Monthly Statistics */}
          <div className="grid grid-cols-3 gap-1.5 mt-3">

            <div className="rounded-md bg-zinc-950/50 p-1.5">
              <div className="text-base font-cinzel font-bold text-amber-400">
                {monthStats.consistency}%
              </div>
              <div className="text-[8px] text-zinc-500">
                Consistency
              </div>
            </div>

            <div className="rounded-md bg-zinc-950/50 p-1.5">
              <div className="text-base font-cinzel font-bold text-amber-400">
                {monthStats.activeDays}
              </div>
              <div className="text-[8px] text-zinc-500">
                Active days
              </div>
            </div>

            <div className="rounded-md bg-zinc-950/50 p-1.5">
              <div className="text-base font-cinzel font-bold text-amber-400">
                {monthStats.completed}
              </div>
              <div className="text-[8px] text-zinc-500">
                Habits done
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Consistency Graph */}
      <div className="mt-3 rounded-lg border border-orange-950/80 bg-black/20 p-3">

        <div className="flex items-center justify-between gap-2 mb-1.5">

          <div className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-300">
            <Activity className="w-3 h-3 text-amber-400" />
            CONSISTENCY ANALYSIS
          </div>

          <span className="text-[9px] text-zinc-500">
            {monthLabel(month)}
          </span>

        </div>

        <svg
          viewBox="0 0 300 100"
          role="img"
          aria-label="Daily habit completion graph"
          className="w-full h-20 overflow-visible"
        >

          {[20, 51, 82].map(y => (
            <line
              key={y}
              x1="8"
              x2="292"
              y1={y}
              y2={y}
              stroke="#ffffff"
              strokeOpacity="0.08"
              strokeDasharray="3 4"
            />
          ))}

          <path
            d={`${graphPath} L ${graphPoints[graphPoints.length - 1]?.x || 12} 82 L 12 82 Z`}
            fill="var(--leo-accent)"
            fillOpacity="0.12"
          />

          <path
            d={graphPath}
            fill="none"
            stroke="var(--leo-accent-2)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {graphPoints.map((point, i) => (
            <circle
              key={i}
              cx={point.x}
              cy={point.y}
              r="1.8"
              fill="var(--leo-accent-soft)"
            />
          ))}

        </svg>

        <div className="flex justify-between text-[8px] text-zinc-600 font-mono">
          <span>1</span>
          <span>DAY OF MONTH</span>
          <span>{daysInMonth}</span>
        </div>

      </div>

    </section>
  );
};
