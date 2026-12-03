<script setup lang="ts">
import { computed, ref } from 'vue'
import RaButton from '../ui/RaButton.vue'
import { renderRichText } from '../../lib/rich-text'
import { evaluateNumber, expressionsEquivalent } from '../../lib/math-answer'
import type { BlockResult, ExpressionBlock } from './types'

// An algebra answer typed as an expression or an ordered pair. Any equal expression is right, so
// "3 + 2x" matches "2x + 3" and "(x+1)(x-1)" matches "x^2 - 1" (see lib/math-answer).
const props = defineProps<{ block: ExpressionBlock; result: BlockResult | null }>()
const emit = defineEmits<{ resolved: [result: BlockResult] }>()

const input = ref('')
const tries = ref<string[]>([])
const message = ref('')

const resolved = computed(() => props.result !== null)
const canGiveUp = computed(() => !resolved.value && tries.value.length >= 2)

function check() {
  const typed = input.value.trim()
  if (!typed) return
  // A bare number is fine when the answer is one; a stray symbol or unbalanced bracket is not.
  if (evaluateNumber(typed) === null && !/[a-zA-Z(]/.test(typed)) {
    message.value = 'Type your answer using numbers, letters, + - × ÷ and ^ for powers, like 2x + 3.'
    return
  }
  tries.value = [...tries.value, typed]
  if (expressionsEquivalent(props.block.answer, typed)) {
    message.value = ''
    emit('resolved', { correct: true, attempts: tries.value.length, answer: { values: [...tries.value] } })
  } else {
    message.value = 'Not quite. Check your working and try again.'
  }
}

function showAnswer() {
  message.value = ''
  emit('resolved', { correct: false, attempts: tries.value.length, answer: { values: [...tries.value] } })
}
</script>

<template>
  <div>
    <div class="rich-text mb-3 text-[15px] font-semibold text-(--fg-1)" v-html="renderRichText(block.prompt)" />

    <div v-if="!resolved">
      <input
        v-model="input"
        type="text"
        inputmode="text"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        aria-label="Your answer"
        :aria-invalid="!!message"
        placeholder="e.g. 2x + 3"
        class="h-10 w-full max-w-sm rounded-(--ra-md) border bg-(--bg-2) px-3 font-mono text-[15px] text-(--fg-1) outline-none focus:border-(--brand-blue)"
        :class="message ? 'border-(--danger)' : 'border-(--line-2)'"
        @input="message = ''"
        @keydown.enter="check"
      >
      <p class="mt-1.5 mb-0 text-xs text-(--fg-3)">Write powers with ^ (x^2), roots as sqrt(x), pairs like (3, -2).</p>
    </div>
    <p v-if="message" class="mt-2 mb-0 text-[13px] text-(--danger)" aria-live="polite">{{ message }}</p>
    <p v-if="!resolved && tries.length" class="mt-1 mb-0 text-xs text-(--fg-3)">You tried: {{ tries.join(' ; ') }}</p>

    <div v-if="!resolved" class="mt-4 flex items-center gap-2">
      <RaButton :disabled="!input.trim()" @click="check">Check</RaButton>
      <RaButton v-if="canGiveUp" variant="ghost" @click="showAnswer">Show answer</RaButton>
    </div>
    <div v-else class="rounded-(--ra-md) bg-(--bg-3) px-3.5 py-3 text-[13px] text-(--fg-2)" aria-live="polite">
      <div class="mb-1 font-semibold" :class="result!.correct ? 'text-(--success)' : 'text-(--fg-1)'">
        {{ result!.correct ? 'Correct!' : 'The answer is' }} <code class="font-mono">{{ block.answer }}</code>
      </div>
      <div v-if="block.explanation" class="rich-text leading-[1.6]" v-html="renderRichText(block.explanation)" />
    </div>
  </div>
</template>
