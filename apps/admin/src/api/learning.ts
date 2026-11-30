import type { InteractiveLessonContent } from '@roboacademy/ui'
import { apiFetch, apiFetchPaged, type PageMeta } from '@/api/client'

export type LessonType = 'Video' | 'Reading' | 'Interactive' | 'Simulation' | 'Pdf'
export type CourseState = 'Draft' | 'Published' | 'Retired'
export type CourseLevel = 'Beginner' | 'Intermediate' | 'Advanced'
export type CourseVisibility = 'Public' | 'ClassesOnly' | 'Hidden'
export type EnrolmentSource = 'Self' | 'Path' | 'Admin' | 'Class'

export const LESSON_TYPES: LessonType[] = ['Video', 'Reading', 'Interactive', 'Simulation', 'Pdf']
export const COURSE_LEVELS: CourseLevel[] = ['Beginner', 'Intermediate', 'Advanced']

export const COURSE_VISIBILITIES: { value: CourseVisibility; label: string; description: string }[] = [
  { value: 'Public', label: 'Public', description: 'Every student in the school sees it in the catalog and can enrol themselves.' },
  { value: 'ClassesOnly', label: 'Classes only', description: 'Only students in a class this course (or a path containing it) is assigned to can see it.' },
  { value: 'Hidden', label: 'Hidden', description: 'Not listed for students. They can only get it through an admin or class enrolment.' },
]

export function visibilityLabel(visibility: CourseVisibility): string {
  return COURSE_VISIBILITIES.find((v) => v.value === visibility)?.label ?? visibility
}

export interface LessonItem {
  id: string
  title: string
  type: LessonType
  order: number
  isRequired: boolean
  allowUnenrolled: boolean
  contentReference: string | null
  context: string | null
  /** Simulation lessons: the language learners program in, or Any to let them choose. */
  programmingLanguage: ProgrammingLanguage
  /** Interactive lessons: block content (see @roboacademy/ui lesson-blocks), or null. Never set
   * for other types. */
  content: InteractiveLessonContent | null
  /** The syllabus topics this lesson covers, as codes like math.alg.quadratic-equations. */
  topics: string[]
}

/** When a module opens and closes: either may be null (open from the start / never closes). ISO times. */
export interface ModuleDates {
  moduleId: string
  availableFrom: string | null
  availableUntil: string | null
}

export interface ReleaseSchedule {
  courseId: string
  /** The course's own dates. */
  modules: (ModuleDates & { title: string; order: number })[]
  /** Classes with the course (and any others with dates set). A teacher sees only their own classes. */
  classes: { classId: string; name: string; modules: ModuleDates[] }[]
  canSetCourseDates: boolean
  canSetAnyClass: boolean
}

export function getReleaseSchedule(courseId: string): Promise<ReleaseSchedule> {
  return apiFetch(`/api/learning/courses/${courseId}/release-schedule`)
}

/** The course's own dates for each module. Works on a published course. */
export function setReleaseSchedule(courseId: string, modules: ModuleDates[]): Promise<{ courseId: string; modules: ModuleDates[] }> {
  return apiFetch(`/api/learning/courses/${courseId}/release-schedule`, { method: 'PUT', body: JSON.stringify({ modules }) })
}

/** One class's dates, replacing the course's for that class. A module with both dates null follows the course again. */
export function setClassReleaseSchedule(
  courseId: string, classId: string, modules: ModuleDates[],
): Promise<{ classId: string; name: string; modules: ModuleDates[] }> {
  return apiFetch(`/api/learning/courses/${courseId}/classes/${classId}/release-schedule`, { method: 'PUT', body: JSON.stringify({ modules }) })
}

export type ProgrammingLanguage = 'Blocks' | 'JavaScript' | 'Python' | 'Lua' | 'Any'

export interface CourseModuleItem {
  id: string
  title: string
  description: string | null
  order: number
  lessons: LessonItem[]
  /** When the module opens to learners (ISO), or null: open from the start. */
  availableFrom?: string | null
  availableUntil?: string | null
}

export interface CourseDetail {
  id: string
  title: string
  description: string | null
  longDescription: string | null
  level: CourseLevel | null
  category: string | null
  extraProperties: Record<string, unknown>
  state: CourseState
  visibility: CourseVisibility
  thumbnailUrl: string | null
  introVideoReference: string | null
  /** Whether this course's certificate needs a passed practical session. */
  requiresPractical: boolean
  modules: CourseModuleItem[]
  /** Null for a free course. Amounts are in the minor unit (kobo). */
  price: CoursePrice | null
}

