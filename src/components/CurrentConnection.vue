<script setup>
import { reactive, computed, onMounted, onBeforeUnmount, onUnmounted, watch, ref, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useCardStore } from '@/stores/useCardStore'
import { useConnectionStore } from '@/stores/useConnectionStore'
import { useBoxStore } from '@/stores/useBoxStore'
import { useListStore } from '@/stores/useListStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'
import { useBroadcastStore } from '@/stores/useBroadcastStore'
import { useHistoryStore } from '@/stores/useHistoryStore'

import utils from '@/utils.js'
import consts from '@/consts.js'

import { nanoid } from 'nanoid'

const globalStore = useGlobalStore()
const cardStore = useCardStore()
const connectionStore = useConnectionStore()
const boxStore = useBoxStore()
const listStore = useListStore()
const userStore = useUserStore()
const spaceStore = useSpaceStore()
const broadcastStore = useBroadcastStore()
const historyStore = useHistoryStore()

let unsubscribes

onMounted(() => {
  window.addEventListener('mousemove', interact)
  window.addEventListener('touchmove', interact)
  window.addEventListener('mouseup', stopInteractions)
  window.addEventListener('touchend', stopInteractions)

  const globalActionUnsubscribe = globalStore.$onAction(
    ({ name, args }) => {
      if (name === 'triggerDrawConnectionFrame') {
        const event = args[0]
        drawCurrentConnection(event)
      } else if (name === 'closeAllDialogs') {
        if (isDrawingConnection.value) {
          globalStore.updateCurrentUserIsDrawingConnection(false)
          restoreConnectorPositions()
        }
      }
    }
  )
  unsubscribes = () => {
    globalActionUnsubscribe()
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('mousemove', interact)
  window.removeEventListener('touchmove', interact)
  window.removeEventListener('mouseup', stopInteractions)
  window.removeEventListener('touchend', stopInteractions)
  unsubscribes()
})

const props = defineProps({
  startItemId: String
})
const state = reactive({
  currentConnectionPath: undefined
})

// drawing

const interact = (event) => {
  if (isDrawingConnection.value) {
    drawCurrentConnection(event)
  }
}
const currentConnectionColor = computed(() => globalStore.currentConnectionColor)
const isDrawingConnection = computed(() => globalStore.currentUserIsDrawingConnection)
const clearCurrentConnection = () => {
  globalStore.currentConnectionSuccess = {}
  if (state.currentConnectionPath) {
    state.currentConnectionPath = undefined
    broadcastStore.update({ updates: { userId: userStore.id }, action: 'removeRemoteCurrentConnection' })
  }
}
const drawCurrentConnection = (event) => {
  updateStartConnectorPosition(event)
  if (cursorIsOverStartItem(event)) {
    clearCurrentConnection()
    restoreEndConnectorPosition()
    return
  }
  const end = utils.cursorPositionInSpace(event)
  let start = utils.connectorCoords(props.startItemId)
  start = utils.cursorPositionInSpace(null, start)
  const controlPoint = userStore.defaultConnectionControlPoint
  const path = connectionStore.getConnectionPathBetweenCoords(start, end, controlPoint)
  const endItemId = checkCurrentConnectionSuccess(event)
  updateEndConnectorPosition(event, endItemId)
  const color = connectionStore.getNewConnectionColor
  globalStore.currentConnectionShiftKeyIsActive = event.shiftKey
  state.currentConnectionPath = path
  globalStore.currentConnectionColor = color
  const updates = {
    userId: userStore.id,
    color,
    startItemId: props.startItemId,
    endItemId,
    path
  }
  broadcastStore.update({ updates, action: 'updateRemoteCurrentConnection' })
}

// connector position

// the element that the connector can slide within
const connectorAreaSelectors = {
  card: '.card-wrap',
  box: '.box-info',
  list: '.list-info[data-list-id]'
}
const itemWithType = (id) => {
  if (!id) { return }
  const card = cardStore.getCard(id)
  if (card) { return { item: card, itemType: 'card' } }
  const box = boxStore.getBox(id)
  if (box) { return { item: box, itemType: 'box' } }
  const list = listStore.getList(id)
  if (list) { return { item: list, itemType: 'list' } }
}
const startItemWithType = () => {
  const startItemIds = globalStore.currentConnectionStartItemIds
  if (startItemIds.length !== 1) { return }
  return itemWithType(props.startItemId)
}
const connectorItemElement = (itemWithType) => {
  if (!itemWithType || itemWithType.item.isLocked) { return }
  const { item, itemType } = itemWithType
  const selector = connectorAreaSelectors[itemType]
  return document.querySelector(`${selector}[data-${itemType}-id="${item.id}"]`)
}
const startConnectorItemElement = () => {
  return connectorItemElement(startItemWithType())
}
const cursorIsOverStartItem = (event) => {
  if (!event) { return }
  const element = startConnectorItemElement()
  if (!element) { return }
  const position = utils.cursorPositionInViewport(event)
  const elements = document.elementsFromPoint(position.x, position.y)
  const isOverElement = elements.some(elementAtCursor => element.contains(elementAtCursor))
  if (!isOverElement) { return }
  return true
}
const updateStartConnectorPosition = (event) => {
  updateConnectorPositionFromCursor(event, startItemWithType())
}
const updateConnectorPositionFromCursor = (event, itemWithType) => {
  if (!event) { return }
  const element = connectorItemElement(itemWithType)
  if (!element) { return }
  const { item, itemType } = itemWithType
  let rectElement = element
  if (itemType === 'card') {
    rectElement = element.querySelector('.card')
  }
  const rect = rectElement.getBoundingClientRect()
  const position = utils.cursorPositionInViewport(event)
  const centerX = rect.x + (rect.width / 2)
  const centerY = rect.y + (rect.height / 2)
  // get position
  const canBeBottom = itemType === 'card' && !utils.cardHeightIsSingleLine(item)
  let vertical = 'top'
  if (canBeBottom && position.y > centerY) {
    vertical = 'bottom'
  }
  let horizontal = 'right'
  if (position.x < centerX) {
    horizontal = 'left'
  }
  const connectorPosition = `${vertical}-${horizontal}`
  // update item
  if (utils.connectorPosition(item, itemType) === connectorPosition) { return }
  updateItemConnectorPosition({ id: item.id, itemType, connectorPosition })
}
let prevConnectorPositions = new Map()
const updateItemConnectorPosition = ({ id, itemType, connectorPosition }) => {
  if (!prevConnectorPositions.has(id)) {
    const item = itemWithType(id)?.item
    prevConnectorPositions.set(id, { id, itemType, connectorPosition: item?.connectorPosition ?? null })
  }
  const update = { id, connectorPosition }
  const shouldPreventPatchUpdates = historyStore.shouldPreventPatchUpdates
  historyStore.shouldPreventPatchUpdates = true
  if (itemType === 'card') {
    cardStore.updateCard(update)
  } else if (itemType === 'box') {
    boxStore.updateBox(update)
  } else {
    listStore.updateList(update)
  }
  historyStore.shouldPreventPatchUpdates = shouldPreventPatchUpdates
}
const addConnectorPositionsToHistory = () => {
  const patch = []
  prevConnectorPositions.forEach(prev => {
    const item = itemWithType(prev.id)?.item
    if (!item) { return }
    const connectorPosition = item.connectorPosition ?? null
    // e.g. an unset position displays as 'top-right'
    const prevItem = { ...item, connectorPosition: prev.connectorPosition }
    const isVisiblyChanged = utils.connectorPosition(item, prev.itemType) !== utils.connectorPosition(prevItem, prev.itemType)
    if (!isVisiblyChanged) { return }
    patch.push({
      action: `${prev.itemType}Updated`,
      prev: { id: prev.id, connectorPosition: prev.connectorPosition },
      new: { id: prev.id, connectorPosition }
    })
  })
  prevConnectorPositions = new Map()
  currentEndItemId = undefined
  if (!patch.length) { return }
  historyStore.addPatch(patch)
}

// end item connector position

let currentEndItemId
const updateEndConnectorPosition = (event, endItemId) => {
  if (currentEndItemId !== endItemId) {
    restoreEndConnectorPosition()
    currentEndItemId = endItemId
  }
  updateConnectorPositionFromCursor(event, itemWithType(endItemId))
}
const restoreEndConnectorPosition = () => {
  const prev = prevConnectorPositions.get(currentEndItemId)
  currentEndItemId = undefined
  if (!prev) { return }
  const end = itemWithType(prev.id)
  if (end && (end.item.connectorPosition ?? null) !== prev.connectorPosition) {
    updateItemConnectorPosition(prev)
  }
  prevConnectorPositions.delete(prev.id)
}
const restoreConnectorPositions = () => {
  prevConnectorPositions.forEach(prev => {
    const item = itemWithType(prev.id)?.item
    if (!item) { return }
    if ((item.connectorPosition ?? null) === prev.connectorPosition) { return }
    updateItemConnectorPosition(prev)
  })
  prevConnectorPositions = new Map()
  currentEndItemId = undefined
}

// connect to item

const checkCurrentConnectionSuccess = (event) => {
  if (!event) { return }
  const position = utils.cursorPositionInViewport(event)
  const cardElement = utils.cardElementFromPosition(position.x, position.y)
  const boxElement = utils.boxElementFromConnectorPosition(position.x, position.y)
  const listElement = utils.listElementFromConnectorPosition(position.x, position.y)
  const updates = { userId: userStore.id }
  let isCurrentConnectionConnected
  if (cardElement) {
    isCurrentConnectionConnected = props.startItemId !== cardElement.dataset.cardId
  }
  if (boxElement) {
    isCurrentConnectionConnected = props.startItemId !== boxElement.dataset.boxId
  }
  if (listElement) {
    isCurrentConnectionConnected = props.startItemId !== listElement.dataset.listId
  }
  // not connected
  if (!cardElement && !boxElement && !listElement) {
    globalStore.currentConnectionSuccess = {}
    updates.endItemId = null
  // connected to card
  } else if (isCurrentConnectionConnected && cardElement) {
    const card = cardStore.getCard(cardElement.dataset.cardId)
    if (card.isLocked) {
      globalStore.currentConnectionSuccess = {}
      return
    }
    globalStore.currentConnectionSuccess = card
    updates.endItemId = card.id
  // connected to box
  } else if (isCurrentConnectionConnected && boxElement) {
    const box = boxStore.getBox(boxElement.dataset.boxId)
    if (box.isLocked) {
      globalStore.currentConnectionSuccess = {}
      return
    }
    globalStore.currentConnectionSuccess = box
    updates.endItemId = box.id
  // connected to list
  } else if (isCurrentConnectionConnected && listElement) {
    const list = listStore.getList(listElement.dataset.listId)
    globalStore.currentConnectionSuccess = list
    updates.endItemId = list.id
  } else {
    globalStore.currentConnectionSuccess = {}
  }
  return updates.endItemId
}
const newCardConnectorPosition = (position, startItemId) => {
  let startConnector = utils.connectorCoords(startItemId)
  if (!startConnector) { return }
  startConnector = utils.cursorPositionInSpace(null, startConnector)
  const centerX = position.x + (consts.emptyCard().width / 2)
  if (startConnector.x < centerX) {
    return 'top-left'
  }
  return 'top-right'
}
const addConnections = async (event) => {
  const currentConnectionSuccess = globalStore.currentConnectionSuccess
  const startItemIds = globalStore.currentConnectionStartItemIds
  let endItemId, estimatedEndItemConnectorPosition
  let position = utils.cursorPositionInSpace(event)
  const shouldPreventCreate = utils.isPositionOutsideOfSpace(position)
  if (shouldPreventCreate) {
    position = utils.cursorPositionInPage(event)
    globalStore.addNotificationWithPosition({ message: 'Outside Space', position, type: 'info', icon: 'cancel', layer: 'app' })
    return
  }
  if (cursorIsOverStartItem(event)) {
    // releasing over the start item moves its connector without connecting
    addConnectorPositionsToHistory()
    return
  }
  if (currentConnectionSuccess.id) {
    endItemId = currentConnectionSuccess.id
  } else {
    // create new card
    const startItem = spaceStore.getSpaceItemById(startItemIds[0])
    const color = startItem.color || startItem.backgroundColor
    endItemId = nanoid()
    const connectorPosition = newCardConnectorPosition(position, startItemIds[0])
    const newCard = { position, id: endItemId, isParentCard: true, backgroundColor: color, connectorPosition }
    cardStore.createCard(newCard)
    globalStore.childCardId = ''
    estimatedEndItemConnectorPosition = utils.estimatedNewCardConnectorPosition(position, connectorPosition)
  }
  addConnectorPositionsToHistory()
  // create connections to endItemId
  await nextTick()
  cardStore.updateCardsDimensions(startItemIds)
  startItemIds.forEach(startItemId => {
    const controlPoint = userStore.defaultConnectionControlPoint
    const path = connectionStore.getConnectionPathBetweenItems({
      startItemId,
      endItemId,
      controlPoint,
      estimatedEndItemConnectorPosition
    })
    const connection = { startItemId, endItemId, path, controlPoint }
    connectionStore.createConnection(connection)
  })
}

// stop drawing

const stopInteractions = (event) => {
  if (isDrawingConnection.value) {
    globalStore.clearMultipleSelected()
    addConnections(event)
  }
  globalStore.currentConnectionSuccess = {}
  const isCurrentConnection = globalStore.currentConnectionStartItemIds.length
  if (isCurrentConnection) {
    globalStore.currentConnectionStartItemIds = []
    const updates = { userId: userStore.id }
    broadcastStore.update({ updates, action: 'removeRemoteCurrentConnection' })
  }
  globalStore.updateCurrentUserIsDrawingConnection(false)
  state.currentConnectionPath = undefined
  // connection was cancelled
  restoreConnectorPositions()
}

// styles and position

const normalizedConnectionPathRect = () => {
  const path = state.currentConnectionPath
  if (!path) { return }
  const rect = utils.rectFromConnectionPath(path)
  return rect
}
const connectionStyles = computed(() => {
  const rect = normalizedConnectionPathRect()
  if (!rect) { return }
  const styles = {
    left: rect.x + 'px',
    top: rect.y + 'px',
    width: rect.width + 'px',
    height: rect.height + 'px'
  }
  if (globalStore.currentUserIsDraggingCard) {
    styles.pointerEvents = 'none'
  }
  return styles
})
const connectionPathStyles = computed(() => {
  const rect = normalizedConnectionPathRect()
  if (!rect) { return }
  const styles = {
    transform: `translate(${-rect.x}px,${-rect.y}px)`
  }
  return styles
})

</script>

<template lang="pug">
svg.current-connection(:style="connectionStyles")
  path.current-connection-path(
    v-if="isDrawingConnection"
    fill="none"
    stroke-width="5"
    :stroke="currentConnectionColor"
    stroke-linecap="round"
    :d="state.currentConnectionPath"
    :style="connectionPathStyles"
  )
</template>

<style lang="stylus">
svg.current-connection
  position absolute
  min-width 5px
  min-height 5px
  path.current-connection-path
    pointer-events none
</style>
