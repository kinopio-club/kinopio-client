<script setup>
import { reactive, computed, watch, ref } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useListStore } from '@/stores/useListStore'
import { useCardStore } from '@/stores/useCardStore'
import { useBoxStore } from '@/stores/useBoxStore'
import { useConnectionStore } from '@/stores/useConnectionStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'
import { useBroadcastStore } from '@/stores/useBroadcastStore'
import { useStoreAction } from '@/composables/useStoreAction.js'
import { useViewportObserver } from '@/composables/useViewportObserver.js'
import { useConnectorSlide } from '@/composables/useConnectorSlide.js'

import Frames from '@/components/Frames.vue'
import utils from '@/utils.js'
import consts from '@/consts.js'
import ProgressCircle from '@/components/ProgressCircle.vue'
import NameSegment from '@/components/NameSegment.vue'
import ItemConnectorButton from '@/components/ItemConnectorButton.vue'
import postMessage from '@/postMessage.js'

import { nanoid } from 'nanoid'
import last from 'lodash-es/last'

const globalStore = useGlobalStore()
const listStore = useListStore()
const cardStore = useCardStore()
const boxStore = useBoxStore()
const connectionStore = useConnectionStore()
const userStore = useUserStore()
const spaceStore = useSpaceStore()
const broadcastStore = useBroadcastStore()

// locking
// long press to touch drag
const lockingPreDuration = 100 // ms
const lockingDuration = 100 // ms
let lockingAnimationTimer, lockingStartTime, shouldCancelLocking
let isMultiTouch
let initialTouchEvent = {}
let touchPosition = {}
let currentTouchPosition = {}

const listElement = ref(null)

useStoreAction(globalStore, {
  clearDraggingItems: () => { state.isDraggingCardOverList = false },
  updateRemoteCurrentConnection: () => updateRemoteConnections(),
  removeRemoteCurrentConnection: () => updateRemoteConnections()
})

const props = defineProps({
  list: Object
})
const state = reactive({
  isHover: false,
  isDraggingCardOverList: false,
  isLocking: false,
  lockingPercent: 0,
  lockingAlpha: 0,
  isVisibleInViewport: false,
  shouldRenderParent: false,
  preventDraggedButtonFromToggling: false,
  // connections
  isRemoteConnecting: false,
  remoteConnectionColor: ''
})

const canEditSpace = computed(() => userStore.getUserCanEditSpace)
const userColor = computed(() => userStore.color)

// is visible in viewport, perf, should render

useViewportObserver('lists', listElement, (isIntersecting) => {
  const isNewlyVisible = isIntersecting && !state.isVisibleInViewport
  state.isVisibleInViewport = isIntersecting
  if (isNewlyVisible) {
    listStore.updateListDimensions(props.list)
  }
})
watch([() => state.isVisibleInViewport, () => globalStore.isLoadingSpace, () => props.list.isCollapsed], ([isVisible, isLoadingSpace, isCollapsed]) => {
  const shouldUpdateDimensions = isVisible && !isLoadingSpace && !isCollapsed
  if (!shouldUpdateDimensions) { return }
  cardStore.updateListCardsDimensionsOnce(props.list)
})
const updateShouldRenderParent = (value) => {
  state.shouldRenderParent = value
}
const shouldRender = computed(() => {
  if (globalStore.disableViewportOptimizations) { return true }
  return state.isVisibleInViewport || state.shouldRenderParent
})

// name

const nameSegment = computed(() => {
  let content = props.list.name
  content = content || ''
  return {
    isText: true,
    content,
    markdown: utils.itemNameMarkdownSegments(content)
  }
})

// cards

const listCards = computed(() => {
  let cards = cardStore.getAllCards
  cards = cards.filter(card => card.listId === props.list.id)
  return cards
})
const todoListCards = computed(() => {
  return listCards.value.filter(card => utils.checkboxFromString(card.name))
})
const todoListCardsCompleted = computed(() => {
  const cards = todoListCards.value
  return cards.filter(card => utils.nameIsChecked(card.name))
})
const todoListCardsRemainingCount = computed(() => {
  let cards = todoListCards.value
  cards = cards.filter(card => !utils.nameIsChecked(card.name))
  return cards.length.toString()
})
const todoListCardsCompletedPercent = computed(() => {
  let value = todoListCardsCompleted.value.length / todoListCards.value.length
  value = Math.round(value * 100)
  return `${todoListCardsCompleted.value.length}/${todoListCards.value.length}, ${value}% Completed`
})

// space filters

const isFilteredByBox = computed(() => {
  const boxIds = globalStore.filteredBoxIds
  let boxes = boxStore.getAllBoxes
  boxes = boxes.filter(box => boxIds.includes(box.id))
  const isInBox = boxes.find(box => {
    return (
      props.list.x >= box.x &&
      props.list.y >= box.y &&
      (props.list.x + props.list.resizeWidth) <= (box.x + box.resizeWidth) &&
      (props.list.y + props.list.height) <= (box.y + box.resizeHeight)
    )
  })
  return Boolean(isInBox)
})
const isFiltered = computed(() => {
  if (!globalStore.filteredBoxIds.length) { return }
  if (currentListIsBeingDragged.value) { return }
  return !isFilteredByBox.value
})

