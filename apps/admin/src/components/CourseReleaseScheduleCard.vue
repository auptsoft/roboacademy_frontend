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
import { closesIso, lastOpenDay, opensIso, toDateInput } from '@/lib/release-dates'
import ReleaseDateRows from '@/components/release/ReleaseDateRows.vue'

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

function fill() {
  const data = schedule.value
  if (!data) return
  const dates = editingClass.value
    ? (data.classes.find(c => c.classId === target.value)?.modules ?? [])
    : data.modules
  from.value = Object.fromEntries(data.modules.map(m => [m.moduleId, toDateInput(dates.find(d => d.moduleId === m.moduleId)?.availableFrom)]))
  through.value = Object.fromEntries(data.modules.map(m => [m.moduleId, lastOpenDay(dates.find(d => d.moduleId === m.moduleId)?.availableUntil)]))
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
              <ReleaseDateRows
                v-model:from="from" v-model:through="through"
                :modules="schedule.modules" :for-class="editingClass" :disabled="!canEdit"
              />
              <Button v-if="canEdit" type="submit" class="self-start" :disabled="saving">{{ saving ? 'Saving…' : 'Save schedule' }}</Button>
            </form>
          </template>
        </div>
      </CollapsibleContent>
    </Collapsible>
  </RaCard>
</template>
