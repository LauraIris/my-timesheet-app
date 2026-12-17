<template>
  <div class="min-h-screen bg-neutral-50 text-neutral-900 p-6">
    <div class="max-w-none mx-auto">
      <header
        class="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-4"
      >
        <div>
          <h1 class="text-2xl md:text-3xl font-semibold">
            Overtime & Vacation – Tracker
          </h1>
          <p class="text-sm text-neutral-600">
            Local auto save + JSON-File (Export/Import/OPFS)
          </p>
        </div>
        <TotalsCard
          :prev-year-carry="prevCarry"
          :current-year-total="currentYearTotal"
          :overtime-off-total="overtimeOffTotal"
          :grand-total="grandTotal"
        />
      </header>

      <!-- Data toolbar -->
      <div class="flex flex-wrap items-center gap-2 mb-6">
        <button
          @click="downloadJson"
          class="px-3 py-1.5 rounded-xl bg-neutral-900 text-white hover:bg-neutral-800 text-sm"
        >
          Download JSON
        </button>
        <label
          class="px-3 py-1.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-sm cursor-pointer"
        >
          Import JSON
          <input
            ref="fileInput"
            type="file"
            accept="application/json"
            class="hidden"
            @change="onImportFile"
          />
        </label>
        <button
          v-if="opfsSupported"
          @click="persistAll"
          class="px-3 py-1.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-sm"
        >
          Save OPFS
        </button>
        <span class="ml-auto text-xs text-neutral-500">
          <template v-if="opfsSupported"
            >OPFS: <strong>{{ opfsStatus }}</strong></template
          >
          <template v-else
            >OPFS not supported – use LocalStorage + Download</template
          >
        </span>
      </div>

      <div class="grid md:grid-cols-3 gap-6">
        <section class="md:col-span-2">
          <TimesheetPanel
            v-model:ts="ts"
            v-model:selectedYear="selectedYear"
            v-model:selectedMonth="selectedMonth"
            :prev-year-carry="prevCarry"
          />
        </section>
        <aside class="md:col-span-1 space-y-6">
          <VacationPanel
            v-model:vacation="vacation"
            v-model:workday-hours="workdayHours"
            :stats="vacationComputed"
          />
          <OvertimeOffPanel
            v-model:rows="overtimeOff"
            :workday-hours="workdayHours"
            :total-hours="overtimeOffTotal"
          />
          <OvertimeChart
            :points="balancePoints"
            :year="selectedYear"
            :start-balance="prevCarry"
          />
        </aside>
      </div>

      <footer class="mt-10 text-xs text-neutral-500">
        <p>
          Data is stored in LocalStorage and—when possible—also in the OPFS as
          <code>app-data.json</code>. You can use Download/Import to back up or
          migrate.
        </p>
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from "vue";
import TotalsCard from "./components/TotalsCard.vue";
import TimesheetPanel from "./components/TimesheetPanel.vue";
import VacationPanel from "./components/VacationPanel.vue";
import { usePersistedAppData } from "./lib/persist";
import OvertimeOffPanel from "./components/OvertimeOffPanel.vue";
import OvertimeChart from "./components/OvertimeChart.vue";
import { buildMonthlyBalance, visibleMonths } from "./lib/utils";
import type {
  OvertimeOffRow,
  YearState,
  TimesheetState,
  Year,
} from "./lib/types";
import {
  defaultVacationState,
  defaultYearState,
  DEFAULT_WORKDAY_HOURS,
} from "./lib/types";

const {
  ts,
  opfsSupported,
  opfsStatus,
  downloadJson,
  importJsonFile,
  persistAll,
} = usePersistedAppData();

const today = new Date();
const selectedYear = ref(today.getFullYear());
const selectedMonth = ref(today.getMonth());

const fileInput = ref<HTMLInputElement | null>(null);
async function onImportFile(e: Event) {
  const input = e.target as HTMLInputElement;
  if (!input.files || input.files.length === 0) return;
  await importJsonFile(input.files[0]);
  input.value = "";
}

function getTimesheetStateYears(): Year {
  return ts.value.years as TimesheetState;
}

