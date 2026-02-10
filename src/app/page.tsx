"use client";

import {
  BellAlertIcon,
  BellSlashIcon,
  CheckCircleIcon,
  FireIcon,
  PlusCircleIcon,
  TrashIcon,
} from "@heroicons/react/24/solid";
import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

type HabitReminder = {
  enabled: boolean;
  time: string;
  lastTriggeredOn?: string;
};

type Habit = {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  completions: string[];
  reminder?: HabitReminder;
};

const STORAGE_KEY = "habit-tracker:v1";

const todayKey = () => {
  return new Date().toISOString().slice(0, 10);
};

const dateKey = (value: Date) => value.toISOString().slice(0, 10);

const subtractDays = (base: Date, days: number) => {
  const clone = new Date(base);
  clone.setDate(clone.getDate() - days);
  clone.setHours(0, 0, 0, 0);
  return clone;
};

const generateId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2, 10);
};

const currentStreak = (habit: Habit): number => {
  if (!habit.completions.length) {
    return 0;
  }
  const completionSet = new Set(habit.completions);
  let streak = 0;
  let cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  while (completionSet.has(dateKey(cursor))) {
    streak += 1;
    cursor = subtractDays(cursor, 1);
  }
  return streak;
};

const longestStreak = (habit: Habit): number => {
  const completions = Array.from(new Set(habit.completions)).sort();
  if (!completions.length) {
    return 0;
  }
  let longest = 1;
  let streak = 1;
  for (let i = 1; i < completions.length; i += 1) {
    const previous = new Date(completions[i - 1]);
    const current = new Date(completions[i]);
    const diff =
      (current.setHours(0, 0, 0, 0) - previous.setHours(0, 0, 0, 0)) /
      (1000 * 60 * 60 * 24);
    if (diff === 1) {
      streak += 1;
    } else {
      streak = 1;
    }
    longest = Math.max(longest, streak);
  }
  return longest;
};

const todayCompletionBadge = (habit: Habit) => {
  return habit.completions.includes(todayKey());
};

const startOfToday = () => {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
};

const timeToMinutes = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