export interface CoursePrice {
  amountMinor: number
  currency: string
}

export interface CourseCatalogItem {
  id: string
  title: string
  description: string | null
  level: CourseLevel | null
  category: string | null
  state: CourseState
  thumbnailUrl: string | null
  lessonCount: number
  visibility: CourseVisibility
}

export interface CreateCourseRequest {
  title: string
  description?: string
}

export interface CreatedCourse {
  id: string
  title: string
  state: CourseState
}

export interface ListCourseCatalogFilters {
  state?: CourseState
  visibility?: CourseVisibility
  search?: string
}

export function listCourseCatalog(
  filters: ListCourseCatalogFilters = {}, page = 1, pageSize = 20,
): Promise<{ items: CourseCatalogItem[]; meta: PageMeta }> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  if (filters.state) params.set('state', filters.state)
  if (filters.visibility) params.set('visibility', filters.visibility)
  if (filters.search) params.set('search', filters.search)
  return apiFetchPaged<CourseCatalogItem>(`/api/learning/courses?${params}`)
}

export function getCourse(courseId: string): Promise<CourseDetail> {
  return apiFetch<CourseDetail>(`/api/learning/courses/${courseId}`)
}

export interface UpdateCourseRequest {
  title: string
  description?: string
  longDescription?: string | null
  level?: CourseLevel | null
  category?: string | null
  // String-only for now - see KeyValueEditor, the admin UI component that produces this.
  extraProperties?: Record<string, string>
}

export function updateCourse(courseId: string, request: UpdateCourseRequest): Promise<{
  id: string
  title: string
  description: string | null
  longDescription: string | null
  level: CourseLevel | null
  category: string | null
  extraProperties: Record<string, unknown>
}> {
  return apiFetch(`/api/learning/courses/${courseId}`, { method: 'PUT', body: JSON.stringify(request) })
}

export function createCourse(request: CreateCourseRequest): Promise<CreatedCourse> {
  return apiFetch(`/api/learning/courses`, {
    method: 'POST',
    body: JSON.stringify({ title: request.title, description: request.description, modules: [] }),
  })
}

export function publishCourse(courseId: string): Promise<{ id: string; state: CourseState }> {
  return apiFetch(`/api/learning/courses/${courseId}/publish`, { method: 'POST' })
}

export function setCourseVisibility(
  courseId: string, visibility: CourseVisibility,
): Promise<{ id: string; visibility: CourseVisibility }> {
  return apiFetch(`/api/learning/admin/courses/${courseId}/visibility`, {
    method: 'PUT',
    body: JSON.stringify({ visibility }),
  })
}

// Payments Phase P1. amountMinor null makes the course free. Refusals carry a code in data
// (not_public, price_out_of_range, unsupported_currency, no_payment_provider, payouts_not_configured).
export function setCoursePrice(
  courseId: string, amountMinor: number | null, currency: string | null,
): Promise<{ id: string; price: CoursePrice | null }> {
  return apiFetch(`/api/learning/admin/courses/${courseId}/price`, {
    method: 'PUT',
    body: JSON.stringify({ amountMinor, currency }),
  })
}

export function setCoursePracticalRequirement(
  courseId: string, requiresPractical: boolean,
): Promise<{ id: string; requiresPractical: boolean }> {
  return apiFetch(`/api/learning/admin/courses/${courseId}/practical-requirement`, {
    method: 'PUT',
    body: JSON.stringify({ requiresPractical }),
  })
}

export function unpublishCourse(courseId: string): Promise<{ id: string; state: CourseState }> {
  return apiFetch(`/api/learning/courses/${courseId}/unpublish`, { method: 'POST' })
}

export function addCourseModule(
  courseId: string, request: { title: string; description?: string },
): Promise<CourseModuleItem> {
  return apiFetch(`/api/learning/courses/${courseId}/modules`, { method: 'POST', body: JSON.stringify(request) })
}

export function updateCourseModule(
  courseId: string, moduleId: string, request: { title: string; description?: string; order: number },
): Promise<CourseModuleItem> {
  return apiFetch(`/api/learning/courses/${courseId}/modules/${moduleId}`, {
    method: 'PUT',
    body: JSON.stringify(request),
  })
}