// locked to background

const isLocked = computed(() => Boolean(props.list.isLocked))
const connections = computed(() => connectionStore.getConnectionsByItemId(props.list.id))
const unlockButtonIconClasses = computed(() => {
  const connection = last(connections.value) // matches ItemConnectorButton connectionColorisDark
  const isDark = utils.colorIsDark(connection?.color || color.value)
  return { 'is-light': !isDark, 'is-dark': isDark }
})
const unlockList = (event) => {
  if (listWasDraggedFromButton(event)) { return }
  if (globalStore.currentUserIsDrawingConnection) { return }
  if (!userStore.getUserIsSpaceMember) {
    const position = utils.cursorPositionInPage(event)
    globalStore.addNotificationWithPosition({ message: 'List is Read Only', position, type: 'info', layer: 'space', icon: 'cancel' })
    return
  }
  listStore.updateList({
    id: props.list.id,
    isLocked: false
  })
}

// interacting

const isPaintSelecting = computed(() => globalStore.currentUserIsPaintSelecting)
const currentListIsBeingDragged = computed(() => {
  const isDragging = globalStore.currentUserIsDraggingList
  const isCurrent = globalStore.currentDraggingListId === props.list.id
  const value = isDragging && (isCurrent || currentListIsSelected.value)
  return value
})
const isResizing = computed(() => {
  const isResizing = globalStore.currentUserIsResizingList
  const isCurrent = globalStore.currentUserIsResizingListIds.includes(props.list.id)
  return isResizing && isCurrent
})
const currentListIsSelected = computed(() => {
  const selected = globalStore.multipleListsSelectedIds
  return selected.find(id => props.list.id === id)
})
const updateIsHover = (value) => {
  if (globalStore.currentUserIsDraggingList) { return }
  if (isPaintSelecting.value) { return }
  if (isLocked.value) { value = false }
  state.isHover = value
  if (value) {
    globalStore.currentUserIsHoveringOverListId = props.list.id
  } else {
    globalStore.currentUserIsHoveringOverListId = ''
  }
}
const startListInfoInteraction = async (event) => {
  let listId = props.list.id
  if (isLocked.value) { return }
  if (event.target.closest('.connector')) {
    return
  }
  if (!currentListIsSelected.value) {
    globalStore.clearMultipleSelected()
  }
  if (isResizing.value) { return }
  if (!canEditSpace.value) { return }
  globalStore.closeAllDialogs()
  globalStore.currentUserIsDraggingList = true
  globalStore.currentDraggingListId = listId
  if (event.altKey) {
    listId = await globalStore.startDraggingDuplicateItems('list', listId)
    globalStore.currentDraggingListId = listId
  }
  listStore.incrementListZ(listId)
  globalStore.selectListsFromMultipleSelectedItems()
}
const selectListAndConnectedCards = () => {
  const connections = connectionStore.getAllConnections
  const cardIds = listCards.value.map(card => card.id)
  const selectedItems = [props.list.id, ...cardIds]
  let shouldSearch = true
  while (shouldSearch) {
    let cancelSearch = true
    connections.forEach(connection => {
      const startItem = connection.startItemId
      const endItem = connection.endItemId
      const startItemIsConnected = selectedItems.includes(startItem)
      const endItemIsConnected = selectedItems.includes(endItem)
      if (!startItemIsConnected && endItemIsConnected) {
        selectedItems.push(startItem)
        cancelSearch = false
      }
      if (startItemIsConnected && !endItemIsConnected) {
        selectedItems.push(endItem)
        cancelSearch = false
      }
    })
    if (cancelSearch) {
      shouldSearch = false
    }
  }
  const selectedCardIds = selectedItems.filter(id => cardStore.getCard(id))
  globalStore.updateMultipleSelectedActionsIsVisible(false)
  globalStore.updateMultipleListsSelectedIds([props.list.id])
  globalStore.updateMultipleCardsSelectedIds(selectedCardIds)
  globalStore.currentUserIsDraggingList = false
  globalStore.shouldCancelNextMouseUpInteraction = true
}
const endListInfoInteraction = (event) => {
  state.preventDraggedButtonFromToggling = globalStore.preventDraggedListFromShowingDetails
  if (isLocked.value) { return }
  if (isConnectingTo.value) { return }
  if (isConnectingFrom.value) { return }
  const isMeta = event.metaKey || event.ctrlKey
  const userId = userStore.id
  if (globalStore.currentUserIsPaintSelecting) { return }
  if (isMultiTouch) { return }
  if (globalStore.getIsInteractingWithConnection) { return }
  if (globalStore.currentUserIsPanningReady || globalStore.currentUserIsPanning) { return }
  if (globalStore.getIsResizingItem) { return }
  const isButton = event.target.closest('button') || event.target.closest('.inline-button-wrap')
  if (isButton) { return }
  if (!canEditSpace.value) { globalStore.triggerReadOnlyJiggle() }
  broadcastStore.update({ updates: { userId }, action: 'clearRemoteListsDragging' })
  globalStore.closeAllDialogs()
  const shouldSelect = isMeta && canEditSpace.value && !globalStore.preventDraggedListFromShowingDetails
  if (shouldSelect) {
    selectListAndConnectedCards()
    return
  }
  globalStore.clearMultipleSelected()
  if (globalStore.preventDraggedListFromShowingDetails) { return }
  const isLink = event.target.closest('a')
  if (isLink) { return }
  globalStore.updateListDetailsIsVisibleForListId(props.list.id)
  globalStore.clearAllInteractingWithAndSelected()
  event.stopPropagation() // prevent stopInteractions() from closing listDetails
}
const currentListDetailsIsVisible = computed(() => {
  return props.list.id === globalStore.listDetailsIsVisibleForListId
})

