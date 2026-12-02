import { describe, expect, it } from 'vitest'
import type { CourseLessonDetail } from '@/api/learning'
import { planModuleDownload } from './offline-download'

const lesson = (over: Partial<CourseLessonDetail>): CourseLessonDetail => ({
  id: 'l', title: 'Lesson', type: 'Reading', order: 1, isRequired: true, allowUnenrolled: false, contentReference: null, context: null, ...over,
}) as CourseLessonDetail

describe('planModuleDownload', () => {
  it('plans the files of interactive lessons, leaving out video', () => {
    const interactive = lesson({
      id: 'a', title: 'Circuits', type: 'Interactive',
      content: {
        version: 1,
        blocks: [
          { id: 'b1', type: 'image', asset: 'lessons/a/1.png', alt: 'A circuit' },
          { id: 'b2', type: 'video', asset: 'lessons/a/2.mp4' },
          { id: 'b3', type: 'file', asset: 'lessons/a/3.pdf', name: 'Sheet' },
          { id: 'b4', type: 'text', body: 'No file here' },
        ],
      },
    })
    const plan = planModuleDownload([interactive, lesson({ id: 'v', type: 'Video' }), lesson({ id: 'p', type: 'Pdf' }), lesson({ id: 'r', type: 'Reading' })])

    expect(plan.lessons.map(l => l.lessonId)).toEqual(['a'])
    expect(plan.fileCount).toBe(2)
    expect(plan.interactive).toBe(1)
    expect(plan.skippedVideosAndPdfs).toBe(2)
  })

  it('has nothing to do for a module of text and quiz-only lessons', () => {
    const plan = planModuleDownload([
      lesson({ type: 'Reading' }),
      lesson({ type: 'Interactive', content: { version: 1, blocks: [{ id: 't', type: 'text', body: 'Hi' }] } }),
    ])
    expect(plan.lessons).toEqual([])
    expect(plan.fileCount).toBe(0)
  })
})
