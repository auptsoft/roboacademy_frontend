import { defineAsyncComponent, h } from 'vue'
import type { LessonBlockRenderers } from '@roboacademy/ui'
import LoadingState from '../LoadingState.vue'

// Shown while a block's chunk downloads, so the lesson doesn't show an empty gap.
function lazy(loader: () => Promise<{ default: object }>, label: string) {
  return defineAsyncComponent({
    loader: loader as never,
    loadingComponent: { render: () => h(LoadingState, { label }) },
    delay: 100,
  })
}

/**
 * Players for the Interactive lesson blocks that need this package's heavy libraries: CodeMirror
 * (code, program), Three.js (model3d) and the program runtimes. Each loads only when a lesson
 * actually has that block. Pass to RaInteractiveLesson's `renderers` prop.
 */
export const lessonBlockRenderers: LessonBlockRenderers = {
  code: lazy(() => import('./CodeSnippet.vue'), 'Loading code…'),
  model3d: lazy(() => import('./ModelViewer.vue'), 'Loading 3D model…'),
  program: lazy(() => import('./ProgramChallenge.vue'), 'Loading editor…'),
}