// Remote

const isRemoteSelected = computed(() => {
  const remoteListsSelected = globalStore.remoteListsSelected
  const selectedList = remoteListsSelected.find(list => list.listId === props.list.id)
  return Boolean(selectedList)
})
const isRemoteListDetailsVisible = computed(() => {
  const remoteListDetailsVisible = globalStore.remoteListDetailsVisible
  const visibleList = remoteListDetailsVisible.find(list => list.listId === props.list.id)
  return Boolean(visibleList)
})
const remoteListDetailsVisibleColor = computed(() => {
  const remoteListDetailsVisible = globalStore.remoteListDetailsVisible
  const visibleList = remoteListDetailsVisible.find(list => list.listId === props.list.id)
  if (visibleList) {
    const user = spaceStore.getSpaceUserById(visibleList.userId)
    return user.color
  } else {
    return undefined
  }
})
const remoteSelectedColor = computed(() => {
  const remoteListsSelected = globalStore.remoteListsSelected
  const selectedList = remoteListsSelected.find(list => list.listId === props.list.id)
  if (selectedList) {
    const user = spaceStore.getSpaceUserById(selectedList.userId)
    return user.color
  } else {
    return undefined
  }
})
const remoteUserResizingListsColor = computed(() => {
  const remoteUserResizingLists = globalStore.remoteUserResizingLists
  if (!remoteUserResizingLists.length) { return }
  let user = remoteUserResizingLists.find(user => user.listIds.includes(props.list.id))
  if (user) {
    user = spaceStore.getSpaceUserById(user.userId)
    return user.color
  } else {
    return undefined
  }
})
const remoteListDraggingColor = computed(() => {
  const remoteListsDragging = globalStore.remoteListsDragging
  const draggingList = remoteListsDragging.find(list => list.listId === props.list.id)
  if (draggingList) {
    const user = spaceStore.getSpaceUserById(draggingList.userId)
    return user.color
  } else {
    return undefined
  }
})

// touch locking

