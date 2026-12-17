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

let startConnectorPosition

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
    return
  }
  let end = utils.cursorPositionInSpace(event)
  let start = utils.connectorCoords(props.startItemId)
  start = utils.cursorPositionInSpace(null, start)
  let controlPoint = userStore.defaultConnectionControlPoint
  const endItemId = checkCurrentConnectionSuccess(event)
  // shift-drag to a new card snaps the connection to straight or 45° lines
  if (shouldSnapConnection(event, endItemId)) {
    end = snappedEndPosition(start, end)
    controlPoint = consts.straightLineConnectionPathControlPoint
  }
  const path = connectionStore.getConnectionPathBetweenCoords(start, end, controlPoint)
  const color = connectionStore.getNewConnectionColor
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

// snap

const shouldSnapConnection = (event, endItemId) => {
  if (!event?.shiftKey) { return }
  if (endItemId) { return }
  return globalStore.currentConnectionStartItemIds.length === 1
}
// end position along the nearest 0°, 45° or 90° line from start
const snappedEndPosition = (start, end) => {
  const delta = {
    x: end.x - start.x,
    y: end.y - start.y
  }
  const snapAngle = Math.PI / 4
  const angle = Math.round(Math.atan2(delta.y, delta.x) / snapAngle) * snapAngle
  const direction = {
    x: Math.round(Math.cos(angle)),
    y: Math.round(Math.sin(angle))
  }
  // distance along the snapped direction, so diagonals stay exactly 45°
  let distance = Math.max(Math.abs(delta.x), Math.abs(delta.y))
  if (direction.x && direction.y) {
    distance = (Math.abs(delta.x) + Math.abs(delta.y)) / 2
  }
  return {
    x: Math.round(start.x + (direction.x * distance)),
    y: Math.round(start.y + (direction.y * distance))
  }
}

// connector position

