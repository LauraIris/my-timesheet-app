export type Month = Record<number, number>; // day -> hours

export type YearMonth = `${number}-${number}`;

export type VacationRow = {
  id: string;
  label: string;
  days: number;
  startDate: string; // ISO date YYYY-MM-DD
  endDate: string; // ISO date YYYY-MM-DD
};

export type Year = Record<number, YearState>;

export type VacationState = {
  systemRemainingHours: number;
  rows: VacationRow[];
};

// A day (or part of a day) taken off by spending accumulated overtime.
// Kept apart from `months`, so it lowers the overtime balance without
// changing the per-month plus/minus totals.
export type OvertimeOffRow = {
  id: string;
  date: string; // ISO date YYYY-MM-DD
  hours: number;
  label: string;
};

export type YearState = {
  months: Record<number, Month>;
  prevYearCarry: number;
  workdayHours: number;
  vacation: VacationState;
  // Optional: data saved before this feature existed has no such field.
  overtimeOff?: OvertimeOffRow[];
};

export const DEFAULT_WORKDAY_HOURS = 8.4;
export const DEFAULT_VACATION_REMAINING_HOURS = 210;

export function defaultVacationState(): VacationState {
  return {
    systemRemainingHours: DEFAULT_VACATION_REMAINING_HOURS,
    rows: [],
  };
}

export function defaultYearState(
  prevYearCarry: number,
  vacationState?: VacationState,
): YearState {
  return {
    months: {},
    prevYearCarry,
    workdayHours: DEFAULT_WORKDAY_HOURS,
    vacation: vacationState || defaultVacationState(),
    overtimeOff: [],
  };
}

export type TimesheetState = {
  years: Year;
};

export type AppData = {
  version: 2;
  updatedAt: string;
  ts: TimesheetState;
};
