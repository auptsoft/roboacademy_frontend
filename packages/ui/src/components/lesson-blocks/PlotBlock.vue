<script setup lang="ts">
import { computed, ref } from 'vue'
import RaButton from '../ui/RaButton.vue'
import { renderRichText } from '../../lib/rich-text'
import { checkPlot, snapToGrid, type PlotPoint } from '../../lib/plot'
import type { BlockResult, PlotBlock } from './types'

// Plot points on a grid. Taps snap to the nearest grid intersection; a learner who can't tap (keyboard,
// screen reader) types x and y instead. Right when every expected point is placed within the margin and
// nothing extra is (see lib/plot).
const props = defineProps<{ block: PlotBlock; result: BlockResult | null }>()
const emit = defineEmits<{ resolved: [result: BlockResult] }>()

const WIDTH = 520
const HEIGHT = 380
const M = { left: 46, right: 14, top: 14, bottom: 38 }
const plotW = WIDTH - M.left - M.right
const plotH = HEIGHT - M.top - M.bottom

const placed = ref<PlotPoint[]>([])
const attempts = ref(0)
const message = ref('')
const typedX = ref('')
const typedY = ref('')

const resolved = computed(() => props.result !== null)
const tolerance = computed(() => props.block.tolerance ?? props.block.step / 2)
const canGiveUp = computed(() => !resolved.value && attempts.value >= 2)

const sx = (x: number) => M.left + ((x - props.block.xMin) / (props.block.xMax - props.block.xMin)) * plotW
const sy = (y: number) => M.top + plotH - ((y - props.block.yMin) / (props.block.yMax - props.block.yMin)) * plotH

function ticks(min: number, max: number, step: number): number[] {
  const out: number[] = []
  const first = Math.ceil(min / step - 1e-9) * step
  for (let v = first; v <= max + 1e-9; v += step) out.push(Math.round(v * 1e9) / 1e9)
  return out
}

const xTicks = computed(() => ticks(props.block.xMin, props.block.xMax, props.block.step))
const yTicks = computed(() => ticks(props.block.yMin, props.block.yMax, props.block.step))
// Label about eight ticks per axis, however fine the grid.
const labelEvery = (list: number[]) => Math.max(1, Math.ceil(list.length / 8))
const xLabelEvery = computed(() => labelEvery(xTicks.value))
const yLabelEvery = computed(() => labelEvery(yTicks.value))