const lockingFrameStyle = computed(() => {
  const initialPadding = 65 // matches initialLockCircleRadius in paintSelect
  const initialBorderRadius = 50
  const padding = initialPadding * state.lockingPercent
  const borderRadius = Math.max((state.lockingPercent * initialBorderRadius), 5) + 'px'
  const size = `calc(100% + ${padding}px)`
  const position = -(padding / 2) + 'px'
  return {
    width: size,
    height: size,
    left: position,
    top: position,
    background: userColor.value,
    opacity: state.lockingAlpha,
    borderRadius
  }
})
const cancelLocking = () => {
  shouldCancelLocking = true
}
const cancelLockingAnimationFrame = () => {
  state.isLocking = false
  state.lockingPercent = 0
  state.lockingAlpha = 0
  shouldCancelLocking = false
}
const startLocking = (event) => {
  if (event.target.closest('.connector')) { return } // connector handles its own touch locking
  console.info('startLocking', event)
  updateTouchPosition(event)
  updateCurrentTouchPosition(event)
  if (isLocked.value) { return }
  state.isLocking = true
  shouldCancelLocking = false
  setTimeout(() => {
    if (!lockingAnimationTimer) {
      lockingAnimationTimer = window.requestAnimationFrame(lockingAnimationFrame)
    }
  }, lockingPreDuration)
}
const lockingAnimationFrame = (timestamp) => {
  if (!lockingStartTime) {
    lockingStartTime = timestamp
  }
  const elaspedTime = timestamp - lockingStartTime
  const percentComplete = (elaspedTime / lockingDuration) // between 0 and 1
  if (!utils.cursorsAreClose(touchPosition, currentTouchPosition)) {
    notifyPressAndHoldToDrag()
    cancelLockingAnimationFrame()
  }
  if (shouldCancelLocking || globalStore.isMultiTouchGesture) {
    cancelLockingAnimationFrame()
  }
  if (state.isLocking && percentComplete <= 1) {
    const percentRemaining = Math.abs(percentComplete - 1)
    state.lockingPercent = percentRemaining
    const alpha = utils.easeOut(percentComplete, elaspedTime, lockingDuration)
    state.lockingAlpha = alpha
    window.requestAnimationFrame(lockingAnimationFrame)
  } else if (state.isLocking && percentComplete > 1) {
    console.info('🔒🐢 list lockingAnimationFrame locked')
    lockingAnimationTimer = undefined
    lockingStartTime = undefined
    state.isLocking = false
    startListInfoInteraction(initialTouchEvent)
  } else {
    window.cancelAnimationFrame(lockingAnimationTimer)
    lockingAnimationTimer = undefined
    lockingStartTime = undefined
    cancelLockingAnimationFrame()
  }
}
const notifyPressAndHoldToDrag = () => {
  const hasNotified = globalStore.hasNotifiedPressAndHoldToDrag
  if (!hasNotified) {
    globalStore.addNotification({ message: 'Press and hold to drag', icon: 'press-and-hold' })
  }
  globalStore.hasNotifiedPressAndHoldToDrag = true
}
const updateTouchPosition = (event) => {
  initialTouchEvent = event
  isMultiTouch = false
  if (utils.isMultiTouch(event)) {
    isMultiTouch = true
    return
  }
  touchPosition = utils.cursorPositionInViewport(event)
}
const updateCurrentTouchPosition = (event) => {
  currentTouchPosition = utils.cursorPositionInViewport(event)
  if (currentListIsBeingDragged.value || isResizing.value) {
    event.preventDefault() // allows dragging items without scrolling
  }
}
const endListInfoInteractionTouch = (event) => {
  cancelLocking()
  if (event.target.closest('.connector')) { return } // connector handles its own touch locking
  if (globalStore.touchIsTap(event, touchPosition)) {
    endListInfoInteraction(event)
  }
  // prevent ios compat mouse events from blurring the focused name, which hides the onscreen keyboard
  if (globalStore.listDetailsIsVisibleForListId === props.list.id) {
    event.preventDefault()
  }
}

// connections

const isConnectingTo = computed(() => {
  const connectingToId = globalStore.currentConnectionSuccess.id
  const isConnecting = connectingToId === props.list.id
  if (isConnecting) {
    postMessage.sendHaptics({ name: 'softImpact' })
  }
  return isConnecting
})
const isConnectingFrom = computed(() => {
  return globalStore.currentConnectionStartItemIds.includes(props.list.id)
})
const updateRemoteConnections = () => {
  const connection = globalStore.remoteCurrentConnections.find(remoteConnection => {
    const isConnectedToStart = remoteConnection.startItemId === props.list.id
    const isConnectedToEnd = remoteConnection.endItemId === props.list.id
    return isConnectedToStart || isConnectedToEnd
  })
  if (connection) {
    state.isRemoteConnecting = true
    state.remoteConnectionColor = connection.color
  } else {
    state.isRemoteConnecting = false
  }
}

// styles

const color = computed(() => {
  const remoteColor = (
    remoteListDetailsVisibleColor.value ||
    remoteSelectedColor.value ||
    remoteUserResizingListsColor.value ||
    remoteListDraggingColor.value
  )
  if (remoteColor) {
    return remoteColor
  } else if (currentListIsSelected.value) {
    return userColor.value
  } else {
    return props.list.color
  }
})
const listItemWidth = computed(() => utils.listChildWidth(props.list.resizeWidth))
const colorIsDark = computed(() => {
  return utils.colorIsDark(color.value)
})
// const fillColor = computed(() => {
//   let value = color.value
//   value = colord(value).alpha(0.5).toRgbString()
//   return value
// })
const listStyles = computed(() => {
  const isSnappingToBox = globalStore.itemSnappingIsReady && currentListIsBeingDragged.value
  let { x, y, z } = props.list
  x = props.list.xDisplay || x
  y = props.list.yDisplay || y
  const width = props.list.resizeWidth
  let height = props.list.height || consts.listEmptyHeight
  if (props.list.isCollapsed) {
    height = consts.listInfoHeight
  }
  const styles = {
    left: x + 'px',
    top: y + 'px',
    zIndex: z || 1,
    width: width + 'px',
    height: height + 'px'
  }
  if (isSnappingToBox) {
    styles.opacity = consts.itemSnapOpacity
  }
  return styles
})
const listBackgroundStyles = computed(() => {
  const styles = utils.clone(listStyles.value)
  delete styles.zIndex
  styles.backgroundColor = color.value
  return styles
})
const addSizeClasses = (classes) => {
  const height = props.list.height
  const width = props.list.resizeWidth
  const sizes = {
    m: 100,
    l: 150
  }
  classes['s-width'] = width < sizes.m
  classes['m-width'] = utils.isBetween({ value: width, min: sizes.m, max: sizes.l })
  classes['l-width'] = width > sizes.l
  classes['s-height'] = height < sizes.m
  classes['m-height'] = utils.isBetween({ value: height, min: sizes.m, max: sizes.l })
  classes['l-height'] = height > sizes.l
  return classes
}
const isListFadingOut = computed(() => {
  return listStore.listIdsRemoving.includes(props.list.id)
})
const listClasses = computed(() => {
  let classes = {
    hover: state.isHover,
    active: currentListIsBeingDragged.value,
    'is-resizing': isResizing.value,
    'is-selected': currentListIsSelected.value,
    'is-locked': isLocked.value,
    transition: globalStore.boxIsSnappingTransition,
    filtered: isFiltered.value,
    'list-fade-out': isListFadingOut.value
  }
  classes = addSizeClasses(classes)
  return classes
})
const infoClasses = computed(() => {
  const classes = utils.colorClasses({ backgroundColor: color.value })
  classes.push(`connector-${connectorPosition.value}`)
  if (state.isHover) {
    classes.push('hover')
  }
  if (globalStore.boxIsSnappingTransition) {
    classes.push('transition')
  }
  if (isLocked.value) {
    classes.push('is-locked')
  }
  return classes
})
const infoStyles = computed(() => {
  const shouldPreventStyles = isFiltered.value && !props.list.isCollapsed
  if (shouldPreventStyles) { return {} }
  const styles = {
    backgroundColor: color.value
  }
  return styles
})
const buttonClasses = computed(() => {
  const classes = []
  if (colorIsDark.value) {
    classes.push('is-dark')
  } else {
    classes.push('is-light')
  }
  return classes
})

