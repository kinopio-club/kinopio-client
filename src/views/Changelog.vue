<script setup>
import { reactive, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useThemeStore } from '@/stores/useThemeStore'
import { useChangelogStore } from '@/stores/useChangelogStore'

import Header from '@/components/pages/Header.vue'
import Wordmark from '@/components/pages/Wordmark.vue'
import FooterSitemap from '@/components/pages/FooterSitemap.vue'
import Footer from '@/components/pages/Footer.vue'
import NameSegment from '@/components/NameSegment.vue'
import Loader from '@/components/Loader.vue'
import consts from '@/consts.js'
import utils from '@/utils.js'

const globalStore = useGlobalStore()
const themeStore = useThemeStore()
const changelogStore = useChangelogStore()
const route = useRoute()
const router = useRouter()

const siteDescription = 'New features, improvements, and fixes in Kinopio.'

onMounted(async () => {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', updateSystemTheme)
  themeStore.restoreTheme()
  // updates are loaded in the browser instead of prerendered, so new updates don't need a deploy
  await changelogStore.update()
  state.isLoaded = true
  showCurrentUpdate()
})
onBeforeUnmount(() => {
  window.matchMedia('(prefers-color-scheme: dark)').removeEventListener('change', updateSystemTheme)
})

const state = reactive({
  isLoaded: false,
  openUpdateIds: []
})

const closeAllDialogs = () => {
  globalStore.closeAllDialogs('page')
}

// updates

const updates = computed(() => {
  return changelogStore.updates.map(update => {
    const { id, title, description, imageUrl, videoUrl, createdAt } = update
    return {
      id,
      title,
      description,
      imageUrl, // to cdn
      videoUrl, // to cdn
      date: utils.shortAbsoluteDate(createdAt),
      hasDetails: Boolean(description || imageUrl || videoUrl),
      descriptionSegment: descriptionSegment(description)
    }
  })
})
const descriptionSegment = (description) => {
  if (!description) { return }
  return {
    isText: true,
    content: description,
    markdown: utils.markdownSegments(description)
  }
}
const updateIsOpen = (update) => state.openUpdateIds.includes(update.id)
const toggleUpdateIsOpen = (event, update) => {
  const isOpen = event.target.open
  if (isOpen === updateIsOpen(update)) { return } // already open from the url
  const ids = state.openUpdateIds.filter(id => id !== update.id)
  if (isOpen) {
    ids.push(update.id)
  }
  state.openUpdateIds = ids
  updateUrl(update, isOpen)
}

// each update has its own url, /changelog/:id

const currentId = computed(() => route.params.id)
const currentUpdate = computed(() => updates.value.find(update => update.id === currentId.value))
const currentUpdateIsNotFound = computed(() => {
  return Boolean(currentId.value && updates.value.length && !currentUpdate.value)
})
const elementId = (update) => `update-${update.id}`
const updateUrl = (update, isOpen) => {
  if (isOpen) {
    router.replace(`/changelog/${update.id}`)
  } else if (currentId.value === update.id) {
    router.replace('/changelog')
  }
}
const showCurrentUpdate = async () => {
  const update = currentUpdate.value
  if (!update) { return }
  if (update.hasDetails) {
    state.openUpdateIds = [update.id]
  }
  await nextTick()
  document.getElementById(elementId(update))?.scrollIntoView()
}

// link previews for individual updates come from the page-meta edge function

useHead(() => {
  const update = currentUpdate.value
  let title = 'Kinopio Changelog'
  let path = '/changelog'
  if (update) {
    title = `${update.title} – Kinopio Changelog`
    path = `/changelog/${update.id}`
  }
  if (consts.isDevelopment()) {
    title = `[DEV] ${title}`
  }
  const description = update?.description || siteDescription
  const url = `https://kinopio.club${path}`
  // override site defaults in index.html
  return {
    title,
    meta: [
      { name: 'description', content: description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: url },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description }
    ],
    link: [
      { rel: 'canonical', href: url }
    ]
  }
})

// theme

const isThemeDark = computed(() => themeStore.getIsThemeDark)
const updateSystemTheme = () => {
  themeStore.updateSystemTheme()
}
</script>

<template lang="pug">
.page(:class="{ 'is-dark-theme': isThemeDark }")
  Header(:isDocumentPage="true")
  main.page.changelog-page-wrap(@click="closeAllDialogs")
    .page-wrap
      section.intro
        Wordmark(h2="change log" :isH1="true")
        p {{siteDescription}}

      section.updates
        Loader(:visible="!state.isLoaded && !updates.length")
        p(v-if="state.isLoaded && !updates.length") Updates could not be loaded, please try again later
        p(v-if="currentUpdateIsNotFound")
          span.badge.danger Update not found
        template(v-for="update in updates" :key="update.id")
          details.update(
            v-if="update.hasDetails"
            :id="elementId(update)"
            :open="updateIsOpen(update)"
            @toggle="toggleUpdateIsOpen($event, update)"
          )
            summary
              span {{update.title}}
              span.date {{update.date}}
            section.subsection
              p(v-if="update.descriptionSegment")
                NameSegment(:segment="update.descriptionSegment")
              //- only load and play while open
              video(v-if="update.videoUrl && updateIsOpen(update)" :src="update.videoUrl" autoplay loop muted playsinline :aria-label="update.title")
              img(v-if="update.imageUrl" :src="update.imageUrl" :alt="update.title" loading="lazy")
          //- title only
          router-link.update.title-only(
            v-else
            :id="elementId(update)"
            :to="`/changelog/${update.id}`"
            replace
            :class="{ active: currentId === update.id }"
          )
            span {{update.title}}
            span.date {{update.date}}
      FooterSitemap
  Footer
</template>

<style lang="stylus">
main.changelog-page-wrap
  min-height 100dvh
  .update
    scroll-margin-top 5rem // below header
    summary
      display flex
      justify-content space-between
    .date
      flex-shrink 0
      margin-left 10px
      opacity 0.5
    .subsection p
      margin-top 0
    video,
    img
      display block
      width 100%
      margin 5px 0
      border-radius var(--entity-radius)
  .update + .update
    margin-top 5px
  // matches summary
  a.update.title-only
    display flex
    justify-content space-between
    padding 5px 9px
    padding-left 22px
    border-radius var(--entity-radius)
    color var(--primary) !important // overrides page link color
    text-decoration none
    &:hover
      background-color var(--secondary-hover-background)
    &.active
      background-color var(--secondary-active-background)
</style>
