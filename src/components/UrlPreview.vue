<script setup>
import { reactive, computed, onMounted, onUnmounted, watch, ref, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useCardStore } from '@/stores/useCardStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'

import Loader from '@/components/Loader.vue'
import UrlPreviewOptions from '@/components/UrlPreviewOptions.vue'
import utils from '@/utils.js'

import { nanoid } from 'nanoid'

const globalStore = useGlobalStore()
const cardStore = useCardStore()
const userStore = useUserStore()
const spaceStore = useSpaceStore()

let position

const props = defineProps({
  visible: Boolean,
  loading: Boolean,
  card: Object,
  isSelected: Boolean,
  user: Object
})
const state = reactive({
  imageCanLoad: false,
  moreOptionsIsVisible: false,
  previewImageIsHover: false
})

const isSpaceMember = computed(() => userStore.getUserIsSpaceMember)
const canEditSpace = computed(() => userStore.getUserCanEditSpace)
const cardIsCreatedByCurrentUser = computed(() => userStore.getUserIsCardCreator(props.card))
const canEditCard = computed(() => {
  if (isSpaceMember.value) { return true }
  if (canEditSpace.value && cardIsCreatedByCurrentUser.value) { return true }
  return false
})
const selectedColor = computed(() => {
  if (!props.isSelected) { return }
  return props.user.color
})

const previewHasInfo = computed(() => Boolean(props.card.urlPreviewTitle || props.card.urlPreviewDescription))
const isTextOnly = computed(() => shouldHideImage.value || !props.card.urlPreviewImage)
const filteredTitle = computed(() => {
  let title = props.card.urlPreviewTitle
  if (!title) {
    return props.card.urlPreviewUrl
  }
  title = title.replace('on Twitter', '')
  return title
})
const description = computed(() => {
  const url = props.card.urlPreviewUrl
  const isTwitterUrl = url.includes('twitter.com')
  if (isTwitterUrl) {
    const description = props.card.urlPreviewDescription
    return utils.truncated(description, 350)
  }
  return null
})

// preview image

const shouldLoadUrlPreviewImage = computed(() => props.card.urlPreviewImage && state.imageCanLoad)
const updateImageCanLoad = () => {
  state.imageCanLoad = true
}
const updateDimensions = () => {
  cardStore.updateCardDimensions(props.card.id)
}
const previewImageHover = (value) => {
  state.previewImageIsHover = value
}

// show options

const toggleMoreOptionsIsVisible = () => {
  const value = !state.moreOptionsIsVisible
  state.moreOptionsIsVisible = value
}
const shouldHideInfo = computed(() => props.card.shouldHideUrlPreviewInfo)
const shouldHideImage = computed(() => props.card.shouldHideUrlPreviewImage)
const isShowNone = computed(() => !props.card.urlPreviewIsVisible)
</script>

<template lang="pug">
.row.url-preview(v-if="visible")
  Loader(:visible="loading")
  template(v-if="!loading")
    .preview-content(:style="{background: selectedColor}" :class="{'no-padding': shouldHideInfo && !shouldHideImage, 'is-no-info': !previewHasInfo, 'min-height': state.moreOptionsIsVisible }")
      //- card details buttons
      .content-buttons(v-if="canEditCard")
        UrlPreviewOptions(:visible="state.moreOptionsIsVisible" :cards="[card]")
          .button-wrap
            button.small-button(@click.stop="toggleMoreOptionsIsVisible" :class="{active: state.moreOptionsIsVisible}")
              img.icon.down-arrow(src="@/assets/down-arrow.svg")

      //- image
      img.hidden(v-if="card.urlPreviewImage" :src="card.urlPreviewImage" @load="updateImageCanLoad")
      a.preview-image-wrap(v-if="!shouldHideImage && card.urlPreviewImage" :href="card.urlPreviewUrl" :class="{'side-image': !shouldHideInfo, transparent: isShowNone}" @mouseover="previewImageHover(true)" @mouseleave="previewImageHover(false)" target="_blank")
        img.preview-image.clickable-item(:src="card.urlPreviewImage" @load="updateDimensions")
      .text.badge(v-if="!shouldHideInfo" :class="{'side-text': shouldLoadUrlPreviewImage, 'text-with-image': card.urlPreviewImage && !shouldHideImage, transparent: isShowNone, 'text-only': isTextOnly }" :style="{background: selectedColor}")
        //- text
        div
          .row.info-row
            a(:href="card.urlPreviewUrl" :class="{ hover: state.previewImageIsHover }" target="_blank")
              img.favicon(v-if="card.urlPreviewFavicon" :src="card.urlPreviewFavicon")
              img.icon.favicon.open(v-else src="@/assets/open.svg")
              .title {{filteredTitle}}
          .description(v-if="description") {{description}}
</template>

<style lang="stylus">
.url-preview
  max-height 148px
  overflow hidden
  flex-wrap wrap
  &.row
    display flex
  .info-row
    align-items flex-start
  .preview-content
    width 100%
    position relative
    display flex
    align-items flex-start !important
    color var(--primary)
    text-decoration none
    word-break break-word
    background var(--secondary-hover-background)
    border-radius var(--entity-radius)
    padding var(--subsection-padding)
    &.min-height
      min-height 78px
    &.no-padding
      padding 0
    &.is-no-info
      min-height 38px !important
  .preview-image
    display block
    width 100%
    border-radius var(--entity-radius)
    background var(--primary-background)
    pointer-events none
    -webkit-touch-callout none // prevents safari mobile press-and-hold from interrupting

  a
    color var(--primary)
    text-decoration none
    &:hover,
    &.hover
      text-decoration underline
  a.preview-image-wrap
    max-height 120px
    overflow hidden
    padding-bottom 4px

  .side-image
    max-width 40%
    margin-right 6px
    display block

  .text
    position absolute
    background var(--secondary-hover-background)
    user-select text
    display flex
    top 0
    overflow hidden
    &.text-with-image
      border-radius var(--entity-radius)
      bottom 0
    &.text-only
      position relative
      margin 0
      border-radius var(--entity-radius)

  .side-text
    max-width calc(100% - 24px)
    position static
    margin 0
    padding 0
    display block

  .favicon
    border-radius var(--small-entity-radius)
    width 14px
    vertical-align -2px
    display inline
    margin-right 5px
    &.open
      width 12px
      vertical-align 0
  .title
    display inline
  .description
    margin-top 10px

  .content-buttons
    z-index 1
    position absolute
    right 0
    top 0
    padding 4px
    pointer-events none
    .button-wrap,
    button
      pointer-events all
    .row
      justify-content flex-end

  .inline-button-wrap
    cursor pointer
    button
      cursor pointer

  .transparent
    opacity 0.5

  .icon.down-arrow
    padding-right 3px
    vertical-align 2px

</style>
