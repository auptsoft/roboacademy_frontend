import { ref } from 'vue'
import { ApiError } from '@/api/client'
import { recordBlockResponse, recordLessonProgress } from '@/api/learning'
import { getCurrentUser } from '@/store/auth'
import { outboxAdd, outboxDelete, outboxList, type OutboxEntry } from './offline-store'

/** Entries waiting to be sent for the signed-in user. */
export const pendingSyncCount = ref(0)
export const isOnline = ref(typeof navigator === 'undefined' ? true : navigator.onLine)
/** Lesson completions the server refused when they were synced, for the page to explain. */
export const rejectedCompletions = ref<{ courseId: string; lessonId: string; message: string }[]>([])

const RETRY_INTERVAL_MS = 60_000
let flushing: Promise<boolean> | null = null
let followUp: Promise<boolean> | null = null
let started = false

type NewEntry = OutboxEntry extends infer E ? E extends OutboxEntry ? Omit<E, 'id' | 'userId' | 'queuedAt'> : never : never

/** Queues work for the server and tries to send it straight away. True if it's been sent. */
export async function enqueue(entry: NewEntry): Promise<boolean> {
  const userId = getCurrentUser()?.userId
  if (!userId) return false
  const queued = { ...entry, userId, queuedAt: Date.now() } as OutboxEntry
  if (!(await outboxAdd(queued))) {
    // The device store isn't usable (blocked storage, private mode): send it straight away
    // rather than lose it.
    const outcome = await send(queued)
    return outcome === 'sent' || outcome === 'dropped'
  }
  return flushOutbox()
}

/**
 * Sends the queue oldest first, so a lesson's answers always reach the server before its
 * completion (which the server refuses without them). Stops at the first network failure (or a
 * signed-out session or rate limit) and tries again later. A server error holds back only the rest
 * of that lesson's entries, so one failing request can't stall every other lesson. A request the
 * server rejects for good (4xx) is dropped, or it would block everything behind it. True when
 * nothing is left to send.
 *
 * A call made while a pass is running gets a fresh pass after it, not the running one: that pass
 * read the queue before the caller's entry was added, so it would leave the entry unsent.
 */
export function flushOutbox(): Promise<boolean> {
  if (flushing) {
    followUp ??= flushing.then(() => {
      followUp = null
      return flushOutbox()
    })
    return followUp
  }
  flushing = (async () => {
    try {
      const userId = getCurrentUser()?.userId
      if (!userId) return false
      const held = new Set<string>()
      for (const entry of await outboxList(userId)) {
        const lesson = `${entry.courseId}:${entry.lessonId}`
        if (held.has(lesson)) continue
        const outcome = await send(entry)
        if (outcome === 'stop') break
        if (outcome === 'retry') {
          held.add(lesson)
          continue
        }
        await outboxDelete(entry.id!)
      }
      const left = (await outboxList(userId)).length
      pendingSyncCount.value = left
      return left === 0
    } finally {
      flushing = null
    }
  })()
  return flushing
}

async function send(entry: OutboxEntry): Promise<'sent' | 'dropped' | 'retry' | 'stop'> {
  try {
    if (entry.kind === 'answer') {
      await recordBlockResponse(entry.courseId, entry.lessonId, entry.payload as Parameters<typeof recordBlockResponse>[2])
    } else {
      await recordLessonProgress(entry.courseId, [entry.lessonId], true)
    }
    return 'sent'
  } catch (error) {
    // No response at all (offline), a signed-out session or a rate limit: everything else would
    // fail the same way, so try it all again later.
    if (!(error instanceof ApiError) || error.status === 401 || error.status === 429) return 'stop'
    // A server error or timeout may be this request's alone: try it again later.
    if (error.status >= 500 || error.status === 408) return 'retry'
    console.warn('Dropped a queued request the server rejected:', entry.kind, error.message)
    if (entry.kind === 'progress') {
      rejectedCompletions.value = [
        ...rejectedCompletions.value,
        { courseId: entry.courseId, lessonId: entry.lessonId, message: error.message },
      ]
    }
    return 'dropped'
  }
}

/** Starts syncing: now, whenever the browser reconnects, and every minute while work is waiting. */
export function startOfflineSync(): void {
  if (started || typeof window === 'undefined') return
  started = true
  window.addEventListener('online', () => {
    isOnline.value = true
    void flushOutbox()
  })
  window.addEventListener('offline', () => (isOnline.value = false))
  setInterval(() => {
    if (pendingSyncCount.value > 0) void flushOutbox()
  }, RETRY_INTERVAL_MS)
  void flushOutbox()
}
