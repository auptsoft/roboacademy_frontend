<script setup lang="ts">
import { ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import Input from '@/components/ui/input.vue'
import Label from '@/components/ui/label.vue'
import { cancelReauth, completeReauth, reauthState } from '@/lib/reauth'
import { getCurrentUser, reauthenticate } from '@/store/auth'

const password = ref('')
const loading = ref(false)
const errorMessage = ref('')

watch(
  () => reauthState.open,
  (open) => {
    if (open) {
      password.value = ''
      errorMessage.value = ''
    }
  },
)

async function submit() {
  errorMessage.value = ''
  loading.value = true
  try {
    await reauthenticate(password.value)
    completeReauth()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Unable to sign in. Please try again.'
  } finally {
    loading.value = false
  }
}

function signOut() {
  cancelReauth()
}
</script>

<template>
  <!-- Not dismissible: the only ways out are signing back in or signing out. -->
  <Dialog :open="reauthState.open" @update:open="() => {}">
    <DialogContent :show-close-button="false">
      <DialogHeader>
        <DialogTitle>Session expired</DialogTitle>
        <DialogDescription>
          Enter your password to keep working. Your changes on this page are still here.
        </DialogDescription>
      </DialogHeader>
      <form class="flex flex-col gap-4" @submit.prevent="submit">
        <div class="flex flex-col gap-1.5">
          <Label for="reauth-email">Email Address</Label>
          <Input id="reauth-email" :model-value="getCurrentUser()?.email ?? ''" type="email" readonly autocomplete="username" />
        </div>
        <div class="flex flex-col gap-1.5">
          <Label for="reauth-password">Password</Label>
          <Input
            id="reauth-password"
            v-model="password"
            type="password"
            required
            autofocus
            autocomplete="current-password"
          />
        </div>
        <p v-if="errorMessage" class="m-0 text-[13px] text-(--danger)">{{ errorMessage }}</p>
        <DialogFooter>
          <Button type="button" variant="ghost" :disabled="loading" @click="signOut">Sign out</Button>
          <Button type="submit" :disabled="loading || !password">{{ loading ? 'Signing in…' : 'Sign in' }}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
