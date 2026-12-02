import { assetKeys, parseInteractiveContent, type InteractiveLessonContent } from '@roboacademy/ui'
import type { CourseLessonDetail } from '@/api/learning'

/** What "save this module for offline" covers, worked out from the course the page already has. */
export interface ModuleDownloadPlan {
  /** Interactive lessons with files to save, and their content. */
  lessons: { lessonId: string; title: string; content: InteractiveLessonContent }[]
  /** Lessons counted but not saved: the lesson text and interactive content are already on the device
   * with the course, so this is only about files. */
  interactive: number
  /** Videos and PDFs are not saved: too large to keep on a phone sensibly. */
  skippedVideosAndPdfs: number
  /** Files that will be saved (everything but video, per lesson). */
  fileCount: number
}

export function planModuleDownload(lessons: CourseLessonDetail[]): ModuleDownloadPlan {
  const plan: ModuleDownloadPlan = { lessons: [], interactive: 0, skippedVideosAndPdfs: 0, fileCount: 0 }
  for (const lesson of lessons) {
    if (lesson.type === 'Video' || lesson.type === 'Pdf') {
      plan.skippedVideosAndPdfs++
      continue
    }
    if (lesson.type !== 'Interactive') continue
    plan.interactive++
    const content = parseInteractiveContent(lesson.content)
    if (!content) continue
    const videoKeys = new Set(content.blocks.flatMap(b => (b.type === 'video' ? [b.asset] : [])))
    const files = assetKeys(content).filter(key => !videoKeys.has(key))
    if (files.length === 0) continue
    plan.lessons.push({ lessonId: lesson.id, title: lesson.title, content })
    plan.fileCount += files.length
  }
  return plan
}
