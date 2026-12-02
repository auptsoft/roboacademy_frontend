<script setup lang="ts">
import { computed } from 'vue'
import { Plus, X } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import type { DrawRule, QuestionBankItemSummary } from '@/api/assessment'
import { tagCountsOf, type QuestionRow } from './question-rows'

/**
 * A quiz's randomisation: shuffle the questions and the multiple choice options, and draw a set
 * number of questions per tag from a larger pool - so every learner gets their own paper. Draw
 * rules match the tags on the questions (inline tags, or the question bank item's tags).
 */
const shuffleQuestions = defineModel<boolean>('shuffleQuestions', { default: false })
const shuffleOptions = defineModel<boolean>('shuffleOptions', { default: false })
const drawRules = defineModel<DrawRule[]>('drawRules', { default: () => [] })
const props = defineProps<{ rows: QuestionRow[]; questionBank: QuestionBankItemSummary[] }>()

const tagCounts = computed(() => tagCountsOf(props.rows, props.questionBank))
const knownTags = computed(() => [...tagCounts.value.keys()].sort())

function available(tag: string): number {
  return tagCounts.value.get(tag.trim().toLowerCase()) ?? 0
}

const perAttempt = computed(() => {
  if (drawRules.value.length === 0) return props.rows.length
  return drawRules.value.reduce((sum, rule) => sum + Math.min(Number(rule.count) || 0, available(rule.tag)), 0)
})

function addRule() {
  drawRules.value = [...drawRules.value, { tag: '', count: 5 }]
}

function removeRule(index: number) {
  drawRules.value = drawRules.value.filter((_, i) => i !== index)
}
</script>

<template>
  <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
    <legend class="mb-1 p-0 text-sm font-medium text-(--fg-1)">Each learner's paper</legend>
    <label class="flex items-center gap-1.5 text-sm text-(--fg-2)">
      <input v-model="shuffleQuestions" type="checkbox" class="size-4 accent-(--brand-blue)"> Shuffle the questions
    </label>
    <label class="flex items-center gap-1.5 text-sm text-(--fg-2)">
      <input v-model="shuffleOptions" type="checkbox" class="size-4 accent-(--brand-blue)"> Shuffle the options of multiple choice questions
    </label>

    <div class="mt-1 flex flex-col gap-2">
      <p class="m-0 text-xs text-(--fg-3)">
        Draw rules pick questions at random from the pool: "10 questions tagged topic:math.alg.quadratic-equations".
        With no rules, every learner gets every question.
      </p>
      <datalist id="quiz-draw-tags">
        <option v-for="tag in knownTags" :key="tag" :value="tag" />
      </datalist>
      <div v-for="(rule, index) in drawRules" :key="index" class="flex flex-wrap items-center gap-2">
        <input
          v-model="rule.tag"
          list="quiz-draw-tags"
          aria-label="Tag"
          placeholder="tag, e.g. topic:math.geo.circles"
          class="h-9 min-w-56 flex-1 rounded-(--ra-md) border border-(--line-2) bg-(--bg-3) px-2.5 text-sm text-(--fg-2) outline-none placeholder:text-(--fg-4)"
        >
        <input
          v-model.number="rule.count"
          type="number"
          min="1"
          aria-label="How many to draw"
          class="h-9 w-20 rounded-(--ra-md) border border-(--line-2) bg-(--bg-3) px-2.5 text-sm text-(--fg-2) outline-none"
        >
        <span class="text-xs" :class="available(rule.tag) < (Number(rule.count) || 0) ? 'text-(--danger)' : 'text-(--fg-3)'">
          {{ available(rule.tag) }} in the pool
        </span>
        <Button variant="ghost" size="icon-sm" type="button" aria-label="Remove rule" @click="removeRule(index)">
          <X :size="14" />
        </Button>
      </div>
      <Button variant="outline" size="sm" type="button" class="self-start" @click="addRule">
        <Plus :size="14" /> Add a draw rule
      </Button>
      <p v-if="drawRules.length" class="m-0 text-xs text-(--fg-3)">Each learner gets {{ perAttempt }} questions.</p>
    </div>
  </fieldset>
</template>
