/** Only the message: the error object can hold what a visitor searched for. */
export function logFailure(what: string, error: unknown): void {
  const reason = error instanceof Error ? error.message : "unknown reason";
  console.error(`${what}: ${reason}`);
}
