import App from './App.vue'
import router from './router'
import { ViteSSG } from 'vite-ssg'

import { createPinia } from 'pinia'
import webSocketPlugin from './stores/plugins/webSocketPlugin'
import { useUserStore } from './stores/useUserStore'
import { useGlobalStore } from './stores/useGlobalStore'
import postMessage from './postMessage.js'

import './assets/main.styl'
import './assets/page.styl'

export const createApp = ViteSSG(
  // the root component
  App,
  // vue-router options
  router,
  // function to have custom setups
  async ({ app, router, isClient, initialState }) => {
    const pinia = createPinia()
    pinia.use(webSocketPlugin())

    app.use(pinia)

    if (isClient) {
      // before views are mounted, because the desktop app sends its status when the page loads
      const globalStore = useGlobalStore()
      postMessage.onDesktopUpdateStatus(status => globalStore.updateDesktopUpdateStatus(status))
      const userStore = useUserStore()
      await userStore.initializeUser()
    }
  }
)
