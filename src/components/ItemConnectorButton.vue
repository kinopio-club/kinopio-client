<script setup>
import { reactive, computed, watch, ref, nextTick, onBeforeUnmount } from 'vue'

import { useConnectionStore } from '@/stores/useConnectionStore'
import { useCardStore } from '@/stores/useCardStore'
import { useBoxStore } from '@/stores/useBoxStore'
import { useListStore } from '@/stores/useListStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'
import { useGlobalStore } from '@/stores/useGlobalStore'
import { useThemeStore } from '@/stores/useThemeStore'
import { useStoreAction } from '@/composables/useStoreAction.js'

import utils from '@/utils.js'
import postMessage from '@/postMessage.js'
import last from 'lodash-es/last'

const globalStore = useGlobalStore()
const connectionStore = useConnectionStore()
const cardStore = useCardStore()
const boxStore = useBoxStore()
const listStore = useListStore()
const userStore = useUserStore()
const spaceStore = useSpaceStore()
const themeStore = useThemeStore()

useStoreAction(globalStore, {
  triggerUpdateCurrentConnectorColor: () => updateCurrentConnectorColor(),
  triggerClearCurrentConnectorColor: () => clearCurrentConnectorColor()
})

// locking
// on touch, long press to start connecting
const lockingPreDuration = 100 // ms
const lockingDuration = 150 // ms
const initialLockCircleRadius = 65 // matches initialLockCircleRadius in PaintSelectCanvas
const minLockCircleRadius = 16 // connector-glow size
const lockingMoveThreshold = 10 // px, finger jitter while holding shouldn't pan or cancel locking
let lockingAnimationTimer, lockingStartTime, shouldCancelLocking
let lockingTouchEvent, lockingTouchPosition

const emit = defineEmits(['shouldRenderParent'])

onBeforeUnmount(() => {
  cancelLockingAnimationFrame()
})

const props = defineProps({
  card: Object,
  box: Object,
  list: Object,
  isConnectingTo: Boolean,
  isConnectingFrom: Boolean,
  isRemoteConnecting: Boolean,
  remoteConnectionColor: String,
  isVisibleInViewport: Boolean,
  defaultBackgroundColor: String,
  currentBackgroundColor: String,
  parentDetailsIsVisible: Boolean,
  backgroundIsTransparent: Boolean
})

const state = reactive({
  currentConnectorColor: '',
  isLocking: false,
  lockingPercent: 0,
  lockingAlpha: 0
})

const item = computed(() => props.card || props.box || props.list)
// excludes cards in selected lists, because the selected list is connected to instead
const multipleItemsSelectedIds = computed(() => {
  const listIds = globalStore.multipleListsSelectedIds
  const cardIds = globalStore.multipleCardsSelectedIds.filter(cardId => {
    const card = cardStore.getCard(cardId)
    return !listIds.includes(card?.listId)
  })
  return cardIds.concat(globalStore.multipleBoxesSelectedIds, listIds)
})
const itemIsSelected = computed(() => {
  return multipleItemsSelectedIds.value.includes(item.value.id)
})

// space

const canEditSpace = computed(() => userStore.getUserCanEditSpace)
const backgroundColorIsDark = computed(() => {
  const color = props.currentBackgroundColor || props.defaultBackgroundColor
  return utils.colorIsDark(color)
})
const canEditItem = computed(() => {
  if (userStore.getUserIsCommentOnly) {
    return userStore.getItemIsCreatedByUser(item.value)
  }
  return canEditSpace.value
})
const isPresentationMode = computed(() => globalStore.isPresentationMode)
const isDisabled = computed(() => {
  if (item.value.isLocked) { return true }
  return !canEditItem.value
})
const connectorClasses = computed(() => {
  return {
    'is-disabled': isDisabled.value,
    'has-connections': hasConnections.value,
    'is-presentation-mode': isPresentationMode.value,
    'is-connecting': props.isConnectingTo || props.isConnectingFrom
  }
})

// connections

