<script setup lang="ts">
import { computed, ref } from 'vue'
import { RaCard, RaChip } from '@roboacademy/ui'
import { ChevronDown } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible'
import type { CourseModuleItem } from '@/api/learning'

/** Which syllabus topics a course covers: each topic code used on its lessons, and how many lessons carry it. */
const props = defineProps<{ modules: CourseModuleItem[] }>()
const open = ref(false)

const coverage = computed(() => {
  const topics = new Map<string, { lessons: number; modules: Set<string> }>()
  let untagged = 0
  let total = 0
  for (const module of props.modules) {
    for (const lesson of module.lessons) {
      total++
      const codes = lesson.topics ?? []
      if (codes.length === 0) untagged++
      for (const code of codes) {
        const entry = topics.get(code) ?? { lessons: 0, modules: new Set<string>() }
        entry.lessons++
        entry.modules.add(module.title)
        topics.set(code, entry)
      }
    }
  }
  return {
    rows: [...topics.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([code, v]) => ({ code, lessons: v.lessons, modules: [...v.modules] })),
    untagged,
    total,
  }
})
</script>

<template>
  <RaCard id="coverage" :padding="0" class="scroll-mt-6 overflow-hidden">
    <Collapsible v-model:open="open">
      <CollapsibleTrigger class="flex w-full items-center justify-between gap-3 py-5 px-6 text-left">
        <div>
          <h3 class="m-0 text-lg font-bold text-(--fg-1)">Syllabus coverage</h3>
          <p class="m-0 mt-1 text-xs text-(--fg-3)">
            {{ coverage.rows.length }} topic{{ coverage.rows.length === 1 ? '' : 's' }} covered
            <template v-if="coverage.untagged"> · {{ coverage.untagged }} of {{ coverage.total }} lessons have no topic yet</template>
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" type="button" tabindex="-1" aria-hidden="true">
          <ChevronDown :size="16" :class="open ? 'rotate-180' : ''" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div class="border-t border-(--line-1) px-6 py-4">
          <p v-if="coverage.rows.length === 0" class="m-0 text-sm text-(--fg-3)">
            No lesson has a topic. Add one in a lesson's settings, as a code like math.alg.quadratic-equations.
          </p>
          <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
            <li v-for="row in coverage.rows" :key="row.code" class="flex flex-wrap items-center gap-2 text-sm">
              <RaChip>{{ row.code }}</RaChip>
              <span class="text-(--fg-2)">{{ row.lessons }} lesson{{ row.lessons === 1 ? '' : 's' }}</span>
              <span class="text-xs text-(--fg-3)">in {{ row.modules.join(', ') }}</span>
            </li>
          </ul>
        </div>
      </CollapsibleContent>
    </Collapsible>
  </RaCard>
</template>