const path = computed(() => (props.block.joinPoints && placed.value.length > 1
  ? placed.value.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x)},${sy(p.y)}`).join(' ')
  : ''))

function same(a: PlotPoint, b: PlotPoint) {
  return Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9
}

function toggle(point: PlotPoint) {
  if (resolved.value) return
  message.value = ''
  const index = placed.value.findIndex(p => same(p, point))
  placed.value = index >= 0 ? placed.value.filter((_, i) => i !== index) : [...placed.value, point]
}

function onTap(event: MouseEvent) {
  if (resolved.value) return
  const svg = event.currentTarget as SVGSVGElement
  const box = svg.getBoundingClientRect()
  const px = ((event.clientX - box.left) / box.width) * WIDTH
  const py = ((event.clientY - box.top) / box.height) * HEIGHT
  const x = props.block.xMin + ((px - M.left) / plotW) * (props.block.xMax - props.block.xMin)
  const y = props.block.yMin + ((M.top + plotH - py) / plotH) * (props.block.yMax - props.block.yMin)
  const point = {
    x: Math.min(props.block.xMax, Math.max(props.block.xMin, snapToGrid(x, props.block.step, props.block.xMin))),
    y: Math.min(props.block.yMax, Math.max(props.block.yMin, snapToGrid(y, props.block.step, props.block.yMin))),
  }
  toggle(point)
}

function addTyped() {
  const x = Number(typedX.value.replace(',', '.'))
  const y = Number(typedY.value.replace(',', '.'))
  if (!typedX.value.trim() || !typedY.value.trim() || !Number.isFinite(x) || !Number.isFinite(y)) {
    message.value = 'Type a number for x and for y.'
    return
  }
  if (x < props.block.xMin || x > props.block.xMax || y < props.block.yMin || y > props.block.yMax) {
    message.value = 'That point is off the graph.'
    return
  }
  toggle({ x, y })
  typedX.value = ''
  typedY.value = ''
}

const describe = (p: PlotPoint) => `(${p.x}, ${p.y})`

function check() {
  if (!placed.value.length) {
    message.value = 'Place some points first: tap the grid.'
    return
  }
  attempts.value++
  const answer = { values: placed.value.map(describe) }
  const outcome = checkPlot(props.block.points, placed.value, tolerance.value)
  if (outcome.correct) {
    message.value = ''
    emit('resolved', { correct: true, attempts: attempts.value, answer })
  } else {
    message.value = outcome.extra > 0 && outcome.matched === props.block.points.length
      ? 'All the right points are there, but there are extra ones. Tap a point to take it away.'
      : `${outcome.matched} of ${props.block.points.length} points are right. Check your values and try again.`
  }
}

function showAnswer() {
  message.value = ''
  emit('resolved', { correct: false, attempts: attempts.value, answer: { values: placed.value.map(describe) } })
}
</script>

<template>
  <div>
    <div class="rich-text mb-3 text-[15px] font-semibold text-(--fg-1)" v-html="renderRichText(block.prompt)" />

    <svg
      :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
      class="w-full max-w-[560px] touch-manipulation rounded-(--ra-md) border border-(--line-2) bg-(--bg-1)"
      :class="resolved ? '' : 'cursor-crosshair'"
      role="img"
      :aria-label="`A graph for plotting points. x from ${block.xMin} to ${block.xMax}, y from ${block.yMin} to ${block.yMax}.`"
      @click="onTap"
    >
      <g class="text-(--line-2)" stroke="currentColor" stroke-width="1">
        <line v-for="x in xTicks" :key="`gx${x}`" :x1="sx(x)" :x2="sx(x)" :y1="M.top" :y2="M.top + plotH" />
        <line v-for="y in yTicks" :key="`gy${y}`" :x1="M.left" :x2="M.left + plotW" :y1="sy(y)" :y2="sy(y)" />
      </g>
      <g class="text-(--fg-3)" stroke="currentColor" stroke-width="1.5">
        <line :x1="M.left" :x2="M.left + plotW" :y1="M.top + plotH" :y2="M.top + plotH" />
        <line :x1="M.left" :x2="M.left" :y1="M.top" :y2="M.top + plotH" />
        <line v-if="block.xMin < 0 && block.xMax > 0" :x1="sx(0)" :x2="sx(0)" :y1="M.top" :y2="M.top + plotH" />
        <line v-if="block.yMin < 0 && block.yMax > 0" :x1="M.left" :x2="M.left + plotW" :y1="sy(0)" :y2="sy(0)" />
      </g>
      <g class="fill-current text-(--fg-3)" font-size="11" text-anchor="middle">
        <template v-for="(x, i) in xTicks" :key="`tx${x}`">
          <text v-if="i % xLabelEvery === 0" :x="sx(x)" :y="M.top + plotH + 15">{{ x }}</text>
        </template>
        <template v-for="(y, i) in yTicks" :key="`ty${y}`">
          <text v-if="i % yLabelEvery === 0" :x="M.left - 6" :y="sy(y) + 4" text-anchor="end">{{ y }}</text>
        </template>
        <text :x="M.left + plotW / 2" :y="HEIGHT - 6" font-size="12">{{ block.xLabel ?? 'x' }}</text>
        <text :x="12" :y="M.top + plotH / 2" font-size="12" :transform="`rotate(-90 12 ${M.top + plotH / 2})`">{{ block.yLabel ?? 'y' }}</text>
      </g>

      <!-- The answer, shown once resolved -->
      <g v-if="resolved" class="text-(--success)" fill="none" stroke="currentColor" stroke-width="2">
        <circle v-for="(p, i) in block.points" :key="`a${i}`" :cx="sx(p.x)" :cy="sy(p.y)" r="9" />
      </g>
      <path v-if="path" :d="path" fill="none" class="text-(--brand-blue)" stroke="currentColor" stroke-width="1.5" />
      <g class="fill-current text-(--brand-blue)">
        <circle v-for="(p, i) in placed" :key="`p${i}`" :cx="sx(p.x)" :cy="sy(p.y)" r="5" />
      </g>
    </svg>

    <div v-if="!resolved" class="mt-3 flex flex-wrap items-end gap-2">
      <label class="grid gap-1 text-xs text-(--fg-3)">x
        <input v-model="typedX" inputmode="decimal" class="h-9 w-20 rounded-(--ra-md) border border-(--line-2) bg-(--bg-2) px-2 text-sm text-(--fg-1) outline-none" @keydown.enter="addTyped">
      </label>
      <label class="grid gap-1 text-xs text-(--fg-3)">y
        <input v-model="typedY" inputmode="decimal" class="h-9 w-20 rounded-(--ra-md) border border-(--line-2) bg-(--bg-2) px-2 text-sm text-(--fg-1) outline-none" @keydown.enter="addTyped">
      </label>
      <RaButton variant="secondary" @click="addTyped">Add point</RaButton>
      <span class="text-xs text-(--fg-3)">or tap the grid. Tap a point again to remove it.</span>
    </div>

    <ul v-if="placed.length" class="m-0 mt-2 flex list-none flex-wrap gap-1.5 p-0 text-xs text-(--fg-2)" aria-label="Points placed">
      <li v-for="(p, i) in placed" :key="i" class="rounded-full bg-(--bg-3) px-2 py-0.5">{{ describe(p) }}</li>
    </ul>

    <p v-if="message" class="mt-2 mb-0 text-[13px] text-(--danger)" aria-live="polite">{{ message }}</p>

    <div v-if="!resolved" class="mt-4 flex items-center gap-2">
      <RaButton :disabled="!placed.length" @click="check">Check</RaButton>
      <RaButton v-if="placed.length" variant="ghost" @click="placed = []">Clear</RaButton>
      <RaButton v-if="canGiveUp" variant="ghost" @click="showAnswer">Show answer</RaButton>
    </div>
    <div v-else class="mt-3 rounded-(--ra-md) bg-(--bg-3) px-3.5 py-3 text-[13px] text-(--fg-2)" aria-live="polite">
      <div class="mb-1 font-semibold" :class="result!.correct ? 'text-(--success)' : 'text-(--fg-1)'">
        {{ result!.correct ? 'Correct!' : 'The points are' }} {{ block.points.map(describe).join(', ') }}
      </div>
      <div v-if="block.explanation" class="rich-text leading-[1.6]" v-html="renderRichText(block.explanation)" />
    </div>
  </div>
</template>