// actions

const listWasDraggedFromButton = (event) => {
  if (!event) { return }
  if (event.type === 'touchend') {
    return !globalStore.touchIsTap(event, touchPosition)
  }
  return state.preventDraggedButtonFromToggling
}
const toggleIsCollapsed = async (event) => {
  cancelLocking()
  if (listWasDraggedFromButton(event)) { return }
  const value = !props.list.isCollapsed
  updateIsCollapsed(value)
  globalStore.clearAllSelected()
}
const updateIsCollapsed = async (value) => {
  if (globalStore.preventDraggedListFromShowingDetails) { return }
  const update = {
    id: props.list.id,
    isCollapsed: value
  }
  listStore.updateList(update)
  if (!canEditSpace.value) {
    listStore.updateListsState([update])
  }
  const cards = listCards.value
  const cardIds = cards.map(card => card.id)
  if (!value) {
    await cardStore.updateCardsDimensions(cardIds)
    await cardStore.updateCardPositionsInList(props.list)
  }
  connectionStore.updateConnectionPathsByItemIds(cardIds)
}
const addCard = async (event, shouldAppend) => {
  cancelLocking()
  if (listWasDraggedFromButton(event)) { return }
  if (globalStore.preventDraggedListFromShowingDetails) { return }
  updateIsCollapsed(false)
  const width = listItemWidth.value
  const card = {
    id: nanoid(),
    x: props.list.x + consts.listPadding,
    y: props.list.y + consts.listInfoHeight,
    resizeWidth: width,
    width
  }
  cardStore.createCard(card)
  if (shouldAppend) {
    cardStore.appendCardToList(card, props.list)
  } else {
    cardStore.prependCardToList(card, props.list)
  }
}

// resize

const resizeIsVisible = computed(() => {
  if (isLocked.value) { return }
  if (!canEditSpace.value) { return }
  if (userStore.getUserIsCommentOnly) { return }
  if (globalStore.isTouchDevice || utils.isMobile()) {
    if (globalStore.getSpaceZoomDecimal < consts.minZoomTouchControl) { return }
    if (globalStore.isPinchZooming) { return }
  }
  return true
})
const startResizing = (event) => {
  if (!canEditSpace.value) { return }
  if (utils.isMultiTouch(event)) { return }
  globalStore.closeAllDialogs()
  globalStore.currentUserIsResizingList = true
  globalStore.preventMultipleSelectedActionsIsVisible = true
  let listIds = [props.list.id]
  const multipleListsSelectedIds = globalStore.multipleListsSelectedIds
  if (multipleListsSelectedIds.length) {
    listIds = multipleListsSelectedIds
  }
  globalStore.currentUserIsResizingListIds = listIds
  const updates = {
    userId: userStore.id,
    listIds
  }
  broadcastStore.update({ updates, action: 'updateRemoteUserResizingLists' })
  event.preventDefault() // allows resizing list without scrolling on mobile
}
const resizeButtonColorClass = computed(() => {
  const classes = utils.colorClasses({ backgroundColor: color.value })
  return [classes]
})
const resetWidth = () => {
  listStore.clearResizeLists(props.list.id)
}

// snapping

