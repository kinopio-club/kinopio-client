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

// mouse: dragging the connector connects, clicking it passes the click through to the element below it,
// like a checkbox or the item itself, so the connector doesn't block what it overlaps

const connectDragThreshold = 5 // px
let mouseDownEvent, mouseDownConnectorElement

const handleMouseDown = (event) => {
  if (isDisabled.value) { return }
  if (utils.isMultiTouch(event)) { return }
  mouseDownEvent = event
  mouseDownConnectorElement = event.currentTarget
  window.addEventListener('mousemove', handleMouseMoveAfterMouseDown)
  window.addEventListener('mouseup', handleMouseUpAfterMouseDown)
}
const removeMouseDownListeners = () => {
  window.removeEventListener('mousemove', handleMouseMoveAfterMouseDown)
  window.removeEventListener('mouseup', handleMouseUpAfterMouseDown)
}
const handleMouseMoveAfterMouseDown = (event) => {
  const start = utils.cursorPositionInViewport(mouseDownEvent)
  const position = utils.cursorPositionInViewport(event)
  const distance = utils.distanceBetweenTwoPoints(start, position)
  if (distance < connectDragThreshold) { return }
  removeMouseDownListeners()
  startConnecting(mouseDownEvent)
}
// window mouseup listeners added earlier, like Space.vue's, handle the real mouseup first.
// Space.vue's stopInteractions is async and would close item details opened by the click,
// so the click passes through after it finishes
const handleMouseUpAfterMouseDown = (event) => {
  removeMouseDownListeners()
  const connectorElement = mouseDownConnectorElement
  mouseDownEvent = undefined
  mouseDownConnectorElement = undefined
  // the second click of a double click resets the connector position instead
  if (event.detail > 1) { return }
  setTimeout(() => {
    passClickThrough(event, connectorElement)
  }, 0)
}
const elementBelowConnector = (position, connectorElement) => {
  const elements = document.elementsFromPoint(position.x, position.y)
  const element = elements.find(element => !connectorElement?.contains(element))
  if (!element) { return }
  // the hit area extends past the item edge, clicks there shouldn't add a card to the space
  if (element.matches('.app, body, html')) { return }
  return element
}
const passClickThrough = (event, connectorElement) => {
  const element = elementBelowConnector({ x: event.clientX, y: event.clientY }, connectorElement)
  if (!element) { return }
  const options = {
    bubbles: true,
    cancelable: true,
    view: window,
    clientX: event.clientX,
    clientY: event.clientY,
    screenX: event.screenX,
    screenY: event.screenY,
    button: 0,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey
  }
  element.dispatchEvent(new MouseEvent('mousedown', { ...options, buttons: 1, detail: 1 }))
  element.dispatchEvent(new MouseEvent('mouseup', { ...options, buttons: 0, detail: 1 }))
  element.dispatchEvent(new MouseEvent('click', { ...options, buttons: 0, detail: 1 }))
}
onBeforeUnmount(() => {
  removeMouseDownListeners()
  removeTapListeners()
})

// touch: a tap passes through to the element below the connector, like a mouse click.
// a long press connects, see touch locking below

let tapIsPossible, tapConnectorElement, tapStartTime

