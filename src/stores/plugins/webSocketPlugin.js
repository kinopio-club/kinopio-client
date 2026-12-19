// watches and sends to broadcastStore actions
// connect → join space room → send/receive messages

// data
// ├── message
// │   ├── name
// │   ├── updates
// │       └── isFromBroadcast
// │   ├── store
// │   ├── user
// │   └── action
// ├── spaceId
// ├── user
// └── clientId

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'
import { useCardStore } from '@/stores/useCardStore'
import { useBoxStore } from '@/stores/useBoxStore'
import { useConnectionStore } from '@/stores/useConnectionStore'
import { useLineStore } from '@/stores/useLineStore'
import { useListStore } from '@/stores/useListStore'
import { useBroadcastStore } from '@/stores/useBroadcastStore'

import { nanoid } from 'nanoid'
import throttle from 'lodash-es/throttle'
import debounce from 'lodash-es/debounce'
import isEqual from 'lodash-es/isEqual'

import utils from '@/utils.js'
import consts from '@/consts.js'

const debouncedStoreActions = new Map()

// store actions that a broadcast message from another client is allowed to run on this client
// when adding a new broadcastStore.update({ store, action }), add the action here too
const allowedBroadcastActions = {
  spaceStore: ['updateSpace', 'updateUser', 'updateCollaborator', 'updateSpectator'],
  cardStore: ['addCardToState', 'removeCardFromState', 'updateCardsState'],
  boxStore: ['addBoxToState', 'removeBoxesRemote', 'updateBoxesState'],
  connectionStore: ['addConnectionToState', 'removeConnectionsFromState', 'updateConnectionsState'],
  lineStore: ['addLineToState', 'removeLinesFromState', 'updateLinesState'],
  listStore: ['addListToState', 'removeListsBroadcast', 'updateListsState'],
  globalStore: [
    'updateUserPresence',
    'triggerSonarPing',
    'triggerUpdateRemoteUserCursor',
    'triggerUpdateRemoteDropGuideLine',
    'triggerUpdateStopRemoteUserDropGuideLine',
    'triggerAddRemotePaintingCircle',
    'triggerAddDrawingStroke',
    'triggerRemoveDrawingStroke',
    'triggerUpdateCurrentDrawingStrokes',
    'triggerUpdateRemoteDrawingStrokes',
    'updateRemoteCardsSelected',
    'removeFromRemoteCardsSelected',
    'updateRemoteBoxesSelected',
    'removeFromRemoteBoxesSelected',
    'updateRemoteLinesSelected',
    'updateRemoteListsSelected',
    'updateRemoteConnectionsSelected',
    'removeFromRemoteConnectionsSelected',
    'updateRemoteDrawingStrokesSelected',
    'clearRemoteMultipleSelected',
    'updateRemoteCardDetailsVisible',
    'clearRemoteCardDetailsVisible',
    'updateRemoteBoxDetailsVisible',
    'clearRemoteBoxDetailsVisible',
    'updateRemoteLineDetailsVisible',
    'clearRemoteLineDetailsVisible',
    'updateRemoteListDetailsVisible',
    'clearRemoteListDetailsVisible',
    'addToRemoteConnectionDetailsVisible',
    'clearRemoteConnectionDetailsVisible',
    'addToRemoteCardsDragging',
    'clearRemoteCardsDragging',
    'addToRemoteBoxesDragging',
    'clearRemoteBoxesDragging',
    'addToRemoteLinesDragging',
    'clearRemoteLinesDragging',
    'addToRemoteListsDragging',
    'clearRemoteListsDragging',
    'addToRemoteUploadDraggedOverCards',
    'clearRemoteUploadDraggedOverCards',
    'updateRemotePendingUploads',
    'updateRemoteCurrentConnection',
    'removeRemoteCurrentConnection',
    'updateRemoteUserDraggingConnectionLabel',
    'removeRemoteUserDraggingConnectionLabel',
    'updateRemoteUserResizingCards',
    'removeRemoteUserResizingCards',
    'updateRemoteUserResizingBoxes',
    'removeRemoteUserResizingBoxes',
    'updateRemoteUserResizingLists',
    'removeRemoteUserResizingLists',
    'updateRemoteUserTiltingCards',
    'removeRemoteUserTiltingCards',
    'updateRemoteUserBoxSelectStyles',
    'updateRemotePreviousBoxSelectStyles'
  ]
}
const broadcastActionIsAllowed = (store, action) => {
  if (typeof store !== 'string' || typeof action !== 'string') { return false }
  if (!Object.hasOwn(allowedBroadcastActions, store)) { return false }
  return allowedBroadcastActions[store].includes(action)
}

