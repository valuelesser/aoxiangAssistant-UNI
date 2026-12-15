import { ref } from 'vue'
import { onHide, onLoad, onShow } from '@dcloudio/uni-app'

export type DockPage = 'home' | 'index' | 'grades' | 'agenda' | 'manage' | 'bus' | 'settings'

export function useWorkspacePage() {
  const visible = ref(false)
  const demo = ref(false)
  onShow(() => { visible.value = true })
  onHide(() => { visible.value = false })
  // #ifdef H5
  onLoad(options => {
    demo.value = options?.demo === '1' || new URLSearchParams(window.location.search).get('demo') === '1'
  })
  // #endif
  return { visible, demo }
}