export function deleteCourseModule(courseId: string, moduleId: string): Promise<{ moduleId: string }> {
  return apiFetch(`/api/learning/courses/${courseId}/modules/${moduleId}`, { method: 'DELETE' })
}

export function addLessonToModule(
  courseId: string, moduleId: string, request: { title: string; type: LessonType },
): Promise<LessonItem> {
  return apiFetch(`/api/learning/courses/${courseId}/modules/${moduleId}/lessons`, {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function updateLesson(
  courseId: string, moduleId: string, lessonId: string,
  request: {
    title: string; type: LessonType; isRequired: boolean; allowUnenrolled?: boolean; context?: string | null;
    order?: number; targetModuleId?: string; programmingLanguage?: ProgrammingLanguage;
    /** Omit to keep the current topics; an empty list clears them. */
    topics?: string[];
  },
): Promise<LessonItem> {
  return apiFetch(`/api/learning/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}`, {
    method: 'PUT',
    body: JSON.stringify(request),
  })
}

export function deleteLesson(courseId: string, moduleId: string, lessonId: string): Promise<{ lessonId: string }> {
  return apiFetch(`/api/learning/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}`, { method: 'DELETE' })
}

// Interactive lessons, draft courses only. null clears the content. Schema errors come back as
// ApiError.fieldErrors keyed by JSON path, e.g. "Content.blocks[2].options".
export function setLessonInteractiveContent(
  courseId: string, moduleId: string, lessonId: string, content: InteractiveLessonContent | null,
): Promise<{ id: string; hasContent: boolean }> {
  return apiFetch(`/api/learning/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/interactive-content`, {
    method: 'PUT',
    body: JSON.stringify({ content }),
  })
}

// Files for an Interactive lesson's media blocks: upload straight to R2 with the returned URL,
// then put objectKey in the block. sizeBytes is checked against the type's limit up front.
export function getLessonAssetUploadUrl(
  courseId: string, moduleId: string, lessonId: string,
  request: { contentType: string; fileName: string; sizeBytes: number },
): Promise<LessonContentUploadUrl> {
  return apiFetch(`/api/learning/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/asset-upload-url`, {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

// Signed URLs for a lesson's files (staff may read any file of the lesson, saved or not).
export function getLessonAssetUrls(
  courseId: string, lessonId: string, keys: string[],
): Promise<{ urls: Record<string, string>; expiresAt: string }> {
  return apiFetch(`/api/learning/courses/${courseId}/lessons/${lessonId}/asset-urls`, {
    method: 'POST',
    body: JSON.stringify({ keys }),
  })
}

/** How learners did on one check block of an Interactive lesson. */
export interface LessonBlockInsight {
  blockId: string
  learners: number
  firstTryCorrect: number
  revealedAnswer: number
  /** Choice blocks: wrong options by how many learners picked them, most first. */
  wrongPicks: { optionId: string; optionText: string; count: number }[]
}

export function getLessonBlockInsights(courseId: string, moduleId: string, lessonId: string): Promise<LessonBlockInsight[]> {
  return apiFetch(`/api/learning/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/block-insights`)
}

// --- Lesson content (e.g. video) upload/playback via presigned R2 URLs ---

export interface LessonContentUploadUrl {
  uploadUrl: string
  objectKey: string
  expiresAt: string
}

export interface LessonContentUrl {
  url: string
  expiresAt: string
}

// Request a presigned PUT URL, then upload the file bytes directly to `uploadUrl` (not
// through apiFetch - it's R2's endpoint, not our API), then call setLessonContentReference
// with the returned objectKey.
export function getLessonContentUploadUrl(
  courseId: string, moduleId: string, lessonId: string,
  request: { contentType: string; fileName: string },
): Promise<LessonContentUploadUrl> {
  return apiFetch(
    `/api/learning/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/content-upload-url`,
    { method: 'POST', body: JSON.stringify(request) },
  )
}

export function setLessonContentReference(
  courseId: string, moduleId: string, lessonId: string, contentReference: string | null,
): Promise<{ id: string; contentReference: string | null }> {
  return apiFetch(`/api/learning/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/content`, {
    method: 'PUT',
    body: JSON.stringify({ contentReference }),
  })
}

// Fetch fresh each time playback starts - the returned URL expires, never cache it.
export function getLessonContentUrl(
  courseId: string, moduleId: string, lessonId: string,
): Promise<LessonContentUrl> {
  return apiFetch(`/api/learning/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}/content-url`)
}

// --- Course thumbnail (local-disk storage, permanent public URL - mirrors uploadTenantLogo) ---

// Stores the file and hands back its permanent URL only - it does not itself save the
// course's thumbnailUrl, so the caller still needs to submit that URL through setCourseThumbnail.
export function uploadCourseThumbnail(courseId: string, file: File): Promise<{ thumbnailUrl: string }> {
  const formData = new FormData()
  formData.append('file', file)
  return apiFetch<{ thumbnailUrl: string }>(`/api/learning/courses/${courseId}/thumbnail`, {
    method: 'POST',
    body: formData,
  })
}

export function setCourseThumbnail(
  courseId: string, thumbnailUrl: string | null,
): Promise<{ id: string; thumbnailUrl: string | null }> {
  return apiFetch(`/api/learning/courses/${courseId}/thumbnail`, {
    method: 'PUT',
    body: JSON.stringify({ thumbnailUrl }),
  })
}

// --- Course intro video (R2 presigned URLs - mirrors lesson content upload/playback) ---

// Request a presigned PUT URL, then upload the file bytes directly to `uploadUrl` (not
// through apiFetch - it's R2's endpoint, not our API), then call setCourseIntroVideo with
// the returned objectKey.
export function getCourseIntroVideoUploadUrl(
  courseId: string, request: { contentType: string; fileName: string },
): Promise<LessonContentUploadUrl> {
  return apiFetch(`/api/learning/courses/${courseId}/intro-video-upload-url`, {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function setCourseIntroVideo(
  courseId: string, introVideoReference: string | null,
): Promise<{ id: string; introVideoReference: string | null }> {
  return apiFetch(`/api/learning/courses/${courseId}/intro-video`, {
    method: 'PUT',
    body: JSON.stringify({ introVideoReference }),
  })
}

// Fetch fresh each time playback starts - the returned URL expires, never cache it.
export function getCourseIntroVideoUrl(courseId: string): Promise<LessonContentUrl> {
  return apiFetch(`/api/learning/courses/${courseId}/intro-video-url`)
}

// --- Learning Paths ---

export type PathState = 'Draft' | 'Published'

export interface PathListItem {
  id: string
  title: string
  description: string | null
  state: PathState
  thumbnailUrl: string | null
  courseCount: number
}

export interface PathStep {
  courseId: string
  courseTitle: string
  order: number
}

export interface PathDetail {
  id: string
  title: string
  description: string | null
  longDescription: string | null
  state: PathState
  thumbnailUrl: string | null
  introVideoReference: string | null
  steps: PathStep[]
}

export interface ListPathsFilters {
  state?: PathState
  search?: string
}

export function listPaths(
  filters: ListPathsFilters = {}, page = 1, pageSize = 20,
): Promise<{ items: PathListItem[]; meta: PageMeta }> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  if (filters.state) params.set('state', filters.state)
  if (filters.search) params.set('search', filters.search)
  return apiFetchPaged<PathListItem>(`/api/learning/paths?${params}`)
}

export function getPath(pathId: string): Promise<PathDetail> {
  return apiFetch(`/api/learning/paths/${pathId}`)
}

export interface PathEnrolmentItem {
  enrolmentId: string
  userId: string
  fullName: string
  email: string
  status: string
  enrolledAt: string
}

export function listPathEnrolments(
  pathId: string, page = 1, pageSize = 50,
): Promise<{ items: PathEnrolmentItem[]; meta: PageMeta }> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  return apiFetchPaged<PathEnrolmentItem>(`/api/learning/admin/paths/${pathId}/enrolments?${params}`)
}

export function updatePath(
  pathId: string, request: { title: string; description?: string; longDescription?: string | null },
): Promise<{ id: string; title: string; description: string | null; longDescription: string | null }> {
  return apiFetch(`/api/learning/paths/${pathId}`, { method: 'PUT', body: JSON.stringify(request) })
}

export function createPath(request: { title: string; description?: string }): Promise<{ id: string; title: string; state: PathState }> {
  return apiFetch(`/api/learning/paths`, { method: 'POST', body: JSON.stringify(request) })
}

export function unpublishPath(pathId: string): Promise<{ id: string; state: PathState }> {
  return apiFetch(`/api/learning/paths/${pathId}/unpublish`, { method: 'POST' })
}

// Append-only — there is no remove/reorder endpoint for path steps.
export function addCourseToPath(pathId: string, courseId: string): Promise<{ courseId: string; order: number }> {
  return apiFetch(`/api/learning/paths/${pathId}/courses`, { method: 'POST', body: JSON.stringify({ courseId }) })
}

export function publishPath(pathId: string): Promise<{ id: string; state: PathState }> {
  return apiFetch(`/api/learning/paths/${pathId}/publish`, { method: 'POST' })
}

// --- Path thumbnail (local-disk storage, permanent public URL - mirrors uploadCourseThumbnail) ---

// Stores the file and hands back its permanent URL only - it does not itself save the path's
// thumbnailUrl, so the caller still needs to submit that URL through setPathThumbnail.
export function uploadPathThumbnail(pathId: string, file: File): Promise<{ thumbnailUrl: string }> {
  const formData = new FormData()
  formData.append('file', file)
  return apiFetch<{ thumbnailUrl: string }>(`/api/learning/paths/${pathId}/thumbnail`, {
    method: 'POST',
    body: formData,
  })
}

export function setPathThumbnail(
  pathId: string, thumbnailUrl: string | null,
): Promise<{ id: string; thumbnailUrl: string | null }> {
  return apiFetch(`/api/learning/paths/${pathId}/thumbnail`, {
    method: 'PUT',
    body: JSON.stringify({ thumbnailUrl }),
  })
}

// --- Path intro video (R2 presigned URLs - mirrors course intro video upload/playback) ---

// Request a presigned PUT URL, then upload the file bytes directly to `uploadUrl` (not
// through apiFetch - it's R2's endpoint, not our API), then call setPathIntroVideo with
// the returned objectKey.
export function getPathIntroVideoUploadUrl(
  pathId: string, request: { contentType: string; fileName: string },
): Promise<LessonContentUploadUrl> {
  return apiFetch(`/api/learning/paths/${pathId}/intro-video-upload-url`, {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function setPathIntroVideo(
  pathId: string, introVideoReference: string | null,
): Promise<{ id: string; introVideoReference: string | null }> {
  return apiFetch(`/api/learning/paths/${pathId}/intro-video`, {
    method: 'PUT',
    body: JSON.stringify({ introVideoReference }),
  })
}

// Fetch fresh each time playback starts - the returned URL expires, never cache it.
export function getPathIntroVideoUrl(pathId: string): Promise<LessonContentUrl> {
  return apiFetch(`/api/learning/paths/${pathId}/intro-video-url`)
}

// --- Live Classes ---

export type LiveClassStatus = 'Scheduled' | 'Live' | 'Ended' | 'Cancelled'

export interface LiveClassListItem {
  id: string
  courseId: string
  title: string
  scheduledStart: string
  scheduledEnd: string
  status: LiveClassStatus
}

export interface LiveClassDetail {
  id: string
  courseId: string
  title: string
  instructorUserId: string
  scheduledStart: string
  scheduledEnd: string
  capacity: number | null
  bookedCount: number
  status: LiveClassStatus
  isCallerBooked: boolean
  joinOpensAt: string
  hasMeetingDetails: boolean
  isJoinable: boolean
}

// The class runs in an external tool (Zoom, Meet, ...); learners see these from joinOpensAt.
export interface LiveClassMeeting {
  meetingUrl: string | null
  meetingCode: string | null
  meetingNotes: string | null
}

export interface CreateLiveClassRequest extends Partial<LiveClassMeeting> {
  courseId: string
  lessonId?: string
  title: string
  instructorUserId: string
  scheduledStart: string
  scheduledEnd: string
  capacity?: number
}

export function listLiveClasses(
  courseId?: string, page = 1, pageSize = 20,
): Promise<{ items: LiveClassListItem[]; meta: PageMeta }> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  if (courseId) params.set('courseId', courseId)
  return apiFetchPaged<LiveClassListItem>(`/api/learning/live-classes?${params}`)
}

export function getLiveClass(liveClassId: string): Promise<LiveClassDetail> {
  return apiFetch(`/api/learning/live-classes/${liveClassId}`)
}

export function createLiveClass(
  request: CreateLiveClassRequest,
): Promise<{ id: string; title: string; status: LiveClassStatus; scheduledStart: string }> {
  return apiFetch(`/api/learning/live-classes`, { method: 'POST', body: JSON.stringify(request) })
}

export function cancelLiveClass(liveClassId: string): Promise<{ id: string; status: LiveClassStatus }> {
  return apiFetch(`/api/learning/live-classes/${liveClassId}/cancel`, { method: 'POST' })
}

// Staff view - no join-window gating, unlike the learner-facing /join.
export function getLiveClassMeeting(liveClassId: string): Promise<LiveClassMeeting> {
  return apiFetch(`/api/learning/live-classes/${liveClassId}/meeting`)
}

// Replaces all three fields; null/blank clears one.
export function updateLiveClassMeeting(liveClassId: string, meeting: LiveClassMeeting): Promise<LiveClassMeeting> {
  return apiFetch(`/api/learning/live-classes/${liveClassId}/meeting`, { method: 'PUT', body: JSON.stringify(meeting) })
}

export function startLiveClass(liveClassId: string): Promise<{ id: string; status: LiveClassStatus }> {
  return apiFetch(`/api/learning/live-classes/${liveClassId}/start`, { method: 'POST' })
}

export function endLiveClass(liveClassId: string): Promise<{ id: string; status: LiveClassStatus }> {
  return apiFetch(`/api/learning/live-classes/${liveClassId}/end`, { method: 'POST' })
}

export interface CourseEnrolmentItem {
  enrolmentId: string
  userId: string
  fullName: string
  email: string
  status: string
  enrolledAt: string
  sources: EnrolmentSource[]
  dueAt: string | null
}

export function listCourseEnrolments(
  courseId: string, page = 1, pageSize = 50,
): Promise<{ items: CourseEnrolmentItem[]; meta: PageMeta }> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  return apiFetchPaged<CourseEnrolmentItem>(`/api/learning/admin/courses/${courseId}/enrolments?${params}`)
}

export function adminEnrolUser(
  courseId: string, userId: string, dueAt?: string | null,
): Promise<{ courseId: string; userId: string }> {
  return apiFetch(`/api/learning/admin/courses/${courseId}/enrolments`, {
    method: 'POST',
    body: JSON.stringify({ userId, dueAt: dueAt ?? null }),
  })
}

export function adminBulkEnrol(
  courseId: string, request: { userIds?: string[]; classIds?: string[]; dueAt?: string | null },
): Promise<{ courseId: string; enrolled: number; alreadyEnrolled: number }> {
  return apiFetch(`/api/learning/admin/courses/${courseId}/enrolments/bulk`, {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function adminBulkWithdraw(
  courseId: string, userIds: string[],
): Promise<{ courseId: string; withdrawn: number; skipped: number }> {
  return apiFetch(`/api/learning/admin/courses/${courseId}/enrolments/withdraw-bulk`, {
    method: 'POST',
    body: JSON.stringify({ userIds }),
  })
}

export function adminWithdrawEnrolment(
  courseId: string, userId: string,
): Promise<{ courseId: string; userId: string; status: string }> {
  return apiFetch(`/api/learning/admin/courses/${courseId}/enrolments/${userId}/withdraw`, { method: 'POST' })
}

// --- Cross-tenant course copy (platform admin only, from the platform tenant) ---

export interface CourseCopyTargetResult {
  tenantId: string
  isSuccessful: boolean
  courseId: string | null
  assessmentsCopied: number
  warnings: string[]
  error: string | null
}

export function copyCourseToTenants(
  courseId: string,
  request: { targetTenantIds: string[]; titleOverride?: string; includeAssessments?: boolean },
): Promise<{ results: CourseCopyTargetResult[] }> {
  return apiFetch(`/api/learning/courses/${courseId}/copy-to-tenants`, {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function importCourseFromTenant(request: {
  sourceTenantId: string
  courseId: string
  titleOverride?: string
  includeAssessments?: boolean
}): Promise<{ courseId: string; assessmentsCopied: number; warnings: string[] }> {
  return apiFetch('/api/learning/courses/import-from-tenant', {
    method: 'POST',
    body: JSON.stringify(request),
  })
}

export function listTenantCourses(
  sourceTenantId: string, search?: string, page = 1, pageSize = 20,
): Promise<{ items: CourseCatalogItem[]; meta: PageMeta }> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  if (search) params.set('search', search)
  return apiFetchPaged<CourseCatalogItem>(`/api/learning/courses/from-tenant/${sourceTenantId}?${params}`)
}

export function getTenantCourse(sourceTenantId: string, courseId: string): Promise<CourseDetail> {
  return apiFetch<CourseDetail>(`/api/learning/courses/from-tenant/${sourceTenantId}/${courseId}`)
}
