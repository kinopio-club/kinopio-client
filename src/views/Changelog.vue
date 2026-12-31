<script setup>
import { reactive, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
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
import {
  changelogTitle,
  changelogDescription,
  postHasDetails,
  postTitle,
  postUrl,
  postPath,
  postIdFromSlug,
  postCanonicalUrl,
  postDescription
} from '../../netlify/edge-functions/utils/changelogMeta.js'

const globalStore = useGlobalStore()
const themeStore = useThemeStore()
const changelogStore = useChangelogStore()
const route = useRoute()
const router = useRouter()

onMounted(async () => {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', updateSystemTheme)
  themeStore.restoreTheme()
  await changelogStore.update()
  state.isLoaded = true
  showCurrentPost()
})
onBeforeUnmount(() => {
  window.matchMedia('(prefers-color-scheme: dark)').removeEventListener('change', updateSystemTheme)
})

const state = reactive({
  isLoaded: false,
  openPostIds: []
})

const closeAllDialogs = () => {
  globalStore.closeAllDialogs('page')
}

// posts

const posts = computed(() => {
  return changelogStore.posts.map(post => {
    const { id, title, description, imageUrl, videoUrl, createdAt } = post
    return {
      id,
      title,
      description,
      imageUrl: utils.cdnUrl(imageUrl),
      videoUrl: utils.cdnUrl(videoUrl),
      date: utils.shortAbsoluteDate(createdAt),
      createdAt,
      hasDetails: postHasDetails(post),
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
const postIsOpen = (post) => state.openPostIds.includes(post.id)
const togglePostIsOpen = (event, post) => {
  const isOpen = event.target.open
  if (isOpen === postIsOpen(post)) { return } // already open from the url
  const ids = state.openPostIds.filter(id => id !== post.id)
  if (isOpen) {
    ids.push(post.id)
  }
  state.openPostIds = ids
  updateRoute(post, isOpen)
}

// each post has its own url, /changelog/96-slash-commands

const currentId = computed(() => postIdFromSlug(route.params.slug))
const currentPost = computed(() => posts.value.find(post => post.id === currentId.value))
const currentPostIsNotFound = computed(() => {
  return Boolean(currentId.value && posts.value.length && !currentPost.value)
})
const elementId = (post) => `post-${post.id}`
const updateRoute = (post, isOpen) => {
  if (isOpen) {
    router.replace(postPath(post))
  } else if (currentId.value === post.id) {
    router.replace('/changelog')
  }
}
// open the post when its permalink is clicked
watch(() => currentId.value, () => {
  const post = currentPost.value
  if (!post?.hasDetails || postIsOpen(post)) { return }
  state.openPostIds = state.openPostIds.concat(post.id)
})
const titleTag = (post) => {
  if (post.id === currentId.value) { return 'h1' }
  return 'h2'
}
const showCurrentPost = async () => {
  const post = currentPost.value
  if (!post) { return }
  if (post.hasDetails) {
    state.openPostIds = [post.id]
  }
  await nextTick()
  document.getElementById(elementId(post))?.scrollIntoView()
}

// link previews, json-ld, and content for crawlers come from the page-meta edge function

useHead(() => {
  const post = currentPost.value
  let title = changelogTitle
  let description = changelogDescription
  let url = 'https://kinopio.club/changelog'
  let canonicalUrl = url
  if (post) {
    title = postTitle(post)
    description = postDescription(post)
    url = postUrl(post)
    canonicalUrl = postCanonicalUrl(post)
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
        p {{changelogDescription}}

      section.posts
        Loader(:visible="!state.isLoaded && !posts.length")
        p(v-if="state.isLoaded && !posts.length") Updates could not be loaded, please try again later
        p(v-if="currentPostIsNotFound")
          span.badge.danger Update not found
        template(v-for="post in posts" :key="post.id")
          details.post(
            v-if="post.hasDetails"
            :id="elementId(post)"
            :open="postIsOpen(post)"
            @toggle="togglePostIsOpen($event, post)"
          )
            summary
              component(:is="titleTag(post)") {{post.title}}
              router-link.date(:to="postPath(post)" replace title="Link to this update")
                time(:datetime="post.createdAt") {{post.date}}
            section.subsection
              p(v-if="post.descriptionSegment")
                NameSegment(:segment="post.descriptionSegment")
              //- only load and play while open
              video(v-if="post.videoUrl && postIsOpen(post)" :src="post.videoUrl" autoplay loop muted playsinline :aria-label="post.title")
              img(v-if="post.imageUrl" :src="post.imageUrl" :alt="post.title" loading="lazy")
          //- title only (legacy posts)
          router-link.post.title-only(
            v-else
            :id="elementId(post)"
            :to="postPath(post)"
            replace
            :class="{ active: currentId === post.id }"
          )
            component(:is="titleTag(post)") {{post.title}}
            time.date(:datetime="post.createdAt") {{post.date}}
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
  .post
    scroll-margin-top 5rem // below header
    summary
      display flex
      justify-content space-between
    h1,
    h2
      margin 0
      font-size inherit
      font-weight normal
    .date
      flex-shrink 0
      margin-left 10px
      opacity 0.5
    a.date
      color var(--primary) !important // overrides page link color
      text-decoration none
      &:hover
        text-decoration underline
    .subsection p
      margin-top 0
    video,
    img
      display block
      width 100%
      margin 5px 0
      border-radius var(--entity-radius)
  .post + .post
    margin-top 5px
  // matches summary
  a.post.title-only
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