watch(() => listStore.listSnapGuides, (value, prevValue) => {
  if (!globalStore.currentUserIsDraggingCard) { return }
  const { listId, listPositionIndex } = value
  const shouldSnap = listId === props.list.id
  const shouldCancel = listId !== prevValue.listId
  if (shouldSnap) {
    state.isDraggingCardOverList = true
    globalStore.itemSnappingIsReady = true
  } else if (shouldCancel) {
    state.isDraggingCardOverList = false
    globalStore.itemSnappingIsReady = false
  }
})

const snapGuideIsVisible = computed(() => {
  if (props.list.isCollapsed) { return }
  return !listCards.value.length
})
const snapGuideStyles = computed(() => {
  const styles = {}
  if (state.isDraggingCardOverList) {
    styles.backgroundColor = userColor.value
  }
  return styles
})

// placeholders

const listChildPlaceholders = computed(() => listStore.listChildPlaceholders[props.list.id])
const placeholderStylesMap = computed(() => {
  if (!listChildPlaceholders.value) return {}
  const styles = {}
  const snapDeltaX = (props.list.xDisplay ?? props.list.x) - props.list.x
  const snapDeltaY = (props.list.yDisplay ?? props.list.y) - props.list.y
  for (const placeholder of listChildPlaceholders.value) {
    styles[placeholder.id] = {
      left: (placeholder.x + snapDeltaX) + 'px',
      top: (placeholder.y + snapDeltaY) + 'px',
      width: listItemWidth.value + 'px',
      height: placeholder.height + 'px'
    }
  }
  return styles
})

// connector position

const connectorPosition = computed(() => utils.connectorPosition(props.list, 'list'))
useConnectorSlide({
  connectorPosition,
  parentElement: () => document.querySelector(`.list-info[data-list-id="${props.list.id}"] .list-info-row`)
})

// focus

const isFocusing = computed(() => props.list.id === globalStore.focusOnItemId)
const clearFocus = () => {
  globalStore.focusOnItemId = ''
}

</script>

