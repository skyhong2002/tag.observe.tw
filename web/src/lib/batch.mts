export interface BatchRow {
  id: string | number;
  name: string;
}
export type BatchFailure = BatchRow & { message: string };

/** `act` on each row, one request at a time, going on past a refused one; returns what was refused and why. */
export async function eachInTurn<T extends BatchRow>(
  rows: readonly T[],
  act: (row: T) => Promise<unknown>,
  onStep: (done: number) => void = () => {},
  /** Checked before each row: leaving the page stops the rest. */
  going: () => boolean = () => true,
): Promise<BatchFailure[]> {
  const failed: BatchFailure[] = [];
  for (const [i, row] of rows.entries()) {
    if (!going()) break;
    onStep(i);
    try {
      await act(row);
    } catch (error) {
      failed.push({ id: row.id, name: row.name, message: error instanceof Error ? error.message : String(error) });
    }
  }
  return failed;
}