const connectedConnections = computed(() => connectionStore.getConnectionsByItemId(item.value.id))
const itemConnections = computed(() => connectionStore.getConnectionsByItemId(item.value.id))
const currentConnectionColor = computed(() => globalStore.currentConnectionColor)
const connectionFromAnotherItemConnectedToCurrentItem = (anotherItemId) => {
  return itemConnections.value.find(connection => {
    const isConnectedToStart = connection.startItemId === anotherItemId
    const isConnectedToEnd = connection.endItemId === anotherItemId
    return isConnectedToStart || isConnectedToEnd
  })
}
const connectionsFromMultipleItemsConnectedToCurrentItem = (otherItemIds) => {
  let currentItemConnection
  otherItemIds.find(anotherItemId => {
    return itemConnections.value.find(connection => {
      const isConnectedToStart = connection.startItemId === anotherItemId
      const isConnectedToEnd = connection.endItemId === anotherItemId
      if (isConnectedToStart || isConnectedToEnd) {
        currentItemConnection = connection
        return true
      }
    })
  })
  return currentItemConnection
}
const connectionColorisDark = computed(() => {
  const connection = last(connectedConnections.value)
  if (!connection) { return }
  return utils.colorIsDark(connection.color)
})
const hasConnections = computed(() => {
  const connections = itemConnections.value
  return Boolean(connections.length)
})
const createCurrentConnection = (event) => {
  const cursor = utils.cursorPositionInViewport(event)
  let itemIds = [item.value.id]
  if (multipleItemsSelectedIds.value.length) {
    itemIds = multipleItemsSelectedIds.value
  }
  globalStore.currentConnectionStartItemIds = itemIds
  globalStore.currentConnectionCursorStart = cursor
}

// connector button

const isConnectorBackgroundColorLight = computed(() => {
  if (connectionColorisDark.value) { return !connectionColorisDark.value }
  return !backgroundColorIsDark.value
})
const isImageCard = computed(() => {
  if (!props.card) { return }
  const name = props.card.name
  const urls = utils.urlsFromString(name) || []
  let isImage
  urls.forEach(url => {
    if (utils.urlIsImage(url)) {
      isImage = true
    } else if (utils.urlIsVideo(url)) {
      isImage = true
    }
  })
  return isImage
})
const connectorButtonBackground = computed(() => {
  if (globalStore.currentUserIsDraggingCard) { return }
  if (hasConnections.value || props.isConnectingFrom || props.isConnectingTo) { return }
  if (props.backgroundIsTransparent) { return }
  if (state.currentConnectorColor) { return state.currentConnectorColor }
  if (isImageCard.value) {
    return 'transparent'
  }
  return props.currentBackgroundColor
})
const buttonStyles = computed(() => {
  const styles = { background: connectorButtonBackground.value }
  return styles
})
const connectorGlowStyle = computed(() => {
  if (!props.isVisibleInViewport) { return }
  if (globalStore.currentUserIsDraggingList) { return }
  if (globalStore.getIsInteractingWithConnection) { return }
  if (!utils.arrayHasItems(connectedConnections.value) && !globalStore.currentUserIsDrawingConnection) { return } // cards with no connections
  const color = connectedToAnotherItemDetailsVisibleColor.value ||
    connectedToAnotherItemBeingDraggedColor.value ||
    connectedToConnectionDetailsIsVisibleColor.value ||
    currentUserIsHoveringOverConnectorColor.value ||
    currentUserIsHoveringOverConnectionColor.value ||
    currentUserIsMultipleSelectedConnectionColor.value ||
    currentUserIsHoveringOverConnectedItemColor.value ||
    currentUserIsMultipleSelectedItemColor.value ||
    currentUserIsCreatingConnectionColor.value
  if (!color) { return }
  return { background: `radial-gradient(circle closest-side, ${color} 30%, transparent 100%)` }
})
const connectionColor = (connection) => {
  if (!connection) { return }
  return connection?.color
}
// another item that is connected to this one is being edited
const connectedToAnotherItemDetailsVisibleColor = computed(() => {
  if (props.parentDetailsIsVisible) { return }
  const anotherItemId = globalStore.cardDetailsIsVisibleForCardId || globalStore.boxDetailsIsVisibleForBoxId || globalStore.listDetailsIsVisibleForListId
  if (!anotherItemId) { return }
  const connection = connectionFromAnotherItemConnectedToCurrentItem(anotherItemId)
  return connectionColor(connection)
})
// another item that is connected to this one is being dragged
const connectedToAnotherItemBeingDraggedColor = computed(() => {
  const isDraggingCard = globalStore.currentUserIsDraggingCard
  const isDraggingBox = globalStore.currentUserIsDraggingBox
  const isDraggingList = globalStore.currentUserIsDraggingList
  if (!isDraggingCard && !isDraggingBox && !isDraggingList) { return }
  const itemId = globalStore.currentDraggingCardId || globalStore.currentDraggingBoxId || globalStore.currentDraggingListId
  const connection = connectionFromAnotherItemConnectedToCurrentItem(itemId)
  const color = connectionColor(connection)
  if (color) {
    emit('shouldRenderParent', true)
  } else {
    emit('shouldRenderParent', false)
  }
  return color
})
// a connection that is connected to this item is being edited
const connectedToConnectionDetailsIsVisibleColor = computed(() => {
  const connectionDetailsVisibleId = globalStore.connectionDetailsIsVisibleForConnectionId
  if (!connectionDetailsVisibleId) { return }
  const connection = itemConnections.value.find(connection => connection.id === connectionDetailsVisibleId)
  return connection?.color
})
// a connection that is connected to this item connector that is being hovered over
const currentUserIsHoveringOverConnectorColor = computed(() => {
  const itemId = globalStore.currentUserIsHoveringOverConnectorItemId

  const connection = itemConnections.value.find(connection => {
    const isStart = connection.startItemId === itemId
    const isEnd = connection.endItemId === itemId
    return isStart || isEnd
  })
  return connectionColor(connection)
})
// a connection that is connected to this item is being hovered over
const currentUserIsHoveringOverConnectionColor = computed(() => {
  const connectionId = globalStore.currentUserIsHoveringOverConnectionId || globalStore.currentUserIsDraggingConnectionIdLabel
  const connection = itemConnections.value.find(currentItemConnection => currentItemConnection.id === connectionId)
  return connectionColor(connection)
})
// a connection that is connected to this item, is paint selected
const currentUserIsMultipleSelectedConnectionColor = computed(() => {
  const connectionIds = globalStore.multipleConnectionsSelectedIds
  const connection = itemConnections.value.find(currentItemConnection => connectionIds.includes(currentItemConnection.id))
  return connectionColor(connection)
})
// this item, or another item connected to this item, is being hovered over
const currentUserIsHoveringOverConnectedItemColor = computed(() => {
  const itemId = globalStore.currentUserIsHoveringOverCardId || globalStore.currentUserIsHoveringOverBoxId || globalStore.currentUserIsHoveringOverListId
  const connection = connectionFromAnotherItemConnectedToCurrentItem(itemId)
  return connectionColor(connection)
})
// the color of this item, or another item connected to this item, that is paint selected
const currentUserIsMultipleSelectedItemColor = computed(() => {
  const itemIds = globalStore.multipleCardsSelectedIds
  const connection = connectionsFromMultipleItemsConnectedToCurrentItem(itemIds)
  return connectionColor(connection)
})
// a current connection is being made by dragging from this item's connector
const currentUserIsCreatingConnectionColor = computed(() => {
  if (!globalStore.currentUserIsDrawingConnection) { return }
  const itemIds = globalStore.currentConnectionStartItemIds
  const isCurrentlyConnecting = itemIds.includes(item.value.id)
  if (!isCurrentlyConnecting) { return }
  return globalStore.currentConnectionColor
})