<template lang="pug">
.list(
  :key="props.list.id"
  :data-list-id="props.list.id"
  :data-x="props.list.x"
  :data-y="props.list.y"
  :data-width="props.list.resizeWidth"
  :data-height="props.list.height"
  :data-is-collapsed="props.list.isCollapsed"
  :data-is-locked="isLocked"
  :data-connector-position="connectorPosition"
  :data-is-visible-in-viewport="state.isVisibleInViewport"
  :data-should-render="shouldRender"
  :style="listStyles"
  :class="listClasses"
  ref="listElement"
)
  Frames(v-if="props.list.isCollapsed" :item="props.list")
  teleport(to="#list-backgrounds")
    .list-background(
      v-if="!props.list.isCollapsed && shouldRender"
      :data-list-id="props.list.id"
      :style="listBackgroundStyles"
      :class="listClasses"
    )
      //- resize
      .bottom-button-wrap(v-if="!props.list.isCollapsed && resizeIsVisible" :class="{unselectable: isPaintSelecting}")
        .inline-button-wrap(
            @pointerover="updateIsHover(true)"
            @pointerleave="updateIsHover(false)"
            @mousedown.left="startResizing"
            @touchstart="startResizing"
            @dblclick="resetWidth"
          )
          button.inline-button(
            tabindex="-1"
          )
            img.resize-icon.icon(src="@/assets/resize-corner.svg" :class="resizeButtonColorClass")
      Frames(:item="props.list")

    //- placeholders
    template(v-if="!props.list.isCollapsed")
      template(v-for="card in listChildPlaceholders" :key="card.id")
        .list-placeholder.list-snap-guide(
          :style="placeholderStylesMap[card.id]"
          :data-list-id="props.list.id"
          :data-card-id="card.id"
          :data-card-listPositionIndex="card.listPositionIndex"
          :class="{ 'list-fade-out': isListFadingOut }"
        )

  .list-info(
    v-if="shouldRender"
    :data-list-id="props.list.id"
    :data-is-visible-in-viewport="state.isVisibleInViewport"
    :class="infoClasses"
    :style="infoStyles"
    tabindex="0"

    @mouseover="updateIsHover(true)"
    @mouseleave="updateIsHover(false)"
    @mousedown.left="startListInfoInteraction"

    @mouseup.left="endListInfoInteraction"
    @keyup.stop.enter="endListInfoInteraction"

    @touchstart="startLocking"
    @touchmove="updateCurrentTouchPosition"
    @touchend="endListInfoInteractionTouch"
  )
    .focusing-frame.infinite-focusing-frame(v-if="state.isDraggingCardOverList && props.list.isCollapsed" :style="{backgroundColor: userColor}")
    .focusing-frame(v-if="isFocusing" :style="{backgroundColor: props.list.color}" @animationend="clearFocus")
    .list-snap-guide.empty-list-snap-guide(v-if="snapGuideIsVisible" :class="{ active: state.isDraggingCardOverList }" :style="snapGuideStyles")
    .locking-frame(v-if="state.isLocking" :style="lockingFrameStyle")
    //- info row
    .row.list-info-row
      .left-side
        ProgressCircle(v-if="todoListCards.length" :value="todoListCardsCompleted.length" :max="todoListCards.length" :title="todoListCardsCompletedPercent" :backgroundColor="color" :count="todoListCardsRemainingCount")
        span.name(:title="props.list.name")
          NameSegment(:segment="nameSegment" :backgroundColorIsDark="colorIsDark")
      .right-side.button-wrap
        //- add card
        .inline-button-wrap(v-if="canEditSpace" title="Add Card" @click.left.stop="addCard" @touchend.stop="addCard")
          button.small-button.inline-button
            img.icon.add(src="@/assets/add.svg")
        //- toggle collapse
        .inline-button-wrap(title="Toggle Collapsed" @click.left.stop="toggleIsCollapsed" @touchend.stop="toggleIsCollapsed")
          button.small-button.inline-button
            img.icon.down-arrow(v-if="!props.list.isCollapsed" src="@/assets/down-arrow.svg")
            img.icon.right-arrow(v-else src="@/assets/right-arrow.svg")
      //- unlock
      //- .item-unlock-button maintains connection paths when list is locked
      .inline-button-wrap.item-unlock-button(v-if="isLocked" title="Unlock List" :data-item-id="props.list.id" @click.left.stop="unlockList" @touchend.prevent.stop="unlockList")
        button.small-button.inline-button(tabindex="-1")
          .connected-colors
            template(v-for="connection in connections" :key="connection.id")
              .color(:style="{ background: connection.color }")
          img.icon.lock-icon(src="@/assets/lock.svg" :class="unlockButtonIconClasses")
      ItemConnectorButton(
        v-else
        :list="props.list"
        :isConnectingTo="isConnectingTo"
        :isConnectingFrom="isConnectingFrom"
        :isVisibleInViewport="state.isVisibleInViewport"
        :isRemoteConnecting="state.isRemoteConnecting"
        :remoteConnectionColor="state.remoteConnectionColor"
        :currentBackgroundColor="color"
        :backgroundIsTransparent="true"
        :parentDetailsIsVisible="currentListDetailsIsVisible"
        @shouldRenderParent="updateShouldRenderParent"
      )
      //- resize collapsed
      .bottom-button-wrap(v-if="props.list.isCollapsed && resizeIsVisible" :class="{unselectable: isPaintSelecting}")
        .inline-button-wrap(
            @pointerover="updateIsHover(true)"
            @pointerleave="updateIsHover(false)"
            @mousedown.left="startResizing"
            @touchstart="startResizing"
            @dblclick="resetWidth"
          )
          button.inline-button(
            tabindex="-1"
          )
            img.resize-icon.icon(src="@/assets/resize-corner.svg" :class="resizeButtonColorClass")

  .list-info.list-info-bottom(
    v-if="listCards.length && !props.list.isCollapsed"
    :class="infoClasses"
    :style="infoStyles"
    @mouseover="updateIsHover(true)"
    @mouseleave="updateIsHover(false)"
    @mousedown.left="startListInfoInteraction"

    @mouseup.left="endListInfoInteraction"
    @keyup.stop.enter="endListInfoInteraction"

    @touchstart="startLocking"
    @touchmove="updateCurrentTouchPosition"
    @touchend="endListInfoInteractionTouch"
  )
    .row.list-info-row
      //- add card to bottom
      .inline-button-wrap(title="Add Card to Bottom" @click.left.stop="addCard($event, true)" @touchend.stop="addCard($event, true)")
        button.small-button.inline-button
          img.icon.add(src="@/assets/add.svg")

</template>

<style lang="stylus">
:root
  --min-list-width 200px // matches consts.minListWidth
  --min-list-background-width calc(var(--min-list-width) - (8px * 2)) // utils.listChildWidth
  --ease-out-circ cubic-bezier(0, 0.55, 0.45, 1) // https://easings.net/#easeOutCirc

.list
  position absolute
  border-radius var(--entity-radius)
  min-width var(--min-list-width)
  // resize
  .bottom-button-wrap
    pointer-events none
    .inline-button-wrap
      pointer-events all
      cursor nwse-resize
      button
        cursor nwse-resize
      .resize-icon
        top 0
        left 0
  &.transition
    transition width 0.2s var(--ease-out-circ),
      height 0.2s var(--ease-out-circ),
      left 0.2s var(--ease-out-circ),
      top 0.2s var(--ease-out-circ)

.list-background
  pointer-events all
  min-width var(--min-list-width)
  min-height 14px
  position absolute
  padding 8px // consts.listPadding
  padding-top 42px // consts.listInfoHeight + consts.listPadding
  border-radius var(--entity-radius)
  // z-index -1 !important
  &.is-locked
    pointer-events none
  &.hover
    box-shadow var(--hover-shadow)
  &.active
    box-shadow var(--active-shadow)
    transition none
    z-index 1
  &.transition
    transition width 0.2s var(--ease-out-circ),
      height 0.2s var(--ease-out-circ),
      left 0.2s var(--ease-out-circ),
      top 0.2s var(--ease-out-circ)

