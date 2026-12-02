<script setup lang="ts">
import { Button } from '@/components/ui/button'
import { describeDates } from '@/lib/release-dates'

/**
 * One row of dates per module, shared by the course page's release schedule and a class's Schedule
 * tab. `from` and `through` are module id -> typed date (YYYY-MM-DD, '' for none).
 */
const from = defineModel<Record<string, string>>('from', { required: true })
const through = defineModel<Record<string, string>>('through', { required: true })
defineProps<{
  /** The modules, with the course's own dates (shown to a class as what it would otherwise follow). */
  modules: { moduleId: string; title: string; order: number; availableFrom: string | null; availableUntil: string | null }[]
  /** Editing a class's own dates rather than the course's. */
  forClass: boolean
  disabled?: boolean
}>()

function clear(moduleId: string) {
  from.value = { ...from.value, [moduleId]: '' }
  through.value = { ...through.value, [moduleId]: '' }
}

const input = 'h-9 rounded-(--ra-md) border border-(--line-2) bg-(--bg-3) px-2.5 text-sm text-(--fg-2) outline-none disabled:opacity-60'
</script>

<template>
  <div class="flex flex-col gap-3">
    <div v-for="module in modules" :key="module.moduleId" class="flex flex-col gap-1.5 border-b border-(--line-1) pb-3 text-sm last:border-b-0 last:pb-0">
      <span class="flex min-w-0 flex-wrap items-baseline gap-x-2">
        <span class="font-medium text-(--fg-2)">{{ String(module.order).padStart(2, '0') }}. {{ module.title }}</span>
        <span v-if="forClass && !from[module.moduleId] && !through[module.moduleId]" class="text-xs text-(--fg-4)">
          Follows the course: {{ describeDates(module.availableFrom, module.availableUntil) }}
        </span>
      </span>
      <span class="flex flex-wrap items-center gap-2">
        <label class="flex items-center gap-1.5 text-xs text-(--fg-3)">
          Opens
          <input v-model="from[module.moduleId]" type="date" :disabled="disabled" :aria-label="`Opens on, ${module.title}`" :class="input">
        </label>
        <label class="flex items-center gap-1.5 text-xs text-(--fg-3)">
          Open through
          <input v-model="through[module.moduleId]" type="date" :disabled="disabled" :aria-label="`Open through, ${module.title}`" :class="input">
        </label>
        <Button
          v-if="!disabled && (from[module.moduleId] || through[module.moduleId])"
          variant="ghost" size="sm" type="button" @click="clear(module.moduleId)"
        >
          {{ forClass ? 'Follow the course' : 'Clear' }}
        </Button>
      </span>
    </div>
  </div>
</template>