// connector preview color

const updateCurrentConnectionColor = () => {
  connectionStore.newCurrentConnectionColor = themeStore.randomColor()
  globalStore.currentConnectionColor = connectionStore.getNewConnectionColor
  globalStore.triggerUpdateCurrentConnectorColor()
  state.currentConnectorColor = globalStore.currentConnectionColor
}
const updateCurrentConnectorColor = () => {
  if (!itemIsSelected.value) { return }
  state.currentConnectorColor = globalStore.currentConnectionColor
}
const clearCurrentConnectorColor = () => {
  state.currentConnectorColor = ''
}

// handle events

const startConnecting = (event) => {
  if (isDisabled.value) { return }
  if (utils.isMultiTouch(event)) { return }
  globalStore.closeAllDialogs()
  globalStore.preventDraggedCardFromShowingDetails = true
  globalStore.preventDraggedBoxFromShowingDetails = true
  globalStore.preventDraggedListFromShowingDetails = true
  if (!globalStore.currentUserIsDrawingConnection) {
    createCurrentConnection(event)
  }
  globalStore.updateCurrentUserIsDrawingConnection(true)
}

// touch locking to connect

const lockingCircleStyle = computed(() => {
  const radiusDelta = initialLockCircleRadius - minLockCircleRadius
  const radius = (radiusDelta * state.lockingPercent) + minLockCircleRadius
  const size = radius * 2
  return {
    width: size + 'px',
    height: size + 'px',
    background: state.currentConnectorColor || currentConnectionColor.value,
    opacity: state.lockingAlpha
  }
})
const startLocking = (event) => {
  if (isDisabled.value) { return }
  if (utils.isMultiTouch(event)) { return }
  if (globalStore.currentUserIsDrawingConnection) { return }
  // prevent tapping the connector from showing item details
  globalStore.preventDraggedCardFromShowingDetails = true
  globalStore.preventDraggedBoxFromShowingDetails = true
  globalStore.preventDraggedListFromShowingDetails = true
  lockingTouchEvent = event
  lockingTouchPosition = utils.cursorPositionInViewport(event)
  // a second finger anywhere, like an accidental tap or pinch zoom, cancels locking
  window.addEventListener('touchstart', cancelLockingIfMultiTouch)
  updateCurrentConnectionColor()
  state.isLocking = true
  shouldCancelLocking = false
  setTimeout(() => {
    if (!state.isLocking) { return }
    if (!lockingAnimationTimer) {
      lockingAnimationTimer = window.requestAnimationFrame(lockingAnimationFrame)
    }
  }, lockingPreDuration)
}
const cancelLocking = () => {
  shouldCancelLocking = true
  if (!lockingAnimationTimer) {
    cancelLockingAnimationFrame()
  }
}
const cancelLockingIfMultiTouch = (event) => {
  if (!utils.isMultiTouch(event)) { return }
  cancelLocking()
}
const removeLockingListeners = () => {
  window.removeEventListener('touchstart', cancelLockingIfMultiTouch)
}
const cancelLockingAnimationFrame = () => {
  const wasLocking = state.isLocking
  removeLockingListeners()
  state.isLocking = false
  state.lockingPercent = 0
  state.lockingAlpha = 0
  shouldCancelLocking = false
  window.cancelAnimationFrame(lockingAnimationTimer)
  lockingAnimationTimer = undefined
  lockingStartTime = undefined
  if (wasLocking) {
    globalStore.triggerClearCurrentConnectorColor()
    clearCurrentConnectorColor()
  }
}
const lockingAnimationFrame = (timestamp) => {
  if (!lockingStartTime) {
    lockingStartTime = timestamp
  }
  const elaspedTime = timestamp - lockingStartTime
  const percentComplete = (elaspedTime / lockingDuration) // between 0 and 1
  if (shouldCancelLocking || !state.isLocking || globalStore.isMultiTouchGesture) {
    cancelLockingAnimationFrame()
  } else if (percentComplete <= 1) {
    const percentRemaining = Math.abs(percentComplete - 1)
    state.lockingPercent = percentRemaining
    state.lockingAlpha = utils.easeOut(percentComplete, elaspedTime, lockingDuration)
    lockingAnimationTimer = window.requestAnimationFrame(lockingAnimationFrame)
  } else {
    console.info('🔒🔌 connector lockingAnimationFrame locked')
    removeLockingListeners()
    state.isLocking = false
    state.lockingPercent = 0
    state.lockingAlpha = 0
    lockingAnimationTimer = undefined
    lockingStartTime = undefined
    postMessage.sendHaptics({ name: 'softImpact' })
    startConnecting(lockingTouchEvent)
    globalStore.currentUserIsConnectingLocked = true
    // touch has no mouseleave, so clear the preview color here like dragging off the connector does on desktop
    globalStore.triggerClearCurrentConnectorColor()
    clearCurrentConnectorColor()
  }
}
const updateLockingTouchPosition = (event) => {
  if (!state.isLocking) { return }
  if (utils.isMultiTouch(event)) {
    cancelLocking()
    return
  }
  const position = utils.cursorPositionInViewport(event)
  const distance = utils.distanceBetweenTwoPoints(lockingTouchPosition, position)
  if (distance < lockingMoveThreshold) {
    event.preventDefault() // holding still while locking shouldn't pan, ScrollAndTouchHandler won't pan prevented touches
  } else {
    cancelLocking() // moving before locked pans instead
  }
}

