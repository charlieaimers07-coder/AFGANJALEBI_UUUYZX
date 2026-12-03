
import { useEffect, useMemo, useState } from 'react';
import {
  Activity, Check, ChevronLeft, ChevronRight, Flame, Target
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

  const monthDays = Array.from(
    { length: daysInMonth },
    (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1)
  );

  const isCurrentMonth =
    month.getFullYear() === today.getFullYear() &&
    month.getMonth() === today.getMonth();

  const completedToday = records[todayKey] || [];

  const monthStats = useMemo(() => {
    const possible = daysInMonth * HABITS.length;

    const completed = monthDays.reduce(
      (sum, day) =>
        sum + (records[dateKey(day)] || []).length,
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
    setMonth(
      current =>
        new Date(
          current.getFullYear(),
          current.getMonth() + offset,
          1
        )
    );
  };

  return (
    <section className="max-w-5xl mx-auto w-full rounded-2xl border border-orange-900/60 bg-[#1b0b05]/95 p-4 sm:p-6 text-left shadow-xl backdrop-blur-md">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <div className="flex items-center gap-2 text-amber-400 font-mono text-[10px] tracking-[0.2em]">
            <Target className="w-3.5 h-3.5" />
            DAILY DISCIPLINE
          </div>

          <h2 className="font-cinzel text-xl sm:text-2xl font-bold text-white mt-1">
            Build your consistency
          </h2>

          <p className="text-xs text-zinc-400 mt-1">
            Small steps, repeated every day.
          </p>
        </div>

        <div className="rounded-xl border border-orange-900/60 bg-black/30 px-4 py-2 text-right">
          <div className="text-2xl font-cinzel font-bold text-amber-400">
            {completedToday.length}/{HABITS.length}
          </div>
          <div className="text-[10px] text-zinc-400 font-mono">
            TODAY'S HABITS
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-[0.9fr_1.1fr] gap-4">

        {/* Daily Habits */}
        <div className="rounded-xl border border-orange-950 bg-black/25 p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="font-mono text-xs text-zinc-300">
              TODAY · {today.toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
              })}
            </div>
            <Flame className="w-4 h-4 text-orange-400" />
          </div>

          <div className="space-y-2">
            {HABITS.map(habit => {
              const checked = completedToday.includes(habit.id);

              return (
                <button
                  key={habit.id}
                  onClick={() => toggleHabit(habit.id)}
                  className={`w-full flex items-center gap-3 rounded-lg border px-3 py-3 text-left transition-colors ${
                    checked
                      ? 'border-amber-500/60 bg-orange-950/50 text-amber-200'
                      : 'border-zinc-800 bg-zinc-950/50 text-zinc-300 hover:border-orange-700/70'
                  }`}
                >
                  <span className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                    checked
                      ? 'border-amber-400 bg-amber-400 text-black'
                      : 'border-zinc-600'
                  }`}>
                    {checked && <Check className="w-3.5 h-3.5" />}
                  </span>

                  <span className="text-sm">{habit.label}</span>

                  {checked && (
                    <span className="ml-auto text-[9px] font-mono tracking-wider text-amber-400">
                      DONE
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <p className="text-[10px] text-zinc-500 mt-3">
            Progress is saved in this browser on this device.
          </p>
        </div>

        {/* Monthly Overview */}
        <div className="rounded-xl border border-orange-950 bg-black/25 p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="font-mono text-xs text-zinc-300">
              MONTHLY OVERVIEW
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => changeMonth(-1)}
                aria-label="Previous month"
                className="p-1 rounded border border-zinc-800 text-zinc-400 hover:text-amber-300"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <span className="min-w-28 text-center text-xs font-semibold text-amber-300">
                {monthLabel(month)}
              </span>

              <button
                onClick={() => changeMonth(1)}
                disabled={
                  month.getFullYear() > today.getFullYear() ||
                  (month.getFullYear() === today.getFullYear() &&
                    month.getMonth() >= today.getMonth())
                }
                aria-label="Next month"
                className="p-1 rounded border border-zinc-800 text-zinc-400 hover:text-amber-300 disabled:opacity-30"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center mb-1">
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

          <div className="grid grid-cols-7 gap-1">
            {Array.from(
              { length: firstWeekday },
              (_, i) => <span key={`blank-${i}`} />
            )}

            {monthDays.map(day => {
              const count = (records[dateKey(day)] || []).length;
              const todayCell = dateKey(day) === todayKey;

              const intensity =
                count === 0
                  ? 'bg-zinc-900/80 border-zinc-800'
                  : count === 1
                  ? 'bg-orange-950 border-orange-900'
                  : count <= 3
                  ? 'bg-orange-800/80 border-orange-700'
                  : 'bg-amber-400 border-amber-300 text-black';

              return (
                <div
                  key={dateKey(day)}
                  title={`${dateKey(day)} · ${count}/${HABITS.length} habits`}
                  className={`aspect-square rounded-md border flex items-center justify-center text-[10px] ${intensity} ${
                    todayCell ? 'ring-1 ring-amber-300' : ''
                  }`}
                >
                  {day.getDate()}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-2 mt-4">
            <div className="rounded-lg bg-zinc-950/70 p-2">
              <div className="text-lg font-cinzel font-bold text-amber-400">
                {monthStats.consistency}%
              </div>
              <div className="text-[9px] text-zinc-500">Consistency</div>
            </div>

            <div className="rounded-lg bg-zinc-950/70 p-2">
              <div className="text-lg font-cinzel font-bold text-amber-400">
                {monthStats.activeDays}
              </div>
              <div className="text-[9px] text-zinc-500">Active days</div>
            </div>

            <div className="rounded-lg bg-zinc-950/70 p-2">
              <div className="text-lg font-cinzel font-bold text-amber-400">
                {monthStats.completed}
              </div>
              <div className="text-[9px] text-zinc-500">Habits done</div>
            </div>
          </div>
        </div>
      </div>

      {/* Consistency Graph */}
      <div className="mt-4 rounded-xl border border-orange-950 bg-black/25 p-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 text-xs font-mono text-zinc-300">
            <Activity className="w-3.5 h-3.5 text-amber-400" />
            CONSISTENCY ANALYSIS
          </div>

          <span className="text-[10px] text-zinc-500">
            Daily completion · {monthLabel(month)}
          </span>
        </div>

        <svg
          viewBox="0 0 300 100"
          role="img"
          aria-label="Daily habit completion graph"
          className="w-full h-24 overflow-visible"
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
            fill="#f97316"
            fillOpacity="0.12"
          />

          <path
            d={graphPath}
            fill="none"
            stroke="#fbbf24"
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
              fill="#fdba74"
            />
          ))}
        </svg>

        <div className="flex justify-between text-[9px] text-zinc-600 font-mono">
          <span>1</span>
          <span>DAY OF MONTH</span>
          <span>{daysInMonth}</span>
        </div>
      </div>
    </section>
  );
};