function getTimesheetStateOfYear(year: any): YearState {
  return (
    // Not prevCarry here: prevCarry reads this function, so using it
    // would be a circular dependency (it yields NaN before data loads).
    getTimesheetStateYears()[year] || defaultYearState(0)
  );
}

function sumOvertimeOff(rows: OvertimeOffRow[] | undefined): number {
  return (rows ?? []).reduce((acc, r) => acc + (r.hours || 0), 0);
}

// Plus/minus hours entered in the monthly grid, per year.
const yearWorkedTotals = computed(() => {
  const yTotals: Record<number, number> = {};
  for (const year in getTimesheetStateYears()) {
    const yState = getTimesheetStateOfYear(year);
    let sum = 0;
    for (const month in yState.months || {}) {
      sum += Object.values(yState.months[month] || {}).reduce(
        (a: number, b: number) => a + (b || 0),
        0,
      );
    }
    yTotals[year] = sum;
  }
  return yTotals;
});

// Overtime balance per year: worked hours minus overtime taken off.
// This is what carries over into the following years.
const yearNetTotals = computed(() => {
  const yTotals: Record<number, number> = {};
  for (const year in yearWorkedTotals.value) {
    yTotals[year] =
      yearWorkedTotals.value[year] -
      sumOvertimeOff(getTimesheetStateOfYear(year).overtimeOff);
  }
  return yTotals;
});

const currentYearTotal = computed(
  () => yearWorkedTotals.value[selectedYear.value] || 0,
);

function getPrevYearCarry(year: number): number {
  const totals = yearNetTotals.value;
  const prevYears = Object.keys(totals)
    .map(Number)
    .filter((y) => y < year);
  if (prevYears.length > 0) {
    return prevYears.reduce((s, y) => s + (totals[y] || 0), 0);
  }
  // fallback to stored value when no previous-year totals available
  return getTimesheetStateOfYear(year).prevYearCarry;
}

const prevCarry = computed(() => {
  return getPrevYearCarry(selectedYear.value);
});

// overtime taken off for selected year
const overtimeOff = computed({
  get: () => getTimesheetStateOfYear(selectedYear.value).overtimeOff ?? [],
  set: (rows) => {
    const year = selectedYear.value;
    const y = getTimesheetStateOfYear(year);
    ts.value.years = { ...ts.value.years, [year]: { ...y, overtimeOff: rows } };
  },
});

const overtimeOffTotal = computed(() => sumOvertimeOff(overtimeOff.value));

// Data for the chart: monthly totals and the running balance.
const balancePoints = computed(() =>
  buildMonthlyBalance(
    selectedYear.value,
    getTimesheetStateOfYear(selectedYear.value).months ?? {},
    overtimeOff.value,
    prevCarry.value,
    visibleMonths(selectedYear.value),
  ),
);

const grandTotal = computed(
  () => prevCarry.value + currentYearTotal.value - overtimeOffTotal.value,
);

// workday hours for selected year
const workdayHours = computed({
  get: () =>
    getTimesheetStateOfYear(selectedYear.value).workdayHours ??
    DEFAULT_WORKDAY_HOURS,
  set: (v) => {
    const year = selectedYear.value;
    const y = getTimesheetStateOfYear(year);
    ts.value.years = { ...ts.value.years, [year]: { ...y, workdayHours: v } };
  },
});

// vac proxy for selected year
const vacation = computed({
  get: () =>
    getTimesheetStateOfYear(selectedYear.value).vacation ??
    defaultVacationState(),
  set: (v) => {
    const year = selectedYear.value;
    const y =
      getTimesheetStateOfYear(year) ||
      defaultYearState(Number(prevCarry.value));
    ts.value.years = { ...ts.value.years, [year]: { ...y, vacation: v } };
  },
});

const vacationComputed = computed(() => {
  const hoursUsed = vacation.value.rows.reduce(
    (acc, r) => acc + r.days * workdayHours.value,
    0,
  );
  const hoursRemaining = vacation.value.systemRemainingHours - hoursUsed;
  const daysRemaining = hoursRemaining / workdayHours.value;
  return { hoursUsed, hoursRemaining, daysRemaining };
});
</script>
