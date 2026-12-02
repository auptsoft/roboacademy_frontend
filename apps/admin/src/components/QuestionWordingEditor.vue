<script setup lang="ts">
import { ref } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/api/client'
import { correctQuestionWording, type AuthoredQuestion } from '@/api/assessment'
import { parseTags } from '@/components/questions/question-rows'

/**
 * Fixes the wording of one quiz question after learners have attempted it: a typo, a clearer
 * sentence, a tag. It can't change what counts as right (answers, the number of options, scoring):
 * that needs a clone, so earlier scores stay true.
 */
const props = defineProps<{ assessmentId: string; question: AuthoredQuestion }>()
const emit = defineEmits<{ saved: [] }>()

const isChoice = !props.question.kind || props.question.kind === 'choice'
const definition = props.question.definition as unknown as { prompt?: string; explanation?: string } | null

const text = ref(props.question.text)
const options = ref([...props.question.options])
const prompt = ref(definition?.prompt ?? '')
const explanation = ref(definition?.explanation ?? '')
const tags = ref((props.question.tags ?? []).join(', '))
const saving = ref(false)

const field = 'h-9 w-full rounded-(--ra-md) border border-(--line-2) bg-(--bg-3) px-2.5 text-sm text-(--fg-2) outline-none'

async function save() {
  saving.value = true
  try {
    await correctQuestionWording(props.assessmentId, props.question.id, isChoice
      ? { text: text.value, options: options.value, tags: parseTags(tags.value) }
      : { prompt: prompt.value, explanation: explanation.value, tags: parseTags(tags.value) })
    toast.success('Question updated.')
    emit('saved')
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : 'Failed to update the question.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form class="mt-3 flex flex-col gap-2 border-t border-(--line-1) pt-3" @submit.prevent="save">
    <template v-if="isChoice">
      <label class="grid gap-1 text-xs text-(--fg-3)">Question <input v-model="text" :class="field"></label>
      <label v-for="(_, index) in options" :key="index" class="grid gap-1 text-xs text-(--fg-3)">
        Option {{ String.fromCharCode(65 + index) }}<template v-if="index === question.correctOptionIndex"> (correct)</template>
        <input v-model="options[index]" :class="field">
      </label>
    </template>
    <template v-else>
      <label class="grid gap-1 text-xs text-(--fg-3)">Question <input v-model="prompt" :class="field"></label>
      <label class="grid gap-1 text-xs text-(--fg-3)">Working (shown once answered) <input v-model="explanation" :class="field"></label>
    </template>
    <label class="grid gap-1 text-xs text-(--fg-3)">Tags, comma-separated <input v-model="tags" :class="field" placeholder="topic:math.alg.quadratic-equations, class:ss2"></label>
    <p class="m-0 text-xs text-(--fg-4)">Wording only. To change an answer or the options, clone the quiz.</p>
    <Button type="submit" size="sm" class="self-start" :disabled="saving">{{ saving ? 'Saving…' : 'Save wording' }}</Button>
  </form>
</template>
