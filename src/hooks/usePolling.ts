import { useEffect, useRef } from 'react';

/** Runs the task repeatedly while the tab is visible, and again as soon as the user returns to it. */
export function usePolling(task: () => Promise<void>, intervalMs: number) {
  const latestTask = useRef(task);
  useEffect(() => {
    latestTask.current = task;
  }, [task]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let running = false;
    let stopped = false;

    const schedule = () => {
      clearTimeout(timer);
      if (!stopped && document.visibilityState === 'visible') timer = setTimeout(run, intervalMs);
    };
    const run = async () => {
      if (running) return;
      running = true;
      await latestTask.current().catch(() => {});
      running = false;
      schedule();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void run();
      else clearTimeout(timer);
    };

    schedule();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [intervalMs]);
}
