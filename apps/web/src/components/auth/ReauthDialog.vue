<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { RaButton } from '@roboacademy/ui'
import { ApiError } from '@/api/client'
import { getCurrentUser, logout, reauthenticate } from '@/store/auth'
import { reauthState, resolveReauth } from '@/store/reauth'

// Shown when the session can't be renewed silently (the refresh token expired or was revoked), so
// a learner mid-course confirms their password instead of being thrown out to the login page and
// losing their place. The request that failed is retried once they're back in.
const password = ref('')
const submitting = ref(false)
const errorMessage = ref('')
const input = ref<HTMLInputElement | null>(null)

const email = computed(() => getCurrentUser()?.email ?? '')

watch(() => reauthState.open, async (open) => {
  if (!open) return
  password.value = ''
  errorMessage.value = ''
  await nextTick()
  input.value?.focus()
})

async function submit() {
  errorMessage.value = ''
  submitting.value = true
  try {
    await reauthenticate(password.value)
    resolveReauth(true)
  } catch (error) {
    errorMessage.value = error instanceof ApiError && error.status < 500
      ? error.message
      : 'Unable to sign in. Check your connection and try again.'
    password.value = ''
    input.value?.focus()
  } finally {
    submitting.value = false
  }
}

function signOut() {
  logout()
  resolveReauth(false)
}
</script>

<template>
  <div v-if="reauthState.open" class="fixed inset-0 z-[70] flex items-center justify-center p-4">
    <div class="absolute inset-0 bg-black/50" />
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reauth-title"
      class="relative w-full max-w-md rounded-(--ra-lg) border border-(--line-1) bg-(--bg-1) p-6 shadow-(--elev-2)"
    >
      <h2 id="reauth-title" class="m-0 text-lg font-bold text-(--fg-1)">Confirm your password</h2>
      <p class="mt-1.5 mb-0 text-sm leading-relaxed text-(--fg-3)">
        For your security, your session has ended. Enter your password to carry on where you left off.
      </p>

      <form class="mt-5 flex flex-col gap-4" @submit.prevent="submit">
        <p v-if="email" class="m-0 text-sm text-(--fg-2)">{{ email }}</p>
        <input
          ref="input"
          v-model="password"
          type="password"
          required
          autocomplete="current-password"
          placeholder="Password"
          aria-label="Password"
          class="h-10 w-full rounded-(--ra-md) border border-(--line-1) bg-(--bg-1) px-3 text-sm text-(--fg-1) outline-none focus:border-(--brand-blue)"
        >

        <p v-if="errorMessage" role="alert" class="m-0 text-[13px] text-(--danger)">{{ errorMessage }}</p>

        <div class="flex justify-end gap-2.5">
          <RaButton variant="secondary" type="button" @click="signOut">Sign out</RaButton>
          <RaButton variant="primary" :disabled="!password || submitting">{{ submitting ? 'Signing in…' : 'Continue' }}</RaButton>
        </div>
      </form>
    </div>
  </div>
</template>
