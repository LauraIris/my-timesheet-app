<template>
  <div class="bg-white rounded-2xl shadow p-4">
    <div class="mb-2 flex items-center justify-between">
      <h2 class="text-lg font-semibold">Überstunden-Kompensation</h2>
      <button
        @click="addRow"
        class="px-3 py-1.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-sm"
      >
        Zeile hinzufügen
      </button>
    </div>

    <div class="overflow-x-auto">
      <table class="min-w-full text-sm table-fixed">
        <thead>
          <tr class="text-left text-neutral-500">
            <th class="py-2 pr-3 w-36">Datum</th>
            <th class="py-2 pr-3">Bezeichnung</th>
            <th class="py-2 pr-3 w-24 text-right">Stunden</th>
            <th class="py-2 w-10"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="sortedRows.length === 0">
            <td colspan="4" class="py-4 text-neutral-500">
              Keine Einträge – füge oben Zeilen hinzu.
            </td>
          </tr>
          <tr v-for="r in sortedRows" :key="r.id" class="border-t">
            <td class="py-2 pr-3">
              <input
                type="date"
                class="px-2 py-1.5 rounded-lg border w-full"
                :value="r.date"
                @change="
                  updateRow(r.id, {
                    date: ($event.target as HTMLInputElement).value,
                  })
                "
              />
            </td>
            <td class="py-2 pr-3">
              <input
                class="px-2 py-1.5 rounded-lg border w-full"
                :value="r.label"
                @input="
                  updateRow(r.id, {
                    label: ($event.target as HTMLInputElement).value,
                  })
                "
              />
            </td>
            <td class="py-2 pr-3 text-right">
              <input
                inputmode="decimal"
                class="px-2 py-1.5 rounded-lg border w-full text-right"
                :value="hoursInputValue(r)"
                @input="onHoursInput(r.id, $event)"
                @blur="onHoursBlur(r.id)"
              />
            </td>
            <td class="py-2 text-right">
              <button
                @click="deleteRow(r.id)"
                class="px-2 py-1 rounded-lg hover:bg-neutral-100"
                aria-label="Eintrag löschen"
              >
                <TrashIcon class="w-5 h-5" style="color: red" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="mt-4 grid grid-cols-2 gap-3">
      <Stat label="Kompensierte Stunden" :value="totalHours" />
    </div>
  </div>
</template>

<script setup lang="ts">
import Stat from "./Stat.vue";
import { computed, ref } from "vue";
import type { OvertimeOffRow } from "../lib/types";
import { clampNumber, todayDateString, uid } from "../lib/utils";
import { TrashIcon } from "@heroicons/vue/24/outline";

const { rows, workdayHours, totalHours } = defineProps<{
  rows: OvertimeOffRow[];
  workdayHours: number;
  totalHours: number;
}>();

const emit = defineEmits<{
  "update:rows": [val: OvertimeOffRow[]];
}>();

// Keep the raw text while typing, so "1," or "0." isn't reformatted
// mid-keystroke; the parsed number is committed on every input.
const hoursInputDrafts = ref<Record<string, string>>({});

function hoursInputValue(row: OvertimeOffRow) {
  return hoursInputDrafts.value[row.id] ?? String(row.hours);
}

function onHoursInput(id: string, event: Event) {
  const input = (event.target as HTMLInputElement).value;
  hoursInputDrafts.value[id] = input;
  updateRow(id, { hours: clampNumber(input) });
}

function onHoursBlur(id: string) {
  delete hoursInputDrafts.value[id];
}

// Rows without a date go last.
function sortRows(list: OvertimeOffRow[]) {
  const sentinel = "9999-12-31";
  return list
    .slice()
    .sort((a, b) => (a.date || sentinel).localeCompare(b.date || sentinel));
}

const sortedRows = computed(() => sortRows(rows));

function commitRows(next: OvertimeOffRow[]) {
  emit("update:rows", sortRows(next));
}

function addRow() {
  commitRows([
    ...rows,
    {
      id: uid(),
      date: todayDateString(),
      hours: workdayHours, // a full day off is the most common case
      label: "Kompensation",
    },
  ]);
}

function updateRow(id: string, patch: Partial<OvertimeOffRow>) {
  commitRows(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
}

function deleteRow(id: string) {
  commitRows(rows.filter((r) => r.id !== id));
}
</script>
