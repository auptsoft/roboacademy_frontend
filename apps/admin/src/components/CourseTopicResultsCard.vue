<script setup lang="ts">
import { ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { RaCard } from '@roboacademy/ui'
import { ChevronDown } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible'
import { ApiError } from '@/api/client'
import { getTopicReport, type TopicReportRow } from '@/api/assessment'
import { listClasses, type AdminClass } from '@/api/identity'

/**
 * How learners did on each syllabus topic, from the topic: tags on the course's quiz questions,
 * weakest first, for everyone or for one class. Each learner counts once per quiz, by their latest
 * attempt. Attempts from before results were kept are left out.
 */
const props = defineProps<{ courseId: string }>()

const open = ref(false)
const loading = ref(false)
const loaded = ref(false)
const classes = ref<AdminClass[]>([])
const classId = ref('')
const rows = ref<TopicReportRow[]>([])
const learners = ref(0)

async function load() {
  loading.value = true
  try {
    if (classes.value.length === 0) classes.value = (await listClasses(1, 100)).items
    const report = await getTopicReport(props.courseId, { classId: classId.value || undefined })
    rows.value = report.topics
    learners.value = report.learners
    loaded.value = true
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : 'Failed to load the report.')
  } finally {
    loading.value = false
  }
}

watch(open, (isOpen) => { if (isOpen && !loaded.value) void load() })

function tone(percent: number): string {
  return percent < 50 ? 'bg-(--danger)' : percent < 70 ? 'bg-(--warning,#d99a1b)' : 'bg-(--success)'
}
</script>

<template>
  <RaCard id="topic-results" :padding="0" class="scroll-mt-6 overflow-hidden">
    <Collapsible v-model:open="open">
      <CollapsibleTrigger class="flex w-full items-center justify-between gap-3 py-5 px-6 text-left">
        <div>
          <h3 class="m-0 text-lg font-bold text-(--fg-1)">Results by topic</h3>
          <p class="m-0 mt-1 text-xs text-(--fg-3)">Which syllabus topics learners are weakest on, from the tags on quiz questions.</p>
        </div>
        <Button variant="ghost" size="icon-sm" type="button" tabindex="-1" aria-hidden="true">
          <ChevronDown :size="16" :class="open ? 'rotate-180' : ''" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div class="flex flex-col gap-3 border-t border-(--line-1) px-6 py-4">
          <label class="flex items-center gap-2 text-sm text-(--fg-2)">
            Class
            <select
              v-model="classId"
              class="h-9 rounded-(--ra-md) border border-(--line-2) bg-(--bg-3) px-2.5 text-sm text-(--fg-2) outline-none"
              @change="load"
            >
              <option value="">Everyone</option>
              <option v-for="item in classes" :key="item.classId" :value="item.classId">{{ item.name }}</option>
            </select>
          </label>

          <p v-if="loading" class="m-0 text-sm text-(--fg-3)">Loading…</p>
          <p v-else-if="loaded && rows.length === 0" class="m-0 text-sm text-(--fg-3)">
            Nothing to show yet. Results appear once learners have taken quizzes whose questions carry topic: tags.
          </p>
          <template v-else-if="rows.length">
            <p class="m-0 text-xs text-(--fg-3)">{{ learners }} learner{{ learners === 1 ? '' : 's' }}. Weakest topics first.</p>
            <ul class="m-0 flex list-none flex-col gap-2.5 p-0">
              <li v-for="row in rows" :key="row.topic" class="flex flex-col gap-1">
                <div class="flex items-baseline justify-between gap-3 text-sm">
                  <code class="text-(--fg-2)">{{ row.topic }}</code>
                  <span class="text-(--fg-1) font-semibold">{{ row.averagePercent }}%</span>
                </div>
                <div class="h-1.5 w-full overflow-hidden rounded-full bg-(--bg-3)" role="presentation">
                  <div class="h-full rounded-full" :class="tone(row.averagePercent)" :style="{ width: `${Math.min(100, row.averagePercent)}%` }" />
                </div>
                <span class="text-xs text-(--fg-3)">{{ row.learners }} learner{{ row.learners === 1 ? '' : 's' }}, {{ row.answers }} answers, {{ row.questionsInPool }} question{{ row.questionsInPool === 1 ? '' : 's' }} in the quizzes</span>
              </li>
            </ul>
          </template>
        </div>
      </CollapsibleContent>
    </Collapsible>
  </RaCard>
</template>
