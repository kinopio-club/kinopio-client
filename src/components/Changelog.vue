<script setup>
import { reactive, computed, onMounted, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useChangelogStore } from '@/stores/useChangelogStore'

import NameSegment from '@/components/NameSegment.vue'
import Loader from '@/components/Loader.vue'
import utils from '@/utils.js'
import changelogMeta from '../../netlify/edge-functions/utils/changelogMeta.js'

const changelogStore = useChangelogStore()
const route = useRoute()
const router = useRouter()

let openedPostId

const props = defineProps({
  posts: Array,
  isLoading: { type: Boolean, default: undefined },
  isPage: Boolean,
  firstPostIsOpen: Boolean
})

onMounted(async () => {
  if (!props.posts || !props.posts.length) {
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
    post = { ...post } // prevents updating changelogStore.posts
    post.imageUrl = utils.cdnUrl(changelogMeta.postImageUrl(post))
    post.videoUrl = utils.cdnUrl(changelogMeta.postVideoUrl(post))
    post.date = utils.shortAbsoluteDate(post.createdAt)
    post.descriptionSegment = descriptionSegment(post.description)
    return post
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
// open the most recent post once posts have loaded
watch(() => posts.value[0]?.id, (id, prevId) => {
  if (!props.firstPostIsOpen || !id || prevId) { return }
  state.openPostIds = [id]
}, { immediate: true })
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
  openedPostId = null
  if (isOpen) { scrollToOpenedPost(post) }
}
const elementId = (post) => `post-${post.id}`
const scrollToPost = async (post, options) => {
  await nextTick()
  document.getElementById(elementId(post))?.scrollIntoView(options)
}
// 'nearest' only scrolls if part of the post is out of view
const scrollToOpenedPost = (post) => {
  openedPostId = post.id
  scrollToPost(post, { behavior: 'smooth', block: 'nearest' })
}
// the height of the post isn't known until its video or image loads
const handleMediaLoaded = (post) => {
  if (post.id !== openedPostId) { return }
  scrollToOpenedPost(post)
  openedPostId = null
}

// on /changelog each post has its own url, /changelog/96-slash-commands

const currentId = computed(() => {
  if (!props.isPage) { return }
  return changelogMeta.postIdFromSlug(route.params.slug)
})
const currentPost = computed(() => posts.value.find(post => post.id === currentId.value))
const currentPostIsNotFound = computed(() => {
  return Boolean(currentId.value && posts.value.length && !currentPost.value)
})
const updateRoute = (post, isOpen) => {
  if (!props.isPage) { return }
  if (isOpen) {
    router.replace(changelogMeta.postPath(post))
  } else if (currentId.value === post.id) {
    router.replace('/changelog')
  }
}
// open the post when its permalink is clicked
watch(() => currentId.value, () => {
  const post = currentPost.value
  if (!post?.description || postIsOpen(post)) { return }
  state.openPostIds = state.openPostIds.concat(post.id)
  scrollToOpenedPost(post)
})
// the current post is the main heading of its page
const titleTag = (post) => {
  if (post.id === currentId.value) { return 'h1' }
  return 'h2'
}
const showCurrentPost = () => {
  const post = currentPost.value
  if (!post) { return }
  if (post.description) {
    state.openPostIds = [post.id]
  }
  scrollToPost(post)
}
const badgeClass = (post) => {
  if (post.isNewFeature) {
    return 'new-feature'
  } else if (post.isImprovement) {
    return 'improvement'
  }
}
const badgeName = (post) => {
  if (post.isNewFeature) {
    return 'New'
  } else if (post.isImprovement) {
    return 'Improved'
  }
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
      :id="elementId(post)"
      :open="postIsOpen(post)"
      @toggle="togglePostIsOpen($event, post)"
    )
      summary
        component(:is="titleTag(post)") {{post.title}}
          span.badge(v-if="badgeName(post)" :class="badgeClass(post)") {{badgeName(post)}}
        router-link.date(:to="changelogMeta.postPath(post)" replace :target="props.isPage ? null : '_blank'" title="Link to this update")
          time(:datetime="post.createdAt") {{post.date}}
      //- post
      section.subsection
        p(v-if="post.descriptionSegment")
          NameSegment(:segment="post.descriptionSegment")
        video(v-if="post.videoUrl && postIsOpen(post)" :src="post.videoUrl" autoplay loop muted playsinline :aria-label="post.title" @loadedmetadata="handleMediaLoaded(post)")
        img(v-if="post.imageUrl" :src="post.imageUrl" :alt="post.title" loading="lazy" @load="handleMediaLoaded(post)")
</template>

<style lang="stylus">
.changelog-posts
  .post
    scroll-margin-top 5rem
    summary
      display flex
      align-items center
      background-position 10px center
    h1,
    h2
      margin 0
      font-size inherit
      font-weight normal
    summary .badge
      flex-shrink 0
      margin-left var(--horizontal-distance-between)
      color var(--primary-on-light-background)
      &.new-feature
        background #34ff32 // from updated.gif
      &.improvement
        background violet

    .date
      flex-shrink 0
      margin-left auto
      padding-left 10px
      opacity 0.5
    a.date
      color var(--primary) !important // overrides page link color
      text-decoration none
      &:hover
        text-decoration underline

    .subsection p
      margin-top 0
      max-width 440px
    video,
    img
      display block
      margin var(--vertical-distance-between) 0
      border-radius var(--entity-radius)
      max-height 500px
      max-width 100%
      background var(--secondary-active-background)
  .post + .post
    margin-top 5px
</style>
