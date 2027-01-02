<script setup>
import { computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { useHead } from '@unhead/vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useThemeStore } from '@/stores/useThemeStore'
import { useChangelogStore } from '@/stores/useChangelogStore'

import Header from '@/components/pages/Header.vue'
import Wordmark from '@/components/pages/Wordmark.vue'
import FooterSitemap from '@/components/pages/FooterSitemap.vue'
import Footer from '@/components/pages/Footer.vue'
import Changelog from '@/components/Changelog.vue'
import consts from '@/consts.js'
import changelogMeta from '../../netlify/edge-functions/utils/changelogMeta.js'

const globalStore = useGlobalStore()
const themeStore = useThemeStore()
const changelogStore = useChangelogStore()
const route = useRoute()

onMounted(() => {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', updateSystemTheme)
  themeStore.restoreTheme()
})
onBeforeUnmount(() => {
  window.matchMedia('(prefers-color-scheme: dark)').removeEventListener('change', updateSystemTheme)
})

const closeAllDialogs = () => {
  globalStore.closeAllDialogs('page')
}

// each post has its own url, /changelog/96-slash-commands

const currentPost = computed(() => {
  const id = changelogMeta.postIdFromSlug(route.params.slug)
  return changelogStore.posts.find(post => post.id === id)
})

// link previews, json-ld, and the crawler html come from the page-meta edge function

useHead(() => {
  const post = currentPost.value
  let title = changelogMeta.title
  let description = changelogMeta.description
  let url = 'https://kinopio.club/changelog'
  let canonicalUrl = url
  if (post) {
    title = changelogMeta.postTitle(post)
    description = changelogMeta.postDescription(post)
    url = changelogMeta.postUrl(post)
    canonicalUrl = changelogMeta.postCanonicalUrl(post)
  }
  if (consts.isDevelopment()) {
    title = `[DEV] ${title}`
  }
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
      { rel: 'canonical', href: canonicalUrl }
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
        Wordmark(h2="changelog" :isH1="!currentPost")
        p {{changelogMeta.description}}

      Changelog(:isPage="true")
      FooterSitemap
  Footer
</template>

<style lang="stylus">
main.changelog-page-wrap
  min-height 100dvh
  // CHANGE / LOG, fits 'CHANGE' but not 'CHANGEL'
  .wordmark h2
    width auto
    max-width 6em
    flex-shrink 0
    word-break break-all
</style>
