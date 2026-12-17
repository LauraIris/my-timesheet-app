<template>
  <div class="viz-root bg-white rounded-2xl shadow p-4">
    <div class="flex flex-wrap items-baseline justify-between gap-2 mb-2">
      <div>
        <h2 class="text-lg font-semibold">Verlauf {{ year }}</h2>
        <p class="text-xs text-neutral-500">
          Monat Total pro Monat und Überstunden-Saldo am Monatsende (Start:
          Vorjahre {{ formatNum(startBalance) }})
        </p>
      </div>
      <!-- Legend mirrors the marks: boxes for bars, a stroke for the line -->
      <ul class="flex flex-wrap gap-4 text-xs legend">
        <li class="flex items-center gap-1.5">
          <span class="key-box" style="background: var(--pos)"></span>Plus
        </li>
        <li class="flex items-center gap-1.5">
          <span class="key-box" style="background: var(--neg)"></span>Minus
        </li>
        <li class="flex items-center gap-1.5">
          <span class="key-line"></span>Saldo
        </li>
      </ul>
    </div>

    <div ref="container" class="relative">
      <svg
        :width="width"
        :height="HEIGHT"
        role="img"
        :aria-label="`Überstunden-Verlauf ${year}`"
        class="block"
      >
        <!-- gridlines + y tick labels -->
        <g>
          <template v-for="t in ticks" :key="t">
            <line
              :x1="M.left"
              :x2="width - M.right"
              :y1="y(t)"
              :y2="y(t)"
              :class="t === 0 ? 'baseline' : 'grid'"
            />
            <text
              :x="M.left - 6"
              :y="y(t)"
              class="tick"
              text-anchor="end"
              dominant-baseline="middle"
            >
              {{ formatNum(t) }}
            </text>
          </template>
        </g>

        <!-- hovered month column -->
        <rect
          v-if="active !== null"
          :x="bandX(active)"
          :y="M.top"
          :width="bandW"
          :height="plotH"
          class="hover-band"
        />

        <!-- monthly bars, rounded only at the end away from zero -->
        <path
          v-for="(p, i) in points"
          :key="`bar-${p.month0}`"
          :d="barPath(i, p.worked)"
          :fill="p.worked >= 0 ? 'var(--pos)' : 'var(--neg)'"
        />

        <!-- running balance line -->
        <path :d="linePath" class="balance-line" />
        <circle
          v-for="(p, i) in points"
          :key="`dot-${p.month0}`"
          :cx="cx(i)"
          :cy="y(p.balance)"
          :r="active === i || i === points.length - 1 ? 4 : 0"
          class="balance-dot"
        />
        <!-- direct label at the line's end -->
        <text
          v-if="last"
          :x="cx(points.length - 1) + 8"
          :y="y(last.balance)"
          class="end-label"
          dominant-baseline="middle"
        >
          {{ formatNum(last.balance) }}
        </text>

        <!-- x labels -->
        <template v-for="(p, i) in points" :key="`x-${p.month0}`">
          <text
            v-if="i % labelEvery === 0"
            :x="cx(i)"
            :y="HEIGHT - 8"
            class="tick"
            text-anchor="middle"
          >
            {{ shortMonth(p.month0) }}
          </text>
        </template>

        <!-- hit targets: the whole month column, larger than the bar -->
        <rect
          v-for="(p, i) in points"
          :key="`hit-${p.month0}`"
          :x="bandX(i)"
          :y="M.top"
          :width="bandW"
          :height="plotH"
          fill="transparent"
          tabindex="0"
          class="outline-none"
          :aria-label="`${shortMonth(p.month0)}: Monat ${formatNum(p.worked)}, Saldo ${formatNum(p.balance)}`"
          @pointerenter="active = i"
          @pointerleave="active = null"
          @focus="active = i"
          @blur="active = null"
        />
      </svg>

      <!-- tooltip: values lead, labels follow -->
      <div
        v-if="activePoint"
        class="tooltip"
        :style="{ left: `${tooltipLeft}px`, top: `${M.top}px` }"
      >
        <div class="font-medium mb-1">{{ longMonth(activePoint.month0) }}</div>
        <div class="row">
          <span
            class="key-stroke"
            :style="{
              background: activePoint.worked >= 0 ? 'var(--pos)' : 'var(--neg)',
            }"
          ></span>
          <strong>{{ formatNum(activePoint.worked) }}</strong>
          <span class="muted">Monat Total</span>
        </div>
        <div v-if="activePoint.compensated" class="row">
          <span class="key-stroke" style="background: transparent"></span>
          <strong>−{{ formatNum(activePoint.compensated) }}</strong>
          <span class="muted">Kompensiert</span>
        </div>
        <div class="row">
          <span class="key-stroke" style="background: var(--ink)"></span>
          <strong>{{ formatNum(activePoint.balance) }}</strong>
          <span class="muted">Saldo</span>
        </div>
      </div>
    </div>

    <!-- table view: every value reachable without hovering -->
    <details class="mt-2 text-sm">
      <summary class="cursor-pointer text-neutral-500 text-xs">
        Als Tabelle anzeigen
      </summary>
      <table class="mt-2 w-full tabular-nums">
        <thead>
          <tr class="text-left text-neutral-500">
            <th class="py-1 pr-3 font-normal">Monat</th>
            <th class="py-1 pr-3 font-normal text-right">Monat Total</th>
            <th class="py-1 pr-3 font-normal text-right">Kompensiert</th>
            <th class="py-1 font-normal text-right">Saldo</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in points" :key="`row-${p.month0}`" class="border-t">
            <td class="py-1 pr-3">{{ longMonth(p.month0) }}</td>
            <td class="py-1 pr-3 text-right">{{ formatNum(p.worked) }}</td>
            <td class="py-1 pr-3 text-right">
              {{ p.compensated ? `−${formatNum(p.compensated)}` : "–" }}
            </td>
            <td class="py-1 text-right">{{ formatNum(p.balance) }}</td>
          </tr>
        </tbody>
      </table>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import {
  formatNum,
  monthName,
  niceTicks,
  type MonthlyBalancePoint,
} from "../lib/utils";

