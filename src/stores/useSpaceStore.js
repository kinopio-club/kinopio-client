import { nextTick } from 'vue'
import { defineStore } from 'pinia'
import { useConnectionStore } from '@/stores/useConnectionStore'
import { useUserStore } from '@/stores/useUserStore'
import { useCardStore } from '@/stores/useCardStore'
import { useBoxStore } from '@/stores/useBoxStore'
import { useLineStore } from '@/stores/useLineStore'
import { useListStore } from '@/stores/useListStore'
import { useThemeStore } from '@/stores/useThemeStore'
import { useApiStore } from '@/stores/useApiStore'
import { useGroupStore } from '@/stores/useGroupStore'
import { useBroadcastStore } from '@/stores/useBroadcastStore'
import { useHistoryStore } from '@/stores/useHistoryStore'

import { useGlobalStore } from '@/stores/useGlobalStore'

import inboxSpace from '@/data/inbox.json'
import newSpace from '@/data/new.json'

import utils from '@/utils.js'
import cache from '@/cache.js'
import consts from '@/consts.js'
import postMessage from '@/postMessage.js'

import { nanoid } from 'nanoid'
import { colord } from 'colord'
import random from 'lodash-es/random'
import uniqBy from 'lodash-es/uniqBy'
import uniq from 'lodash-es/uniq'
import sortBy from 'lodash-es/sortBy'
import throttle from 'lodash-es/throttle'
import dayjs from 'dayjs'

const idleClientTimers = []
let isLoadingRemoteSpace, shouldLoadNewHelloSpace
const loadSpaceIdsError = []
const setCookie = () => {
  const yearSeconds = 31536000
  const millenium = yearSeconds * 1000
  document.cookie = `kinopio=true; max-age=${millenium}; path=/;`
}