// the element that the connector can slide within
const connectorAreaSelectors = {
  card: '.card-wrap',
  box: '.box-info',
  list: '.list-info[data-list-id]'
}
const startItemWithType = () => {
  const startItemIds = globalStore.currentConnectionStartItemIds
  if (startItemIds.length !== 1) { return }
  const id = props.startItemId
  const card = cardStore.getCard(id)
  if (card) { return { item: card, itemType: 'card' } }
  const box = boxStore.getBox(id)
  if (box) { return { item: box, itemType: 'box' } }
  const list = listStore.getList(id)
  if (list) { return { item: list, itemType: 'list' } }
}
const startItemConnectorElement = () => {
  const start = startItemWithType()
  if (!start || start.item.isLocked) { return }
  const selector = connectorAreaSelectors[start.itemType]
  return document.querySelector(`${selector}[data-${start.itemType}-id="${start.item.id}"]`)
}
const isInsideRect = (rect, position) => {
  if (!rect) { return }
  const isInsideX = position.x >= rect.left && position.x <= rect.right
  const isInsideY = position.y >= rect.top && position.y <= rect.bottom
  return isInsideX && isInsideY
}
const cursorIsOverStartItem = (event) => {
  if (!event) { return }
  const element = startItemConnectorElement()
  if (!element) { return }
  const position = utils.cursorPositionInViewport(event)
  const elements = document.elementsFromPoint(position.x, position.y)
  const isOverElement = elements.some(elementAtCursor => element.contains(elementAtCursor))
  if (isOverElement) { return true }
  // moving the connector can change the item size (e.g. card name rewraps),
  // so also check against the item's area from when the drag started to prevent jitter
  return isInsideRect(startConnectorPosition?.areaRect, position)
}
const updateConnectorPosition = ({ item, itemType, connectorPosition }) => {
  const isSamePosition = utils.connectorPosition(item, itemType) === utils.connectorPosition({ connectorPosition }, itemType)
  if (isSamePosition) { return }
  const update = { id: item.id, connectorPosition }
  if (itemType === 'card') {
    cardStore.updateCard(update)
  } else if (itemType === 'box') {
    boxStore.updateBox(update)
  } else {
    listStore.updateList(update)
  }
}
// the allowed connector position closest to the cursor, from the item's corners and edge middles
const nearestConnectorPosition = ({ rect, position, itemType }) => {
  const xs = { left: rect.x, middle: rect.x + (rect.width / 2), right: rect.x + rect.width }
  const ys = { top: rect.y, middle: rect.y + (rect.height / 2), bottom: rect.y + rect.height }
  let nearest
  let nearestDistance = Infinity
  consts.connectorPositions[itemType].forEach(connectorPosition => {
    const [vertical, horizontal] = connectorPosition.split('-')
    const distance = Math.hypot(position.x - xs[horizontal], position.y - ys[vertical])
    if (distance < nearestDistance) {
      nearest = connectorPosition
      nearestDistance = distance
    }
  })
  return nearest
}
const updateStartConnectorPosition = (event) => {
  if (!event) { return }
  const element = startItemConnectorElement()
  if (!element) { return }
  const { item, itemType } = startItemWithType()
  let rectElement = element
  if (itemType === 'card') {
    rectElement = element.querySelector('.card')
  }
  if (startConnectorPosition?.itemId !== item.id) {
    startConnectorPosition = {
      itemId: item.id,
      connectorPosition: item.connectorPosition || null,
      areaRect: element.getBoundingClientRect(),
      rect: rectElement.getBoundingClientRect()
    }
  }
  if (!cursorIsOverStartItem(event)) {
    updateConnectorPosition({ item, itemType, connectorPosition: startConnectorPosition.connectorPosition })
    return
  }
  // use the rect from drag start so connector position changes that resize the item don't move the center
  const rect = startConnectorPosition.rect
  const position = utils.cursorPositionInViewport(event)
  const connectorPosition = nearestConnectorPosition({ rect, position, itemType })
  updateConnectorPosition({ item, itemType, connectorPosition })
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
const addConnections = async (event) => {
  const currentConnectionSuccess = globalStore.currentConnectionSuccess
  const startItemIds = globalStore.currentConnectionStartItemIds
  let endItemId, estimatedEndItemConnectorPosition, connectorPosition
  let controlPoint = userStore.defaultConnectionControlPoint
  let position = utils.cursorPositionInSpace(event)
  const shouldPreventCreate = utils.isPositionOutsideOfSpace(position)
  if (shouldPreventCreate) {
    position = utils.cursorPositionInPage(event)
    globalStore.addNotificationWithPosition({ message: 'Outside Space', position, type: 'info', icon: 'cancel', layer: 'app' })
    return
  }
  if (cursorIsOverStartItem(event)) { return }
  if (currentConnectionSuccess.id) {
    endItemId = currentConnectionSuccess.id
  } else {
    // create new card
    const startItem = spaceStore.getSpaceItemById(startItemIds[0])
    const color = startItem.color || startItem.backgroundColor
    endItemId = nanoid()
    estimatedEndItemConnectorPosition = utils.estimatedNewCardConnectorPosition(position)
    if (shouldSnapConnection(event)) {
      // the new card's top-left connector is placed at the snapped cursor position,
      // a left connector position doesn't depend on the card's rendered width
      const start = utils.estimatedItemConnectorPosition(startItem)
      const end = snappedEndPosition(start, position)
      const offset = 15 // same as utils.estimatedItemConnectorPosition
      position = { x: end.x - offset, y: end.y - offset }
      connectorPosition = 'top-left'
      estimatedEndItemConnectorPosition = end
      controlPoint = consts.straightLineConnectionPathControlPoint
    }
    const newCard = { position, id: endItemId, isParentCard: true, backgroundColor: color, connectorPosition }
    cardStore.createCard(newCard)
    globalStore.childCardId = ''
  }
  // create connections to endItemId
  await nextTick()
  cardStore.updateCardsDimensions(startItemIds)
  startItemIds.forEach(startItemId => {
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
  startConnectorPosition = undefined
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
