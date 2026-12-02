<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RaCard } from '@roboacademy/ui'
import { getPath } from '@/api/learning'
import type { ClassCourseAssignment, ClassPathAssignment } from '@/api/identity'
import ClassCourseSchedule from './ClassCourseSchedule.vue'

/**
 * A class's Schedule tab: every course the class has - assigned directly, or inside a learning path
 * it has - with the dates this class gets each module. Dates set here replace the course's own for
 * this class only.
 */
const props = defineProps<{ classId: string; courses: ClassCourseAssignment[]; paths: ClassPathAssignment[] }>()

const rows = ref<{ courseId: string; title: string; via?: string }[]>([])
const loading = ref(true)
/** Paths whose courses couldn't be read, so a missing course isn't silent. */
const unreadable = ref<string[]>([])

onMounted(async () => {
  const found = new Map<string, { courseId: string; title: string; via?: string }>(
    props.courses.map(c => [c.courseId, { courseId: c.courseId, title: c.title }]))
  const paths = await Promise.all(props.paths.map(async (p) => {
    try {
      return { title: p.title, steps: [...(await getPath(p.pathId)).steps].sort((a, b) => a.order - b.order) }
    } catch {
      unreadable.value.push(p.title)
      return null
    }
  }))
  for (const path of paths) {
    for (const step of path?.steps ?? []) {
      if (!found.has(step.courseId)) found.set(step.courseId, { courseId: step.courseId, title: step.courseTitle, via: path!.title })
    }
  }
  rows.value = [...found.values()]
  loading.value = false
})
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="m-0 text-sm text-(--fg-3)">
      When this class gets each module. Dates set here apply to this class only; a module without them follows the course.
      A learner who is also in another class gets a module as soon as either class has it open.
    </p>
    <p v-if="unreadable.length" class="m-0 text-sm text-(--danger)">
      Couldn't load the courses of: {{ unreadable.join(', ') }}.
    </p>
    <p v-if="loading" class="m-0 text-sm text-(--fg-3)">Loading…</p>
    <RaCard v-else-if="rows.length === 0" class="p-8 text-center">
      <p class="m-0 text-sm text-(--fg-3)">This class has no courses yet. Assign one on the Courses or Learning Paths tab.</p>
    </RaCard>
    <ClassCourseSchedule v-for="row in rows" v-else :key="row.courseId" :class-id="classId" :course-id="row.courseId" :title="row.title" :via="row.via" />
  </div>
</template>
