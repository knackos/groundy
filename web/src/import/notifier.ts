import type { SourceKey } from "@/sources/catalogue";

/** Tells the operator about problems. The delivery channel depends on where the app runs. */
export type Notifier = {
  sourceFailing(
    source: SourceKey,
    failures: number,
    error: string,
  ): Promise<void>;
};

export const logNotifier: Notifier = {
  sourceFailing(source, failures, error) {
    console.error(
      `ALERT: source ${source} failed ${failures} times in a row: ${error}`,
    );
    return Promise.resolve();
  },
};
