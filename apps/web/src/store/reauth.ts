import { reactive } from 'vue'

// Drives the "confirm your password" dialog (components/auth/ReauthDialog.vue). The API client
// asks for it when the session can't be renewed silently; every request that fails meanwhile
// shares the one prompt and waits for its outcome.
export const reauthState = reactive({ open: false })

let pending: Promise<boolean> | null = null
let settle: ((signedIn: boolean) => void) | null = null

/** Resolves true once the user has signed in again, false if they gave up (signed out). */
export function requestReauth(): Promise<boolean> {
  if (!pending) {
    pending = new Promise<boolean>((resolve) => {
      settle = (signedIn) => {
        reauthState.open = false
        pending = null
        settle = null
        resolve(signedIn)
      }
    })
    reauthState.open = true
  }
  return pending
}

export function resolveReauth(signedIn: boolean): void {
  settle?.(signedIn)
}
