<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { RaCard } from '@roboacademy/ui'
import { ChevronDown } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible'
import { ApiError } from '@/api/client'
import {
  getReleaseSchedule, setClassReleaseSchedule, setReleaseSchedule,
  type ModuleDates, type ReleaseSchedule,
} from '@/api/learning'

/**
 * When each module of a course opens and closes to learners: the pacing of a term. The course has
 * its own dates, and each class can have its own, so the same course reaches different classes at
 * different times. A class with dates for a module uses them instead of the course's; a learner in
 * several classes gets a module as soon as any of their classes opens it. Until it opens (or after
 * it closes) learners see the module's title and date but none of its lessons or assessments;
 * staff always see everything. School admins can set any class, and a teacher only their own.
 */
const props = defineProps<{ courseId: string }>()
const emit = defineEmits<{ saved: [] }>()

const COURSE = 'course'
const open = ref(false)
const loading = ref(false)
const saving = ref(false)
const schedule = ref<ReleaseSchedule | null>(null)
/** 'course', or a class id. */
const target = ref<string>(COURSE)
/** Module id -> the dates as typed (YYYY-MM-DD), '' for none. */
const from = ref<Record<string, string>>({})
const through = ref<Record<string, string>>({})

const classes = computed(() => schedule.value?.classes ?? [])
const editingClass = computed(() => target.value !== COURSE)
const canEdit = computed(() => (editingClass.value ? true : schedule.value?.canSetCourseDates ?? false))

/** An ISO time as the local calendar date the teacher meant. */
function toDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Opens at the start of that day, in the browser's time zone (the teacher's school). */
function opensIso(date: string): string | null {
  return date ? new Date(`${date}T00:00:00`).toISOString() : null
}

/** "Open through 20 March" closes at the start of the 21st, so the whole of the 20th counts. */
function closesIso(date: string): string | null {
  if (!date) return null
  const end = new Date(`${date}T00:00:00`)
  end.setDate(end.getDate() + 1)
  return end.toISOString()
}

/** The last open day of a closing time (the day before it, since closing is at the start of a day). */
function lastDay(iso: string | null | undefined): string {
  if (!iso) return ''
  return toDate(new Date(new Date(iso).getTime() - 1).toISOString())
}

function fill() {
  const data = schedule.value
  if (!data) return
  const dates = editingClass.value
    ? (data.classes.find(c => c.classId === target.value)?.modules ?? [])
    : data.modules
  from.value = Object.fromEntries(data.modules.map(m => [m.moduleId, toDate(dates.find(d => d.moduleId === m.moduleId)?.availableFrom)]))
  through.value = Object.fromEntries(data.modules.map(m => [m.moduleId, lastDay(dates.find(d => d.moduleId === m.moduleId)?.availableUntil)]))
}

async function load() {
  loading.value = true
  try {
    schedule.value = await getReleaseSchedule(props.courseId)
    if (!schedule.value.canSetCourseDates && target.value === COURSE && schedule.value.classes.length > 0) {
      target.value = schedule.value.classes[0]!.classId
    }
    fill()
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : 'Failed to load the schedule.')
  } finally {
    loading.value = false
  }
}

watch(open, (isOpen) => { if (isOpen && !schedule.value) void load() })
watch(target, fill)

function followCourse(moduleId: string) {
  from.value[moduleId] = ''
  through.value[moduleId] = ''
}

async function save() {
  if (!schedule.value) return
  const modules: ModuleDates[] = schedule.value.modules.map(m => ({
    moduleId: m.moduleId,
    availableFrom: opensIso(from.value[m.moduleId] ?? ''),
    availableUntil: closesIso(through.value[m.moduleId] ?? ''),
  }))
  if (modules.some(m => m.availableFrom && m.availableUntil && m.availableUntil <= m.availableFrom)) {
    toast.error('A module has to close after it opens.')
    return
  }
  saving.value = true
  try {
    if (editingClass.value) await setClassReleaseSchedule(props.courseId, target.value, modules)
    else await setReleaseSchedule(props.courseId, modules)
    toast.success('Release schedule saved.')
    await load()
    emit('saved')
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : 'Failed to save the schedule.')
  } finally {
    saving.value = false
  }
}