const startTap = (event) => {
  tapIsPossible = true
  tapStartTime = Date.now()
  tapConnectorElement = event.currentTarget
  // added after Space.vue's window touchend listener, so it runs after it, see handleMouseUpAfterMouseDown
  window.addEventListener('touchend', handleTouchEndAfterTap)
}
const cancelTap = () => {
  tapIsPossible = false
  cancelLocking()
}
const removeTapListeners = () => {
  window.removeEventListener('touchend', handleTouchEndAfterTap)
}
// a touch held as long as locking takes is a long press, even if locking hasn't finished animating
const updateTapIsPossibleFromDuration = () => {
  const duration = Date.now() - tapStartTime
  if (duration >= lockingPreDuration + lockingDuration) {
    tapIsPossible = false
  }
}
const handleTouchEnd = (event) => {
  updateTapIsPossibleFromDuration()
  cancelLocking()
  // prevents compatibility mouse events, which would pass the tap through again as a click
  if (tapIsPossible) {
    event.preventDefault()
  }
}
const handleTouchEndAfterTap = (event) => {
  removeTapListeners()
  const connectorElement = tapConnectorElement
  tapConnectorElement = undefined
  if (!tapIsPossible) { return }
  tapIsPossible = false
  if (globalStore.isMultiTouchGesture) { return }
  const touch = event.changedTouches?.[0]
  setTimeout(() => {
    passTapThrough(touch, connectorElement)
  }, 0)
}
const touchEvent = (type, touch, touches) => {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperties(event, {
    touches: { value: touches },
    targetTouches: { value: touches },
    changedTouches: { value: [touch] }
  })
  return event
}
const passTapThrough = (realTouch, connectorElement) => {
  if (!realTouch) { return }
  const position = { x: realTouch.clientX, y: realTouch.clientY }
  const element = elementBelowConnector(position, connectorElement)
  if (!element) { return }
  // startLocking prevents tapping the connector from showing item details
  globalStore.preventDraggedCardFromShowingDetails = false
  globalStore.preventDraggedBoxFromShowingDetails = false
  globalStore.preventDraggedListFromShowingDetails = false
  const touch = {
    identifier: realTouch.identifier,
    target: element,
    clientX: realTouch.clientX,
    clientY: realTouch.clientY,
    pageX: realTouch.pageX,
    pageY: realTouch.pageY,
    screenX: realTouch.screenX,
    screenY: realTouch.screenY
  }
  element.dispatchEvent(touchEvent('touchstart', touch, [touch]))
  element.dispatchEvent(touchEvent('touchend', touch, []))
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
  startTap(event)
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
  cancelTap()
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
    tapIsPossible = false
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
    cancelTap()
    return
  }
  const position = utils.cursorPositionInViewport(event)
  const distance = utils.distanceBetweenTwoPoints(lockingTouchPosition, position)
  if (distance < lockingMoveThreshold) {
    event.preventDefault() // holding still while locking shouldn't pan, ScrollAndTouchHandler won't pan prevented touches
  } else {
    cancelTap() // moving before locked pans instead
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
  @mousedown.left="handleMouseDown"
  @touchstart="startLocking"
  @touchmove="updateLockingTouchPosition"
  @touchend="handleTouchEnd"
  @touchcancel="cancelTap"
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
// connectors are absolutely positioned in their item, 2px from the item edges, and don't affect the item's layout.
// the 10px button keeps a 30px hit area from .connector padding.
// the item, or a wrapper element over it, has a .connector-{position} class.
// left/top are used instead of right/bottom so position changes can animate
.connector
  --connector-easing cubic-bezier(0.2, 0.8, 0.2, 1)
  position absolute
  top 0
  left 0
  z-index 2
  padding 8px
  cursor grab
  transition left 0.2s var(--connector-easing), top 0.2s var(--connector-easing), transform 0.2s var(--connector-easing)
  @media (prefers-reduced-motion)
    transition none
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

  // inline buttons get line-height space below them, which would offset the connector center
  button
    cursor grab
    display block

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
    top -1px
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
    width 10px
    height 10px
    min-width 10px
    min-height 10px
    padding 0
    border 1px solid var(--primary-border)

  .connector-icon
    position absolute
    left -0.5px
    top -0.5px
    width 7px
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
    height 8px
    width 8px
    top 11px
    left 11px
    overflow hidden
    border-radius 100px
    .color
      width 100%

// translate offsets the hit area by its padding (10px) - the 2px inset, its size (30px) - the inset,
// or half its size (15px) to center it on an edge
.connector-top-left .connector
  transform translate(-8px, -8px)
.connector-top-middle .connector
  left 50%
  transform translate(-15px, -8px)
.connector-top-right .connector
  left 100%
  transform translate(-22px, -8px)
.connector-middle-left .connector
  top 50%
  transform translate(-8px, -15px)
.connector-middle-right .connector
  left 100%
  top 50%
  transform translate(-22px, -15px)
.connector-bottom-left .connector
  top 100%
  transform translate(-8px, -22px)
.connector-bottom-middle .connector
  left 50%
  top 100%
  transform translate(-15px, -22px)
.connector-bottom-right .connector
  left 100%
  top 100%
  transform translate(-22px, -22px)

@keyframes connectorGlowPulse
  from
    transform scale(0.9)
    opacity 0.75
  to
    transform scale(1.1)
    opacity 1
</style>
