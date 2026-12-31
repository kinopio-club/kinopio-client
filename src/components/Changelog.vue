<script setup>
import { reactive, computed, onMounted, watch, nextTick } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'

import { useChangelogStore } from '@/stores/useChangelogStore'

import NameSegment from '@/components/NameSegment.vue'
import Loader from '@/components/Loader.vue'
import utils from '@/utils.js'
import { postHasDetails, postPath, postIdFromSlug } from '../../netlify/edge-functions/utils/changelogMeta.js'

const changelogStore = useChangelogStore()
const route = useRoute()
const router = useRouter()

const props = defineProps({
  posts: Array, // fetches posts if omitted
  isLoading: { type: Boolean, default: undefined }, // uses state.isLoading if omitted
  isPage: Boolean // opening a post updates the page url
})

onMounted(async () => {
  if (!props.posts) {
    await changelogStore.update()
  }
  state.isLoading = false
  showCurrentPost()
})

const state = reactive({
  isLoading: true,
  openPostIds: []
})

const isLoading = computed(() => props.isLoading ?? state.isLoading)

// posts

const posts = computed(() => {
  const posts = props.posts || changelogStore.posts
  return posts.map(post => {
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

// on /changelog each post has its own url, /changelog/96-slash-commands

const currentId = computed(() => {
  if (!props.isPage) { return }
  return postIdFromSlug(route.params.slug)
})
const currentPost = computed(() => posts.value.find(post => post.id === currentId.value))
const currentPostIsNotFound = computed(() => {
  return Boolean(currentId.value && posts.value.length && !currentPost.value)
})
const elementId = (post) => `post-${post.id}`
const updateRoute = (post, isOpen) => {
  if (!props.isPage) { return }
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
</script>

<template lang="pug">
section.changelog-posts
  Loader(:visible="isLoading && !posts.length")
  p(v-if="!isLoading && !posts.length") Updates could not be loaded, please try again later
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
        router-link.date(:to="postPath(post)" replace :target="props.isPage ? null : '_blank'" title="Link to this update")
          time(:datetime="post.createdAt") {{post.date}}
      section.subsection
        p(v-if="post.descriptionSegment")
          NameSegment(:segment="post.descriptionSegment")
        //- only load and play while open
        video(v-if="post.videoUrl && postIsOpen(post)" :src="post.videoUrl" autoplay loop muted playsinline :aria-label="post.title")
        img(v-if="post.imageUrl" :src="post.imageUrl" :alt="post.title" loading="lazy")
    //- title only (legacy posts)
    component.post.title-only(
      v-else
      :is="props.isPage ? RouterLink : 'div'"
      :id="elementId(post)"
      :to="props.isPage ? postPath(post) : null"
      :replace="props.isPage || null"
      :class="{ active: currentId === post.id }"
    )
      component(:is="titleTag(post)") {{post.title}}
      time.date(:datetime="post.createdAt") {{post.date}}
</template>

<style lang="stylus">
.changelog-posts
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
  .post.title-only
    display flex
    justify-content space-between
    padding 5px 9px
    padding-left 22px
    border-radius var(--entity-radius)
  a.post.title-only
    color var(--primary) !important // overrides page link color
    text-decoration none
    &:hover
      background-color var(--secondary-hover-background)
    &.active
      background-color var(--secondary-active-background)
</style>