const { points, year, startBalance } = defineProps<{
  points: MonthlyBalancePoint[];
  year: number;
  startBalance: number;
}>();

const HEIGHT = 240;
const M = { top: 12, right: 52, bottom: 28, left: 44 };

// The SVG is drawn at its real pixel width (not a stretched viewBox),
// so text and 2px lines stay crisp at any card size.
const container = ref<HTMLElement | null>(null);
const width = ref(600);
let observer: ResizeObserver | undefined;
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    width.value = Math.max(220, Math.floor(entry.contentRect.width));
  });
  if (container.value) observer.observe(container.value);
});
onBeforeUnmount(() => observer?.disconnect());

const plotW = computed(() => width.value - M.left - M.right);
const plotH = HEIGHT - M.top - M.bottom;
const bandW = computed(() => plotW.value / Math.max(points.length, 1));
const barW = computed(() => Math.min(28, bandW.value * 0.6));
// Month labels need ~30px each; in a narrow card label every second month.
const labelEvery = computed(() => (bandW.value < 30 ? 2 : 1));

// One shared y-axis: bars and line are both in hours.
const ticks = computed(() => {
  const values = points.flatMap((p) => [p.worked, p.balance]);
  return niceTicks(Math.min(0, ...values), Math.max(0, ...values));
});
const yMin = computed(() => ticks.value[0]);
const yMax = computed(() => ticks.value[ticks.value.length - 1]);

// Linear scale: hours -> pixels (SVG y grows downwards).
function y(v: number) {
  const t = (v - yMin.value) / (yMax.value - yMin.value || 1);
  return M.top + plotH * (1 - t);
}
function bandX(i: number) {
  return M.left + i * bandW.value;
}
function cx(i: number) {
  return bandX(i) + bandW.value / 2;
}

// Bar anchored at zero, 4px rounding only on the data end.
function barPath(i: number, value: number) {
  const w = barW.value;
  const x0 = cx(i) - w / 2;
  const y0 = y(0);
  const y1 = y(value);
  const h = Math.abs(y1 - y0);
  if (h < 0.5) return "";
  const r = Math.min(4, w / 2, h);
  if (value >= 0) {
    return `M${x0},${y0} V${y1 + r} Q${x0},${y1} ${x0 + r},${y1} H${x0 + w - r} Q${x0 + w},${y1} ${x0 + w},${y1 + r} V${y0} Z`;
  }
  return `M${x0},${y0} V${y1 - r} Q${x0},${y1} ${x0 + r},${y1} H${x0 + w - r} Q${x0 + w},${y1} ${x0 + w},${y1 - r} V${y0} Z`;
}

const linePath = computed(() =>
  points
    .map((p, i) => `${i === 0 ? "M" : "L"}${cx(i)},${y(p.balance)}`)
    .join(" "),
);
const last = computed(() => points[points.length - 1]);

const active = ref<number | null>(null);
const activePoint = computed(() =>
  active.value === null ? null : points[active.value],
);
// Keep the tooltip inside the card: flip it left on the right half.
const tooltipLeft = computed(() => {
  if (active.value === null) return 0;
  const x = cx(active.value);
  const left =
    x > width.value / 2 ? x - bandW.value / 2 - 168 : x + bandW.value / 2 + 8;
  // In a narrow card, clamp so it never sticks out of the chart.
  return Math.max(0, Math.min(width.value - 160, left));
});

function shortMonth(m0: number) {
  return new Date(2000, m0, 1).toLocaleDateString("de-CH", { month: "short" });
}
function longMonth(m0: number) {
  return `${monthName(m0)} ${year}`;
}
</script>

<style scoped>
.viz-root {
  --pos: #257de0; /* diverging pair: blue = plus */
  --neg: #ec4647; /* red = minus */
  --ink: #191919;
  --muted: #666666;
  --grid: #e7e7e7;
  --axis: #c2c2c2;
}
.grid {
  stroke: var(--grid);
  stroke-width: 1;
}
.baseline {
  stroke: var(--axis);
  stroke-width: 1;
}
.tick {
  fill: var(--muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.end-label {
  fill: var(--ink);
  font-size: 12px;
  font-weight: 600;
}
.balance-line {
  fill: none;
  stroke: var(--ink);
  stroke-width: 2;
  stroke-linejoin: round;
}
.balance-dot {
  fill: var(--ink);
  stroke: #fff; /* 2px surface ring where the dot overlaps a bar */
  stroke-width: 2;
}
.hover-band {
  fill: rgba(11, 11, 11, 0.04);
}
.legend {
  color: var(--muted);
}
.key-box {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  display: inline-block;
}
.key-line {
  width: 14px;
  height: 2px;
  background: var(--ink);
  display: inline-block;
}
.tooltip {
  position: absolute;
  width: 160px;
  pointer-events: none;
  background: #fff;
  border: 1px solid rgba(11, 11, 11, 0.1);
  border-radius: 10px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
  padding: 8px 10px;
  font-size: 12px;
  color: var(--ink);
}
.tooltip .row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.tooltip .muted {
  color: var(--muted);
}
.key-stroke {
  width: 10px;
  height: 2px;
  display: inline-block;
}
rect[tabindex]:focus-visible {
  outline: 2px solid var(--pos);
}
</style>
