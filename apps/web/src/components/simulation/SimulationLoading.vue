<script setup lang="ts">
import { Loader2 } from 'lucide-vue-next'
import { RaCard } from '@roboacademy/ui'
</script>

<template>
  <div class="mt-6">
    <RaCard :padding="28" class="text-center" role="status" aria-live="polite">
      <div class="inline-flex items-center justify-center gap-2 text-sm font-semibold text-(--fg-1)">
        <Loader2 :size="16" class="animate-spin" aria-hidden="true" />
        Preparing your simulation…
      </div>
    </RaCard>
  </div>
</template>
