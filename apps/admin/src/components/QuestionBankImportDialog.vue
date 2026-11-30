<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Download, FileUp } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { ApiError } from '@/api/client'
import { bulkCreateQuestionBankItems } from '@/api/assessment'
import { TEMPLATE_CSV, parseQuestionCsv, type ImportResult } from '@/lib/question-import'

/**
 * Adds many questions to the bank from a spreadsheet saved as CSV. The file is read and checked
 * here row by row; the server checks again and adds everything or nothing, so a file with any
 * problem is fixed and chosen again rather than half imported.
 */
const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [boolean]; imported: [count: number] }>()

const fileName = ref('')
const parsed = ref<ImportResult | null>(null)
const serverErrors = ref<{ line: number; message: string }[]>([])
const submitting = ref(false)

watch(() => props.open, (isOpen) => {
  if (isOpen) {
    fileName.value = ''
    parsed.value = null
    serverErrors.value = []
  }
})

const problems = computed(() => (parsed.value?.rows ?? []).filter(r => r.errors.length > 0))
const warned = computed(() => (parsed.value?.rows ?? []).filter(r => r.errors.length === 0 && r.warnings.length > 0))
const readyCount = computed(() => (parsed.value?.rows ?? []).filter(r => r.item).length)
const canImport = computed(() => parsed.value !== null && !parsed.value.fileError && problems.value.length === 0 && readyCount.value > 0)

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  fileName.value = file.name
  serverErrors.value = []
  parsed.value = parseQuestionCsv(await file.text())
}

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([TEMPLATE_CSV], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'question-template.csv'
  link.click()
  URL.revokeObjectURL(url)
}

async function submit() {
  if (!parsed.value || !canImport.value) return
  const rows = parsed.value.rows
  submitting.value = true
  serverErrors.value = []
  try {
    const result = await bulkCreateQuestionBankItems(rows.map(r => r.item!))
    if (result.errors.length > 0) {
      // The server's row is the item's position; show the file's line so it can be found in the spreadsheet.
      serverErrors.value = result.errors.map(e => ({ line: rows[e.row - 1]?.line ?? e.row, message: e.message }))
      return
    }
    toast.success(`${result.created} questions added.`)
    emit('imported', result.created)
    emit('update:open', false)
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : 'Failed to import questions.')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="(value) => emit('update:open', value)">
    <DialogContent class="max-h-[85vh] max-w-2xl overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Import questions from a file</DialogTitle>
        <DialogDescription>
          Add up to 500 questions at once from a spreadsheet saved as CSV. Multiple choice, number, algebra (expression) and
          fill-in-the-blank questions are supported. If any row has a problem, nothing is added.
        </DialogDescription>
      </DialogHeader>

      <div class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <Button variant="outline" type="button" @click="downloadTemplate"><Download :size="14" /> Download the template</Button>
          <label class="inline-flex h-9 cursor-pointer items-center gap-2 rounded-(--ra-md) border border-(--line-2) px-3 text-sm text-(--fg-2) hover:bg-(--bg-3)">
            <FileUp :size="14" /> Choose a CSV file
            <input type="file" accept=".csv,.txt,text/csv" class="sr-only" @change="onFile">
          </label>
          <span v-if="fileName" class="text-xs text-(--fg-3)">{{ fileName }}</span>
        </div>

        <p v-if="parsed?.fileError" class="m-0 text-sm text-(--danger)">{{ parsed.fileError }}</p>

        <template v-else-if="parsed">
          <p class="m-0 text-sm text-(--fg-2)">
            <strong>{{ readyCount }}</strong> of {{ parsed.rows.length }} questions are ready<template v-if="problems.length">,
              <strong class="text-(--danger)">{{ problems.length }}</strong> need fixing</template>.
          </p>

          <ul v-if="problems.length" class="m-0 flex max-h-56 list-none flex-col gap-1.5 overflow-y-auto p-0 text-sm">
            <li v-for="row in problems" :key="row.line" class="text-(--danger)">
              <strong>Line {{ row.line }}</strong> ({{ row.summary }}): {{ row.errors.join(' ') }}
            </li>
          </ul>

          <p v-if="warned.length" class="m-0 text-xs text-(--fg-3)">
            {{ warned.length }} question{{ warned.length === 1 ? ' has' : 's have' }} no <code>topic:</code> tag and
            won't match a syllabus topic. You can still import them.
          </p>

          <ul v-if="serverErrors.length" class="m-0 flex max-h-40 list-none flex-col gap-1.5 overflow-y-auto p-0 text-sm">
            <li v-for="(error, index) in serverErrors" :key="index" class="text-(--danger)">
              <strong>Line {{ error.line }}</strong>: {{ error.message }}
            </li>
          </ul>
        </template>

        <details class="text-xs text-(--fg-3)">
          <summary class="cursor-pointer">What goes in each column</summary>
          <ul class="mt-2 mb-0 flex list-disc flex-col gap-1 pl-5">
            <li><strong>type</strong>: choice (default), number, expression or cloze</li>
            <li><strong>question</strong>: the question. For cloze, write blanks as [[answer|alternative]]</li>
            <li><strong>option_a … option_f</strong> and <strong>correct</strong> (a letter): multiple choice</li>
            <li><strong>answer</strong>: number (0.75 or 3/4) or expression (x^2-1, (3,-2)); <strong>tolerance</strong> and <strong>unit</strong> for numbers</li>
            <li><strong>tags</strong>: separated by ; for example topic:math.alg.quadratic-equations; class:ss2; diff:2</li>
          </ul>
        </details>
      </div>

      <DialogFooter>
        <Button variant="outline" type="button" @click="emit('update:open', false)">Cancel</Button>
        <Button type="button" :disabled="!canImport || submitting" @click="submit">
          {{ submitting ? 'Importing…' : `Import ${readyCount} question${readyCount === 1 ? '' : 's'}` }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
