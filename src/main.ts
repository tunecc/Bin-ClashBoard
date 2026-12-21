import 'tippy.js/animations/scale.css'
import 'tippy.js/dist/tippy.css'
import './assets/main.css'
import './assets/theme.css'
import { initializePersistentStorage } from './helper/persistentStorage'
import { initializeServerAuthState } from './store/auth'

const cleanupLegacyServiceWorkers = async () => {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return
  }

  try {
    const registrations = await navigator.serviceWorker.getRegistrations()

    await Promise.allSettled(registrations.map((registration) => registration.unregister()))

    if ('caches' in window) {
      const cacheKeys = await caches.keys()
      await Promise.allSettled(cacheKeys.map((cacheKey) => caches.delete(cacheKey)))
    }
  } catch {
    // Ignore cleanup failures and continue bootstrapping the app.
  }
}

const bootstrap = async () => {
  await cleanupLegacyServiceWorkers()
  await initializeServerAuthState()
  await import('@/helper/dayjs')

  const [
    { createApp },
    { default: App },
    { loadFonts },
    { applyCustomCSS, applyCustomThemes },
    { i18n },
    router,
  ] = await Promise.all([
    import('vue'),
    import('./App.vue'),
    import('./assets/load-fonts'),
    import('./helper'),
    import('./i18n'),
    import('./router'),
  ])

  applyCustomThemes()
  applyCustomCSS()
  loadFonts()

  const app = createApp(App)

  app.use(router.default)
  app.use(i18n)
  app.mount('#app')

  // Merge after the first paint: the app's own startup writes (migrations, built-in
  // folders, cookies) must be part of the merge and must not race an unmerged snapshot.
  await initializePersistentStorage()
}

void bootstrap()
