<script setup lang="ts">
import { computed, ref } from 'vue'
import { renderRichText } from '@/lib/rich-text'
import { Button } from '@/components/ui/button'

const props = defineProps<{
  modelValue: string | null
  placeholder?: string
  rows?: number
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const previewing = ref(false)

// The same renderer learners see: raw HTML or Markdown, plus maths between $…$ (inline) or $$…$$
// (display), sanitised before it's rendered via v-html.
const renderedHtml = computed(() => renderRichText(props.modelValue))
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex items-center justify-between">
      <span class="text-xs text-(--fg-4)">HTML or Markdown · maths: $x^2$ or $$\frac{a}{b}$$</span>
      <Button variant="ghost" size="sm" type="button" @click="previewing = !previewing">
        {{ previewing ? 'Edit' : 'Preview' }}
      </Button>
    </div>
    <textarea
      v-if="!previewing"
      :value="modelValue ?? ''"
      :rows="rows ?? 6"
      :placeholder="placeholder"
      class="w-full resize-none rounded-(--ra-md) border border-(--line-2) bg-(--bg-3) px-2.5 py-1.75 font-mono text-sm text-(--fg-2) outline-none placeholder:text-(--fg-4)"
      @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    />
    <div
      v-else
      class="min-h-24 rounded-(--ra-md) border border-(--line-2) bg-(--bg-3) px-2.5 py-1.75 text-sm text-(--fg-2)"
      v-html="renderedHtml"
    />
  </div>
</template>