const resetConnectorPosition = () => {
  if (isDisabled.value) { return }
  let itemType = 'card'
  if (props.box) {
    itemType = 'box'
  } else if (props.list) {
    itemType = 'list'
  }
  if (utils.connectorPosition(item.value, itemType) === 'top-right') { return }
  const update = { id: item.value.id, connectorPosition: null }
  if (itemType === 'card') {
    cardStore.updateCard(update)
  } else if (itemType === 'box') {
    boxStore.updateBox(update)
  } else {
    listStore.updateList(update)
  }
}
const handleMouseEnterConnector = (event) => {
  globalStore.currentUserIsHoveringOverConnectorItemId = item.value.id
  if (globalStore.currentUserIsDrawingConnection) { return }
  if (globalStore.getIsInteractingWithConnection) { return }
  updateCurrentConnectionColor()
}
const handleMouseLeaveConnector = () => {
  globalStore.currentUserIsHoveringOverConnectorItemId = ''
  globalStore.triggerClearCurrentConnectorColor()
  clearCurrentConnectorColor()
}

</script>

<template lang="pug">
.connector(
  :data-item-id="item.id"
  :key="item.id"
  @mousedown.left="startConnecting"
  @touchstart="startLocking"
  @touchmove="updateLockingTouchPosition"
  @touchend="cancelLocking"
  @touchcancel="cancelLocking"
  @dblclick="resetConnectorPosition"
  @mouseenter="handleMouseEnterConnector"
  @mouseleave="handleMouseLeaveConnector"
  :class="connectorClasses"
)
  .locking-circle(v-if="state.isLocking" :style="lockingCircleStyle")
  .connector-glow(:style="connectorGlowStyle" :class="{ 'is-glowing': Boolean(connectorGlowStyle) }" tabindex="-1")
  .connected-colors
    template(v-if="props.isConnectingTo || props.isConnectingFrom")
      .color(:style="{ background: currentConnectionColor}")
    template(v-else-if="state.currentConnectorColor")
      .color(:style="{ background: state.currentConnectorColor }")
    template(v-else-if="props.isRemoteConnecting")
      .color(:style="{ background: props.remoteConnectionColor }")
    template(v-else v-for="connection in connectedConnections")
      .color(:style="{ background: connection?.color}")

  button.inline-button.connector-button(
    :class="{ active: props.isConnectingTo || props.isConnectingFrom, 'is-light': isConnectorBackgroundColorLight, 'is-dark': !isConnectorBackgroundColorLight }"
    :style="buttonStyles"
    tabindex="-1"
  )
    template(v-if="hasConnections || props.isConnectingFrom || props.isConnectingTo")
      img.connector-icon(src="@/assets/connector-closed-in-card.svg" :class="{ 'is-light': !connectionColorisDark, 'is-dark': connectionColorisDark }")