export const useSpaceStore = defineStore('space', {
  state: () => (utils.clone(newSpace)),

  getters: {
    getSpaceAllState () {
      return { ...this.$state }
    },
    getBackgroundTintColor () {
      const themeStore = useThemeStore()
      let color = this.backgroundTint
      if (!color) { return }
      const colorIsDark = utils.colorIsDark(color, 0.8)
      if (themeStore.getIsThemeDark) {
        let darkness = 0.4
        if (colorIsDark) {
          darkness = 0
        }
        color = colord(color).darken(darkness).toRgbString()
      } else {
        color = colord(color).toRgbString()
      }
      return color
    },
    getSpaceAllItems () {
      const cardStore = useCardStore()
      const connectionStore = useConnectionStore()
      const boxStore = useBoxStore()
      const lineStore = useLineStore()
      const listStore = useListStore()
      const space = this.getSpaceAllState
      if (!space) { return }
      space.cards = cardStore.getAllCards
      space.connections = connectionStore.getAllConnections
      space.boxes = boxStore.getAllBoxes
      space.lines = lineStore.getAllLines
      space.lists = listStore.getAllLists
      space.drawingStrokes = this.drawingStrokes || []
      return space
    },
    getSpaceIsPrivate () {
      return this.privacy === 'private'
    },
    getSpaceIsOpen () {
      return this.privacy === 'open'
    },
    getSpaceIsPublic () {
      return !this.getSpaceIsPrivate
    },
    getSpaceUrl () {
      const domain = consts.kinopioDomain()
      const spaceUrl = utils.url({ name: this.name, id: this.id })
      return `${domain}/${spaceUrl}`
    },
    getSpaceCreator () {
      return this.getSpaceCollaboratorById(this.userId) || this.users[0]
    },
    getSpaceCreatorIsUpgraded () {
      const creatorUser = this.getSpaceCreator
      return creatorUser?.isUpgraded
    },
    getSpaceCreatorIsCurrentUser () {
      const userStore = useUserStore()
      const creatorUser = this.getSpaceCreator
      return userStore.getUserIsCurrentUser(creatorUser)
    },
    getShouldPreventAddFreeCard () {
      const userStore = useUserStore()
      const cardsCreatedIsOverLimit = userStore.getUserCardsCreatedIsOverLimit
      return cardsCreatedIsOverLimit && !this.getSpaceCreatorIsUpgraded
    },
    getSpaceIsRemote () {
      const userStore = useUserStore()
      const isSpaceMember = userStore.getUserIsSpaceMember
      const isSignedIn = userStore.getUserIsSignedIn
      return !isSpaceMember || isSignedIn
    },
    getSpaceAllUsers () {
      const userStore = useUserStore()
      let users = this.getSpaceMembers
      users = users.concat(this.spectators, this.getSpaceGroupUsers)
      return users
    },
    getSpaceMembers () {
      const userStore = useUserStore()
      let users = this.users
      const collaborators = this.collaborators || []
      users = users.concat(collaborators)
      return users
    },
    getSpaceGroupUsers () {
      const groupStore = useGroupStore()
      return groupStore.getCurrentSpaceGroupUsers
    },

    getSpaceAndGroupMembers () {
      let users = this.getSpaceMembers
      users = users.concat(this.getSpaceGroupUsers)
      users = uniqBy(users, 'id')
      return users
    },
    getSpaceIsHidden () {
      const userStore = useUserStore()
      const hiddenSpaces = userStore.hiddenSpaces || []
      let value = hiddenSpaces.find(hiddenSpace => hiddenSpace?.id === this.id)
      value = Boolean(value)
      return value
    },
    getSpaceIsHello () {
      return this.name === 'Hello Kinopio'
    },
    getSpaceSelectedItems () {
      const globalStore = useGlobalStore()
      const cardStore = useCardStore()
      const connectionStore = useConnectionStore()
      const boxStore = useBoxStore()
      const lineStore = useLineStore()
      const listStore = useListStore()
      // card
      const cards = globalStore.multipleCardsSelectedIds.map(cardId => {
        return cardStore.getCard(cardId)
      })
      // box
      const boxes = globalStore.multipleBoxesSelectedIds.map(boxId => {
        return boxStore.getBox(boxId)
      })
      // connection
      let connections = connectionStore.getAllConnections.filter(connection => {
        const selectedIds = globalStore.multipleCardsSelectedIds.concat(globalStore.multipleBoxesSelectedIds, globalStore.multipleListsSelectedIds)
        const isStartCardMatch = selectedIds.includes(connection.startItemId)
        const isEndCardMatch = selectedIds.includes(connection.endItemId)
        return isStartCardMatch && isEndCardMatch
      })
      const selectedConnections = globalStore.multipleConnectionsSelectedIds.map(connectionId => {
        return connectionStore.getConnection(connectionId)
      })
      connections = connections.concat(selectedConnections)
      connections = uniqBy(connections, 'id')
      // line
      const lines = globalStore.multipleLinesSelectedIds.map(lineId => {
        return lineStore.getLine(lineId)
      })
      // list
      const lists = globalStore.multipleListsSelectedIds.map(listId => {
        return listStore.getList(listId)
      })
      return { cards, connections, boxes, lines, lists }
    },
    getSpaceSelectedAndDraggingItems () {
      const globalStore = useGlobalStore()
      const cardStore = useCardStore()
      const boxStore = useBoxStore()
      const listStore = useListStore()
      const items = this.getSpaceSelectedItems
      if (globalStore.currentDraggingCardId) {
        const card = cardStore.getCard(globalStore.currentDraggingCardId)
        items.cards = items.cards.concat(card)
        items.cards = uniqBy(items.cards, 'id')
        items.cards = items.cards.filter(item => Boolean(item))
      }
      if (globalStore.currentDraggingBoxId) {
        const box = boxStore.getBox(globalStore.currentDraggingBoxId)
        items.boxes = items.boxes.concat(box)
        items.boxes = uniqBy(items.boxes, 'id')
        items.boxes = items.boxes.filter(item => Boolean(item))
      }
      if (globalStore.currentDraggingListId) {
        const list = listStore.getList(globalStore.currentDraggingListId)
        items.lists = items.lists.concat(list)
        items.lists = uniqBy(items.lists, 'id')
        items.lists = items.lists.filter(item => Boolean(item))
      }
      return items
    },
    getSpaceItemColors () {
      const cardStore = useCardStore()
      const boxStore = useBoxStore()
      const lineStore = useLineStore()
      const listStore = useListStore()
      return {
        card: cardStore.getCardColors,
        box: boxStore.getBoxColors,
        line: lineStore.getLineColors,
        list: listStore.getListColors
      }
    },
    getSpaceTags () {
      return uniqBy(this.tags, 'name') || []
    }
  },

  actions: {

    // websocket receive
    updateUser (updatedUser) {
      this.users = utils.updateUsersWithUser(this.users, updatedUser)
    },
    // websocket receive
    updateCollaborator (updatedUser) {
      this.collaborators = utils.updateUsersWithUser(this.collaborators, updatedUser)
    },
    // websocket receive
    updateSpectator (updatedUser) {
      this.spectators = utils.updateUsersWithUser(this.spectators, updatedUser)
    },
    getSpaceTagByName (name) {
      const tags = this.tags.find(tag => {
        return tag.name === name
      })
      return tags
    },
    getSpaceTagsInCard (card) {
      return this.tags.filter(tag => tag.cardId === card.id)
    },
    getSpaceItemById (itemId) {
      if (!itemId) { return }
      const cardStore = useCardStore()
      const boxStore = useBoxStore()
      const listStore = useListStore()
      const card = cardStore.getCard(itemId)
      const box = boxStore.getBox(itemId)
      const list = listStore.getList(itemId)
      return card || box || list
    },
    getSpaceIsFavorite (spaceId) {
      const userStore = useUserStore()
      spaceId = spaceId || this.id
      const favoriteSpaces = userStore.favoriteSpaces
      let value = favoriteSpaces.find(favoriteSpace => favoriteSpace.id === spaceId)
      value = Boolean(value)
      return value
    },
    async getSpaceIsNotCached (spaceId) {
      const spaceCardsCount = await cache.space(spaceId).cards?.length
      return Boolean(!spaceCardsCount)
    },
    async getNewItems (items, spaceId) {
      items = items || this.getSpaceSelectedItems
      items = utils.clone(items)
      spaceId = spaceId || this.id
      let newItems = await utils.uniqueSpaceItems(items)
      newItems = await utils.updateSpaceItemsSpaceId(newItems, spaceId)
      return newItems
    },
    getSpaceIsHiddenById (spaceId) {
      const userStore = useUserStore()
      const hiddenSpaces = userStore.hiddenSpaces || []
      let value = hiddenSpaces.find(hiddenSpace => hiddenSpace?.id === spaceId)
      value = Boolean(value)
      return value
    },

    // user getters

    getSpaceCollaboratorById (userId) {
      const groupStore = useGroupStore()
      const members = this.getSpaceMembers
      // in space
      const member = members.find(member => member.id === userId)
      if (member) {
        return member
      }

      // in group
      const groupUser = groupStore.getGroupUser({ userId })
      return groupUser
    },
    getSpaceUserById (userId) {
      const globalStore = useGlobalStore()
      const userStore = useUserStore()
      const groupStore = useGroupStore()
      // current user
      if (userStore.id === userId) {
        return userStore
      }
      // space or group members
      const user = this.getSpaceCollaboratorById(userId)
      if (user?.id === userId) {
        return user
      }
      // commenters and readonly
      const otherUser = globalStore.getOtherUserById(userId)
      if (otherUser) {
        return otherUser
      }
    },
    getSpaceReadOnlyKey (space) {
      const globalStore = useGlobalStore()
      const readOnlyKey = globalStore.spaceReadOnlyKey
      if (space.id === readOnlyKey.spaceId) {
        return readOnlyKey.key
      } else {
        return null
      }
    },

    // init

    async initializeSpace () {
      const globalStore = useGlobalStore()
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      globalStore.isLoadingSpace = true
      globalStore.isSpacePage = true
      const spaceUrl = globalStore.spaceUrlToLoad
      const cachedSpaces = await cache.getAllSpaces()
      setCookie()
      // restore from url
      if (spaceUrl) {
        console.info('🚃 Restore space from url', spaceUrl)
        const spaceId = utils.spaceIdFromUrl(spaceUrl)
        const space = { id: spaceId }
        await this.loadSpace(space)
      // restore inbox space
      } else if (globalStore.loadInboxSpace) {
        console.info('🚃 Restore inbox space')
        await this.loadInboxSpace()
      // create new space
      } else if (globalStore.loadNewSpace) {
        console.info('🚃 Create new space')
        await this.createSpace()
        globalStore.loadNewSpace = false
      // restore last space
      } else if (userStore.lastSpaceId) {
        console.info('🚃 Restore last space', userStore.lastSpaceId)
        await this.loadLastSpace()
      // restore cached space
      } else if (cachedSpaces.length) {
        const space = cachedSpaces[0]
        console.log('🚃 Restore space from cache', space)
        await this.loadSpace(space)
      // hello kinopio
      } else {
        console.info('🚃 Create and restore hello space')
        shouldLoadNewHelloSpace = true
      }
      await this.checkIfShouldCreateNewUserSpaces()
      globalStore.triggerUpdateWindowHistory()
      globalStore.isLoadingSpace = false
      broadcastStore.connect()
    },

    // load

    async loadPrevSpaceInSession () {
      const globalStore = useGlobalStore()
      const prevSpaceIdInSession = globalStore.prevSpaceIdInSession
      if (!prevSpaceIdInSession) { return }
      let space = await cache.space(prevSpaceIdInSession)
      if (space.id) {
        await this.changeSpace(space)
      } else if (prevSpaceIdInSession) {
        space = { id: prevSpaceIdInSession }
        await this.changeSpace(space)
      }
    },
    restoreSpace (space) {
      const globalStore = useGlobalStore()
      const cardStore = useCardStore()
      const boxStore = useBoxStore()
      const connectionStore = useConnectionStore()
      const lineStore = useLineStore()
      const listStore = useListStore()
      space = utils.removeRemovedCardsFromSpace(space)
      // initialize items
      cardStore.initializeCards(space?.cards)
      boxStore.initializeBoxes(space?.boxes)
      connectionStore.initializeConnections(space?.connections)
      lineStore.initializeLines(space?.lines)
      listStore.initializeLists(space?.lists)
      // initialize space
      this.$state = space
      console.log('🍍 restoreSpace', this.getSpaceAllState)
      globalStore.resetPageSizes()
      globalStore.updatePageSizes()
    },
    async getRemoteSpace (space) {
      const userStore = useUserStore()
      const apiStore = useApiStore()
      const globalStore = useGlobalStore()
      const collaboratorKey = globalStore.spaceCollaboratorKeys.find(key => key.spaceId === space.id)
      if (collaboratorKey) {
        space.collaboratorKey = collaboratorKey.collaboratorKey
      }
      let remoteSpace
      try {
        if (userStore.getUserIsSignedIn) {
          remoteSpace = await apiStore.getSpace({ space })
        } else if (collaboratorKey) {
          space.collaboratorKey = collaboratorKey
          remoteSpace = await apiStore.getSpaceAnonymously(space)
          await cache.saveInvitedSpace(remoteSpace)
          globalStore.clearSpaceCollaboratorKeys()
        } else if (this.getSpaceIsRemote) {
          remoteSpace = await apiStore.getSpaceAnonymously(space)
        }
        return remoteSpace
      } catch (error) {
        console.error('🚒 getRemoteSpace', space.id, space, error)
        throw error
      }
    },
    async loadRemoteSpace (space) {
      const globalStore = useGlobalStore()
      const userStore = useUserStore()
      const apiStore = useApiStore()
      let remoteSpace
      try {
        // send pending operations first, so the remote space includes items just added to it, like copied items
        await apiStore.flushQueue()
        remoteSpace = await this.getRemoteSpace(space)
      } catch (error) {
        const preventRepeatError = loadSpaceIdsError.includes(space.id)
        loadSpaceIdsError.push(space.id)
        console.warn('🚑 loadRemoteSpace error', error.status, error, space.id, preventRepeatError)
        if (preventRepeatError) {
          globalStore.updateNotifySpaceNotFound(true)
          return
        }
        // space not found
        if (error.status === 404) {
          globalStore.updateNotifySpaceNotFound(true)
          this.loadLastSpace(space)
        }
        // space unauthorized
        if (error.status === 401) {
          globalStore.updateNotifySpaceNotFound(true)
          this.loadLastSpace(space)
          cache.removeInvitedSpace(space)
          userStore.updateUserFavoriteSpace(space, false)
        }
        // server error
        if (error.status === 500) {
          globalStore.updateNotifyConnectionError(true)
        }
      }
      if (!remoteSpace) {
        globalStore.isLoadingSpace = false
        return
      }
      // only restore current space
      if (remoteSpace.id !== this.id) { return }
      return utils.normalizeRemoteSpace(remoteSpace)
    },
    async restoreSpacePrevPagePosition (space) {
      const globalStore = useGlobalStore()
      const prevPosition = cache.spacePrevPagePosition(space.id)
      // links to an item scroll to the item instead
      const shouldFocusItem = globalStore.focusOnItemId || globalStore.loadSpaceFocusOnItemId
      if (!prevPosition || shouldFocusItem || globalStore.isEmbedMode) {
        window.scrollTo(0, 0)
        return
      }
      const zoom = prevPosition.zoom || consts.spaceZoom.default
      globalStore.spaceZoomPercent = Math.min(Math.max(zoom, consts.spaceZoom.min), consts.spaceZoom.max)
      // wait for page size updates from restoreSpace, otherwise they can shrink the page before it's scrolled
      await globalStore.updatePageSizes()
      if (space.id !== this.id) { return }
      globalStore.pageHeight = Math.max(globalStore.pageHeight, prevPosition.pageHeight)
      globalStore.pageWidth = Math.max(globalStore.pageWidth, prevPosition.pageWidth)
      const position = globalStore.clampSpacePositionToOutsideSpace({
        x: prevPosition.x - prevPosition.offset.x,
        y: prevPosition.y - prevPosition.offset.y
      })
      await globalStore.updateSpacePosition(position)
    },
    restoreSpaceLocal (space) {
      const historyStore = useHistoryStore()
      const emptySpace = utils.emptySpace(space.id)
      this.restoreSpace(emptySpace)
      historyStore.reset()
      this.restoreSpace(space)
      this.restoreSpacePrevPagePosition(space)
      console.info('🎑 local space', space)
      return space
    },
    async restoreSpaceRemote (space) {
      const globalStore = useGlobalStore()
      const historyStore = useHistoryStore()
      const cardStore = useCardStore()
      const boxStore = useBoxStore()
      const connectionStore = useConnectionStore()
      const lineStore = useLineStore()
      const listStore = useListStore()
      isLoadingRemoteSpace = true
      space = utils.normalizeSpace(space)
      space.spectators = []
      globalStore.notifySpaceIsRemoved = space.isRemoved
      // init items
      cardStore.initializeRemoteCards(space.cards)
      boxStore.initializeRemoteBoxes(space.boxes)
      connectionStore.initializeRemoteConnections(space.connections)
      lineStore.initializeRemoteLines(space.lines)
      listStore.initializeRemoteLists(space.lists)
      globalStore.updatePageSizes()
      // init space
      historyStore.redoLocalUpdates()
      this.$state = space
      historyStore.reset()
      // clean up unused keys
      const itemKeys = ['cards', 'boxes', 'connections', 'lines', 'lists']
      itemKeys.forEach(key => {
        delete this[key]
      })
    },
    async loadSpace (space) {
      const globalStore = useGlobalStore()
      const groupStore = useGroupStore()
      const cardStore = useCardStore()
      const broadcastStore = useBroadcastStore()
      isLoadingRemoteSpace = false
      space = utils.migrateConnectionTypes(space)
      if (!globalStore.isEmbedMode) {
        globalStore.spaceZoomPercent = consts.spaceZoom.default
        globalStore.spaceZoomOffset = { x: 0, y: 0 }
      }
      globalStore.isAddPage = false
      const cachedSpace = await cache.space(space.id) || space
      cachedSpace.id = cachedSpace.id || space.id
      space = utils.normalizeSpace(cachedSpace)
      globalStore.resetStateMeta()
      globalStore.resetPageSizes()
      // load local space while fetching remote space
      try {
        this.restoreSpaceLocal(space)
        const remoteSpacePromise = this.loadRemoteSpace(space)
        // draw cached strokes while the remote space loads
        globalStore.triggerDrawingInitialize()
        // restore remote space
        const remoteSpace = await remoteSpacePromise
        console.info('🎑 remoteSpace', remoteSpace)
        if (!remoteSpace) { return }
        globalStore.triggerUpdateWindowTitle()
        groupStore.loadGroups(remoteSpace)
        this.updateSpacePreviewImage()
        // space
        await this.restoreSpaceRemote(remoteSpace)
        this.saveSpaceToCache()
        this.notifySpaceIsOpen()
        this.updateUserLastSpaceId()
        this.editedAt = new Date().toISOString()
        globalStore.isLoadingSpace = false
        broadcastStore.joinSpaceRoom()
        globalStore.triggerDrawingInitialize()
        globalStore.updateTags()
        this.updateOtherUsers()
      } catch (error) {
        console.error('🚒 Error fetching remoteSpace', error)
      }
      globalStore.updateCurrentSpaceIsUnavailableOffline(space.id)
      globalStore.updateCurrentUserIsInvitedButCannotEditCurrentSpace(space)
      // focus item
      const itemId = globalStore.focusOnItemId
      if (itemId) {
        globalStore.triggerScrollItemIntoView(itemId)
      }
      cardStore.alignLeftAddedCardsInInbox()
    },
    async restoreCurrentSpaceFromRemote () {
      const globalStore = useGlobalStore()
      try {
        globalStore.notifySpaceOutOfSync = true
        globalStore.isLoadingSpace = true
        const remoteSpace = await this.loadRemoteSpace({ id: this.id })
        await this.restoreSpaceRemote(remoteSpace)
        this.saveSpaceToCache()
        globalStore.triggerDrawingInitialize()
        globalStore.isLoadingSpace = false
        globalStore.notifySpaceOutOfSync = false
      } catch (error) {
        console.error('🚒 Error fetching remoteSpace', error)
      }
    },
    async loadInboxSpace () {
      const apiStore = useApiStore()
      try {
        // get inbox
        let space = await cache.getInboxSpace()
        if (!space) {
          space = await apiStore.getInboxSpace()
        }
        // load or create
        if (space) {
          await this.loadSpace(space)
        } else {
          this.createNewInboxSpace()
        }
      } catch (error) {
        console.error('🚒 loadInboxSpace', error)
      }
    },
    async loadLastSpace (prevFailedSpace) {
      const userStore = useUserStore()
      let space
      let spaceToRestore = await cache.space(userStore.lastSpaceId)
      if (!spaceToRestore.id) {
        spaceToRestore = null
      } else if (spaceToRestore?.id === prevFailedSpace?.id) {
        spaceToRestore = null
      }
      const cachedHelloSpace = await cache.getSpaceByName('Hello Kinopio')
      const cachedSpace = await cache.getAllSpaces()[0]
      const prevSpace = cachedHelloSpace || cachedSpace
      if (spaceToRestore?.id) {
        space = spaceToRestore
      } else if (userStore.lastSpaceId) {
        space = { id: userStore.lastSpaceId }
      } else if (prevSpace) {
        space = prevSpace
        await cache.saveSpace(space)
      }
      // load space
      if (space) {
        await this.loadSpace(space)
      } else {
        this.initializeSpace()
      }
    },
    async changeSpace (space) {
      try {
        const globalStore = useGlobalStore()
        const apiStore = useApiStore()
        const userStore = useUserStore()
        if (!globalStore.isSpacePage) {
          window.location = utils.urlFromSpaceAndItem({ spaceId: space.id })
          return
        }
        globalStore.updatePrevSpaceIdInSession(this.id)
        globalStore.updateSpacePrevPagePosition(this.id)
        globalStore.clearAllInteractingWithAndSelected()
        console.info('🚟 Change space', space)
        globalStore.isLoadingSpace = true
        globalStore.notifySpaceIsRemoved = false
        globalStore.currentUserToolbar = 'card'
        await this.loadSpace(space)
        globalStore.triggerUpdateWindowHistory()
        const userIsMember = userStore.getUserIsSpaceMember
        if (!userIsMember) { return }
        globalStore.parentCardId = ''
        this.updateUserLastSpaceId()
        const itemId = globalStore.loadSpaceFocusOnItemId
        if (itemId) {
          globalStore.updateFocusOnItemId(itemId)
        }
        globalStore.restoreMultipleSelectedItemsToLoad()
        const body = { id: space.id, updatedAt: new Date() }
        await apiStore.addToQueue({
          name: 'updateSpace',
          body
        })
        await cache.updateSpace('updatedAt', body.updatedAt, space.id)
      } catch (error) {
        console.error('🚒 changeSpace', error)
      }
    },

    // save

    async saveSpace () {
      const globalStore = useGlobalStore()
      const apiStore = useApiStore()
      const userStore = useUserStore()
      const space = this.getSpaceAllState
      const user = userStore.getUserAllState
      console.info('✨ saveSpace', space, user)
      cache.saveSpace(space)
      this.addUserToSpace(user)
      this.incrementCardsCreatedCountFromSpace(space)
      globalStore.isLoadingSpace = false
      globalStore.triggerUpdateWindowHistory()
      globalStore.triggerDrawingInitialize()
      await apiStore.addToQueue({
        name: 'createSpace',
        body: space
      })
    },
    saveSpaceToCache () {
      const userStore = useUserStore()
      const isSpaceMember = userStore.getUserIsSpaceMember
      if (!isSpaceMember) { return }
      if (this.isRemoved) { return }
      cache.saveSpace(this.getSpaceAllState)
    },

    // create

    async restoreRemovedSpace (space) {
      const apiStore = useApiStore()
      await cache.restoreRemovedSpace(space)
      const restoredSpace = await apiStore.restoreRemovedSpace(space)
      space = restoredSpace || space
      this.incrementCardsCreatedCountFromSpace(space)
      this.changeSpace(space)
    },
    async duplicateSpace () {
      const globalStore = useGlobalStore()
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      const space = this.getSpaceAllItems
      const user = userStore.getUserAllState
      if (userStore.getUserCardsCreatedWillBeOverLimitFromNewSpace(space)) {
        globalStore.updateNotifyCardsCreatedIsOverLimit(true)
        return
      }
      broadcastStore.leaveSpaceRoom({ user: { id: user.id }, type: 'userLeftRoom' })
      let uniqueNewSpace = utils.resetSpaceMeta({ space, user, type: 'copy' })
      uniqueNewSpace = await cache.updateIdsInSpace(space)
      globalStore.clearSearch()
      isLoadingRemoteSpace = false
      globalStore.resetPageSizes()
      this.restoreSpace(uniqueNewSpace)
      await this.saveSpace()
      globalStore.addNotification({ message: 'Duplicated Space', type: 'success' })
      return true
    },
    async createNewSpace (name) {
      const globalStore = useGlobalStore()
      const userStore = useUserStore()
      const themeStore = useThemeStore()
      const user = userStore.getUserAllState
      globalStore.triggerSpaceZoomReset()
      window.scrollTo(0, 0)
      let space = utils.clone(newSpace)
      space = utils.resetSpaceMeta({ space, user })
      space.name = name || utils.newSpaceName()
      space.id = nanoid()
      space.createdAt = new Date()
      space.editedAt = new Date().toISOString()
      space.collaboratorKey = nanoid()
      space.readOnlyKey = nanoid()
      const shouldHideTutorialCards = userStore.shouldHideTutorialCards
      if (shouldHideTutorialCards) {
        space.connections = []
        space.cards = []
        space.boxes = []
      } else {
        space.cards = [
          {
            id: '1',
            x: 82,
            y: 251,
            z: 0,
            name: 'Get your thoughts, ideas and plans out',
            width: 200,
            height: 51
          },
          {
            id: '2',
            x: 151,
            y: 328,
            name: 'Connect them together\n[Help and Tutorials](https://kinopio.club/help)',
            z: 3,
            width: 193,
            height: 69
          }
        ]
        space.connections = [
          {
            startItemId: '1',
            endItemId: '2',
            path: 'm267,266 q90,40 50,77',
            id: 'gg7DEsxy0n3syEkxfKKS4',
            name: 'Connection',
            color: themeStore.randomColor()
          }
        ]
      }
      const shouldHideDateCards = userStore.shouldHideDateCards
      if (!shouldHideDateCards) {
        const date = dayjs().format('ddd').toUpperCase() // SUN
        const dateCard = {
          id: nanoid(),
          x: 82,
          y: 125,
          z: 0,
          name: `${date} ${globalStore.getDateImageUrl}`,
          width: 94,
          height: 94,
          resizeWidth: 94
        }
        space.cards.push(dateCard)
      }
      space = utils.updateSpaceCardsCreatedBySystem(space)
      space.userId = userStore.id
      space = utils.newSpaceBackground(space, user)
      space.background = space.background || consts.defaultSpaceBackground
      space.isTemplate = false
      space.previewImage = null
      space.previewThumbnailImage = null
      const nullCardUsers = true
      const uniqueNewSpace = await cache.updateIdsInSpace(space, nullCardUsers)
      globalStore.clearSearch()
      isLoadingRemoteSpace = false
      await this.restoreSpace(uniqueNewSpace)
    },
    async createSpace (name) {
      const globalStore = useGlobalStore()
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      const user = { id: userStore.id }
      broadcastStore.leaveSpaceRoom({ user: { id: user.id }, type: 'userLeftRoom' })
      await this.createNewSpace(name)
      await this.saveSpace()
      this.updateUserLastSpaceId()
      globalStore.notifySignUpToEditSpace = false
    },
    async saveImportSpace (space) {
      const globalStore = useGlobalStore()
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      const apiStore = useApiStore()
      const user = userStore.getUserAllState
      broadcastStore.leaveSpaceRoom({ user: { id: user.id }, type: 'userLeftRoom' })
      globalStore.clearSearch()
      globalStore.resetPageSizes()
      console.info('✨ saveImportSpace', space, user)
      cache.saveSpace(space)
      this.restoreSpace(space)
      this.addUserToSpace(user)
      this.incrementCardsCreatedCountFromSpace(space)
      globalStore.isLoadingSpace = false
      globalStore.triggerUpdateWindowHistory()
      await apiStore.addToQueue({
        name: 'createSpace',
        body: space
      })
    },
    async createNewHelloSpace () {
      const globalStore = useGlobalStore()
      const userStore = useUserStore()
      const user = userStore.getUserAllState
      let space = utils.newHelloSpace(user)
      space = utils.updateSpaceCardsCreatedBySystem(space)
      space.id = nanoid()
      space.collaboratorKey = nanoid()
      space.readOnlyKey = nanoid()
      if (shouldLoadNewHelloSpace) {
        space = await cache.updateIdsInSpace(space)
        globalStore.clearSearch()
        globalStore.resetPageSizes()
        this.restoreSpace(space)
        this.addUserToSpace(user)
        this.updateOtherUsers()
        this.updateOtherItems()
      } else {
        space.users = [user]
        const nullCardUsers = true
        await cache.updateIdsInSpace(space, nullCardUsers)
      }
      globalStore.triggerUpdateWindowTitle()
      globalStore.triggerDrawingInitialize()
    },
    async createNewInboxSpace (shouldCreateWithoutLoading) {
      const globalStore = useGlobalStore()
      const cardStore = useCardStore()
      const userStore = useUserStore()
      let space = utils.clone(inboxSpace)
      space.id = nanoid()
      space.createdAt = new Date()
      space.editedAt = new Date().toISOString()
      space.userId = userStore.id
      space.cards = space.cards.map(card => {
        card.id = nanoid()
        card.userId = userStore.id
        return card
      })
      space = utils.updateSpaceCardsCreatedBySystem(space)
      if (shouldCreateWithoutLoading) {
        space.users = [userStore.getUserAllState]
        const nullCardUsers = true
        await cache.updateIdsInSpace(space, nullCardUsers) // saves space
      } else {
        globalStore.isLoadingSpace = true
        globalStore.clearSearch()
        isLoadingRemoteSpace = false
        globalStore.resetPageSizes()
        this.restoreSpace(space)
        await nextTick()
        cardStore.updateCardsDimensions()
      }
    },
    async checkIfShouldCreateNewUserSpaces () {
      const userStore = useUserStore()
      const spaces = await cache.getAllSpaces()
      if (userStore.getUserIsSignedIn) { return }
      if (spaces.length) { return }
      await this.createNewInboxSpace(true)
      await this.createNewHelloSpace()
      this.updateUserLastSpaceId()
    },

    // update

    updateSpacePreviewImage: throttle(async function () {
      const globalStore = useGlobalStore()
      const userStore = useUserStore()
      const apiStore = useApiStore()
      const isSignedIn = userStore.getUserIsSignedIn
      const canEditSpace = userStore.getUserCanEditSpace
      if (!globalStore.isSpacePage) { return }
      if (!isSignedIn) { return }
      if (!canEditSpace) { return }
      const response = await apiStore.updateSpacePreviewImage(this.id)
      console.info('🙈 space preview image added to queue')
    }, 10 * 1000), // 10 seconds
    updateUserLastSpaceId () {
      const userStore = useUserStore()
      const isSignedIn = userStore.getUserIsSignedIn
      const isPrivate = this.getSpaceIsPrivate
      const canEdit = userStore.getUserCanEditSpace
      const isReadOnlyInvite = isPrivate && !canEdit
      if (isReadOnlyInvite) { return }
      userStore.updateUser({ lastSpaceId: this.id })
    },
    async updateOtherUsers () {
      const globalStore = useGlobalStore()
      const apiStore = useApiStore()
      const cardStore = useCardStore()
      const cards = cardStore.getAllCards
      let userIds = []
      globalStore.clearOtherUsers()
      const spaceMemberIds = this.users.map(user => user.id)
      const spaceCollaboratorIds = this.collaborators.map(user => user.id)
      userIds = userIds.concat(spaceMemberIds)
      userIds = userIds.concat(spaceCollaboratorIds)
      let otherUserIds = []
      cards.forEach(card => {
        const userId = card.nameUpdatedByUserId || card.userId
        const isOtherUser = userIds.includes(userId)
        if (!isOtherUser) {
          otherUserIds.push(userId)
        }
      })
      otherUserIds = uniq(otherUserIds)
      if (!otherUserIds.length) { return }
      try {
        const users = await apiStore.getPublicUsers(otherUserIds) || []
        users.forEach(user => {
          globalStore.updateOtherUsers(user)
        })
      } catch (error) {
        console.warn('🚑 updateOtherUsers', error)
      }
    },
    broadcastUpdateSpace (update) {
      const broadcastStore = useBroadcastStore()
      const ignoreKeys = ['id', 'editedAt', 'editedByUserId']
      update = utils.clone(update)
      delete update.note
      delete update.userNewCardColor
      const keys = Object.keys(update)
      const shouldPrevent = keys.every(key => ignoreKeys.includes(key))
      if (shouldPrevent) { return }
      broadcastStore.update({ updates: update, store: 'spaceStore', action: 'updateSpace' })
    },
    async updateOtherItems (options) {
      const globalStore = useGlobalStore()
      const cardStore = useCardStore()
      const userStore = useUserStore()
      const apiStore = useApiStore()
      const canEditSpace = userStore.getUserCanEditSpace
      // other items to fetch
      let invites = []
      let cardIds = []
      let spaceIds = []
      // param items
      if (options) {
        const { cardId, spaceId, collaboratorKey } = options
        let space, card
        // don't update if item already exists
        if (spaceId) {
          const space = globalStore.getOtherSpaceById(spaceId)
        } else if (cardId) {
          const card = globalStore.getOtherCardById(cardId)
        }
        if (space || card) { return }
        // add options to items to fetch
        if (collaboratorKey) {
          invites.push({ spaceId, collaboratorKey })
        } else if (cardId) {
          cardIds.push(cardId)
        } else if (spaceId) {
          spaceIds.push(spaceId)
        }
      // no param items
      } else {
        const otherItemIds = cardStore.getCardsWithSpaceOrInviteLinks
        invites = otherItemIds.invites
        cardIds = otherItemIds.cardIds
        spaceIds = otherItemIds.spaceIds
      }
      spaceIds = spaceIds || []
      cardIds = cardIds || []
      invites = invites || []
      const isEmpty = !cardIds.length && !spaceIds.length && !invites.length
      if (isEmpty) { return }
      await apiStore.addToGetOtherItemsQueue({ spaceIds, cardIds, invites })
    },
    async updateSpace (update) {
      const apiStore = useApiStore()
      // broadcast updates are filtered by webSocketPlugin allowedBroadcastUpdateSpaceKeys
      const keys = Object.keys(update).filter(key => key !== 'isFromBroadcast')
      for (const key of keys) {
        this[key] = update[key]
      }
      if (update.isFromBroadcast) { return }
      update.id = this.id
      this.broadcastUpdateSpace(update)
      await apiStore.addToQueue({ name: 'updateSpace', body: update })
      await cache.updateSpaceByUpdates(update, this.id)
    },
    async updateSpaceNote (note) {
      const apiStore = useApiStore()
      this.note = note
      await apiStore.addToQueue({ name: 'updateSpace', body: { id: this.id, note } })
      await cache.updateSpace('note', note, this.id)
    },
    async updateSpaceUserNewCardColor (color) {
      const apiStore = useApiStore()
      this.userNewCardColor = color
      await apiStore.addToQueue({ name: 'updateSpace', body: { id: this.id, userNewCardColor: color } })
      await cache.updateSpace('userNewCardColor', color, this.id)
    },
    async updateGroupsLocal (groups) {
      this.groups = groups
      await cache.updateSpace('groups', groups, this.id)
    },
    async updateSpaceEditedAt () {
      const userStore = useUserStore()
      const canEditSpace = userStore.getUserCanEditSpace
      if (!canEditSpace) { return }
      const editedAt = new Date().toISOString()
      await this.updateSpace({
        editedAt,
        editedByUserId: userStore.id
      })
    },

    // remove

    async removeSpace () {
      const globalStore = useGlobalStore()
      const apiStore = useApiStore()
      const space = this.getSpaceAllState
      this.decrementCardsCreatedCountFromSpace(space)
      await cache.removeSpace(space)
      globalStore.prevSpaceIdInSession = ''
      await apiStore.addToQueue({
        name: 'removeSpace',
        body: { id: space.id }
      })
    },
    async deleteSpace (space) {
      const globalStore = useGlobalStore()
      const apiStore = useApiStore()
      await cache.deleteSpace(space)
      globalStore.prevSpaceIdInSession = ''
      await apiStore.addToQueue({
        name: 'deleteSpace',
        body: space
      })
    },
    async deleteAllRemovedSpaces () {
      const apiStore = useApiStore()
      const userStore = useUserStore()
      const userId = userStore.id
      const removedSpaces = await cache.getAllRemovedSpaces()
      for (const space of removedSpaces) {
        await cache.deleteSpace(space)
      }
      await apiStore.addToQueue({ name: 'deleteAllRemovedSpaces', body: { userId } })
    },
    async removeCurrentUserFromSpace () {
      const globalStore = useGlobalStore()
      const spaceIdToRemove = this.id
      const name = this.name
      const space = { id: spaceIdToRemove }
      this.loadLastSpace()
      await cache.removeSpace(space)
      globalStore.addNotification({ message: `You were removed as a collaborator from ${name}`, type: 'info' })
    },
    removeEmptyCards () {
      const cardStore = useCardStore()
      const cards = cardStore.getAllCards
      cards.forEach(card => {
        if (!card.name) {
          cardStore.removeCard(card)
        }
      })
    },

    // users

    async addUserToSpace (newUser) {
      const userExists = this.users.find(user => user.id === newUser.id)
      if (userExists) { return }
      this.users.push(newUser)
      await cache.updateSpace('users', this.users, this.id)
    },
    async addCollaboratorToSpace (newUser) {
      const collaboratorExists = this.collaborators.find(collaborator => collaborator.id === newUser.id)
      if (collaboratorExists) { return }
      this.collaborators.push(newUser)
      const space = this.getSpaceAllState
      await cache.saveSpace(space)
      await cache.updateSpace('collaborators', space.collaborators, space.id)
    },
    addSpectatorToSpace (newUser) {
      this.spectators.push(newUser)
      this.spectators = uniqBy(this.spectators, 'id')
    },
    updateSpaceClients (updates) {
      this.clients = this.clients.concat(updates)
      this.clients = uniqBy(this.clients, 'id')
    },
    removeIdleClientFromSpace (removeUser) {
      const spectators = this.spectators || []
      const clients = this.clients || []
      this.spectators = spectators.filter(user => {
        return user.id !== removeUser.id
      })
      this.clients = clients.filter(user => {
        return user?.id !== removeUser.id
      })
    },
    updateUserPresence (update) {
      const newUser = update.user || update
      const member = this.getSpaceCollaboratorById(newUser.id)
      if (member) {
        this.updateSpaceClients([newUser])
      } else {
        this.addSpectatorToSpace(newUser)
      }
      // ping idle client timer
      const idleClientTime = 60 * 1000 // 60 seconds
      clearTimeout(idleClientTimers[newUser.id])
      const removeIdleClient = (newUser) => {
        this.removeIdleClientFromSpace(newUser)
      }
      idleClientTimers[newUser.id] = setTimeout(() => {
        removeIdleClient(newUser)
      }, 60 * 1000) // 60 seconds
    },
    addUserToJoinedSpace (newUser) {
      if (newUser.isCollaborator) {
        this.addCollaboratorToSpace(newUser)
        this.removeIdleClientFromSpace(newUser)
      } else {
        this.updateUserPresence(newUser)
      }
    },
    async removeCollaboratorFromSpace (user, isFromBroadcast) {
      const globalStore = useGlobalStore()
      const apiStore = useApiStore()
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      const space = this.getSpaceAllState
      this.collaborators = this.collaborators.filter(collaborator => {
        return collaborator.id !== user.id
      })
      await cache.updateSpace('collaborators', this.collaborators, this.id)
      const isCurrentUser = userStore.getUserIsCurrentUser(user)
      if (isCurrentUser) {
        apiStore.removeSpaceCollaborator({ space, user })
        this.loadLastSpace()
        cache.removeInvitedSpace(space)
        cache.deleteSpace(space)
        globalStore.addNotification({ message: `You left ${space.name}`, type: 'success' })
      } else {
        const userName = user.name || 'User'
        globalStore.addNotification({ message: `${userName} removed from space`, type: 'success' })
      }
    },
    async removeUserFromSpace (removeUser) {
      utils.typeCheck({ value: removeUser, type: 'object' })
      this.users = this.users.filter(user => {
        return user.id !== removeUser.id
      })
      await cache.updateSpace('users', this.users, this.id)
    },

    // notify

    notifySpaceIsOpen () {
      const globalStore = useGlobalStore()
      if (this.isRemoved) { return }
      const userStore = useUserStore()
      const isSpaceMember = userStore.getUserIsSpaceMember
      if (!isSpaceMember && this.getSpaceIsOpen) {
        globalStore.addNotification({ message: 'This space is open to comments', icon: 'comment', type: 'success' })
      }
    },

    // user card count

    checkIfShouldNotifyCardsCreatedIsNearLimit () {
      const globalStore = useGlobalStore()
      const userStore = useUserStore()
      if (this.getSpaceCreatorIsUpgraded) { return }
      if (userStore.isUpgraded) { return }
      const freeCardsCreatedLimit = consts.freeCardsCreatedLimit
      const value = freeCardsCreatedLimit - userStore.cardsCreatedCount
      if (utils.isBetween({ value, min: 0, max: 15 })) {
        globalStore.notifyCardsCreatedIsNearLimit = true
      }
    },
    incrementCardsCreatedCountFromSpace (space) {
      const userStore = useUserStore()
      const updatedCards = space.cards.filter(card => {
        return userStore.getUserIsCurrentUser({ id: card.userId })
      })
      userStore.updateUserCardsCreatedCount(updatedCards)
    },
    decrementCardsCreatedCountFromSpace (space) {
      const userStore = useUserStore()
      const cardStore = useCardStore()
      let cards = cardStore.getAllCards
      cards = cards.filter(card => {
        const isSpace = card.spaceId === space.id
        const isUser = userStore.getUserIsCurrentUser({ id: card.userId })
        return isSpace && isUser
      })
      userStore.updateUserCardsCreatedCount(cards, true)
    },

    // tags

    async addTag (tag) {
      this.tags.push(tag)
      await cache.updateSpace('tags', this.tags, this.id)
    },
    async removeTag (tag) {
      const apiStore = useApiStore()
      this.tags = this.tags.filter(spaceTag => spaceTag.id !== tag.id)
      await cache.updateSpace('tags', this.tags, this.id)
      await apiStore.addToQueue({ name: 'removeTag', body: tag })
    },
    async removeTagsByName (tag) {
      const apiStore = useApiStore()
      this.tags = this.tags.filter(spaceTag => spaceTag.name !== tag.name)
      await cache.removeTagsByName(tag)
      await apiStore.addToQueue({ name: 'removeTagsByName', body: tag })
    },
    async deleteTagsFromAllRemovedCardsPermanent () {
      const cardIds = this.removedCards.map(card => card.id)
      this.tags = this.tags.filter(spaceTag => {
        return !cardIds.includes(spaceTag.cardId)
      })
      await cache.updateSpace('tags', this.tags, this.id)
    },
    async updateTagColorByName (updatedTag) {
      const apiStore = useApiStore()
      const userStore = useUserStore()
      const globalStore = useGlobalStore()
      const updateColor = (tag) => {
        if (tag.name === updatedTag.name) {
          tag.color = updatedTag.color
        }
        return tag
      }
      this.tags = this.tags.map(updateColor)
      userStore.tags = userStore.tags.map(updateColor)
      globalStore.tags = globalStore.tags.map(updateColor)
      await cache.updateTagColorInAllSpaces(updatedTag)
      await apiStore.addToQueue({ name: 'updateTagColorByName', body: { tag: updatedTag } })
    },
    async removeTagsByCard (card) {
      if (!card) { return }
      const tagsInCard = this.getSpaceTagsInCard({ id: card.id })
      for (const tag of tagsInCard) {
        await this.removeTag(tag)
      }
    },
    async removeUnusedTagsFromCard (cardId) {
      const cardStore = useCardStore()
      const card = cardStore.getCard(cardId)
      if (!card) { return }
      const cardTagNames = utils.tagsFromStringWithoutBrackets(card.name) || []
      const tagsInCard = this.getSpaceTagsInCard({ id: cardId })
      const tagsToRemove = tagsInCard.filter(tag => !cardTagNames.includes(tag.name))
      for (const tag of tagsToRemove) {
        await this.removeTag(tag)
      }
    },

    // items

    async createSpaceItems (items) {
      const userStore = useUserStore()
      const cardStore = useCardStore()
      const connectionStore = useConnectionStore()
      const boxStore = useBoxStore()
      const lineStore = useLineStore()
      const listStore = useListStore()
      const { cards, boxes, connections, tags, lines, lists } = items
      lines.forEach(line => lineStore.createLine(line))
      lists.forEach(list => listStore.createList({ list }))
      cards.forEach(card => cardStore.createCard(card))
      boxes.forEach(box => boxStore.createBox(box))
      lists.forEach(list => cardStore.updateCardPositionsInList(list))
      for (const connection of connections) {
        await connectionStore.createConnection(connection)
        await connectionStore.updateConnectionPathByItemId(connection.startItemId)
      }
      tags.forEach(tag => {
        tag.userId = userStore.id
        this.addTag(tag)
      })
    },
    pauseConnectionDirections (space) {
      const svgs = document.querySelectorAll('svg.connection')
      svgs.forEach(svg => {
        svg.pauseAnimations()
        svg.setCurrentTime(1.5)
      })
    },
    unpauseConnectionDirections (space) {
      const svgs = document.querySelectorAll('svg.connection')
      svgs.forEach(svg => {
        svg.unpauseAnimations()
      })
    },
    checkIfShouldPauseConnectionDirections () {
      const globalStore = useGlobalStore()
      const userStore = useUserStore()
      const prefersReducedMotion = consts.userPrefersReducedMotion()
      const userSetting = userStore.shouldPauseConnectionDirections
      const isInteracting = globalStore.getIsInteractingWithItem
      // pause while the window or tab is inactive to reduce idle cpu and gpu use
      const windowIsActive = !document.hidden && document.hasFocus()
      const shouldPause = !windowIsActive || prefersReducedMotion || userSetting || isInteracting
      if (shouldPause) {
        this.pauseConnectionDirections()
      } else {
        this.unpauseConnectionDirections()
      }
    },

    // inbox

    async updateInboxCache () {
      const globalStore = useGlobalStore()
      const apiStore = useApiStore()
      const userStore = useUserStore()
      const isSignedIn = userStore.getUserIsSignedIn
      const isOffline = !globalStore.isOnline
      if (!isSignedIn) { return }
      if (isOffline) { return }
      const inbox = await apiStore.getUserInboxSpace()
      await cache.saveSpace(inbox)
    }

  }
})