const dateInput = 'h-9 rounded-(--ra-md) border border-(--line-2) bg-(--bg-3) px-2.5 text-sm text-(--fg-2) outline-none disabled:opacity-60'
</script>

<template>
  <RaCard id="release" :padding="0" class="scroll-mt-6 overflow-hidden">
    <Collapsible v-model:open="open">
      <CollapsibleTrigger class="flex w-full items-center justify-between gap-3 py-5 px-6 text-left">
        <div>
          <h3 class="m-0 text-lg font-bold text-(--fg-1)">Release schedule</h3>
          <p class="m-0 mt-1 text-xs text-(--fg-3)">
            Open and close each module on dates, for the whole course or class by class.
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" type="button" tabindex="-1" aria-hidden="true">
          <ChevronDown :size="16" :class="open ? 'rotate-180' : ''" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div class="flex flex-col gap-3 border-t border-(--line-1) px-6 py-4">
          <p v-if="loading && !schedule" class="m-0 text-sm text-(--fg-3)">Loading…</p>
          <template v-else-if="schedule">
            <label class="flex flex-wrap items-center gap-2 text-sm text-(--fg-2)">
              Dates for
              <select v-model="target" class="h-9 rounded-(--ra-md) border border-(--line-2) bg-(--bg-3) px-2.5 text-sm text-(--fg-2) outline-none">
                <option :value="COURSE" :disabled="!schedule.canSetCourseDates">The whole course (default)</option>
                <option v-for="item in classes" :key="item.classId" :value="item.classId">{{ item.name }}</option>
              </select>
            </label>
            <p class="m-0 text-xs text-(--fg-3)">
              <template v-if="editingClass">
                A module with dates here uses them for this class instead of the course's. Leave both empty to follow the course.
                A learner in several classes gets a module as soon as any of their classes has it open.
              </template>
              <template v-else>
                These dates apply to every class and learner that doesn't have dates of its own for the module.
              </template>
            </p>
            <p v-if="!schedule.canSetCourseDates && !editingClass" class="m-0 text-xs text-(--fg-3)">
              You can set dates for the classes you teach.
            </p>
            <p v-if="!classes.length && !schedule.canSetCourseDates" class="m-0 text-sm text-(--fg-3)">
              None of your classes has this course yet.
            </p>

            <form v-else class="flex flex-col gap-3" @submit.prevent="save">
              <div v-for="module in schedule.modules" :key="module.moduleId" class="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span class="text-(--fg-2)">{{ String(module.order).padStart(2, '0') }}. {{ module.title }}</span>
                <span class="flex flex-wrap items-center gap-2">
                  <label class="flex items-center gap-1.5 text-xs text-(--fg-3)">
                    Opens
                    <input v-model="from[module.moduleId]" type="date" :disabled="!canEdit" :aria-label="`Opens on, ${module.title}`" :class="dateInput">
                  </label>
                  <label class="flex items-center gap-1.5 text-xs text-(--fg-3)">
                    Open through
                    <input v-model="through[module.moduleId]" type="date" :disabled="!canEdit" :aria-label="`Open through, ${module.title}`" :class="dateInput">
                  </label>
                  <Button
                    v-if="canEdit && (from[module.moduleId] || through[module.moduleId])"
                    variant="ghost" size="sm" type="button" @click="followCourse(module.moduleId)"
                  >
                    {{ editingClass ? 'Follow the course' : 'Clear' }}
                  </Button>
                </span>
              </div>
              <Button v-if="canEdit" type="submit" class="self-start" :disabled="saving">{{ saving ? 'Saving…' : 'Save schedule' }}</Button>
            </form>
          </template>
        </div>
      </CollapsibleContent>
    </Collapsible>
  </RaCard>
</template>