</template>

<style lang="stylus">
.connector
  position relative
  z-index 2
  padding 8px
  align-self right
  cursor grab
  button
    z-index 1
    cursor grab
  &.is-disabled
    opacity 0.5
    pointer-events none
    cursor default
    &.has-connections
      opacity 1
  &.is-presentation-mode
    opacity 0.5
    &:hover,
    &.is-connecting,
    &.has-connections
      opacity 1

  // &.invisible
  //   height 32px
  //   width 36px
  //   padding 0
  //   position absolute
  //   left 0
  //   top 0
  //   background transparent
  //   pointer-events none
  //   button
  //     width 0
  //     height 0
  //     min-width 0
  //     padding 0
  //     border none
  //     border-color var(--primary-border)

  .locking-circle
    position absolute
    top 15px // .connector padding + half .connector-button size
    left 15px
    transform translate(-50%, -50%)
    border-radius 100px
    pointer-events none

  .connector-glow
    position absolute
    width 32px
    height 32px
    top 0px
    left -1px
    border-radius 100px
    pointer-events none
    &.is-glowing
      animation connectorGlowPulse 2.4s ease-in-out infinite alternate
      @media (prefers-reduced-motion)
        animation none
  .connector-button
    background-color transparent
    border-radius 100px
    width 14px
    height 14px
    padding 0
    border 1px solid var(--primary-border)

  .connector-icon
    position absolute
    left -1px
    top -1px
    width 9.5px
    user-drag none
    -webkit-user-drag none
    pointer-events none
    &.is-light
      filter none
    &.is-dark
      filter invert()

  button
    &.is-light
      border-color var(--primary-border-on-light-background)
    &.is-dark
      border-color var(--primary-border-on-dark-background)

  .connected-colors
    position absolute
    display flex
    height 12px
    width 12px
    top 10px
    left 9px
    overflow hidden
    border-radius 100px
    .color
      width 100%

@keyframes connectorGlowPulse
  from
    transform scale(0.9)
    opacity 0.75
  to
    transform scale(1.1)
    opacity 1
</style>