// space keys that a broadcast spaceStore.updateSpace is allowed to change on this client
// when adding a new spaceStore.updateSpace({ key }) that should sync live, add the key here too
const allowedBroadcastUpdateSpaceKeys = [
  'name',
  'privacy',
  'showInExplore',
  'isTemplate',
  'cardShouldSnap',
  'tocItemsHidden',
  'background',
  'backgroundTint',
  'backgroundGradient',
  'backgroundIsGradient',
  'editedAt',
  'editedByUserId'
]
const filterBroadcastUpdateSpace = (updates) => {
  const filtered = { isFromBroadcast: true }
  if (!updates || typeof updates !== 'object' || Array.isArray(updates)) { return filtered }
  allowedBroadcastUpdateSpaceKeys.forEach(key => {
    if (Object.hasOwn(updates, key)) {
      filtered[key] = updates[key]
    }
  })
  return filtered
}

export default function webSocketPlugin () {
  let websocket, currentSpaceRoom, isConnected
  const clientId = nanoid()

  console.info('🌳 websocket client initialized', clientId)

  const getPiniaStore = (store, pinia) => {
    const globalStore = useGlobalStore(pinia)
    const spaceStore = useSpaceStore(pinia)
    const userStore = useUserStore(pinia)
    const cardStore = useCardStore(pinia)
    const boxStore = useBoxStore(pinia)
    const connectionStore = useConnectionStore(pinia)
    const lineStore = useLineStore(pinia)
    const listStore = useListStore(pinia)
    if (store === 'globalStore') {
      return globalStore
    } else if (store === 'spaceStore') {
      return spaceStore
    } else if (store === 'userStore') {
      return userStore
    } else if (store === 'cardStore') {
      return cardStore
    } else if (store === 'boxStore') {
      return boxStore
    } else if (store === 'connectionStore') {
      return connectionStore
    } else if (store === 'lineStore') {
      return lineStore
    } else if (store === 'listStore') {
      return listStore
    } else {
      return globalStore
    }
  }

  // join

  const joinSpaceRoom = (pinia, payload) => {
    const globalStore = useGlobalStore(pinia)
    const spaceStore = useSpaceStore(pinia)
    const userStore = useUserStore(pinia)
    const spaceId = spaceStore.id
    const user = userStore.getUserPublicMeta
    const credentials = userStore.getUserCredentials
    // check if should join
    if (!websocket) {
      console.info('🌙 cannot join space room: no websocket connection', websocket)
      return
    }
    if (!spaceStore.getSpaceIsRemote) {
      globalStore.isJoiningSpace = false
      return
    }
    // shouldRejoin when new space created on the server
    if (currentSpaceRoom === spaceId && !payload?.shouldRejoin) {
      console.info('🌙 already in space room', spaceId)
      globalStore.isJoiningSpace = false
      return
    }
    if (websocket.readyState === 0) {
      console.warn('🚑 joinSpaceRoom cancelled: websocket not ready', websocket.readyState)
      globalStore.isJoiningSpace = false
      return
    }
    const spaceIsLoaded = !globalStore.isLoadingSpace
    if (!spaceIsLoaded) {
      console.info('🌙 cannot join space room: space not loaded', spaceId)
      globalStore.isJoiningSpace = false
      return
    }
    // Send join message
    currentSpaceRoom = spaceId
    websocket.send(JSON.stringify({
      message: {
        name: 'joinSpaceRoom'
      },
      spaceId,
      user,
      clientId,
      credentials
    }))
    console.info('🌜 joined space room', spaceId)
    globalStore.isJoiningSpace = false
  }
  // Delay reconnect to prevent rapid cycles
  const reconnectDebounce = debounce((pinia) => {
    const broadcastStore = useBroadcastStore(pinia)
    broadcastStore.reconnect()
  }, 1000)

  // leave

  const closeWebsocket = (pinia) => {
    const globalStore = useGlobalStore(pinia)
    if (!websocket) {
      return
    }
    globalStore.isConnectingToBroadcast = false
    globalStore.isJoiningSpace = true
    try {
      websocket.close()
      websocket = null
    } catch (error) {
      console.error('🚒 closeWebsocket', error)
    }
  }

  // checks

  const checkIfShouldUpdateLinkToItem = (pinia, { action, updates }) => {
    const spaceStore = useSpaceStore(pinia)
    let options
    if (action !== 'updateCard') {
      return
    }
    if (updates.linkToCardId) {
      options = { cardId: updates.linkToCardId }
    } else if (updates.linkToSpaceId) {
      options = { cardId: updates.linkToSpaceId }
    }
    if (options) {
      spaceStore.updateOtherItems(options)
    }
  }
  const checkIfShouldNotifyOffscreenCardCreated = (pinia, { action, updates }) => {
    const globalStore = useGlobalStore(pinia)
    if (action === 'createCard') {
      globalStore.triggerNotifyOffscreenCardCreated(updates)
    }
  }
  const checkIfShouldPreventBroadcast = (pinia) => {
    const spaceStore = useSpaceStore(pinia)
    return !spaceStore.getSpaceIsRemote
  }

  // init

  const connectToWebsocket = (pinia) => {
    const globalStore = useGlobalStore(pinia)
    const spaceStore = useSpaceStore(pinia)
    const userStore = useUserStore(pinia)
    const broadcastStore = useBroadcastStore(pinia)
    if (!globalStore.isSpacePage) { return }
    // prevent duplicate connections
    if (websocket || globalStore.isConnectingToBroadcast) {
      // console.info('🌙 websocket connection already in progress or established')
      return
    }
    globalStore.isConnectingToBroadcast = true
    globalStore.isJoiningSpace = true
    // create webocket
    const host = consts.websocketHost()
    console.info('🌜 connecting to websocket:', host)
    websocket = new WebSocket(host)
    // Set connection timeout
    const connectionTimeout = setTimeout(() => {
      if (globalStore.isConnectingToBroadcast && !isConnected) {
        console.warn('🌌 websocket connection attempt timed out')
        globalStore.isConnectingToBroadcast = false
        if (!websocket) { return }
        try {
          websocket.close()
        } catch (error) {
          console.error('🚒 error closing timed-out webocket', error)
        }
        websocket = null
      }
    }, 10000)
    // websocket event handlers
    websocket.onopen = (event) => {
      console.info('🌝 websocket connection established')
      clearTimeout(connectionTimeout)
      isConnected = true
      globalStore.isConnectingToBroadcast = false
      broadcastStore.joinSpaceRoom()
    }
    websocket.onclose = (event) => {
      console.warn('🌚 websocket connection closed', event.code, globalStore.isConnectingToBroadcast)
      isConnected = false
      globalStore.isJoiningSpace = true
      websocket = null
      // Only reconnect on unexpected closures
      if (event.code === 1000) { return }
      reconnectDebounce(pinia)
    }
    websocket.onerror = (event) => {
      const shouldPrevent = checkIfShouldPreventBroadcast(pinia)
      console.warn('🌌 websocket error', event, shouldPrevent)
      // reconnect on error
      globalStore.isConnectingToBroadcast = false
      if (shouldPrevent) { return }
      reconnectDebounce(pinia)
    }

    // 🌜 Receive

    websocket.onmessage = ({ data }) => {
      try {
        data = JSON.parse(data)
        // ignore messages from self
        if (data.clientId === clientId) {
          return
        }
        // validate space messages
        if (data.spaceId) {
          if (data.spaceId !== spaceStore.id) { return }
        }
        receiveMessage(pinia, data)
      } catch (error) {
        console.error('Error processing WebSocket message:', error, data)
      }
    }
  }
  const handleAction = (store, pinia, action, updates) => {
    try {
      if (!broadcastActionIsAllowed(store, action)) {
        console.warn('🚑 rejected broadcast action not in allowedBroadcastActions', { store, action })
        return
      }
      if (store === 'spaceStore' && action === 'updateSpace') {
        updates = filterBroadcastUpdateSpace(updates)
      }
      const piniaStore = getPiniaStore(store, pinia)
      if (typeof piniaStore?.[action] !== 'function') { return }
      piniaStore[action](updates)
      checkIfShouldUpdateLinkToItem(pinia, { action, updates })
      checkIfShouldNotifyOffscreenCardCreated(pinia, { action, updates })
    } catch (error) {
      console.error('🚒 handleAction', error, { store, pinia, action, updates })
    }
  }
  const receiveMessage = (pinia, data) => {
    const globalStore = useGlobalStore(pinia)
    const spaceStore = useSpaceStore(pinia)
    const userStore = useUserStore(pinia)
    const { message, user } = data
    const { name, updates = {}, action } = message
    updates.user = user
    updates.isFromBroadcast = true
    const store = message.store || 'globalStore'
    const isAction = Boolean(action)
    if (name === 'connected') {
      console.info('🌛 user connected', user)
    } else if (name === 'joinSpaceRoomError') {
      console.error('🌛 current user is not authorized to joinSpaceRoom', user)
      globalStore.updateNotifyConnectionError(true)
    } else if (name === 'userJoinedRoom') {
      spaceStore.addUserToJoinedSpace(user)
    } else if (name === 'userLeftRoom') {
      spaceStore.removeIdleClientFromSpace(user)
      globalStore.clearRemoteMultipleSelected(updates)
    } else if (name === 'userLeftSpace') {
      spaceStore.removeCollaboratorFromSpace(user, true)
      if (user.id === userStore.id) {
        spaceStore.removeCurrentUserFromSpace()
      }
    } else if (name === 'updateSpaceClients') {
      spaceStore.updateSpaceClients()
    } else if (name === 'userShouldSignOut') {
      if (data.spaceId) { return } // messages relayed from other clients always have a spaceId
      userStore.signOut()
    } else if (isAction) {
      const piniaStore = getPiniaStore(store, pinia)
      if (piniaStore) {
        handleAction(store, pinia, action, updates)
      }
    } else {
      console.warn('🌚 unhandled message', data)
    }
  }

  // 🌛 Send

  let queuedActions, pendingMessages, frameIsPending
  const sendMessages = () => {
    if (!websocket) {
      frameIsPending = false
      return
    }
    if (pendingMessages?.length) {
      pendingMessages.forEach(data => {
        websocket.send(JSON.stringify(data))
      })
      pendingMessages = []
      queuedActions.clear()
    }
    frameIsPending = false
  }
  const scheduleSend = () => {
    if (!frameIsPending) {
      frameIsPending = true
      requestAnimationFrame(sendMessages)
    }
  }
  const mergeUpdates = (prev, next) => {
    // updates may be arrays or objects
    if (Array.isArray(prev) && Array.isArray(next)) {
      const map = new Map(prev.map(item => [item.id, item]))
      next.forEach(item => map.set(item.id, { ...map.get(item.id), ...item }))
      return Array.from(map.values())
    }
    if (Array.isArray(prev) || Array.isArray(next)) {
      return next
    }
    return { ...prev, ...next }
  }
  const mergeMessage = (message, queuedMessage) => {
    const mergedUpdates = mergeUpdates(queuedMessage.updates, message.updates)
    const mergedMessage = { ...queuedMessage, updates: mergedUpdates }
    queuedActions.set(message.action, mergedMessage)
    const pendingIndex = pendingMessages.findIndex(p => p.message?.action === message.action)
    if (pendingIndex !== -1) {
      pendingMessages[pendingIndex] = { ...pendingMessages[pendingIndex], message: mergedMessage }
    }
  }
  const queueMessage = (pinia, message, type) => {
    const spaceStore = useSpaceStore(pinia)
    const userStore = useUserStore(pinia)
    if (!websocket || !isConnected) {
      return
    }
    if (!queuedActions) {
      queuedActions = new Map()
    }
    const data = {
      message,
      clientId,
      spaceId: spaceStore.id,
      user: userStore.getUserPublicMeta
    }
    if (message?.action) {
      // only send unique actions per frame
      const queuedMessage = queuedActions.get(message.action)
      if (queuedMessage) {
        const isUnchanged = isEqual(message.updates, queuedMessage.updates)
        if (isUnchanged) { return }
        mergeMessage(message, queuedMessage)
        return
      }
      queuedActions.set(message.action, message)
      pendingMessages = pendingMessages || []
      pendingMessages.push(data)
      scheduleSend()
    } else {
      websocket.send(JSON.stringify(data))
    }
  }

  // watch broadcastStore

  const broadcastHandler = (pinia, name, args) => {
    const globalStore = useGlobalStore(pinia)
    const broadcastStore = useBroadcastStore(pinia)
    const spaceStore = useSpaceStore(pinia)
    const userStore = useUserStore(pinia)
    if (!globalStore.isSpacePage) { return }
    const message = args[0]
    switch (name) {
      case 'connect':
        connectToWebsocket(pinia)
        break
      case 'joinSpaceRoom':
        if (!isConnected) {
          // Only attempt to connect if not already connecting
          if (!globalStore.isConnectingToBroadcast && !websocket) {
            console.info('🔄 Not connected, initiating connection')
            broadcastStore.connect()
          } else {
            console.info('🕒 Connection in progress, waiting...')
          }
          return
        }
        joinSpaceRoom(pinia, message)
        break
      case 'leaveSpaceRoom':
        spaceStore.clients = []
        message.name = 'userLeftRoom'
        queueMessage(pinia, message)
        currentSpaceRoom = null
        break
      case 'update':
        queueMessage(pinia, message)
        break
      case 'close':
        closeWebsocket(pinia)
        break
      case 'reconnect':
        console.info('🌚 Manual reconnect requested')
        if (!globalStore.isConnectingToBroadcast) {
          closeWebsocket(pinia)
          isConnected = false
          currentSpaceRoom = null
          // Delay reconnect to prevent rapid cycles
          setTimeout(() => {
            broadcastStore.joinSpaceRoom()
          }, 1000)
        } else {
          console.info('⏭️ Ignoring reconnect - already connecting')
        }
        break
    }
  }

  // Return the Pinia plugin
  return ({ pinia, store }) => {
    if (store.$id !== 'broadcast') { return }
    // Subscribe to broadcast store actions
    store.$onAction(({ name, args }) => {
      broadcastHandler(pinia, name, args)
    })
  }
}
