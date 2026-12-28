<script setup>
import { reactive, computed, onMounted, watch, ref, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useCardStore } from '@/stores/useCardStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'
import { useBroadcastStore } from '@/stores/useBroadcastStore'

import utils from '@/utils.js'
import consts from '@/consts.js'

const globalStore = useGlobalStore()
const cardStore = useCardStore()
const userStore = useUserStore()
const spaceStore = useSpaceStore()
const broadcastStore = useBroadcastStore()

// only mounted by Card while it should show, see tiltResizeIsVisible
const props = defineProps({
  card: Object,
  isInList: Boolean
})

const isPresentationMode = computed(() => globalStore.isPresentationMode)

// both

const editableCardIds = (cardIds) => {
  return cardIds.filter(id => userStore.getUserCanEditCard(cardStore.getCard(id)))
}
const start = (event, action) => {
  if (utils.isMultiTouch(event)) { return }
  globalStore.closeAllDialogs()
  globalStore.preventDraggedCardFromShowingDetails = true
  cardStore.incrementCardZ(props.card.id)
  let cardIds = [props.card.id]
  const multipleCardsSelectedIds = globalStore.multipleCardsSelectedIds
  if (multipleCardsSelectedIds.includes(props.card.id)) {
    cardIds = editableCardIds(multipleCardsSelectedIds)
  } else {
    globalStore.clearMultipleSelected()
  }
  const updates = {
    userId: userStore.id,
    cardIds
  }
  if (action === 'resizeWidth') {
    startResizing(cardIds, updates, 'width')
  } else if (action === 'truncateHeight') {
    startResizing(cardIds, updates, 'truncateHeight')
  } else if (action === 'tilt') {
    globalStore.currentUserIsTiltingCard = true
    globalStore.currentUserIsTiltingCardIds = cardIds
    broadcastStore.update({ updates, action: 'updateRemoteUserTiltingCards' })
  }
}
const startResizing = (cardIds, updates, dimension) => {
  globalStore.currentUserIsResizingCard = true
  globalStore.currentUserIsResizingCardIds = cardIds
  globalStore.currentUserResizingCardDimension = dimension
  updates.dimension = dimension
  broadcastStore.update({ updates, action: 'updateRemoteUserResizingCards' })
}
const remove = (action) => {
  let cardIds = [props.card.id]
  if (globalStore.multipleCardsSelectedIds.length) {
    cardIds = editableCardIds(globalStore.multipleCardsSelectedIds)
  }
  if (action === 'resizeWidth') {
    const shouldRemoveResizeWidth = true
    cardStore.clearResizeCardsWidth(cardIds, shouldRemoveResizeWidth)
  } else if (action === 'truncateHeight') {
    cardStore.clearTruncateCardsHeight(cardIds)
  } else if (action === 'tilt') {
    cardStore.clearTiltCards(cardIds)
  }
}
const colorClass = computed(() => {
  if (!props.card.backgroundColor) { return }
  const colorClass = utils.colorClasses({ backgroundColor: props.card.backgroundColor })
  return [colorClass]
})

// tilt

const tiltIsVisible = computed(() => {
  if (utils.isMobile()) { return }
  const minCardWidth = consts.defaultCardWidth
  const cardIsWideEnough = props.card.width >= minCardWidth
  return cardIsWideEnough && !props.isInList
})
const isTilting = computed(() => {
  const cardIds = globalStore.currentUserIsTiltingCardIds
  if (!cardIds.length) { return }
  return cardIds.includes(props.card.id)
})

// resize

const isComment = computed(() => cardStore.getIsCommentCard(props.card))
const resizeTruncateIsVisible = computed(() => {
  const shouldHide = !props.card.truncateHeight && utils.cardHeightIsSingleLine(props.card)
  return !isComment.value && !shouldHide
})
const resizeWidthIsVisible = computed(() => !isComment.value && !props.isInList)
const isResizing = computed(() => {
  const cardIds = globalStore.currentUserIsResizingCardIds
  if (!cardIds.length) { return }
  return cardIds.includes(props.card.id)
})
</script>

<template lang="pug">
//- resize width
.right-resize.bottom-button-wrap(v-if="resizeWidthIsVisible")
  .inline-button-wrap(
    @mousedown.left.stop="start($event, 'resizeWidth')"
    @touchstart.stop="start($event, 'resizeWidth')"
    @dblclick="remove('resizeWidth')"
    title="Drag to Resize"
  )
    button.inline-button(tabindex="-1" :class="{hidden: isPresentationMode, active: isResizing}")
      img.icon(src="@/assets/resize-corner.svg" :class="colorClass")
//- resize height
.middle-truncate.bottom-button-wrap(v-if="resizeTruncateIsVisible")
  .inline-button-wrap(
    @mousedown.left.stop="start($event, 'truncateHeight')"
    @touchstart.stop="start($event, 'truncateHeight')"
    @dblclick="remove('truncateHeight')"
    title="Drag to Truncate"
  )
    button.inline-button(tabindex="-1" :class="{hidden: isPresentationMode, active: isResizing}")
      img.icon(src="@/assets/resize-middle.svg" :class="colorClass")
//- tilt
.left-tilt.bottom-button-wrap(v-if="tiltIsVisible")
  .inline-button-wrap(
    @mousedown.left.stop="start($event, 'tilt')"
    @touchstart.stop="start($event, 'tilt')"
    @dblclick="remove('tilt')"
    title="Drag to Tilt"
  )
    button.inline-button(tabindex="-1" :class="{hidden: isPresentationMode, active: isTilting}")
      img.icon(src="@/assets/resize-corner.svg" :class="colorClass")
</template>

<style lang="stylus">
.bottom-button-wrap
  pointer-events all
  position absolute
  right -5px
  bottom 2px
  display flex
  .inline-button-wrap
    // background teal
    padding-top 0
    padding-bottom 0
    z-index 1
    cursor ew-resize
    button
      cursor ew-resize
      box-shadow none
    &:hover
      button
        box-shadow none
        background var(--light-shadow) !important
    &.active,
    &:active
      button
        box-shadow none
        background var(--heavy-shadow) !important
  .icon
    -webkit-user-drag none
    user-drag none
    position absolute
    left 0
    top 0

  // tilt
  &.left-tilt
    right initial
    left -5px
    .inline-button-wrap
      padding-right 0
      transform translate(-8px, 13px)
      cursor nwse-resize
      button
        cursor nwse-resize
        transform scaleX(-1)
  // resize width
  &.right-resize
    .inline-button-wrap
      padding-left 0
  // resize height
  &.middle-truncate
    left calc(50% - 14px)
    bottom -2px
    .inline-button-wrap
      padding-left 0
      cursor ns-resize
      button
        cursor ns-resize

// don't block checkbox left click
.card > .bottom-button-wrap
  pointer-events none
  .inline-button-wrap
    pointer-events all
</style>
