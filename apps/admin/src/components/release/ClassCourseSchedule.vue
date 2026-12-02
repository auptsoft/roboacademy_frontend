<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { RaCard, RaChip } from '@roboacademy/ui'
import { ChevronDown } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible'
import { ApiError } from '@/api/client'
import { getReleaseSchedule, setClassReleaseSchedule, type ReleaseSchedule } from '@/api/learning'
import { closesIso, lastOpenDay, opensIso, toDateInput } from '@/lib/release-dates'
import ReleaseDateRows from './ReleaseDateRows.vue'

/** One course on a class's Schedule tab: when this class gets each of its modules. */
const props = defineProps<{ classId: string; courseId: string; title: string; via?: string }>()

const open = ref(false)
const loading = ref(false)
const saving = ref(false)
const failed = ref('')
const schedule = ref<ReleaseSchedule | null>(null)
const from = ref<Record<string, string>>({})
const through = ref<Record<string, string>>({})

// The server lists only the classes this person may set, so being listed means they can edit.
const mine = computed(() => schedule.value?.classes.find(c => c.classId === props.classId) ?? null)
const ownDates = computed(() => mine.value?.modules.length ?? 0)

async function load() {
  loading.value = true
  failed.value = ''
  try {
    schedule.value = await getReleaseSchedule(props.courseId)
    const dates = mine.value?.modules ?? []
    const of = (moduleId: string) => dates.find(d => d.moduleId === moduleId)
    from.value = Object.fromEntries(schedule.value.modules.map(m => [m.moduleId, toDateInput(of(m.moduleId)?.availableFrom)]))
    through.value = Object.fromEntries(schedule.value.modules.map(m => [m.moduleId, lastOpenDay(of(m.moduleId)?.availableUntil)]))
  } catch (error) {
    failed.value = error instanceof ApiError ? error.message : 'Failed to load the schedule.'
  } finally {
    loading.value = false
  }
}

watch(open, (isOpen) => { if (isOpen && !schedule.value) void load() })

async function save() {
  if (!schedule.value) return
  const modules = schedule.value.modules.map(m => ({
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
    await setClassReleaseSchedule(props.courseId, props.classId, modules)
    toast.success(`Schedule saved for ${props.title}.`)
    await load()
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : 'Failed to save the schedule.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <RaCard :padding="0" class="overflow-hidden">
    <Collapsible v-model:open="open">
      <CollapsibleTrigger class="flex w-full items-center justify-between gap-3 py-4 px-6 text-left">
        <span class="flex flex-wrap items-center gap-2">
          <span class="text-sm font-semibold text-(--fg-1)">{{ title }}</span>
          <span v-if="via" class="text-xs text-(--fg-4)">via {{ via }}</span>
          <RaChip v-if="schedule && ownDates" tone="info">{{ ownDates }} module{{ ownDates === 1 ? '' : 's' }} with own dates</RaChip>
        </span>
        <ChevronDown :size="16" class="shrink-0 text-(--fg-3)" :class="open ? 'rotate-180' : ''" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div class="border-t border-(--line-1) px-6 py-4">
          <p v-if="loading && !schedule" class="m-0 text-sm text-(--fg-3)">Loading…</p>
          <p v-else-if="failed" class="m-0 text-sm text-(--danger)">{{ failed }}</p>
          <template v-else-if="schedule">
            <p v-if="schedule.modules.length === 0" class="m-0 text-sm text-(--fg-3)">This course has no modules yet.</p>
            <form v-else class="flex flex-col gap-3" @submit.prevent="save">
              <p v-if="!mine" class="m-0 text-xs text-(--fg-3)">
                You can see the course's dates. Only a school admin or this class's teacher can set the class's own.
              </p>
              <ReleaseDateRows v-model:from="from" v-model:through="through" :modules="schedule.modules" for-class :disabled="!mine" />
              <Button v-if="mine" type="submit" class="self-start" :disabled="saving">{{ saving ? 'Saving…' : 'Save schedule' }}</Button>
            </form>
          </template>
        </div>
      </CollapsibleContent>
    </Collapsible>
  </RaCard>
</template>
