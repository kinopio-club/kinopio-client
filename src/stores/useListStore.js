import { nextTick } from 'vue'
import { defineStore } from 'pinia'
import { useConnectionStore } from '@/stores/useConnectionStore'
import { useCardStore } from '@/stores/useCardStore'
import { useBoxStore } from '@/stores/useBoxStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'
import { useApiStore } from '@/stores/useApiStore'
import { useBroadcastStore } from '@/stores/useBroadcastStore'
import { useGlobalStore } from '@/stores/useGlobalStore'

import utils from '@/utils.js'
import consts from '@/consts.js'
import cache from '@/cache.js'

import { nanoid } from 'nanoid'
import randomColor from 'randomcolor'
import last from 'lodash-es/last'
import uniq from 'lodash/uniq'

export const useListStore = defineStore('lists', {
  state: () => ({
    byId: {},
    allIds: [],
    listSnapGuides: {}, // { listId, listPositionIndex, cards }
    listChildPlaceholders: {}, // { listId: [ card{ id, x, y, height }, {..}] }
    listIdsRemoving: [] // lists animating out before being removed
  }),

  getters: {
    // getters take no params, and are invoked like object properties
    // blankStore.getAllLists
    getAllLists () {
      const lists = this.allIds.map(id => this.byId[id])
      return lists.filter(list => Boolean(list))
    },
    getListsSelected () {
      const globalStore = useGlobalStore()
      let ids = globalStore.multipleListsSelectedIds
      if (!ids.length) {
        ids = [globalStore.currentDraggingListId]
      }
      ids = ids.filter(id => Boolean(id))
      const lists = ids.map(id => this.byId[id])
      return lists
    },
    getCurrentDraggingList () {
      const globalStore = useGlobalStore()
      const listId = globalStore.currentDraggingListId
      return this.getList(listId)
    },
    getListColors () {
      const lists = this.getAllLists
      const colors = lists.map(list => list.color)
      return uniq(colors)
    },
    getListsResizing () {
      const globalStore = useGlobalStore()
      const ids = globalStore.currentUserIsResizingListIds
      const lists = ids.map(id => this.byId[id])
      return lists
    },
    getListsNearLeftEdge () {
      const lists = this.getAllLists
      return lists.filter(list => {
        return list.x <= consts.edgeThreshold
      })
    },
    getListsNearTopEdge () {
      const lists = this.getAllLists
      return lists.filter(list => {
        return list.y <= consts.edgeThreshold
      })
    },
    getCollapsedLists () {
      const lists = this.getAllLists
      return lists.filter(list => {
        return list.isCollapsed
      })
    },
    getListsIsNotLocked () {
      const lists = this.getAllLists
      return lists.filter(list => !list.isLocked)
    },
    getListHighestZ () {
      const lists = this.getAllLists
      return utils.highestItemZ(lists)
    }
  },

  actions: {

    getList (id) {
      return this.byId[id]
    },
    getListsSelectableInViewport () {
      const elements = document.querySelectorAll('.list')
      let lists = []
      elements.forEach(list => {
        if (list.dataset.isVisibleInViewport === 'false') { return }
        if (list.dataset.isLocked === 'true') { return }
        lists.push(list)
      })
      lists = lists.map(list => this.getList(list.dataset.listId))
      return lists.filter(list => Boolean(list))
    },

    // subscribe triggers

    triggerCreateList (updates) {},
    triggerClearShouldPreventNextListInfoButton () {},

    // init

    initializeLists (lists = []) {
      const byId = {}
      const allIds = []
      lists.forEach(list => {
        byId[list.id] = list
        allIds.push(list.id)
      })
      this.byId = byId
      this.allIds = allIds
    },
    updateListsShouldUpdateList () {
      const cardStore = useCardStore()
      const lists = this.getAllLists
      lists.forEach(list => {
        if (list.shouldUpdateList) {
          cardStore.updateCardPositionsInList(list)
          this.updateListDimensions(list)
        }
      })
    },
    initializeRemoteLists (remoteLists = []) {
      const localLists = utils.clone(this.getAllLists)
      const { updateItems, addItems, removeItems } = utils.syncItems(remoteLists, localLists)
      console.info('🎑 remote lists', { updateItems, addItems, removeItems })
      this.updateListsState(updateItems)
      addItems.forEach(list => this.addListToState(list))
      const ids = removeItems.map(list => list.id)
      this.removeListsFromState(ids)
      this.updateListsShouldUpdateList()
      this.updateListsDimensions()
    },
    updateListsDimensions () {
      const lists = this.getAllLists
      lists.forEach(list => this.updateListDimensions(list))
    },

    // create

    normalizeNewList (list) {
      const globalStore = useGlobalStore()
      const userStore = useUserStore()
      const spaceStore = useSpaceStore()
      const { id, color, x, y, name, resizeWidth, spaceId, z, isCollapsed, isLocked } = list
      const defaultListWidth = userStore.cardSettingsCardWrapWidth
      const zoom = globalStore.getSpaceCounterZoomDecimal
      const count = this.allIds.length
      list.id = id || nanoid()
      list.color = color || randomColor({ luminosity: 'dark' })
      list.y = Math.max(y, consts.minItemXY)
      list.resizeWidth = resizeWidth || defaultListWidth || consts.minListWidth
      list.height = consts.listEmptyHeight
      list.isCollapsed = Boolean(isCollapsed)
      list.isLocked = Boolean(isLocked)
      list.z = z || 0
      list.name = name || ''
      list.userId = userStore.id
      list.spaceId = spaceId || spaceStore.id
      list.frameId = 0
      list.createdAt = new Date().toISOString()
      return list
    },
    addListToState (list) {
      this.byId[list.id] = list
      this.allIds.push(list.id)
    },
    async createList ({ list = {}, isResizing }) {
      const globalStore = useGlobalStore()
      const apiStore = useApiStore()
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      if (!userStore.getUserIsSpaceMember) { return }
      list = this.normalizeNewList(list)
      this.addListToState(list)
      this.triggerCreateList(list)
      if (list.isFromBroadcast) { return }
      broadcastStore.update({ updates: list, store: 'listStore', action: 'addListToState' })
      if (isResizing) {
        globalStore.currentUserIsResizingList = true
        globalStore.currentUserIsResizingListIds = [list.id]
      }
      await apiStore.addToQueue({ name: 'createList', body: list })
    },

    // snap

    updateShouldSnapBackToList () {
      const globalStore = useGlobalStore()
      const cardStore = useCardStore()
      const card = cardStore.getCurrentDraggingCard
      if (!card) { return }
      if (!card.listId) { return }
      const list = this.getList(card.listId)
      if (!list) { return }
      const cardIsInsideList = utils.isNormalizedRectAInsideRectB(card, list)
      globalStore.shouldSnapBackToList = cardIsInsideList
    },
    updateListSnapGuides (cards) {
      const globalStore = useGlobalStore()
      const cardStore = useCardStore()
      if (globalStore.preventItemSnapping) { return }
      if (!globalStore.currentUserIsDraggingCard) { return }
      if (globalStore.shouldSnapAlign) { return }
      this.updateShouldSnapBackToList()
      if (globalStore.multipleListsSelectedIds.length) {
        this.listSnapGuides = {}
        return
      }
      const card = cardStore.getCurrentDraggingCard
      const lists = this.getAllLists
      const list = lists.find(listRect => {
        // if list has cards, list height is list-info only
        listRect = utils.clone(listRect)
        const isListCards = cardStore.getCardsByList(listRect.id)
        if (isListCards.length) {
          listRect.height = consts.listInfoHeight
        }
        // is card in list rect
        return utils.isNormalizedRectAInsideRectB(card, listRect)
      })
      // no snap
      if (!list) {
        this.listSnapGuides = {}
        return
      }
      // snap to list card
      this.listSnapGuides = { listId: list.id, cards }
      const listCards = cardStore.getCardsByList(list.id)
      const listCardIds = listCards.map(listCard => listCard.id)
      if (!listCards.length) { return }
      const isSnappingToListCard = cardStore.cardSnapGuides.find(item => listCardIds.includes(item.target.id))
      if (isSnappingToListCard) { return }
      // snap to list (prepend)
      const listCard = listCards[0]
      cardStore.cardSnapGuides = [{
        item: card,
        side: 'top',
        target: listCard
      }]
    },

    // update

    updateListsState (updates) {
      const connectionStore = useConnectionStore()
      updates.forEach(update => {
        this.byId[update.id] = {
          ...this.byId[update.id],
          ...update
        }
      })
      const ids = updates.map(update => update.id)
      connectionStore.updateConnectionPathsByItemIds(ids)
    },
    async updateLists (updates) {
      const apiStore = useApiStore()
      const userStore = useUserStore()
      const spaceStore = useSpaceStore()
      const broadcastStore = useBroadcastStore()
      if (!userStore.getUserCanEditSpace) { return }
      if (!updates.length) { return }
      this.updateListsState(updates)
      broadcastStore.update({ updates, store: 'listStore', action: 'updateListsState' })
      for (const list of updates) {
        await apiStore.addToQueue({ name: 'updateList', body: list })
      }
      await cache.updateSpace('lists', this.getAllLists, spaceStore.id)
    },
    updateList (update) {
      this.updateLists([update])
    },
    moveListChildPlaceholders (list, delta) {
      let cards = this.listChildPlaceholders[list.id]
      if (!cards) { return }
      cards = cards.map(card => {
        card.x = Math.round(card.x + delta.x)
        card.y = Math.round(card.y + delta.y)
        return card
      })
      this.listChildPlaceholders[list.id] = cards
    },
    checkIfShouldSnapAlignLists (listIds) {
      listIds = listIds.filter(id => Boolean(id))
      const updates = listIds.map(id => {
        const list = this.getList(id)
        const update = {
          id,
          xDisplay: undefined,
          yDisplay: undefined
        }
        if (list.shouldSnapAlignToXDisplay && list.xDisplay) {
          update.x = list.xDisplay
        }
        if (list.shouldSnapAlignToYDisplay && list.yDisplay) {
          update.y = list.yDisplay
        }
        return update
      })
      this.updateLists(updates)
    },
    updateSnapAlignListsCardsDisplay (lists) {
      const cardStore = useCardStore()
      const cardDisplayPositions = []
      for (const list of lists) {
        const listCards = cardStore.getCardsByList(list.id)
        for (const card of listCards) {
          let xDisplay = null
          let yDisplay = null
          if (list.xDisplay) {
            xDisplay = list.xDisplay + (card.x - list.x)
          }
          if (list.yDisplay) {
            yDisplay = list.yDisplay + (card.y - list.y)
          }
          cardDisplayPositions.push({ id: card.id, xDisplay, yDisplay })
        }
      }
      if (cardDisplayPositions.length) {
        cardStore.updateCardsState(cardDisplayPositions)
      }
    },
    moveLists ({ endCursor, prevCursor, delta, lists }) {
      const globalStore = useGlobalStore()
      const spaceStore = useSpaceStore()
      const boxStore = useBoxStore()
      const zoom = globalStore.getSpaceCounterZoomDecimal
      if ((!endCursor || !prevCursor) && !delta) { return }
      delta = delta || {
        x: endCursor.x - prevCursor.x,
        y: endCursor.y - prevCursor.y
      }
      delta = {
        x: delta.x * zoom,
        y: delta.y * zoom
      }
      lists = lists || this.getListsSelected
      lists = lists.filter(list => !list.isLocked) // lists can be locked while selected
      lists = lists.map(list => {
        this.moveListChildPlaceholders(list, delta)
        let x = Math.round(list.x + delta.x)
        x = Math.max(0, x)
        let y = Math.round(list.y + delta.y)
        y = Math.max(0, y)
        globalStore.updateMultipleListIdsWereDraggedToEdge(list, x, y)
        return {
          id: list.id,
          x,
          y,
          resizeWidth: list.resizeWidth,
          height: list.height
        }
      })
      lists = globalStore.moveItemsUpdateSnapAlignDisplayPosition(lists, { itemType: 'list', delta })
      this.updateLists(lists)
      this.updateSnapAlignListsCardsDisplay(lists)
      globalStore.listsWereDragged = true
      if (endCursor && globalStore.getInteractingWithItemType === 'list' && spaceStore.cardShouldSnap) {
        const snapItems = lists.map(list => {
          const isCollapsed = this.getList(list.id)?.isCollapsed
          if (!isCollapsed) { return list }
          return { ...list, height: consts.listInfoHeight }
        })
        boxStore.updateBoxSnapGuides({ items: snapItems, isChildren: true, cursor: endCursor })
      }
      globalStore.updateItemSnapAlignGuides()
      // lists = lists.map(list => this.getList(list.id))
      // boxStore.updateListSnapGuides({ items: lists, isLists: true, cursor: endCursor })
    },

    // position

    clearAllListsZ () {
      const lists = this.getAllLists
      const updates = lists.map(list => {
        return {
          id: list.id,
          z: 0
        }
      })
      this.updateLists(updates)
    },
    incrementListZ (id) {
      // highest z
      const lists = this.getAllLists
      let highestZ = this.getListHighestZ
      const maxInt = consts.maxItemZ
      if (highestZ > maxInt) {
        this.clearAllListsZ()
        highestZ = 1
      }
      const update = {
        id,
        z: highestZ + 1
      }
      this.updateList(update)
    },
    updateListDimensions (list, cards) {
      const cardStore = useCardStore()
      if (!list) { return }
      cards = cards || cardStore.getCardsByList(list.id)
      let height = consts.listEmptyHeight
      // list has cards
      if (cards.length) {
        const card = last(cards)
        const listInfoBottomOffset = 26
        height = (card.y - list.y) + card.height + consts.listPadding + listInfoBottomOffset
      }
      // called whenever a list scrolls into view, so skip unchanged updates, which would save, broadcast, and re-render placeholders
      if (list.height !== height) {
        this.updateList({
          id: list.id,
          height
        })
      }
      const placeholders = this.listChildPlaceholders[list.id]
      const placeholdersAreUnchanged = placeholders && placeholders.length === cards.length && placeholders.every((placeholder, index) => placeholder === cards[index])
      if (placeholdersAreUnchanged) { return }
      this.listChildPlaceholders[list.id] = cards
    },
    selectItemsInSelectedLists () {
      const globalStore = useGlobalStore()
      const cardStore = useCardStore()
      const lists = this.getListsSelected.filter(list => !list.isLocked)
      let cards = []
      lists.forEach(list => {
        const listCards = cardStore.getCardsByList(list.id)
        cards = cards.concat(listCards)
      })
      const isMultipleListsSelected = Boolean(globalStore.multipleListsSelectedIds.length)
      const cardIds = cards.map(card => card.id)
      globalStore.addMultipleToMultipleCardsSelected(cardIds)
      if (!isMultipleListsSelected) {
        globalStore.preventMultipleSelectedActionsIsVisible = true
      }
    },

    // resize

    async resizeListChildCards (list, width) {
      const cardStore = useCardStore()
      const globalStore = useGlobalStore()
      // child width
      let childWidth = utils.listChildWidth(width)
      const minChildWidth = utils.listChildWidth(consts.minListWidth)
      childWidth = Math.max(minChildWidth, childWidth)
      // update cards
      let cards = cardStore.getCardsByList(list.id)
      cards = cards.map(card => {
        return {
          id: card.id,
          resizeWidth: childWidth,
          width: childWidth
        }
      })
      await cardStore.updateCards(cards)
      const cardIds = cards.map(card => card.id)
      await cardStore.updateCardsDimensions(cardIds)
      list = this.getList(list.id)
      cardStore.updateCardPositionsInList(list)
      globalStore.clearAllSelected()
    },
    async resizeLists (ids, delta) {
      const globalStore = useGlobalStore()
      globalStore.currentUserIsResizingList = true
      globalStore.currentUserIsResizingListIds = ids
      for (const id of ids) {
        const rect = utils.listElementDimensions({ id })
        let width = rect.width
        width = width + delta.x
        width = Math.max(width, consts.minListWidth)
        const list = { id, resizeWidth: width }
        this.updateList(list)
        this.resizeListChildCards(list, width)
      }
    },
    async clearResizeLists (id) {
      const globalStore = useGlobalStore()
      const userStore = useUserStore()
      const width = userStore.cardSettingsCardWrapWidth
      await nextTick()
      const ids = uniq(globalStore.multipleListsSelectedIds.concat([id]))
      for (const id of ids) {
        const list = this.getList(id)
        this.updateList({
          id,
          resizeWidth: width
        })
        this.resizeListChildCards(list, width)
      }
    },

    // list details

    showListDetails (id) {
      const globalStore = useGlobalStore()
      globalStore.updateListDetailsIsVisibleForListId(id)
    },

    // remove

    removeListsBroadcast ({ ids }) {
      const cardStore = useCardStore()
      cardStore.removeCardsFromListsByLists(ids)
      this.removeListsFromState(ids)
    },
    removeListsFromState (ids) {
      for (const id of ids) {
        const idIndex = this.allIds.indexOf(id)
        this.allIds.splice(idIndex, 1)
        delete this.byId[id]
      }
    },
    async removeLists (ids = []) {
      const apiStore = useApiStore()
      const userStore = useUserStore()
      const cardStore = useCardStore()
      const spaceStore = useSpaceStore()
      const broadcastStore = useBroadcastStore()
      const canEditSpace = userStore.getUserIsSpaceMember
      if (!canEditSpace) { return }
      // update cards
      cardStore.removeCardsFromListsByLists(ids)
      // remove lists
      for (const id of ids) {
        const list = this.getList(id)
        await apiStore.addToQueue({ name: 'removeList', body: list })
      }
      this.removeListsFromState(ids)
      broadcastStore.update({ updates: { ids }, store: 'listStore', action: 'removeListsBroadcast' })
      await cache.updateSpace('lists', this.getAllLists, spaceStore.id)
      await nextTick()
      const connectionStore = useConnectionStore()
      connectionStore.removeConnectionsFromItems(ids)
    },
    async removeList (id) {
      await this.removeLists([id])
    },
    async removeAccidentalLists (ids) {
      const cardStore = useCardStore()
      const maxListAge = 10 * 1000 // 10s
      ids = ids.filter(id => {
        const list = this.getList(id)
        if (!list?.createdAt) { return false }
        const listAge = Date.now() - new Date(list.createdAt).getTime()
        const listCards = cardStore.getCardsByList(id)
        return listAge < maxListAge && listCards.length <= 1
      })
      if (!ids.length) { return }
      // animate fade-out, then remove list
      const duration = 200 // matches .list-fade-out
      this.listIdsRemoving = this.listIdsRemoving.concat(ids)
      const prevHeights = ids.map(id => {
        return { id, height: this.getList(id).height }
      })
      this.updateListsState(prevHeights) // keep list size while animating
      await new Promise(resolve => setTimeout(resolve, duration))
      this.listIdsRemoving = this.listIdsRemoving.filter(id => !ids.includes(id))
      ids = ids.filter(id => Boolean(this.getList(id)))
      await this.removeLists(ids)
    }
  }
})