.list-snap-guide
  position absolute
  top 42px // consts.listInfoHeight + consts.listpadding
  right 8px
  width calc(100% - 16px)
  height var(--snap-guide-width)
  border-radius var(--entity-radius)
  background-color var(--light-shadow)
  box-shadow var(--button-active-inset-shadow)
  &.active
    animation listSnapGuide var(--snap-guide-ready-duration) infinite ease-in-out forwards
  &.has-cards
    top 34px // consts.listInfoHeight
.list-placeholder
  min-width var(--min-list-background-width)
  &.active
    animation placeholderGuide var(--snap-guide-ready-duration) infinite ease-in-out forwards

.list-info
  min-width var(--min-list-width)
  pointer-events all
  border-radius var(--entity-radius)
  cursor pointer
  z-index 1
  display flex
  align-items center
  width 100%
  border-radius var(--entity-radius)
  &.is-background-light
    color var(--primary-on-light-background)
    button
      border-color var(--primary-border-on-light-background)
      color var(--primary-on-light-background) !important
      .icon
        filter none
  &.is-background-dark
    color var(--primary-on-dark-background)
    button
      border-color var(--primary-border-on-dark-background)
      color var(--primary-on-dark-background) !important
      .icon
        filter invert()
  &:hover,
  &.hover
    box-shadow var(--hover-shadow)
  &:active,
  &.active
    box-shadow var(--active-shadow)
  &.transition
    transition width 0.2s var(--ease-out-circ),
      height 0.2s var(--ease-out-circ),
      left 0.2s var(--ease-out-circ),
      top 0.2s var(--ease-out-circ)
  // locked lists are part of the background, but their buttons and cards still work
  &.is-locked
    pointer-events none
    box-shadow none
    .inline-button-wrap
      pointer-events all
  // buttons
  .inline-button-wrap
    display inline-block
  button
    width initial
    min-width 20px
    cursor pointer
    .icon.down-arrow
      vertical-align 1.5px
      margin 0
      padding-left 1px
    .icon.right-arrow
      transform none
      vertical-align 1px
      margin-left 4px
      margin-right 1px
    .icon.add
      width 8px
      margin-left 1px
  .inline-button
    background transparent !important // :hover and :active are transparent too
  .inline-button-wrap + .inline-button-wrap
    padding-left 0
  .inline-button-wrap:last-child
    padding-right 0
  // connector
  .connector
    display inline-block
    padding 8px
    padding-left 0
    margin-left 8px
    margin-right -8px // offsets .list-info-row padding
    flex-shrink 0
    cursor cell
    transform translateY(1px)
    button
      min-width initial
      cursor cell
  .connector-glow
    left -9px
  .connected-colors
    left 1px
    top 9px
  // unlock
  .item-unlock-button
    flex-shrink 0
    cursor pointer
    button
      position relative
      min-width initial
      &:hover
        .lock-icon
          opacity 1
    .lock-icon
      position relative
      height 10px
      opacity 0.3 // matches CardUnlockButtons
      &.is-light
        filter none
      &.is-dark
        filter invert()
    .connected-colors
      position absolute
      left 0
      top 0
      display flex
      height 100%
      width 100%
      border-radius calc(var(--small-entity-radius) - 1px)
      overflow hidden
      .color
        width 100%
  &.connector-top-left
    .connector
      order -1
      margin-left 0
      margin-right 0
  // name
  .list-info-row
    width 100%
    justify-content space-between
    flex-wrap nowrap
    display flex
    align-items center
    padding 0 8px
    .right-side
      margin-left auto
    .left-side
      display flex
      align-items center
      overflow hidden
      progress
        display inline-block
        width 20px
        margin-right 5px
      .name
        white-space nowrap
        overflow hidden
        text-overflow ellipsis
        display inline-block
        .markdown
          white-space nowrap
          // headings are only bold because list name is single line
          h1,
          h2,
          h3,
          h4
            font-family inherit
            font-size inherit
            font-weight bold
            display inline
          code
            padding 0 5px
            vertical-align 1px
  .bottom-button-wrap // resize when list is collapsed
    right -5px
    top 14px
    bottom initial
  // touch locking
  .locking-frame
    position absolute
    z-index -1
    pointer-events none

  .focusing-frame
    &.infinite-focusing-frame
      animation-iteration-count 100 // animation plays effectively infinite

.list-info-bottom
  position absolute
  bottom 0
  border-top-left-radius 0
  border-top-right-radius 0
  .row
    flex-direction row-reverse

@keyframes listSnapGuide
  50%
    transform scaleY(175%)
@keyframes placeholderGuide
  50%
    transform scaleY(115%)

.list-fade-out
  animation listFadeOut 0.2s ease-out
@keyframes listFadeOut
  0%
    opacity 1
  100%
    opacity 0
    transform scale(0.95)
</style>