export default function Home() {
  const [habits, setHabits] = useState<Habit[]>(() => {
    if (typeof window === "undefined") return [];
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    try {
      return JSON.parse(stored) as Habit[];
    } catch (error) {
      console.error("Failed to parse stored habits", error);
      return [];
    }
  });
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderTime, setReminderTime] = useState("09:00");
  const [notificationsGranted, setNotificationsGranted] = useState(() => {
    if (typeof window === "undefined" || typeof Notification === "undefined") {
      return false;
    }
    return Notification.permission === "granted";
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(habits));
  }, [habits]);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof Notification === "undefined" ||
      !notificationsGranted
    ) {
      return;
    }

    const tick = () => {
      const now = new Date();
      const currentMinutes =
        now.getHours() * 60 + now.getMinutes();
      const today = todayKey();

      setHabits((previousHabits) => {
        let changed = false;
        const next = previousHabits.map((habit) => {
          if (!habit.reminder?.enabled || !habit.reminder.time) {
            return habit;
          }
          if (habit.reminder.lastTriggeredOn === today) {
            return habit;
          }
          if (todayCompletionBadge(habit)) {
            return habit;
          }
          const reminderMinutes = timeToMinutes(habit.reminder.time);
          if (currentMinutes < reminderMinutes) {
            return habit;
          }

          changed = true;
          if (Notification.permission === "granted") {
            const notificationTitle = `Time for ${habit.name}`;
            const description =
              habit.description?.slice(0, 140) ??
              "Keep your streak alive by checking in now.";
            new Notification(notificationTitle, {
              body: description,
              tag: habit.id,
            });
          }
          return {
            ...habit,
            reminder: {
              ...habit.reminder,
              lastTriggeredOn: today,
            },
          };
        });
        return changed ? next : previousHabits;
      });
    };

    const interval = window.setInterval(tick, 60 * 1000);
    tick();
    return () => {
      window.clearInterval(interval);
    };
  }, [notificationsGranted]);

  const handleAddHabit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      return;
    }
    setHabits((previous) => [
      {
        id: generateId(),
        name: trimmed,
        description: newDescription.trim() || undefined,
        createdAt: todayKey(),
        completions: [],
        reminder: reminderEnabled
          ? {
              enabled: true,
              time: reminderTime,
            }
          : undefined,
      },
      ...previous,
    ]);
    setNewName("");
    setNewDescription("");
  };

  const handleToggleCompletion = (habit: Habit) => {
    const today = todayKey();
    const isCompletedToday = habit.completions.includes(today);
    setHabits((previous) =>
      previous.map((item) => {
        if (item.id !== habit.id) return item;
        const completions = isCompletedToday
          ? item.completions.filter((completion) => completion !== today)
          : [...new Set([...item.completions, today])];
        return {
          ...item,
          completions,
          reminder:
            isCompletedToday || !item.reminder
              ? item.reminder
              : {
                  ...item.reminder,
                  lastTriggeredOn: today,
                },
        };
      }),
    );
  };

  const handleDeleteHabit = (habitId: string) => {
    setHabits((previous) => previous.filter((habit) => habit.id !== habitId));
  };

  const handleReminderToggle = (habit: Habit) => {
    setHabits((previous) =>
      previous.map((item) => {
        if (item.id !== habit.id) return item;
        const enabled = !item.reminder?.enabled;
        return {
          ...item,
          reminder: item.reminder
            ? {
                ...item.reminder,
                enabled,
              }
            : {
                enabled,
                time: reminderTime,
              },
        };
      }),
    );
  };

  const handleReminderTimeChange = (habitId: string, time: string) => {
    setHabits((previous) =>
      previous.map((habit) => {
        if (habit.id !== habitId) return habit;
        return {
          ...habit,
          reminder: habit.reminder
            ? {
                ...habit.reminder,
                time,
                enabled: true,
                lastTriggeredOn:
                  habit.reminder.lastTriggeredOn &&
                  habit.reminder.lastTriggeredOn !== todayKey()
                    ? habit.reminder.lastTriggeredOn
                    : undefined,
              }
            : {
                enabled: true,
                time,
              },
        };
      }),
    );
  };

  const requestNotifications = async () => {
    if (typeof Notification === "undefined") return;
    if (Notification.permission === "granted") {
      setNotificationsGranted(true);
      return;
    }
    const status = await Notification.requestPermission();
    setNotificationsGranted(status === "granted");
  };

  const summary = useMemo(() => {
    const totalHabits = habits.length;
    const today = todayKey();
    const completedToday = habits.filter((habit) =>
      habit.completions.includes(today),
    ).length;
    const bestStreak = habits.reduce(
      (acc, habit) => Math.max(acc, currentStreak(habit)),
      0,
    );
    return {
      totalHabits,
      completedToday,
      bestStreak,
    };
  }, [habits]);

  const lastSevenDays = useMemo(() => {
    const today = startOfToday();
    return Array.from({ length: 7 }).map((_, index) => {
      const date = subtractDays(today, 6 - index);
      return {
        label: date.toLocaleDateString(undefined, {
          weekday: "short",
        }),
        key: dateKey(date),
      };
    });
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-8 bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 px-4 pb-16 pt-10 text-slate-100 sm:px-6">
      <header className="rounded-3xl border border-white/10 bg-white/5 p-6 shadow-xl backdrop-blur">
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-sm uppercase tracking-widest text-teal-300">
              Daily Rhythm
            </p>
            <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">
              Habit Pulse
            </h1>
            <p className="mt-2 text-sm text-slate-300 sm:text-base">
              Track daily rituals, protect your streaks, and stay on pace with
              gentle reminders built for your mobile flow.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <SummaryCard
              icon={<FireIcon className="h-5 w-5 text-orange-300" />}
              label="Current Best Streak"
              value={`${summary.bestStreak} day${summary.bestStreak === 1 ? "" : "s"}`}
            />
            <SummaryCard
              icon={<CheckCircleIcon className="h-5 w-5 text-emerald-300" />}
              label="Completed Today"
              value={`${summary.completedToday}/${summary.totalHabits}`}
            />
            <SummaryCard
              icon={<PlusCircleIcon className="h-5 w-5 text-sky-300" />}
              label="Active Habits"
              value={`${summary.totalHabits}`}
            />
          </div>
        </div>
      </header>

      <section className="rounded-3xl border border-white/10 bg-white/5 p-6 shadow-xl backdrop-blur">
        <form
          onSubmit={handleAddHabit}
          className="flex flex-col gap-5 sm:flex-row sm:flex-wrap sm:items-end"
        >
          <div className="flex-1">
            <label
              htmlFor="habit-name"
              className="text-xs uppercase tracking-wide text-slate-300"
            >
              Habit Name
            </label>
            <input
              id="habit-name"
              type="text"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="Log morning run, read 10 pages…"
              className="mt-2 w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-base text-white outline-none transition focus:border-teal-300 focus:bg-white/15"
              required
            />
          </div>

          <div className="flex-1">
            <label
              htmlFor="habit-description"
              className="text-xs uppercase tracking-wide text-slate-300"
            >
              Intention (Optional)
            </label>
            <input
              id="habit-description"
              type="text"
              value={newDescription}
              onChange={(event) => setNewDescription(event.target.value)}
              placeholder="Why does this habit matter?"
              className="mt-2 w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-base text-white outline-none transition focus:border-teal-300 focus:bg-white/15"
            />
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 sm:flex-none">
            <input
              id="reminder-enabled"
              type="checkbox"
              className="h-4 w-4 rounded border-white/40 bg-transparent outline-none ring-offset-0 focus:ring-0"
              checked={reminderEnabled}
              onChange={() => setReminderEnabled((previous) => !previous)}
            />
            <label
              htmlFor="reminder-enabled"
              className="flex items-center gap-2 text-sm text-slate-200"
            >
              <BellAlertIcon className="h-4 w-4 text-teal-300" />
              Reminder
            </label>
            <input
              type="time"
              value={reminderTime}
              onChange={(event) => setReminderTime(event.target.value)}
              className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-white outline-none focus:border-teal-300"
            />
          </div>

          <button
            type="submit"
            className="flex items-center justify-center gap-2 rounded-2xl bg-teal-400/90 px-5 py-3 text-sm font-semibold text-slate-900 shadow-lg transition hover:bg-teal-300 focus:outline-none focus:ring-2 focus:ring-teal-200 focus:ring-offset-2 focus:ring-offset-slate-900 sm:w-auto"
          >
            <PlusCircleIcon className="h-5 w-5" />
            Save Habit
          </button>
        </form>

        {typeof Notification !== "undefined" && !notificationsGranted && (
          <button
            type="button"
            onClick={requestNotifications}
            className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-teal-200 underline decoration-dotted underline-offset-4 transition hover:text-white"
          >
            <BellAlertIcon className="h-4 w-4" />
            Enable reminders on this device
          </button>
        )}
      </section>

      <section className="flex flex-col gap-4">
        {habits.length === 0 ? (
          <EmptyState />
        ) : (
          habits.map((habit) => (
            <HabitCard
              key={habit.id}
              habit={habit}
              onToggleComplete={() => handleToggleCompletion(habit)}
              onDelete={() => handleDeleteHabit(habit.id)}
              onToggleReminder={() => handleReminderToggle(habit)}
              onUpdateReminderTime={(time) =>
                handleReminderTimeChange(habit.id, time)
              }
              lastSevenDays={lastSevenDays}
            />
          ))
        )}
      </section>
    </main>
  );
}

