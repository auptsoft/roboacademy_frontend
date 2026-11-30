import { reactive } from 'vue'

// Drives the "session expired" password modal (components/ReauthDialog.vue). Every request that
// hits an unrecoverable 401 awaits the same promise, so one sign-in unblocks all of them.
export const reauthState = reactive({ open: false })

let pending: { promise: Promise<void>; resolve: () => void; reject: (reason: Error) => void } | null = null

/** Opens the modal (if not already open); resolves once the user signs in, rejects if they sign out. */
export function requestReauth(): Promise<void> {
  if (!pending) {
    let resolve!: () => void
    let reject!: (reason: Error) => void
    const promise = new Promise<void>((res, rej) => {
      resolve = res
      reject = rej
    })
    pending = { promise, resolve, reject }
    reauthState.open = true
  }
  return pending.promise
}

export function completeReauth(): void {
  reauthState.open = false
  pending?.resolve()
  pending = null
}

export function cancelReauth(): void {
  reauthState.open = false
  pending?.reject(new Error('Signed out.'))
  pending = null
}