type SummaryCardProps = {
  icon: ReactNode;
  label: string;
  value: string;
};

function SummaryCard({ icon, label, value }: SummaryCardProps) {
  return (
    <article className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10">
          {icon}
        </span>
        <div>
          <p className="text-xs uppercase tracking-wider text-slate-300">
            {label}
          </p>
          <p className="text-lg font-semibold">{value}</p>
        </div>
      </div>
    </article>
  );
}

type HabitCardProps = {
  habit: Habit;
  onToggleComplete: () => void;
  onDelete: () => void;
  onToggleReminder: () => void;
  onUpdateReminderTime: (time: string) => void;
  lastSevenDays: { label: string; key: string }[];
};

function HabitCard({
  habit,
  onToggleComplete,
  onDelete,
  onToggleReminder,
  onUpdateReminderTime,
  lastSevenDays,
}: HabitCardProps) {
  const streak = currentStreak(habit);
  const best = longestStreak(habit);
  const completedToday = todayCompletionBadge(habit);

  return (
    <article className="rounded-3xl border border-white/10 bg-white/5 p-6 shadow-xl backdrop-blur">
      <div className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-semibold">{habit.name}</h2>
              {completedToday && (
                <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-200">
                  Logged today
                </span>
              )}
            </div>
            {habit.description && (
              <p className="mt-1 text-sm text-slate-300">{habit.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-red-400/30 text-red-200 transition hover:bg-red-400/15"
          >
            <TrashIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-300">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1">
            <FireIcon className="h-4 w-4 text-orange-300" />
            {streak} day streak
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1">
            <CheckCircleIcon className="h-4 w-4 text-emerald-300" />
            Best {best}
          </span>
          <button
            type="button"
            onClick={onToggleReminder}
            className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-slate-200 transition hover:bg-white/20"
          >
            {habit.reminder?.enabled ? (
              <>
                <BellAlertIcon className="h-4 w-4 text-teal-300" />
                {habit.reminder.time}
              </>
            ) : (
              <>
                <BellSlashIcon className="h-4 w-4 text-slate-300" />
                Reminder off
              </>
            )}
          </button>
          {habit.reminder?.enabled && (
            <label className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-slate-200">
              <span className="text-xs uppercase tracking-wide text-slate-300">
                at
              </span>
              <input
                type="time"
                value={habit.reminder.time}
                onChange={(event) => onUpdateReminderTime(event.target.value)}
                className="rounded-xl border border-transparent bg-transparent text-xs text-white outline-none focus:border-teal-300"
              />
            </label>
          )}
        </div>

        <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-slate-900/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleComplete}
              className={`flex h-12 w-12 items-center justify-center rounded-full text-lg font-semibold transition ${
                completedToday
                  ? "bg-emerald-400 text-slate-900 shadow-lg shadow-emerald-400/40"
                  : "border border-emerald-300/40 bg-transparent text-emerald-100 hover:bg-emerald-400/20"
              }`}
            >
              {completedToday ? "✓" : "•"}
            </button>
            <div>
              <p className="text-sm text-slate-300">
                {completedToday
                  ? "Nice work! Come back tomorrow."
                  : "Tap to log today and grow your streak."}
              </p>
              <p className="text-xs text-slate-400">
                Created {new Date(habit.createdAt).toLocaleDateString()}
              </p>
            </div>
          </div>
          <div className="flex w-full justify-end gap-2 sm:w-auto">
            {lastSevenDays.map((day) => {
              const hit = habit.completions.includes(day.key);
              return (
                <div
                  key={day.key}
                  className={`flex h-12 w-12 flex-col items-center justify-center rounded-2xl border text-xs ${
                    hit
                      ? "border-emerald-300/40 bg-emerald-400/15 text-emerald-100"
                      : "border-white/10 bg-white/5 text-slate-400"
                  }`}
                >
                  <span className="text-[10px] uppercase tracking-wide">
                    {day.label.slice(0, 3)}
                  </span>
                  <div className="mt-1 h-2 w-2 rounded-full bg-current" />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </article>
  );
}

function EmptyState() {
  return (
    <div className="rounded-3xl border border-dashed border-white/20 bg-white/5 p-12 text-center text-slate-300">
      <p className="text-base font-medium">
        No habits yet. Create your first ritual to start a streak.
      </p>
      <p className="mt-2 text-sm text-slate-400">
        Add a habit, set a reminder, and tap the checkmark each day you complete
        it.
      </p>
    </div>
  );
}
