import { nextTick, markRaw } from 'vue'
import { defineStore } from 'pinia'
import { useConnectionStore } from '@/stores/useConnectionStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'
import { useCardStore } from '@/stores/useCardStore'
import { useBoxStore } from '@/stores/useBoxStore'
import { useLineStore } from '@/stores/useLineStore'
import { useListStore } from '@/stores/useListStore'
import { useApiStore } from '@/stores/useApiStore'
import { useBroadcastStore } from '@/stores/useBroadcastStore'

import utils from '@/utils.js'
import consts from '@/consts.js'
import cache from '@/cache.js'
import postMessage from '@/postMessage.js'
import { jumpNearScrollTarget } from '@/composables/useScrollJump.js'

import { nanoid } from 'nanoid'
import uniqBy from 'lodash-es/uniqBy'
import uniq from 'lodash-es/uniq'
import last from 'lodash-es/last'
import dayjs from 'dayjs'
import { colord } from 'colord'

export const useGlobalStore = defineStore('global', {
  state: () => ({
    pageHeight: 0,
    pageWidth: 0,
    viewportHeight: 0,
    viewportWidth: 0,
    isOnline: true,
    shouldHideConnectionOutline: false,
    stripeIsLoaded: false,
    shouldHideFooter: false,
    shouldExplicitlyHideFooter: false,
    isTouchDevice: false,
    prevCursorPosition: { x: 0, y: 0 },
    currentSpacePath: '/',
    webfontIsLoaded: false,
    userHasScrolled: false,
    shouldPreventNextEnterKey: false,
    isEmbedMode: false,
    isAddPage: false,
    isSpacePage: false,
    isPresentationMode: false,
    isCommentMode: false,
    disableViewportOptimizations: false,
    pricingIsVisible: false,
    userSettingsIsVisible: false,
    offlineIsVisible: false,
    isFadingOutDuringTouch: false,
    prevSpaceIdInSession: '',
    outsideSpaceBackgroundColor: '',
    groupsIsVisible: false,
    dateImageUrl: null,
    currentSpaceIsUnavailableOffline: false,
    cardVotes: new Map(),
    spaceComponentIsMounted: false,

    // modal dialogs
    moderatorActionsIsVisible: false,
    changelogIsVisible: false,

    // zoom and scroll
    spaceZoomPercent: consts.spaceZoom.default,
    spaceZoomOffset: { x: 0, y: 0 }, // above and left outside space
    isPinchZooming: false,
    isMultiTouchGesture: false,
    touchIsStoppingMomentum: false,
    isTouchScrolling: false,
    isMomentumScrolling: false, // after a touch pan, until the momentum stops

    // community spaces
    exploreSpaces: [],
    followingSpaces: [],
    everyoneSpaces: [],

    // search
    searchIsVisible: false,
    search: '',
    searchResultsCardIds: [],
    previousResultItem: {},

    // update password
    passwordResetToken: '',
    passwordResetIsVisible: false,

    // services
    importArenaChannelIsVisible: false,
    isAuthenticatingWithArena: false,

    // current user state
    currentUserIsDrawingConnection: false,
    currentUserIsPaintSelecting: false,
    currentUserIsPaintSelectingLocked: false,
    currentUserIsConnectingLocked: false,
    currentUserIsDraggingCard: false,
    currentUserIsDraggingDuplicateItem: false,
    currentUserIsHoveringOverConnectionId: '',
    currentUserIsHoveringOverCardId: '',
    currentUserIsHoveringOverBoxId: '',
    currentUserIsHoveringOverListId: '',
    currentUserIsHoveringOverCheckboxCardId: '',
    currentUserIsHoveringOverConnectorItemId: '',
    currentUserIsHoveringOverButtonCardId: '',
    currentUserIsPanningReady: false,
    currentUserIsPanning: false,
    currentUserToolbar: 'card', // card, box, drawing, line, list
    currentUserIsDraggingConnectionIdLabel: '',
    currentUserIsDraggingConnectionIdPath: '',
    clipboardData: {}, // for copy paste kinopio items
    shouldCancelNextMouseUpInteraction: false,
    currentUserIsDrawing: false,
    currentUserIsResizingCardDetails: false,
    currentUserIsResizingSidebar: false,
    userNotifications: [],
    currentUserAffiliatePromoCode: '',
    lastInteractedConnectionColor: '',

    // sidebar state
    sidebarTodosItemsBySpace: undefined,
    sidebarAtUserMentionsItemsBySpace: undefined,
    sidebarAtDateMentionsItemsBySpace: undefined,
    sidebarScopeIsCurrentSpace: false,
    sidebarTodosFilters: {
      shouldShowCompleted: false,
      shouldShowAtUserMentionOnly: false
    },

    // drawing
    drawingEraserIsActive: false,
    drawingStrokeColors: [],
    currentDrawingStrokes: markRaw([]), // markRaw because large static data

    // box-selecting
    currentUserIsBoxSelecting: false,
    currentUserBoxSelectStart: {},
    currentUserBoxSelectMove: {},
    remoteUserBoxSelectStyles: [],
    remotePreviousUserBoxSelectStyles: [],

    // boxes
    boxDetailsIsVisibleForBoxId: '',
    multipleBoxesSelectedIds: [],
    currentBoxIsNew: false,
    remoteBoxDetailsVisible: [],
    boxIsSnappingTransition: false,
    // resizing boxes
    currentUserIsResizingBox: false,
    currentUserIsResizingBoxIds: [],
    currentUserResizingBoxCorner: 'bottom-right', // 'bottom-right' or 'top-right'
    remoteUserResizingBoxes: [],
    // dragging boxes
    currentDraggingBoxId: '',
    boxesWereDragged: false,
    currentUserIsDraggingBox: false,
    currentUserIsDraggingBoxIds: [],
    remoteBoxesDragging: [],
    preventDraggedBoxFromShowingDetails: false,

    // cards
    shouldExplicitlyRenderCardIds: {},
    shouldAddCard: false,
    cardDetailsIsVisibleForCardId: '',
    parentCardId: '',
    childCardId: '',
    remoteCardDetailsVisible: [],
    preventCardDetailsOpeningAnimation: true,
    multipleCardsSelectedIds: [],
    iframeIsVisibleForCardId: '',
    focusOnItemId: '',
    // resizing card
    currentUserIsResizingCard: false,
    currentUserIsResizingCardIds: [],
    currentUserResizingCardDimension: '', // 'width' or 'truncateHeight'
    remoteUserResizingCards: [],
    // tilting card
    currentUserIsTiltingCard: false,
    currentUserIsTiltingCardIds: [],
    remoteUserTiltingCards: [],
    // dragging cards
    currentDraggingCardId: '',
    remoteCardsDragging: [],
    remoteUploadDraggedOverCards: [],
    preventDraggedCardFromShowingDetails: false,
    triggeredTouchCardDragPosition: {},
    cardsWereDragged: false,
    // user details
    userDetailsIsVisible: false,
    userDetailsPosition: {}, // x, y, shouldIgnoreZoom
    userDetailsUser: {},

    // lines
    lineDetailsIsVisibleForLineId: '',
    multipleLinesSelectedIds: [],
    remoteLineDetailsVisible: [],

    // drawing strokes
    multipleDrawingStrokesSelectedIds: [],
    // dragging lines
    currentDraggingLineId: '',
    linesWereDragged: false,
    currentUserIsDraggingLine: false,
    currentUserIsDraggingLineIds: [],
    remoteLinesDragging: [],
    preventDraggedLineFromShowingDetails: false,

    // lists
    listDetailsIsVisibleForListId: '',
    multipleListsSelectedIds: [],
    remoteListDetailsVisible: [],
    currentListIsNew: false,
    // dragging lists
    currentDraggingListId: '',
    listsWereDragged: false,
    currentUserIsDraggingList: false,
    currentUserIsDraggingListIds: [],
    remoteListsDragging: [],
    preventDraggedListFromShowingDetails: false,
    multipleListIdsWereDraggedToEdge: [],
    // resizing lists
    currentUserIsResizingList: false,
    currentUserIsResizingListIds: [],
    remoteUserResizingLists: [],

    // draggingItems
    shouldSnapAlign: false,
    preventItemSnapping: false,
    shouldSnapBackToList: false,

    // multiple selection
    multipleSelectedActionsIsVisible: false,
    preventMultipleSelectedActionsIsVisible: false,
    multipleSelectedActionsPosition: {},
    previousMultipleCardsSelectedIds: [],
    previousMultipleConnectionsSelectedIds: [],
    remoteCardsSelected: [], // [{ cardId, userId }, …]
    remoteConnectionsSelected: [], // [{ connectionId, userId }, …]
    remoteBoxesSelected: [], // [{ boxId, userId }, …]
    remoteLinesSelected: [], // [{ lineId, userId }, …]
    remoteListsSelected: [], // [{ listId, userId }, …]
    remoteDrawingStrokesSelected: [], // [{ strokeId, userId }, …]
    multipleConnectionsSelectedIds: [],
    isSelectingX: false,
    isSelectingY: false,
    multipleCardsSelectedIdsToLoad: [],
    multipleConnectionsSelectedIdsToLoad: [],
    multipleBoxesSelectedIdsToLoad: [],
    multipleListsSelectedIdsToLoad: [],
    multipleLinesSelectedIdsToLoad: [],
    currentUserIsDraggingMultipleSelectedActionsDialog: false,

    // connections
    currentConnectionStartItemIds: [],
    currentConnectionSuccess: {},
    currentConnectionCursorStart: {},
    connectionDetailsPosition: {}, // x, y, pageX, pageY
    connectionDetailsIsVisibleForConnectionId: '',
    currentConnectionColor: '',
    remoteConnectionDetailsVisible: [],
    remoteCurrentConnections: [],
    currentItemConnections: [],
    // connection labels
    remoteUserDraggingConnectionLabel: [],

    // tags
    tagDetailsIsVisible: false,
    tagDetailsIsVisibleFromTagList: false,
    tagDetailsPosition: {}, // x, y
    tagDetailsPositionShouldUpdate: false,
    currentSelectedTag: {},
    tags: [],

    // other items (links)
    otherCardDetailsIsVisible: false,
    otherItemDetailsPosition: {}, // x, y
    currentSelectedOtherItem: {},

    // pinned dialogs
    spaceDetailsIsPinned: false,
    sidebarIsPinned: false,
    tocIsPinned: false,
    searchIsPinned: false,
    userSettingsIsPinned: false,

    // loading
    isLoadingSpace: false,
    isLoadingOtherItems: false,
    spaceUrlToLoad: '',
    groupIdPageToLoad: null,
    groupToJoinOnLoad: null, // { groupId, collaboratorKey }
    spaceReadOnlyKey: {}, //  { spaceId, key }
    spaceCollaboratorKeys: [],
    remotePendingUploads: [],
    isLoadingFavorites: false,
    loadSpaceFocusOnItemId: '',
    loadNewSpace: false,
    urlPreviewLoadingForCardIds: [],
    loadInboxSpace: false,
    shouldResetDimensionsOnLoad: false,
    isLoadingGroups: false,
    // loading broadcast
    isConnectingToBroadcast: false,
    isJoiningSpace: false,

    // notifications
    notifications: [],
    notifySpaceNotFound: false,
    notifyConnectionError: false,
    notifyConnectionErrorName: '',
    notifyServerCouldNotSave: false,
    notifyServerUnresponsive: false,
    notifySpaceIsRemoved: false,
    notifyCurrentSpaceIsNowRemoved: false,
    notifySignUpToEditSpace: false,
    notifySignUpToJoinGroup: false,
    notifyCardsCreatedIsNearLimit: false,
    notifyCardsCreatedIsOverLimit: false,
    notifyMoveOrCopyToSpace: false,
    notifyMoveOrCopyToSpaceDetails: {},
    hasNotifiedPressAndHoldToDrag: false,
    notifySpaceIsHidden: false,
    notifyThanksForDonating: false,
    notifyThanksForUpgrading: false,
    notifyAffiliatePromo: false,
    shouldNotifyIsJoiningGroup: false,
    notifyIsJoiningGroup: false,
    notifyIsDuplicatingSpace: false,
    itemSnappingIsReady: false,
    itemSnappingIsWaiting: false,
    notifySpaceOutOfSync: false,
    desktopUpdateStatus: null, // { state, version, percent } from the desktop app
    desktopUpdateStatusIsVisible: false,

    // notifications with position
    notificationsWithPosition: [],

    // filters
    filteredConnectionColors: [],
    filteredBoxIds: [],
    filteredFrameIds: [],
    filteredTagNames: [],
    spaceListFilterInfo: {},

    // session data
    otherUsers: {}, // keyed by user id, { id, name color }
    otherItems: { spaces: [], cards: [] },
    sendingQueue: [],
    currentUserIsInvitedButCannotEditCurrentSpace: false,
    moderatorIsLoadingRestartServer: false,
    sessionDate: 0,

    // codeblocks
    codeLanguagePickerIsVisible: false,
    codeLanguagePickerPosition: {}, // x, y
    codeLanguagePickerCardId: '',

    // snap guide lines
    itemSnapAlignGuides: {} // x, y
  }),
  getters: {
    getGlobalAllState () {
      return { ...this.$state }
    },
    getNewCardColor () {
      const userStore = useUserStore()
      const spaceStore = useSpaceStore()
      return spaceStore.userNewCardColor || userStore.newCardColor
    },
    getSpaceZoomDecimal () {
      return this.spaceZoomPercent / 100
    },
    getSpaceCounterZoomDecimal () {
      return 1 / this.getSpaceZoomDecimal
    },
    getViewportObserverRootMargin () {
      // while pinching, render only what is actually on screen
      if (this.isPinchZooming) { return '0%' }
      // otherwise shrink the intersection observer margin as the space zooms out
      const zoom = Math.min(this.getSpaceZoomDecimal, 1)
      const margin = Math.round(consts.viewportObserverMaxRootMarginPercent * zoom)
      return `${margin}%`
    },
    getMediaZoomLevel () {
      // stepped so images aren't re-requested on every zoom change
      const zoom = this.getSpaceZoomDecimal
      const level = consts.mediaZoomLevels.find(level => level >= zoom)
      if (!level) { return 1 }
      return level
    },
    getIsTouchDevice () {
      return this.isTouchDevice || utils.isMobile() || consts.isSecureAppContext
    },
    getIsTouchMoving () {
      return this.isTouchScrolling || this.isPinchZooming || this.isMomentumScrolling
    },
    getZoomTransform () {
      const zoom = this.getSpaceZoomDecimal
      const offset = this.spaceZoomOffset
      return `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`
    },
    getIsInteractingWithItem () {
      return (
        this.getIsResizingItem ||
        this.currentUserIsDraggingCard ||
        this.currentUserIsDrawingConnection ||
        this.currentUserIsDraggingBox ||
        this.currentUserIsDraggingList ||
        this.currentUserIsDraggingMultipleSelectedActionsDialog
      )
    },
    getIsDraggingItem () {
      return (
        this.currentUserIsDraggingCard ||
        this.currentUserIsDraggingBox ||
        this.currentUserIsDraggingList ||
        this.currentUserIsDraggingLine
      )
    },
    getIsInteractingWithConnection () {
      return this.currentUserIsDraggingConnectionIdPath || this.currentUserIsDraggingConnectionIdLabel
    },
    getInteractingWithItemType () {
      if (this.currentUserIsDraggingCard) {
        return 'card'
      } else if (this.currentUserIsDrawingConnection) {
        return 'connection'
      } else if (this.currentUserIsDraggingBox) {
        return 'box'
      } else if (this.currentUserIsDraggingList) {
        return 'list'
      }
    },
    getCurrentDraggingItem () {
      const cardStore = useCardStore()
      const boxStore = useBoxStore()
      const listStore = useListStore()
      if (this.currentUserIsDraggingCard) {
        return cardStore.getCurrentDraggingCard
      } else if (this.currentUserIsDraggingBox) {
        return boxStore.getCurrentDraggingBox
      } else if (this.currentUserIsDraggingList) {
        return listStore.getCurrentDraggingList
      }
    },
    getIsResizingItem () {
      return (
        this.currentUserIsResizingCard ||
        this.currentUserIsResizingBox ||
        this.currentUserIsResizingList
      )
    },
    getMultipleItemsSelected () {
      return [
        ...this.multipleCardsSelectedIds,
        ...this.multipleConnectionsSelectedIds,
        ...this.multipleBoxesSelectedIds,
        ...this.multipleLinesSelectedIds,
        ...this.multipleListsSelectedIds
      ]
    },
    getIsMultipleItemsSelected () {
      return Boolean(this.getMultipleItemsSelected.length)
    },
    getDateImageUrl () {
      if (this.dateImageUrl) {
        return this.dateImageUrl
      } else {
        const date = dayjs().format('MM-DD-YYYY') // 11-19-2024
        return `${consts.cdnHost}/date/${date}.jpg` // https://cdn.kinopio.club/date/11-19-24.jpg
      }
    },
    getToolbarIsDrawing () {
      return this.currentUserToolbar === 'drawing'
    },
    getToolbarIsBox () {
      return this.currentUserToolbar === 'box'
    },
    getToolbarIsList () {
      return this.currentUserToolbar === 'list'
    },
    getToolbarIsLine () {
      return this.currentUserToolbar === 'line'
    },
    getTags () {
      const spaceStore = useSpaceStore()
      const tags = spaceStore.tags.concat(this.tags)
      return uniqBy(tags, 'name')
    },
    getOtherUsers () {
      return Object.values(this.otherUsers)
    }
  },

  actions: {
    getWindowScrollWithSpaceOffset () {
      const scroll = { x: window.scrollX, y: window.scrollY }
      return utils.updatePositionWithSpaceOffset(scroll)
    },
    getSpacePositionInPage ({ x, y }) {
      const zoom = this.getSpaceZoomDecimal
      const offset = this.spaceZoomOffset
      return {
        x: offset.x + (x * zoom),
        y: offset.y + (y * zoom)
      }
    },
    getShouldScrollAtEdges (event) {
      let isPaintSelecting
      if (event.touches) {
        isPaintSelecting = this.currentUserIsPaintSelectingLocked
      } else {
        isPaintSelecting = this.currentUserIsPaintSelecting
      }
      const isDrawingConnection = this.currentUserIsDrawingConnection
      const isDraggingCard = this.currentUserIsDraggingCard
      const isDraggingBox = this.currentUserIsDraggingBox
      const isDraggingLine = this.currentUserIsDraggingLine
      const isDraggingList = this.currentUserIsDraggingList
      const isResizingBox = this.currentUserIsResizingBox
      return isPaintSelecting || isDrawingConnection || isDraggingCard || isDraggingBox || isDraggingLine || isDraggingList || isResizingBox
    },
    getOtherUserById (userId) {
      return this.otherUsers[userId]
    },
    getOtherSpaceById (spaceId) {
      const otherSpaces = this.otherItems.spaces.filter(Boolean)
      const space = otherSpaces.find(otherSpace => otherSpace.id === spaceId)
      return space
    },
    getOtherCardById (cardId) {
      const cardStore = useCardStore()
      const otherCards = this.otherItems.cards.filter(Boolean)
      const card = otherCards.find(otherCard => otherCard.id === cardId)
      if (card?.backgroundColor) {
        card.backgroundColor = cardStore.normalizeCardBackgroundColor(card.backgroundColor)
      }
      return card
    },
    getNewTag ({ name, defaultColor, cardId, spaceId }) {
      let color
      const allTags = this.tags
      const existingTag = allTags.find(tag => tag.name === name)
      if (existingTag) {
        color = existingTag.color
      }
      return {
        name,
        id: nanoid(),
        color: color || defaultColor,
        cardId,
        spaceId
      }
    },
    touchIsTap (event, touchStartPosition) {
      if (this.isMultiTouchGesture) { return }
      if (this.touchIsStoppingMomentum) { return }
      return utils.touchIsNearPosition(event, touchStartPosition)
    },
    updateSpaceBorderRadiusStyles (styles) {
      const isZoomed = this.spaceZoomPercent !== consts.spaceZoom.default
      const isMobile = consts.isSecureAppContext || utils.isMobile()
      const radius = parseInt(utils.cssVariable('entity-radius')) * 3
      if (isZoomed) {
        styles.borderRadius = `${radius}px`
      }
      if (isMobile) {
        styles.borderRadius = `${radius * 2}px`
      }
      return styles
    },
    updateSessionDate () {
      this.sessionDate = new Date().toISOString()
    },
    updateSidebarTodosItem  ({ spaceId, itemId, value }) {
      this.sidebarTodosItemsBySpace = this.sidebarTodosItemsBySpace.map(space => {
        if (space.id !== spaceId) { return space }
        // update card
        space.cards = space.cards.map(card => {
          if (card.id !== itemId) { return card }
          return utils.updateCheckboxItemName(card, value)
        })
        // update box
        space.boxes = space.boxes.map(box => {
          if (box.id !== itemId) { return box }
          return utils.updateCheckboxItemName(box, value)
        })
        return space
      })
    },

    // subscribe triggers

    triggerSpaceDetailsVisible () {},
    triggerSpaceDetailsInfoIsVisible () {},
    triggerFocusResultsFilter () {},
    triggerFocusSpaceDetailsName () {},
    triggerSpaceDetailsUpdateLocalSpaces () {},
    triggerSignUpOrInIsVisible () {},
    triggerArenaAuthenticationError () {},
    triggerKeyboardShortcutsIsVisible () {},
    triggerReadOnlyJiggle () {},
    triggerUpgradeJiggle () {},
    triggerUpdatePaintSelectCanvasPositionOffset () {},
    triggerPaintFramePosition (event) {},
    triggerAddRemotePaintingCircle () {},
    triggerUpdateRemoteUserCursor () {},
    triggerUpdateRemoteDropGuideLine () {},
    triggerUpdateStopRemoteUserDropGuideLine (updates) {},
    triggerUpdateHeaderAndFooterPosition () {},
    triggerUpdateViewportObservers () {},
    triggerHideTouchInterface () {},
    triggerUpgradeUserIsVisible () {},
    triggerDateAndTimeSettingsIsVisible () {},
    triggerDonateIsVisible () {},
    triggerUploadComplete (updates) {},
    triggerPauseAllAudio () {},
    triggerScrollItemIntoView (cardId) {},
    triggerPickerNavigationKey (key) {},
    triggerPickerNavigationFirst () {},
    triggerPickerSelect () {},
    triggerPickerFocusPosition (options) {}, // { list, position }
    triggerUpdateNotifications () {},
    triggerSpaceZoomReset () {},
    triggerSpaceZoomOutMax (options) {},
    triggerUnloadPage () {},
    triggerShowNextSearchCard () {},
    triggerShowPreviousSearchCard () {},
    triggerMoreFiltersIsNotVisible () {},
    triggerConnectionDetailsIsVisible (options) {},
    triggerUpdateConnectionPathWhileDragging (updates) {},
    triggerClearCurrentConnectorColor () {},
    triggerUpdateCurrentConnectorColor () {},
    triggerUpdateWindowHistory (options) {},
    triggerAddCard (options) {},
    triggerAddChildCard (options) {},
    triggerTemplatesIsVisible () {},
    triggerImportIsVisible () {},
    triggerSplitCard (cardId) {},
    triggerUpdateUrlPreview (cardId) {},
    triggerUpdateUrlPreviewComplete (cardId) {},
    triggerRemovedIsVisible () {},
    triggerNoteIsVisible () {},
    triggerTocIsVisible () {},
    triggerClearAllSpaceFilters () {},
    triggerScrollUserDetailsIntoView () {},
    triggerUpdateLockedItemButtonPositionCardId (cardId) {},
    triggerRemoveCardFromCardList (card) {},
    triggerUpdateTheme () {},
    triggerUserIsLoaded () {},
    triggerSearchScopeIsRemote () {},
    triggerSearchScopeIsLocal () {},
    triggerCardIdUpdatePastedName (options) {},
    triggerExploreIsVisible () {},
    triggerDrawConnectionFrame (event) {},
    triggerCancelLocking () {},
    triggerEndDraggingItems (event) {},
    triggerUpdateOtherCard (cardId) {},
    triggerCloseChildDialogs () {},
    triggerOfflineIsVisible () {},
    triggerAppsAndExtensionsIsVisible () {},
    triggerUpdateWindowTitle () {},
    triggerCheckIfShouldNotifySpaceOutOfSync () {},
    triggerNotifyOffscreenCardCreated (card) {},
    triggerNotifyCouldNotSave () {},
    triggerSonarPing (event) {},
    triggerCloseGroupDetailsDialog () {},
    triggerPanningStart () {},
    triggerClearUserNotifications () {},
    triggerAddBox (event) {},
    triggerAddList (event) {},
    triggerAddLine (event) {},
    triggerClearTodoFilters () {},
    triggerToggleGroupSpaceFilter (group) {},
    // select all below
    triggerSelectAllItemsBelowCursor (position) {},
    triggerSelectAllItemsAboveCursor (position) {},
    // select all right
    triggerSelectAllItemsLeftOfCursor (position) {},
    triggerSelectAllItemsRightOfCursor (position) {},
    // Used by extensions only
    triggerSelectedCardsContainInBox () {},
    triggerMoveOrCopyItemsIsVisible (options) {},
    triggerSelectedItemsAlignLeft () {},
    // drawing
    triggerDrawingReset () {},
    triggerDrawingInitialize () {},
    triggerStartDrawing (event) {},
    triggerDraw (event) {},
    triggerDrawingUndo () {},
    triggerDrawingRedo () {},
    triggerAddDrawingStroke (updates) {},
    triggerRemoveDrawingStroke (updates) {},
    triggerEndDrawing () {},
    triggerUpdateCurrentDrawingStrokes () {},
    triggerUpdateDrawingStrokes () {},
    triggerSelectDrawingStrokes ({ position, zoom, direction }) {},
    triggerSelectDrawingStrokesInBoxes (selectedBox) {},
    triggerMoveDrawingStrokes ({ endCursor, prevCursor }) {},
    triggerEndMoveDrawingStrokes () {},
    triggerUpdateRemoteDrawingStrokes (updates) {},
    triggerIsSnappingToList () {},
    triggerUpdateLiveSpaces () {},
    triggerUpdateCommunitySpaces () {},

    resetPageSizes () {
      this.triggerDrawingReset()
      this.updateViewportSizes()
      this.pageWidth = this.viewportWidth
      this.pageHeight = this.viewportHeight
    },
    resetStateMeta () {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      const user = { id: userStore.id }
      this.notifySpaceIsRemoved = false
      this.spaceUrlToLoad = ''
      this.userHasScrolled = false
      broadcastStore.leaveSpaceRoom({ user, type: 'userLeftRoom' })
      this.clearAllNotifications()
      this.clearSpaceFilters()
      this.clearSearch()
      this.shouldPreventNextEnterKey = false
      this.triggerDrawingReset()
    },
    updatePageSizesFromRect (itemsRect, shouldShrink) {
      if (!itemsRect) { return }
      let minWidth = this.pageWidth
      let minHeight = this.pageHeight
      // shrink to fit items, but not past the current scroll position
      if (shouldShrink) {
        const zoom = this.getSpaceCounterZoomDecimal
        minWidth = (window.scrollX + this.viewportWidth) * zoom
        minHeight = (window.scrollY + this.viewportHeight) * zoom
      }
      const pageWidth = Math.max(this.viewportWidth, itemsRect.width, minWidth)
      const pageHeight = Math.max(this.viewportHeight, itemsRect.height, minHeight)
      this.pageWidth = Math.round(pageWidth)
      this.pageHeight = Math.round(pageHeight)
    },
    async updatePageSizes () {
      const cardStore = useCardStore()
      const boxStore = useBoxStore()
      const lineStore = useLineStore()
      const listStore = useListStore()
      const spaceStore = useSpaceStore()
      const cards = cardStore.getAllCards
      const boxes = boxStore.getAllBoxes
      const lists = listStore.getAllLists
      let lines = lineStore.getAllLines
      lines = lines.map(line => {
        return {
          x: 0,
          y: line.y,
          height: 25
        }
      })
      const items = cards.concat(boxes).concat(lines).concat(lists)
      items.push({
        x: 0, y: 0, width: 500, height: 500 // minimum page size
      })
      const itemsRect = utils.pageSizeFromItems(items)
      const drawingRect = await utils.imageSize(spaceStore.drawingImage)
      const rect = utils.mergeRectSizes(itemsRect, drawingRect)
      const shouldShrink = true
      this.updatePageSizesFromRect(rect, shouldShrink)
    },
    updateViewportSizes () {
      const viewport = utils.visualViewport()
      this.viewportWidth = Math.round(viewport.width)
      this.viewportHeight = Math.round(viewport.height)
    },

    async scrollElementIntoView ({ element, behavior = 'smooth', positionIsCenter, positionIsTop }) {
      if (!element) { return }
      const sidebarIsVisible = document.querySelector('dialog#sidebar')
      const smallCardCharacterLimit = 300
      const isViewportNarrow = this.viewportWidth < (smallCardCharacterLimit * 2)
      let horizontal = 'nearest'
      let vertical = 'nearest'
      if (sidebarIsVisible || positionIsCenter) {
        horizontal = 'center'
        vertical = 'center'
      }
      if (positionIsTop) {
        vertical = 'start'
      }
      if (sidebarIsVisible && isViewportNarrow) {
        horizontal = 'start'
      }
      // increase page size by amount to scroll beyond page size
      const rect = element.getBoundingClientRect()
      if (window.scrollX + rect.x + rect.width > this.pageWidth) {
        this.pageWidth += rect.width
      }
      if (window.scrollY + rect.y + rect.height > this.pageHeight) {
        this.pageHeight += rect.height
      }
      // scroll page
      await nextTick()
      if (behavior === 'smooth') {
        jumpNearScrollTarget({ element, vertical, horizontal })
      }
      element.scrollIntoView({
        behavior,
        block: vertical,
        inline: horizontal
      })
    },

    addUrlPreviewLoadingForCardIds (cardId) {
      utils.typeCheck({ value: cardId, type: 'string' })
      this.urlPreviewLoadingForCardIds.push(cardId)
    },
    removeUrlPreviewLoadingForCardIds (cardId) {
      utils.typeCheck({ value: cardId, type: 'string' })
      let cardIds = utils.clone(this.urlPreviewLoadingForCardIds)
      cardIds = cardIds.filter(id => cardId !== id) || []
      this.urlPreviewLoadingForCardIds = cardIds
    },
    updatePrevSpaceIdInSession (value) {
      if (value === this.prevSpaceIdInSession) {
        this.prevSpaceIdInSession = ''
      } else {
        this.prevSpaceIdInSession = value
      }
    },
    updateSpacePrevPagePosition (spaceId) {
      if (this.isEmbedMode) { return }
      const position = {
        x: window.scrollX,
        y: window.scrollY,
        zoom: this.spaceZoomPercent,
        offset: this.spaceZoomOffset,
        pageHeight: this.pageHeight,
        pageWidth: this.pageWidth
      }
      cache.updateSpacePrevPagePosition(spaceId, position)
    },
    clearSearch () {
      if (this.searchIsVisible) { return }
      this.search = ''
      this.searchResultsCardIds = []
      this.previousResultItem = {}
    },
    clearPreviousResultItem () {
      if (!this.focusOnItemId) {
        this.previousResultItem = {}
      }
    },

    // Cards

    updateShouldExplicitlyRenderCardIds (cardIds) {
      utils.typeCheck({ value: cardIds, type: 'array' })
      const object = {}
      cardIds.forEach(cardId => {
        object[cardId] = true
      })
      this.shouldExplicitlyRenderCardIds = object
    },
    clearShouldExplicitlyRenderCardIds () {
      this.shouldExplicitlyRenderCardIds = {}
    },
    updateCardDetailsIsVisibleForCardId (cardId) {
      utils.typeCheck({ value: cardId, type: 'string' })
      this.cardDetailsIsVisibleForCardId = cardId
      if (cardId) {
        postMessage.sendHaptics({ name: 'lightImpact' })
      }
    },
    updateRemoteCardDetailsVisible (update) {
      utils.typeCheck({ value: update, type: 'object' })
      delete update.type
      let cardDetailsVisible = utils.clone(this.remoteCardDetailsVisible)
      cardDetailsVisible = cardDetailsVisible.filter(card => card.id !== update.cardId) || []
      cardDetailsVisible.push(update)
      this.remoteCardDetailsVisible = cardDetailsVisible
    },
    clearRemoteCardDetailsVisible (update) {
      utils.typeCheck({ value: update, type: 'object' })
      this.remoteCardDetailsVisible = this.remoteCardDetailsVisible.filter(card => card.userId !== update.userId) || []
    },

    // Connections

    updateCurrentUserIsDrawingConnection (value) {
      utils.typeCheck({ value, type: 'boolean' })
      this.currentUserIsDrawingConnection = value
      if (value) {
        postMessage.sendHaptics({ name: 'mediumImpact' })
      } else {
        this.currentUserIsConnectingLocked = false
      }
    },
    updateRemoteCurrentConnection (updates) {
      utils.typeCheck({ value: updates, type: 'object' })
      const index = this.remoteCurrentConnections.findIndex(remoteConnection => {
        const isUserId = remoteConnection.userId === updates.userId
        const isStartCardId = remoteConnection.startItemId === updates.startItemId
        return isUserId && isStartCardId
      })
      if (index >= 0) {
        const connection = this.remoteCurrentConnections[index]
        const keys = Object.keys(updates)
        keys.forEach(key => {
          connection[key] = updates[key]
        })
        this.remoteCurrentConnections[index] = connection
      } else {
        this.remoteCurrentConnections.push(updates)
      }
    },
    removeRemoteCurrentConnection (updates) {
      this.remoteCurrentConnections = this.remoteCurrentConnections.filter(remoteConnection => remoteConnection.userId !== updates.userId)
    },
    updateCurrentCardConnections (connections) {
      connections = connections || []
      connections = connections.map(connection => connection.id)
      this.currentItemConnections = connections
    },

    // Connection Labels

    updateRemoteUserDraggingConnectionLabel (update) {
      this.remoteUserDraggingConnectionLabel = this.remoteUserDraggingConnectionLabel.filter(remoteUser => remoteUser.userId !== update.userId)
      this.remoteUserDraggingConnectionLabel = this.remoteUserDraggingConnectionLabel.concat(update)
    },
    removeRemoteUserDraggingConnectionLabel (update) {
      this.remoteUserDraggingConnectionLabel = this.remoteUserDraggingConnectionLabel.filter(remoteUser => remoteUser.userId !== update.userId)
    },

    // box selecting

    updateRemoteUserBoxSelectStyles (object) {
      utils.typeCheck({ value: object, type: 'object' })
      this.remoteUserBoxSelectStyles = this.remoteUserBoxSelectStyles.filter(styles => styles.currentBoxSelectId !== object.currentBoxSelectId)
      this.remoteUserBoxSelectStyles.push(object)
    },
    updateRemotePreviousBoxSelectStyles (object) {
      utils.typeCheck({ value: object, type: 'object' })
      this.remoteUserBoxSelectStyles = this.remoteUserBoxSelectStyles.filter(styles => styles.currentBoxSelectId !== object.currentBoxSelectId)
      this.remotePreviousUserBoxSelectStyles = this.remotePreviousUserBoxSelectStyles.filter(styles => styles.currentBoxSelectId !== object.currentBoxSelectId)
      this.remotePreviousUserBoxSelectStyles.push(object)
    },
    removeRemotePreviousBoxSelectStyle () {
      this.remotePreviousUserBoxSelectStyles.shift()
    },

    // Resizing Cards

    removeRemoteUserResizingCards (update) {
      this.remoteUserResizingCards = this.remoteUserResizingCards.filter(remoteUser => remoteUser.userId !== update.userId)
    },
    updateRemoteUserResizingCards (update) {
      this.remoteUserResizingCards = this.remoteUserResizingCards.filter(remoteUser => remoteUser.userId !== update.userId)
      this.remoteUserResizingCards = this.remoteUserResizingCards.concat(update)
    },

    // Tilting Cards

    removeRemoteUserTiltingCards (update) {
      this.remoteUserTiltingCards = this.remoteUserTiltingCards.filter(remoteUser => remoteUser.userId !== update.userId)
    },
    updateRemoteUserTiltingCards (update) {
      this.remoteUserTiltingCards = this.remoteUserTiltingCards.filter(remoteUser => remoteUser.userId !== update.userId)
      this.remoteUserTiltingCards = this.remoteUserTiltingCards.concat(update)
    },

    // Boxes

    updateBoxDetailsIsVisibleForBoxId (value) {
      utils.typeCheck({ value, type: 'string' })
      this.boxDetailsIsVisibleForBoxId = value
      if (value) {
        postMessage.sendHaptics({ name: 'lightImpact' })
      }
    },
    updateRemoteBoxDetailsVisible (update) {
      utils.typeCheck({ value: update, type: 'object' })
      delete update.type
      let boxDetailsVisible = utils.clone(this.remoteBoxDetailsVisible)
      boxDetailsVisible = boxDetailsVisible.filter(box => box.id !== update.boxId) || []
      boxDetailsVisible.push(update)
      this.remoteBoxDetailsVisible = boxDetailsVisible
    },
    clearRemoteBoxDetailsVisible (update) {
      utils.typeCheck({ value: update, type: 'object' })
      this.remoteBoxDetailsVisible = this.remoteBoxDetailsVisible.filter(box => box.userId !== update.userId) || []
    },
    removeRemoteUserResizingBoxes (update) {
      this.remoteUserResizingBoxes = this.remoteUserResizingBoxes.filter(remoteUser => remoteUser.userId !== update.userId)
    },
    updateRemoteUserResizingBoxes (update) {
      this.remoteUserResizingBoxes = this.remoteUserResizingBoxes.filter(remoteUser => remoteUser.userId !== update.userId)
      this.remoteUserResizingBoxes = this.remoteUserResizingBoxes.concat(update)
    },

    // Lines

    updateLineDetailsIsVisibleForLineId (value) {
      utils.typeCheck({ value, type: 'string' })
      this.lineDetailsIsVisibleForLineId = value
      if (value) {
        postMessage.sendHaptics({ name: 'lightImpact' })
      }
    },
    updateRemoteLineDetailsVisible (update) {
      utils.typeCheck({ value: update, type: 'object' })
      delete update.type
      let lineDetailsVisible = utils.clone(this.remoteLineDetailsVisible)
      lineDetailsVisible = lineDetailsVisible.filter(line => line.id !== update.lineId) || []
      lineDetailsVisible.push(update)
      this.remoteLineDetailsVisible = lineDetailsVisible
    },
    clearRemoteLineDetailsVisible (update) {
      utils.typeCheck({ value: update, type: 'object' })
      this.remoteLineDetailsVisible = this.remoteLineDetailsVisible.filter(line => line.userId !== update.userId) || []
    },

    // Lists

    updateListDetailsIsVisibleForListId (value) {
      utils.typeCheck({ value, type: 'string' })
      this.listDetailsIsVisibleForListId = value
      if (value) {
        postMessage.sendHaptics({ name: 'lightImpact' })
      }
    },
    updateRemoteListDetailsVisible (update) {
      utils.typeCheck({ value: update, type: 'object' })
      delete update.type
      let listDetailsVisible = utils.clone(this.remoteListDetailsVisible)
      listDetailsVisible = listDetailsVisible.filter(list => list.id !== update.listId) || []
      listDetailsVisible.push(update)
      this.remoteListDetailsVisible = listDetailsVisible
    },
    clearRemoteListDetailsVisible (update) {
      utils.typeCheck({ value: update, type: 'object' })
      this.remoteListDetailsVisible = this.remoteListDetailsVisible.filter(list => list.userId !== update.userId) || []
    },
    removeRemoteUserResizingLists (update) {
      this.remoteUserResizingLists = this.remoteUserResizingLists.filter(remoteUser => remoteUser.userId !== update.userId)
    },

    updateRemoteUserResizingLists (update) {
      this.remoteUserResizingLists = this.remoteUserResizingLists.filter(remoteUser => remoteUser.userId !== update.userId)
      this.remoteUserResizingLists = this.remoteUserResizingLists.concat(update)
    },

    // drawing

    addToDrawingStrokeColors (color) {
      if (this.drawingStrokeColors.includes(color)) { return }
      this.drawingStrokeColors.push(color)
    },

    // Duplicating items

    async startDraggingDuplicateItems (draggingType, draggingItemId) {
      const cardStore = useCardStore()
      const boxStore = useBoxStore()
      const lineStore = useLineStore()
      const listStore = useListStore()
      const connectionStore = useConnectionStore()
      this.currentUserIsDraggingDuplicateItem = true
      // get selected items
      // items inside box
      if (draggingType === 'box') {
        const box = boxStore.getBox(draggingItemId)
        boxStore.selectItemsInSelectedBox(box)
      }
      // lines
      let lineIds = this.multipleLinesSelectedIds.concat(this.currentDraggingLineId)
      lineIds = lineIds.filter(id => Boolean(id))
      lineIds = uniq(lineIds)
      const lines = lineIds.map(id => lineStore.getLine(id))
      // lists
      let listIds = this.multipleListsSelectedIds.concat(this.currentDraggingListId)
      listIds = uniq(listIds)
      listIds = listIds.filter(id => Boolean(id))
      const lists = listIds.map(id => listStore.getList(id))
      this.multipleListsSelectedIds = lists.map(list => list.id)
      listStore.selectItemsInSelectedLists()
      // cards
      let cardIds = this.multipleCardsSelectedIds.concat(this.currentDraggingCardId)
      cardIds = uniq(cardIds)
      cardIds = cardIds.filter(id => Boolean(id))

      const cards = cardIds.map(id => cardStore.getCard(id))
      // boxes
      let boxIds = this.multipleBoxesSelectedIds.concat(this.currentDraggingBoxId)
      boxIds = uniq(boxIds)
      boxIds = boxIds.filter(id => Boolean(id))
      const boxes = boxIds.map(id => boxStore.getBox(id))
      // connections
      const connectableItemIds = cards.concat(boxes, lists).map(item => item.id)
      const connections = connectionStore.getConnectionsByItemIds(connectableItemIds)
      // current dragging item index
      let draggingItemIds
      if (draggingType === 'line') {
        draggingItemIds = lineIds
      } else if (draggingType === 'list') {
        draggingItemIds = listIds
      } else if (draggingType === 'card') {
        draggingItemIds = cardIds
      } else if (draggingType === 'box') {
        draggingItemIds = boxIds
      }
      const index = draggingItemIds.findIndex(id => id === draggingItemId)
      // create new items
      const newItems = await utils.uniqueSpaceItems({
        cards: utils.clone(cards),
        boxes: utils.clone(boxes),
        lists: utils.clone(lists),
        connections: utils.clone(connections),
        lines: utils.clone(lines)
      })
      const zItemTypes = ['cards', 'boxes', 'lists']
      const newListIds = newItems.lists.map(list => list.id)
      zItemTypes.forEach(itemType => {
        newItems[itemType].map(item => {
          item.z += 1
          const isInNewList = newListIds.includes(item.listId)
          if (!isInNewList) {
            item.listId = null // prevent new cards from returning to their original list
          }
          return item
        })
      })
      newItems.connections.forEach(connection => connectionStore.createConnection(connection))
      newItems.lists.forEach(list => listStore.createList({ list }))
      newItems.cards.forEach(card => cardStore.createCard(card, true))
      newItems.boxes.forEach(box => boxStore.createBox(box))
      newItems.lines.forEach(line => lineStore.createLine(line))
      // unselect old items
      this.clearMultipleSelected()
      // select new items
      this.multipleCardsSelectedIds = newItems.cards.map(card => card.id)
      this.multipleBoxesSelectedIds = newItems.boxes.map(box => box.id)
      this.multipleConnectionsSelectedIds = newItems.connections.map(connection => connection.id)
      this.multipleListsSelectedIds = newItems.lists.map(list => list.id)
      this.multipleLinesSelectedIds = newItems.lines.map(line => line.id)
      newItems.lists.forEach(list => listStore.updateListDimensions(list))
      // new current dragging item
      let newCurrentItems
      if (draggingType === 'line') {
        newCurrentItems = newItems.lines
      } else if (draggingType === 'list') {
        newCurrentItems = newItems.lists
      } else if (draggingType === 'card') {
        newCurrentItems = newItems.cards
      } else if (draggingType === 'box') {
        newCurrentItems = newItems.boxes
      }
      const newCurrentItem = newCurrentItems[index]
      return newCurrentItem.id
    },

    // Dragging Cards

    addToRemoteCardsDragging (update) {
      utils.typeCheck({ value: update, type: 'object' })
      delete update.type
      let cards = utils.clone(this.remoteCardsDragging)
      cards = cards.filter(card => card.userId !== update.userId) || []
      cards.push(update)
      this.remoteCardsDragging = cards
    },
    clearRemoteCardsDragging (update) {
      utils.typeCheck({ value: update, type: 'object' })
      this.remoteCardsDragging = this.remoteCardsDragging.filter(card => card.userId !== update.userId)
    },
    addToRemoteUploadDraggedOverCards (update) {
      utils.typeCheck({ value: update, type: 'object' })
      delete update.type
      let cards = utils.clone(this.remoteUploadDraggedOverCards)
      cards = cards.filter(card => card.userId !== update.userId) || []
      cards.push(update)
      this.remoteUploadDraggedOverCards = cards
    },
    clearRemoteUploadDraggedOverCards (update) {
      utils.typeCheck({ value: update, type: 'object' })
      this.remoteUploadDraggedOverCards = this.remoteUploadDraggedOverCards.filter(card => card.userId !== update.userId)
    },

    // Dragging Boxes

    addToRemoteBoxesDragging (update) {
      utils.typeCheck({ value: update, type: 'object' })
      delete update.type
      let boxes = utils.clone(this.remoteBoxesDragging)
      boxes = boxes.filter(box => box.userId !== update.userId) || []
      boxes.push(update)
      this.remoteBoxesDragging = boxes
    },
    clearRemoteBoxesDragging (update) {
      utils.typeCheck({ value: update, type: 'object' })
      this.remoteBoxesDragging = this.remoteBoxesDragging.filter(box => box.userId !== update.userId)
    },

    // Dragging Lines

    addToRemoteLinesDragging (update) {
      utils.typeCheck({ value: update, type: 'object' })
      this.remoteLinesDragging = this.remoteLinesDragging.filter(line => line.userId !== update.userId)
      this.remoteLinesDragging = this.remoteLinesDragging.concat(update)
    },
    clearRemoteLinesDragging (update) {
      utils.typeCheck({ value: update, type: 'object' })
      this.remoteLinesDragging = this.remoteLinesDragging.filter(line => line.userId !== update.userId) || []
    },

    // Dragging Lists

    addToRemoteListsDragging (update) {
      utils.typeCheck({ value: update, type: 'object' })
      this.remoteListsDragging = this.remoteListsDragging.filter(list => list.userId !== update.userId)
      this.remoteListsDragging = this.remoteListsDragging.concat(update)
    },
    clearRemoteListsDragging (update) {
      utils.typeCheck({ value: update, type: 'object' })
      this.remoteListsDragging = this.remoteListsDragging.filter(list => list.userId !== update.userId) || []
    },
    updateMultipleListIdsWereDraggedToEdge (list, x, y) {
      const isX = x === 0
      const isY = y === 0
      if (isX || isY) {
        this.multipleListIdsWereDraggedToEdge.push(list.id)
      }
    },

    // Snap Align

    getSnapAlignItems () {
      const cardStore = useCardStore()
      const boxStore = useBoxStore()
      const listStore = useListStore()
      const cards = cardStore.getCardsSelectableInViewport()
      const boxes = boxStore.getBoxesSelectableInViewport()
      const lists = listStore.getListsSelectableInViewport()
      return cards.concat(boxes, lists)
    },
    nearestSnapAlignGuide (checks) {
      const snapThreshold = consts.itemSnapAlignThreshold
      let nearest = null
      checks.forEach(checkObject => {
        const { itemEdge, targetEdge } = checkObject
        const distance = Math.abs(itemEdge - targetEdge)
        if (distance <= snapThreshold) {
          if (!nearest || distance < nearest.distance) {
            checkObject.guideAt = targetEdge
            checkObject.snapTo = Math.round(checkObject.snapTo)
            nearest = checkObject
          }
        }
      })
      return nearest
    },
    normalizeSnapAlignChecks (checks) {
      if (this.getInteractingWithItemType === 'card') { return checks }
      return checks.filter(check => check.targetSide !== 'center')
    },
    updateItemSnapAlignGuides () {
      const spaceStore = useSpaceStore()
      const shouldPrevent = !this.shouldSnapAlign || this.preventItemSnapping
      if (shouldPrevent) {
        this.itemSnapAlignGuides = {}
        return
      }
      const item = this.getCurrentDraggingItem
      if (!item) {
        this.itemSnapAlignGuides = {}
        return
      }
      let nearestX = null // { targetSide, snapTo, guideAt, distance }
      let nearestY = null
      // item sides
      const itemWidth = item.width || item.resizeWidth
      const itemHeight = item.height || item.resizeHeight
      const itemTop = item.y
      const itemCenterY = item.y + itemHeight / 2
      const itemBottom = item.y + itemHeight
      const itemLeft = item.x
      const itemCenterX = item.x + itemWidth / 2
      const itemRight = item.x + itemWidth
      // only compare nearest items
      let viewportItems = this.getSnapAlignItems()
      viewportItems = viewportItems.filter(target => {
        if (target.id === item.id) { return }
        if (target.listId) { return }
        return !this.multipleCardsSelectedIds.includes(target.id)
      })
      const nearestItems = utils.nearestItems(item, viewportItems)
      // get nearest
      nearestItems.forEach(target => {
        if (target.id === item.id) { return }
        const targetWidth = target.width || target.resizeWidth
        const targetHeight = target.height || target.resizeHeight
        const targetTop = target.y
        const targetCenterY = target.y + targetHeight / 2
        const targetBottom = target.y + targetHeight
        const targetLeft = target.x
        const targetCenterX = target.x + targetWidth / 2
        const targetRight = target.x + targetWidth
        // y sides
        let yChecks = [
          { targetSide: 'top', itemSide: 'top', itemEdge: itemTop, targetEdge: targetTop, snapTo: targetTop },
          { targetSide: 'top', itemSide: 'center', itemEdge: itemCenterY, targetEdge: targetTop, snapTo: targetTop - itemHeight / 2 },
          { targetSide: 'top', itemSide: 'bottom', itemEdge: itemBottom, targetEdge: targetTop, snapTo: targetTop - itemHeight },
          { targetSide: 'center', itemSide: 'top', itemEdge: itemTop, targetEdge: targetCenterY, snapTo: targetCenterY },
          { targetSide: 'center', itemSide: 'center', itemEdge: itemCenterY, targetEdge: targetCenterY, snapTo: targetCenterY - itemHeight / 2 },
          { targetSide: 'center', itemSide: 'bottom', itemEdge: itemBottom, targetEdge: targetCenterY, snapTo: targetCenterY - itemHeight },
          { targetSide: 'bottom', itemSide: 'top', itemEdge: itemTop, targetEdge: targetBottom, snapTo: targetBottom },
          { targetSide: 'bottom', itemSide: 'center', itemEdge: itemCenterY, targetEdge: targetBottom, snapTo: targetBottom - itemHeight / 2 },
          { targetSide: 'bottom', itemSide: 'bottom', itemEdge: itemBottom, targetEdge: targetBottom, snapTo: targetBottom - itemHeight }
        ]
        yChecks = this.normalizeSnapAlignChecks(yChecks)
        const nearestYCandidate = this.nearestSnapAlignGuide(yChecks)
        if (nearestYCandidate && (!nearestY || nearestYCandidate.distance < nearestY.distance)) {
          nearestY = nearestYCandidate
        }
        // x sides
        let xChecks = [
          { targetSide: 'left', itemSide: 'left', itemEdge: itemLeft, targetEdge: targetLeft, snapTo: targetLeft },
          { targetSide: 'left', itemSide: 'center', itemEdge: itemCenterX, targetEdge: targetLeft, snapTo: targetLeft - itemWidth / 2 },
          { targetSide: 'left', itemSide: 'right', itemEdge: itemRight, targetEdge: targetLeft, snapTo: targetLeft - itemWidth },
          { targetSide: 'center', itemSide: 'left', itemEdge: itemLeft, targetEdge: targetCenterX, snapTo: targetCenterX },
          { targetSide: 'center', itemSide: 'center', itemEdge: itemCenterX, targetEdge: targetCenterX, snapTo: targetCenterX - itemWidth / 2 },
          { targetSide: 'center', itemSide: 'right', itemEdge: itemRight, targetEdge: targetCenterX, snapTo: targetCenterX - itemWidth },
          { targetSide: 'right', itemSide: 'left', itemEdge: itemLeft, targetEdge: targetRight, snapTo: targetRight },
          { targetSide: 'right', itemSide: 'center', itemEdge: itemCenterX, targetEdge: targetRight, snapTo: targetRight - itemWidth / 2 },
          { targetSide: 'right', itemSide: 'right', itemEdge: itemRight, targetEdge: targetRight, snapTo: targetRight - itemWidth }
        ]
        xChecks = this.normalizeSnapAlignChecks(xChecks)
        const nearestXCandidate = this.nearestSnapAlignGuide(xChecks)
        if (nearestXCandidate && (!nearestX || nearestXCandidate.distance < nearestX.distance)) {
          nearestX = nearestXCandidate
        }
      })
      this.itemSnapAlignGuides.y = nearestY
      this.itemSnapAlignGuides.x = nearestX
    },
    // the position the currently dragging item will have after this move,
    // so that snap align offsets can be shared by all dragging items
    getSnapAlignDraggingItemPosition ({ items, itemType, delta }) {
      const draggingItem = this.getCurrentDraggingItem
      if (!draggingItem) { return }
      const movedItem = items.find(item => item.id === draggingItem.id)
      if (movedItem) { return movedItem }
      // dragging item is another item type, items are moved in order: card, box, list
      const order = ['card', 'box', 'list']
      const isAlreadyMoved = order.indexOf(this.getInteractingWithItemType) < order.indexOf(itemType)
      let itemDelta = delta
      if (isAlreadyMoved || !delta) {
        itemDelta = { x: 0, y: 0 }
      }
      return {
        x: Math.max(0, Math.round(draggingItem.x + itemDelta.x)),
        y: Math.max(0, Math.round(draggingItem.y + itemDelta.y)),
        width: draggingItem.width || draggingItem.resizeWidth,
        height: draggingItem.height || draggingItem.resizeHeight
      }
    },
    // how far the currently dragging item needs to move to snap to the align guides
    getSnapAlignOffset ({ items, itemType, delta }) {
      const offset = { x: null, y: null }
      const { x, y } = this.itemSnapAlignGuides
      if (!x && !y) { return offset }
      const item = this.getSnapAlignDraggingItemPosition({ items, itemType, delta })
      if (!item) { return offset }
      const width = item.width || item.resizeWidth
      const height = item.height || item.resizeHeight
      // x target snap align
      if (x) {
        const { itemSide, guideAt } = x
        let xDisplay
        if (itemSide === 'left') {
          xDisplay = guideAt
        } else if (itemSide === 'center') {
          xDisplay = guideAt - (width / 2)
        } else if (itemSide === 'right') {
          xDisplay = guideAt - width
        }
        const shouldSnap = Math.abs(xDisplay - item.x) < consts.itemSnapAlignThreshold
        if (shouldSnap) {
          offset.x = Math.round(xDisplay) - item.x
        }
      }
      // y target snap align
      if (y) {
        const { itemSide, guideAt } = y
        let yDisplay
        if (itemSide === 'top') {
          yDisplay = guideAt
        } else if (itemSide === 'center') {
          yDisplay = guideAt - (height / 2)
        } else if (itemSide === 'bottom') {
          yDisplay = guideAt - height
        }
        const shouldSnap = Math.abs(yDisplay - item.y) < consts.itemSnapAlignThreshold
        if (shouldSnap) {
          offset.y = Math.round(yDisplay) - item.y
        }
      }
      return offset
    },
    // all dragging items share the same snap align offset, so that their
    // relative positions are locked while the dragging item is snapped
    moveItemsUpdateSnapAlignDisplayPosition (items, { itemType, delta } = {}) {
      if (!this.shouldSnapAlign) { return items }
      const offset = this.getSnapAlignOffset({ items, itemType, delta })
      items = items.map(item => {
        // x target snap align
        const shouldSnapX = offset.x !== null
        item.xDisplay = null
        if (shouldSnapX) {
          item.xDisplay = Math.max(0, item.x + offset.x)
        }
        item.shouldSnapAlignToXDisplay = shouldSnapX
        // y target snap align
        const shouldSnapY = offset.y !== null
        item.yDisplay = null
        if (shouldSnapY) {
          item.yDisplay = Math.max(0, item.y + offset.y)
        }
        item.shouldSnapAlignToYDisplay = shouldSnapY
        return item
      })
      return items
    },

    // Tags

    async updateTags () {
      const apiStore = useApiStore()
      const userTags = await apiStore.getUserTags()
      this.tags = uniqBy(userTags, 'name')
    },

    // Connection Details

    addToRemoteConnectionDetailsVisible (update) {
      utils.typeCheck({ value: update, type: 'object' })
      delete update.type
      let connections = utils.clone(this.remoteConnectionDetailsVisible)
      connections = connections.filter(connection => connection.userId !== update.userId) || []
      connections.push(update)
      this.remoteConnectionDetailsVisible = connections
    },
    clearRemoteConnectionDetailsVisible (update) {
      utils.typeCheck({ value: update, type: 'object' })
      this.remoteConnectionDetailsVisible = this.remoteConnectionDetailsVisible.filter(connection => connection.userId !== update.userId)
    },

    // Multiple Selection

    updateMultipleSelectedActionsIsVisible (value) {
      this.multipleSelectedActionsIsVisible = value
      if (value) {
        postMessage.sendHaptics({ name: 'lightImpact' })
      }
    },
    clearDraggingItems () {
      const cardStore = useCardStore()
      const boxStore = useBoxStore()
      const listStore = useListStore()
      const cardIds = [this.currentDraggingCardId].concat(this.multipleCardsSelectedIds)
      const boxIds = [this.currentDraggingBoxId].concat(this.multipleBoxesSelectedIds)
      const listIds = [this.currentDraggingListId].concat(this.multipleListsSelectedIds)
      cardStore.checkIfShouldSnapAlignCards(cardIds)
      boxStore.checkIfShouldSnapAlignBoxes(boxIds)
      listStore.checkIfShouldSnapAlignLists(listIds)
      listIds.forEach(listId => {
        const list = listStore.getList(listId)
        cardStore.updateCardPositionsInList(list)
      })
      this.currentDraggingCardId = ''
      this.currentDraggingBoxId = ''
      this.currentDraggingLineId = ''
      this.currentDraggingListId = ''
      this.itemSnappingIsReady = false
    },
    multipleSelectedItemsToLoad (items) {
      utils.typeCheck({ value: items, type: 'object' })
      console.info('multipleSelectedItemsToLoad', items)
      this.multipleCardsSelectedIdsToLoad = items.cards.map(card => card.id)
      this.multipleConnectionsSelectedIdsToLoad = items.connections.map(connection => connection.id)
      this.multipleBoxesSelectedIdsToLoad = items.boxes.map(box => box.id)
      this.multipleListsSelectedIdsToLoad = items.lists.map(list => list.id)
      this.multipleLinesSelectedIdsToLoad = items.lines.map(line => line.id)
    },
    restoreMultipleSelectedItemsToLoad () {
      this.multipleCardsSelectedIds = this.multipleCardsSelectedIdsToLoad
      this.multipleConnectionsSelectedIds = this.multipleConnectionsSelectedIdsToLoad
      this.multipleBoxesSelectedIds = this.multipleBoxesSelectedIdsToLoad
      this.multipleListsSelectedIds = this.multipleListsSelectedIdsToLoad
      this.multipleLinesSelectedIds = this.multipleLinesSelectedIdsToLoad
      this.multipleCardsSelectedIdsToLoad = []
      this.multipleConnectionsSelectedIdsToLoad = []
      this.multipleBoxesSelectedIdsToLoad = []
      this.multipleListsSelectedIdsToLoad = []
      this.multipleLinesSelectedIdsToLoad = []
    },
    async clearAllSelected () {
      this.clearDraggingItems()
      await nextTick()
      this.clearMultipleSelected()
    },
    selectListsFromMultipleSelectedItems () {
      const cardStore = useCardStore()
      const listStore = useListStore()
      const currentCard = cardStore.getCard(this.currentDraggingCardId)
      // get cards, excluding currently dragging card
      let cards = cardStore.getCardsSelected

      cards = cards.filter(card => card.id !== currentCard?.id)
      // get card lists
      let listIds = []
      cards.forEach(card => {
        if (card.listId) {
          listIds.push(card.listId)
        }
      })
      listIds = uniq(listIds)
      // exclude list from current card list
      if (currentCard?.listId) {
        listIds = listIds.filter(listId => currentCard.listId !== listId)
      }
      // cards in locked lists stay in place, unless the locked list is also selected (e.g. by select all below)
      const lockedListIds = listIds.filter(listId => {
        const isSelected = this.multipleListsSelectedIds.includes(listId)
        return listStore.getList(listId)?.isLocked && !isSelected
      })
      if (lockedListIds.length) {
        listIds = listIds.filter(listId => !lockedListIds.includes(listId))
        const cardIds = this.multipleCardsSelectedIds.filter(cardId => {
          return !lockedListIds.includes(cardStore.getCard(cardId)?.listId)
        })
        this.updateMultipleCardsSelectedIds(cardIds)
      }
      this.addMultipleToMultipleListsSelected(listIds)
      // select list cards
      listIds.forEach(listId => {
        const cards = cardStore.getCardsByList(listId)
        const listCardIds = cards.map(card => card.id)
        this.addMultipleToMultipleCardsSelected(listCardIds)
      })
    },
    moveMultipleSelectedActions ({ endCursor, prevCursor, delta }) {
      if (!endCursor || !prevCursor) { return }
      const zoom = this.getSpaceCounterZoomDecimal
      delta = delta || {
        x: endCursor.x - prevCursor.x,
        y: endCursor.y - prevCursor.y
      }
      delta = {
        x: delta.x * zoom,
        y: delta.y * zoom
      }
      let { x, y } = this.multipleSelectedActionsPosition
      x = Math.round(x + delta.x)
      x = Math.max(0, x)
      y = Math.round(y + delta.y)
      y = Math.max(0, y)
      this.multipleSelectedActionsPosition = { x, y }
    },

    // multiple cards

    addToRemoteCardsSelected (update) {
      utils.typeCheck({ value: update, type: 'object' })
      delete update.type
      const isSelected = this.remoteCardsSelected.find(card => {
        const cardIsSelected = card.cardId === update.cardId
        const selectedByUser = card.userId === update.userId
        return cardIsSelected && selectedByUser
      })
      if (isSelected) { return }
      this.remoteCardsSelected.push(update)
    },
    removeFromRemoteCardsSelected (update) {
      utils.typeCheck({ value: update, type: 'object' })
      delete update.type
      this.remoteCardsSelected = this.remoteCardsSelected.filter(card => {
        const cardIsSelected = card.cardId === update.cardId
        const selectedByUser = card.userId === update.userId
        const cardIsUpdate = cardIsSelected && selectedByUser
        return !cardIsUpdate
      })
    },
    updateRemoteCardsSelected (update) {
      this.remoteCardsSelected = this.remoteCardsSelected.filter(card => card.userId !== update.userId)
      const updates = update.cardIds.map(cardId => {
        return {
          userId: update.userId,
          cardId
        }
      })
      this.remoteCardsSelected = this.remoteCardsSelected.concat(updates)
    },

    // muiltiple connections

    updateRemoteConnectionsSelected (update) {
      this.remoteConnectionsSelected = this.remoteConnectionsSelected.filter(connection => connection.userId !== update.userId)
      const updates = update.connectionIds.map(connectionId => {
        return {
          userId: update.userId,
          connectionId
        }
      })
      this.remoteConnectionsSelected = this.remoteConnectionsSelected.concat(updates)
    },
    removeFromRemoteConnectionsSelected (update) {
      utils.typeCheck({ value: update, type: 'object' })
      delete update.type
      this.remoteConnectionsSelected = this.remoteConnectionsSelected.filter(connection => {
        const connectionIsSelected = connection.connectionId === update.connectionId
        const selectedByUser = connection.userId === update.userId
        const connectionIsUpdate = connectionIsSelected && selectedByUser
        return !connectionIsUpdate
      })
    },
    clearRemoteMultipleSelected (update) {
      utils.typeCheck({ value: update, type: 'object' })
      this.remoteCardsSelected = this.remoteCardsSelected.filter(card => card.userId !== update.user.id)
      this.remoteConnectionsSelected = this.remoteConnectionsSelected.filter(connection => connection.userId !== update.user.id)
      this.remoteBoxesSelected = this.remoteBoxesSelected.filter(box => box.userId !== update.user.id)
      this.remoteLinesSelected = this.remoteLinesSelected.filter(line => line.userId !== update.user.id)
      this.remoteLinesDragging = this.remoteLinesDragging.filter(line => line.userId !== update.user.id)
      this.remoteListsSelected = this.remoteListsSelected.filter(list => list.userId !== update.user.id)
      this.remoteListsDragging = this.remoteListsDragging.filter(list => list.userId !== update.user.id)
      this.remoteDrawingStrokesSelected = this.remoteDrawingStrokesSelected.filter(stroke => stroke.userId !== update.user.id)
    },
    previousMultipleConnectionsSelectedIds (connectionIds) {
      utils.typeCheck({ value: connectionIds, type: 'array' })
      this.previousMultipleConnectionsSelectedIds = connectionIds
    },

    // multiple boxes

    removeFromRemoteBoxesSelected (update) {
      utils.typeCheck({ value: update, type: 'object' })
      delete update.type
      this.remoteBoxesSelected = this.remoteBoxesSelected.filter(box => {
        const boxIsSelected = box.boxId === update.boxId
        const selectedByUser = box.userId === update.userId
        const boxIsUpdate = boxIsSelected && selectedByUser
        return !boxIsUpdate
      })
    },
    updateRemoteBoxesSelected (update) {
      this.remoteBoxesSelected = this.remoteBoxesSelected.filter(box => box.userId !== update.userId)
      const updates = update.boxIds.map(boxId => {
        return {
          userId: update.userId,
          boxId
        }
      })
      this.remoteBoxesSelected = this.remoteBoxesSelected.concat(updates)
    },

    // multiple lines

    removeFromRemoteLinesSelected (update) {
      utils.typeCheck({ value: update, type: 'object' })
      delete update.type
      this.remoteLinesSelected = this.remoteLinesSelected.filter(line => {
        const lineIsSelected = line.lineId === update.lineId
        const selectedByUser = line.userId === update.userId
        const lineIsUpdate = lineIsSelected && selectedByUser
        return !lineIsUpdate
      })
    },
    updateRemoteLinesSelected (update) {
      this.remoteLinesSelected = this.remoteLinesSelected.filter(line => line.userId !== update.userId)
      const updates = update.lineIds.map(lineId => {
        return {
          userId: update.userId,
          lineId
        }
      })
      this.remoteLinesSelected = this.remoteLinesSelected.concat(updates)
    },
    addMultipleToMultipleLinesSelected (lineIds) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      if (!userStore.getUserCanEditSpace) { return }
      utils.typeCheck({ value: lineIds, type: 'array' })
      if (!lineIds.length) { return }
      const set1 = new Set(lineIds)
      const set2 = new Set(this.multipleLinesSelectedIds)
      // Combine sets
      const combinedSet = new Set([...set1, ...set2])
      // Convert back to array
      lineIds = [...combinedSet]
      this.multipleLinesSelectedIds = lineIds || []
      const updates = {
        userId: userStore.id,
        lineIds
      }
      broadcastStore.update({ updates, action: 'updateRemoteLinesSelected' })
    },

    // multiple lists

    previousMultipleListsSelectedIds (listIds) {
      utils.typeCheck({ value: listIds, type: 'array' })
      this.previousMultipleListsSelectedIds = listIds
    },
    removeFromRemoteListsSelected (update) {
      utils.typeCheck({ value: update, type: 'object' })
      delete update.type
      this.remoteListsSelected = this.remoteListsSelected.filter(list => {
        const listIsSelected = list.listId === update.listId
        const selectedByUser = list.userId === update.userId
        const listIsUpdate = listIsSelected && selectedByUser
        return !listIsUpdate
      })
    },
    updateRemoteListsSelected (update) {
      this.remoteListsSelected = this.remoteListsSelected.filter(list => list.userId !== update.userId)
      const updates = update.listIds.map(listId => {
        return {
          userId: update.userId,
          listId
        }
      })
      this.remoteListsSelected = this.remoteListsSelected.concat(updates)
    },
    addMultipleToMultipleListsSelected (listIds) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      if (!userStore.getUserCanEditSpace) { return }
      utils.typeCheck({ value: listIds, type: 'array' })
      if (!listIds.length) { return }
      const set1 = new Set(listIds)
      const set2 = new Set(this.multipleListsSelectedIds)
      // Combine sets
      const combinedSet = new Set([...set1, ...set2])
      // Convert back to array
      listIds = [...combinedSet]
      postMessage.sendHaptics({ name: 'selection' })
      this.multipleListsSelectedIds = listIds
      const updates = {
        userId: userStore.id,
        listIds
      }
      broadcastStore.update({ updates, action: 'updateRemoteListsSelected' })
    },

    // Loading

    clearSpaceCollaboratorKeys () {
      this.spaceCollaboratorKeys = []
    },
    addToSpaceCollaboratorKeys (spaceCollaboratorKey) {
      utils.typeCheck({ value: spaceCollaboratorKey, type: 'object' })
      this.spaceCollaboratorKeys.push(spaceCollaboratorKey) // { spaceId, collaboratorKey }
    },
    updateRemotePendingUploads (update) {
      utils.typeCheck({ value: update, type: 'object' })
      delete update.type
      const existingUpload = this.remotePendingUploads.find(item => item.id === update.id)
      if (existingUpload) {
        this.remotePendingUploads = this.remotePendingUploads.map(item => {
          if (item.id === update.id) {
            item.percentComplete = update.percentComplete
          }
          return item
        })
      } else {
        this.remotePendingUploads.push(update)
      }
      this.remotePendingUploads = this.remotePendingUploads.filter(item => item.percentComplete !== 100)
    },

    // Notifications

    addNotification (notification) {
      this.notifications = this.notifications.filter(item => item.message !== notification.message)
      notification.id = nanoid()
      this.notifications.push(notification)
    },
    removeNotificationByMessage (message) {
      this.notifications = this.notifications.filter(item => item.message !== message)
    },
    removePreviousNotification () {
      const removableNotifications = this.notifications.filter(notification => notification.isPersistentItem === false)
      const prevNotification = last(removableNotifications)
      if (!prevNotification) { return }
      this.notifications = this.notifications.filter(notification => notification.id !== prevNotification.id)
    },
    removeNotificationById (id) {
      this.notifications = this.notifications.filter(notification => notification.id !== id)
    },
    updateDesktopUpdateStatus (status) {
      // if it's closed while downloading, it stays closed until the download is done
      const isStillDownloading = this.desktopUpdateStatus?.state === 'downloading' && status.state === 'downloading'
      if (!isStillDownloading) {
        this.desktopUpdateStatusIsVisible = true
      }
      this.desktopUpdateStatus = status
    },
    clearAllNotifications () {
      this.notifyConnectionError = false
      this.notifyServerCouldNotSave = false
      this.notifySignUpToEditSpace = false
      this.notifyCardsCreatedIsNearLimit = false
      this.notifyCardsCreatedIsOverLimit = false
      this.notifyMoveOrCopyToSpace = false
      this.notificationsWithPosition = []
    },
    clearNotificationsSignUpOrIn () {
      this.notifySignUpToJoinGroup = false
      this.clearAllNotifications()
    },
    clearAllInteractingWithAndSelected () {
      this.currentUserIsDraggingCard = false
      this.currentUserIsDraggingDuplicateItem = false
      this.currentUserIsDrawingConnection = false
      this.currentUserIsResizingCard = false
      this.currentUserIsResizingBox = false
      this.currentUserIsDraggingBox = false
      this.currentUserIsResizingList = false
      this.currentUserIsDraggingList = false
      this.currentUserIsDraggingMultipleSelectedActionsDialog = false
      this.multipleCardsSelectedIds = []
      this.multipleConnectionsSelectedIds = []
      this.multipleBoxesSelectedIds = []
      this.currentUserIsResizingListIds = []
    },
    clearSnapGuides () {
      const boxStore = useBoxStore()
      const cardStore = useCardStore()
      const listStore = useListStore()
      boxStore.boxSnapGuides = []
      cardStore.cardSnapGuides = []
      listStore.listSnapGuides = {}
      listStore.currentListChildPlaceholderCardIds = []
    },
    updateNotifySpaceNotFound (value) {
      utils.typeCheck({ value, type: 'boolean' })
      this.notifySpaceNotFound = value
      if (value) {
        postMessage.sendHaptics({ name: 'error' })
      }
    },
    updateNotifyConnectionError (value) {
      utils.typeCheck({ value, type: 'boolean' })
      this.notifyConnectionError = value
      if (value) {
        postMessage.sendHaptics({ name: 'error' })
      }
    },
    updateNotifyConnectionErrorName (value) {
      utils.typeCheck({ value, type: 'string' })
      this.notifyConnectionErrorName = value
      if (value) {
        postMessage.sendHaptics({ name: 'error' })
      }
    },
    updateNotifyServerCouldNotSave (value) {
      utils.typeCheck({ value, type: 'boolean' })
      this.notifyServerCouldNotSave = value
      if (value) {
        postMessage.sendHaptics({ name: 'error' })
      }
    },
    updateNotifyCardsCreatedIsOverLimit (value) {
      utils.typeCheck({ value, type: 'boolean' })
      this.notifyCardsCreatedIsOverLimit = value
      if (value === true) {
        this.notifyCardsCreatedIsNearLimit = false
        this.triggerUpgradeJiggle()
      }
    },
    updateNotifyIsJoiningGroup (value) {
      utils.typeCheck({ value, type: 'boolean' })
      this.notifyIsJoiningGroup = value
      if (value) {
        this.shouldNotifyIsJoiningGroup = false
      }
    },

    // Notifications with Position

    addNotificationWithPosition (notification) {
      if (!notification.layer) {
        console.error('🚒 addNotificationWithPosition missing param layer')
        return
      }
      notification.id = nanoid()
      this.notificationsWithPosition.push(notification)
    },
    removeNotificationWithPosition () {
      this.notificationsWithPosition.shift()
    },
    clearNotificationsWithPosition () {
      this.notificationsWithPosition = []
    },

    // Filters

    clearSpaceFilters () {
      this.filteredConnectionColors = []
      this.filteredFrameIds = []
      this.filteredTagNames = []
      this.filteredBoxIds = []
    },
    addToFilteredConnectionColor (color) {
      utils.typeCheck({ value: color, type: 'string' })
      this.filteredConnectionColors.push(color)
    },
    removeFromFilteredConnectionColor (color) {
      utils.typeCheck({ value: color, type: 'string' })
      this.filteredConnectionColors = this.filteredConnectionColors.filter(connectionColor => connectionColor !== color)
    },
    addToFilteredFrameIds (id) {
      utils.typeCheck({ value: id, type: 'number' })
      this.filteredFrameIds.push(id)
    },
    removeFromFilteredFrameIds (id) {
      utils.typeCheck({ value: id, type: 'number' })
      this.filteredFrameIds = this.filteredFrameIds.filter(frameId => frameId !== id)
    },
    addToFilteredTagNames (name) {
      utils.typeCheck({ value: name, type: 'string' })
      this.filteredTagNames.push(name)
    },
    removeFromFilteredTagNames (name) {
      utils.typeCheck({ value: name, type: 'string' })
      this.filteredTagNames = this.filteredTagNames.filter(tagName => tagName !== name)
    },
    addToFilteredBoxId (id) {
      utils.typeCheck({ value: id, type: 'string' })
      this.filteredBoxIds.push(id)
    },
    removeFromFilteredBoxId (id) {
      utils.typeCheck({ value: id, type: 'string' })
      this.filteredBoxIds = this.filteredBoxIds.filter(typeId => typeId !== id)
    },

    // Session Data

    updateOtherUsers (updatedUser) {
      if (!updatedUser) { return }
      utils.typeCheck({ value: updatedUser, type: 'object' })
      this.otherUsers[updatedUser.id] = updatedUser
    },
    clearOtherUsers () {
      this.otherUsers = {}
    },
    updateOtherItems ({ cards, spaces }) {
      utils.typeCheck({ value: cards, type: 'array' })
      utils.typeCheck({ value: spaces, type: 'array' })
      const otherItems = utils.clone(this.otherItems)
      if (cards.length) {
        otherItems.cards = otherItems.cards.concat(cards)
        otherItems.cards = uniqBy(otherItems.cards, 'id')
      }
      if (spaces.length) {
        otherItems.spaces = otherItems.spaces.concat(spaces)
        otherItems.spaces = uniqBy(otherItems.spaces, 'id')
      }
      this.otherItems = otherItems
    },
    updateCardNameInOtherItems ({ id, name }) {
      const cards = this.otherItems.cards
      const index = cards.findIndex(card => card.id === id)
      const card = cards[index]
      if (card) {
        card.name = name
      }
    },

    // Sync Session Data

    clearSendingQueue () {
      this.sendingQueue = []
      // cache.clearSendingQueue()
    },

    updateIsOnline (isOnline) {
      utils.typeCheck({ value: isOnline, type: 'boolean' })
      const apiStore = useApiStore()
      const prevIsOnline = this.isOnline
      const reconnected = isOnline && !prevIsOnline
      const disconnected = !isOnline && prevIsOnline
      if (reconnected) {
        this.addNotification({ icon: 'offline', message: 'Reconnected to server', type: 'success' })
        this.notifyServerCouldNotSave = false
        this.isLoadingSpace = false
        this.triggerCheckIfShouldNotifySpaceOutOfSync()
      } else if (disconnected) {
        // this.addNotification({ icon: 'offline', message: 'Offline mode', type: 'info' })
      }
      this.isOnline = isOnline
      // send operations queued while offline, unless waiting to retry a failed send
      if (reconnected) {
        apiStore.trySendQueue()
      }
    },
    async updateCurrentSpaceIsUnavailableOffline (spaceId) {
      const spaceStore = useSpaceStore()
      const isOffline = !this.isOnline
      const isNotCached = await spaceStore.getSpaceIsNotCached(spaceId)
      const isRemote = spaceStore.getSpaceIsRemote
      const value = isOffline && isNotCached && isRemote
      this.currentSpaceIsUnavailableOffline = value
    },
    updateSpaceAndCardUrlToLoad (url) {
      const matches = utils.spaceAndCardIdFromUrl(url)
      if (!matches) { return }
      if (matches.cardId) {
        const isReloaded = window.history.state?.urlItemIsFocused
        const shouldRestorePosition = isReloaded && cache.spacePrevPagePosition(matches.spaceId)
        if (!shouldRestorePosition) {
          this.updateFocusOnItemId(matches.cardId)
        }
        window.history.replaceState({ ...window.history.state, urlItemIsFocused: true }, '')
      }
      this.spaceUrlToLoad = `${consts.kinopioDomain()}/${matches.spaceUrl}`
    },
    updateFocusOnItemId (itemId) {
      this.focusOnItemId = itemId
      if (!itemId) { return }
      const boxElement = utils.boxElementFromId(itemId)
      const lineElement = utils.lineElementFromId(itemId)
      const listElement = utils.listElementFromId(itemId)
      if (boxElement) {
        this.scrollElementIntoView({ element: boxElement, positionIsCenter: true })
      } else if (lineElement) {
        this.scrollElementIntoView({ element: lineElement, positionIsTop: true })
      } else if (listElement) {
        this.scrollElementIntoView({ element: listElement, positionIsCenter: true })
      } else {
        this.triggerScrollItemIntoView(itemId)
      }
    },
    checkIfItemShouldIncreasePageSize (item) {
      if (!item) { return }
      item = utils.clone(item)
      item.width = item.width || item.resizeWidth
      item.height = item.height || item.resizeHeight
      const zoom = this.getSpaceZoomDecimal
      const thresholdHeight = (this.viewportHeight * zoom) / 2
      const thresholdWidth = (this.viewportWidth * zoom) / 2
      const pageWidth = this.pageWidth
      const pageHeight = this.pageHeight
      const shouldIncreasePageWidth = (item.x + item.width + thresholdWidth) > pageWidth
      const shouldIncreasePageHeight = (item.y + item.height + thresholdHeight) > pageHeight
      if (shouldIncreasePageWidth) {
        const width = pageWidth + thresholdWidth
        this.pageWidth = width
      }
      if (shouldIncreasePageHeight) {
        const height = pageHeight + thresholdHeight
        this.pageHeight = height
      }
    },
    clearAllFilters () {
      const userStore = useUserStore()
      this.clearSpaceFilters()
      userStore.clearUserFilters()
    },
    updateUserPresence (updates) {
      const spaceStore = useSpaceStore()
      spaceStore.updateUserPresence(updates.user)
      this.updateOtherUsers(updates.user)
    },
    closeAllDialogs (origin = 'closeAllDialogs') {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      const user = userStore.getUserPublicMeta
      broadcastStore.update({ updates: user, action: 'updateUserPresence' })
      broadcastStore.update({ updates: { userId: user.id }, action: 'clearRemoteCardDetailsVisible' })
      broadcastStore.update({ updates: { userId: user.id }, action: 'clearRemoteConnectionDetailsVisible' })
      broadcastStore.update({ updates: { userId: user.id }, action: 'clearRemoteBoxDetailsVisible' })
      broadcastStore.update({ updates: { userId: user.id }, action: 'clearRemoteListDetailsVisible' })
      broadcastStore.update({ updates: { userId: user.id }, action: 'clearRemoteLineDetailsVisible' })
      this.passwordResetIsVisible = false
      this.updateFocusOnItemId('')
      const dialogs = document.querySelectorAll('dialog')
      const dialogIsVisible = Boolean(dialogs.length)
      if (!dialogIsVisible) { return }
      if (utils.unpinnedDialogIsVisible()) {
        this.shouldAddCard = false
      }
      if (!this.searchIsPinned) {
        this.searchIsVisible = false
      }
      if (!this.userSettingsIsPinned) {
        this.userSettingsIsVisible = false
      }
      this.multipleSelectedActionsIsVisible = false
      this.cardDetailsIsVisibleForCardId = ''
      this.connectionDetailsIsVisibleForConnectionId = ''
      this.boxDetailsIsVisibleForBoxId = ''
      this.lineDetailsIsVisibleForLineId = ''
      this.listDetailsIsVisibleForListId = ''
      this.tagDetailsIsVisible = false
      this.tagDetailsIsVisibleFromTagList = false
      this.currentSelectedTag = {}
      this.otherCardDetailsIsVisible = false
      this.currentSelectedOtherItem = {}
      this.cardsWereDragged = false
      this.boxesWereDragged = false
      this.linesWereDragged = false
      this.listsWereDragged = false
      this.userDetailsIsVisible = false
      this.pricingIsVisible = false
      this.codeLanguagePickerIsVisible = false
      this.offlineIsVisible = false
      this.importArenaChannelIsVisible = false
      this.groupsIsVisible = false
      this.shouldSnapAlign = false
      // modal dialogs
      this.moderatorActionsIsVisible = false
      this.changelogIsVisible = false
    },
    toggleCardSelected (cardId) {
      const previousMultipleCardsSelectedIds = this.previousMultipleCardsSelectedIds
      const cardIsSelected = previousMultipleCardsSelectedIds.includes(cardId)
      if (cardIsSelected) {
        this.removeFromMultipleCardsSelected(cardId)
      } else {
        this.addToMultipleCardsSelected(cardId)
      }
    },
    removeFromMultipleCardsSelected (cardId) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      utils.typeCheck({ value: cardId, type: 'string' })
      if (!this.multipleCardsSelectedIds.includes(cardId)) { return }
      this.multipleCardsSelectedIds = this.multipleCardsSelectedIds.filter(id => {
        return id !== cardId
      })
      const updates = {
        userId: userStore.id,
        cardId
      }
      broadcastStore.update({ updates, action: 'removeFromRemoteCardsSelected' })
    },
    addMultipleToMultipleCardsSelected (cardIds) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      if (!userStore.getUserCanEditSpace) { return }
      utils.typeCheck({ value: cardIds, type: 'array' })
      if (!cardIds.length) { return }
      const set1 = new Set(cardIds)
      const set2 = new Set(this.multipleCardsSelectedIds)
      // Combine sets
      const combinedSet = new Set([...set1, ...set2])
      // Convert back to array
      cardIds = [...combinedSet]
      postMessage.sendHaptics({ name: 'selection' })
      this.multipleCardsSelectedIds = cardIds
      const updates = {
        userId: userStore.id,
        cardIds
      }
      broadcastStore.update({ updates, action: 'updateRemoteCardsSelected' })
    },
    addToMultipleCardsSelected (cardId) {
      this.addMultipleToMultipleCardsSelected([cardId])
      postMessage.sendHaptics({ name: 'selection' })
    },

    updateMultipleCardsSelectedIds (cardIds) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      utils.typeCheck({ value: cardIds, type: 'array' })
      this.multipleCardsSelectedIds = cardIds
      const updates = {
        userId: userStore.id,
        cardIds
      }
      broadcastStore.update({ updates, action: 'updateRemoteCardsSelected' })
    },
    updateMultipleBoxesSelectedIds (boxIds) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      utils.typeCheck({ value: boxIds, type: 'array' })
      this.multipleBoxesSelectedIds = boxIds
      const updates = {
        userId: userStore.id,
        boxIds
      }
      broadcastStore.update({ updates, action: 'updateRemoteBoxesSelected' })
    },
    updateMultipleLinesSelectedIds (lineIds) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      utils.typeCheck({ value: lineIds, type: 'array' })
      this.multipleLinesSelectedIds = lineIds || []
      const updates = {
        userId: userStore.id,
        lineIds
      }
      broadcastStore.update({ updates, action: 'updateRemoteLinesSelected' })
    },
    updateMultipleDrawingStrokesSelectedIds (strokeIds) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      utils.typeCheck({ value: strokeIds, type: 'array' })
      this.multipleDrawingStrokesSelectedIds = strokeIds || []
      const updates = {
        userId: userStore.id,
        strokeIds
      }
      broadcastStore.update({ updates, action: 'updateRemoteDrawingStrokesSelected' })
    },
    updateRemoteDrawingStrokesSelected (update) {
      this.remoteDrawingStrokesSelected = this.remoteDrawingStrokesSelected.filter(stroke => stroke.userId !== update.userId)
      const updates = update.strokeIds.map(strokeId => {
        return {
          userId: update.userId,
          strokeId
        }
      })
      this.remoteDrawingStrokesSelected = this.remoteDrawingStrokesSelected.concat(updates)
    },
    updateMultipleListsSelectedIds (listIds) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      utils.typeCheck({ value: listIds, type: 'array' })
      this.multipleListsSelectedIds = listIds || []
      const updates = {
        userId: userStore.id,
        listIds
      }
      broadcastStore.update({ updates, action: 'updateRemoteListsSelected' })
    },
    clearMultipleSelected () {
      const userStore = useUserStore()
      const spaceStore = useSpaceStore()
      const broadcastStore = useBroadcastStore()
      this.multipleCardsSelectedIds = []
      this.multipleConnectionsSelectedIds = []
      this.multipleBoxesSelectedIds = []
      this.multipleLinesSelectedIds = []
      this.multipleListsSelectedIds = []
      this.multipleDrawingStrokesSelectedIds = []
      broadcastStore.update({ action: 'clearRemoteMultipleSelected' })
    },
    toggleMultipleConnectionsSelected (connectionId) {
      utils.typeCheck({ value: connectionId, type: 'string' })
      const previousMultipleConnectionsSelectedIds = this.previousMultipleConnectionsSelectedIds
      const connectionIsSelected = previousMultipleConnectionsSelectedIds.includes(connectionId)
      if (connectionIsSelected) {
        this.removeFromMultipleConnectionsSelected(connectionId)
      } else {
        this.addToMultipleConnectionsSelected(connectionId)
      }
    },
    removeFromMultipleConnectionsSelected (connectionId) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      utils.typeCheck({ value: connectionId, type: 'string' })
      if (!this.multipleConnectionsSelectedIds.includes(connectionId)) { return }
      this.multipleConnectionsSelectedIds = this.multipleConnectionsSelectedIds.filter(id => {
        return id !== connectionId
      })
      const updates = {
        userId: userStore.id,
        connectionId
      }
      broadcastStore.update({ updates, action: 'removeFromRemoteConnectionsSelected' })
    },
    updateMultipleConnectionsSelectedIds (connectionIds) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      utils.typeCheck({ value: connectionIds, type: 'array' })
      this.multipleConnectionsSelectedIds = connectionIds
      const updates = {
        userId: userStore.id,
        connectionIds
      }
      broadcastStore.update({ updates, action: 'updateRemoteConnectionsSelected' })
    },
    addMultipleToMultipleConnectionsSelected (connectionIds = []) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      if (!userStore.getUserCanEditSpace) { return }
      utils.typeCheck({ value: connectionIds, type: 'array' })
      if (!connectionIds.length) { return }
      const set1 = new Set(connectionIds)
      const set2 = new Set(this.multipleConnectionsSelectedIds)
      // Combine sets
      const combinedSet = new Set([...set1, ...set2])
      // Convert back to array
      connectionIds = [...combinedSet]
      this.multipleConnectionsSelectedIds = connectionIds
      const updates = {
        userId: userStore.id,
        connectionIds
      }
      broadcastStore.update({ updates, action: 'updateRemoteConnectionsSelected' })
    },
    addToMultipleConnectionsSelected (connectionId) {
      this.addMultipleToMultipleConnectionsSelected([connectionId])
      postMessage.sendHaptics({ name: 'selection' })
    },

    updateConnectionDetailsIsVisibleForConnectionId (connectionId) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      this.connectionDetailsIsVisibleForConnectionId = connectionId
      if (connectionId) {
        postMessage.sendHaptics({ name: 'lightImpact' })
      }
      const updates = {
        userId: userStore.id,
        connectionId
      }
      broadcastStore.update({ updates, action: 'addToRemoteConnectionDetailsVisible' })
    },
    addMultipleToMultipleBoxesSelected (boxIds) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      if (!userStore.getUserCanEditSpace) { return }
      utils.typeCheck({ value: boxIds, type: 'array' })
      if (!boxIds.length) { return }
      const set1 = new Set(boxIds)
      const set2 = new Set(this.multipleBoxesSelectedIds)
      // Combine sets
      const combinedSet = new Set([...set1, ...set2])
      // Convert back to array
      boxIds = [...combinedSet]
      this.multipleBoxesSelectedIds = boxIds
      const updates = {
        userId: userStore.id,
        boxIds
      }
      broadcastStore.update({ updates, action: 'updateRemoteBoxesSelected' })
    },
    addToMultipleBoxesSelected (boxId) {
      this.addMultipleToMultipleBoxesSelected([boxId])
      postMessage.sendHaptics({ name: 'selection' })
    },
    removeFromMultipleBoxesSelected (boxId) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      utils.typeCheck({ value: boxId, type: 'string' })
      if (!this.multipleBoxesSelectedIds.includes(boxId)) { return }
      this.multipleBoxesSelectedIds = this.multipleBoxesSelectedIds.filter(id => {
        return id !== boxId
      })
      const updates = {
        userId: userStore.id,
        boxId
      }
      broadcastStore.update({ updates, action: 'removeFromRemoteBoxesSelected' })
    },
    normalizeTriggerSonarPing (event, position) {
      const userStore = useUserStore()
      const broadcastStore = useBroadcastStore()
      const ping = utils.cursorPositionInSpace(event, position)
      ping.color = userStore.color
      this.triggerSonarPing(ping)
      broadcastStore.update({ updates: ping, action: 'triggerSonarPing' })
    },
    updateCurrentUserIsPanning (value) {
      const prevValue = this.currentUserIsPanning
      if (!prevValue && value) {
        this.triggerPanningStart()
      }
      this.currentUserIsPanning = value
    },
    updateLastInteractedConnectionColor (color) {
      color = colord(color).toHex()
      this.lastInteractedConnectionColor = color
    },

    // current space

    async updateCurrentUserIsInvitedButCannotEditCurrentSpace (space) {
      const userStore = useUserStore()
      space = space || this.currentSpace
      const isSignedIn = userStore.getUserIsSignedIn
      const invitedSpaces = await cache.invitedSpaces()
      const isInvitedToSpace = Boolean(invitedSpaces.find(invitedSpace => invitedSpace.id === space.id))
      const isReadOnlyInvitedToSpace = userStore.getUserIsReadOnlyInvitedToSpace(space)
      const inviteRequiresSignIn = !isSignedIn && isInvitedToSpace
      const value = isReadOnlyInvitedToSpace || inviteRequiresSignIn
      this.currentUserIsInvitedButCannotEditCurrentSpace = value
    },

    // scrolling and zoom

    // position: the page scroll the space would need without an outside space offset, negative when the space is moved away from the top left
    async updateSpacePosition (position) {
      const canHaveOutsideSpace = this.spaceZoomPercent < consts.spaceZoom.default
      const offset = {}
      const scroll = {}
      const axes = ['x', 'y']
      axes.forEach(axis => {
        // scroll can't be negative, so the outside space offset makes up the rest
        if (position[axis] < 0 && canHaveOutsideSpace) {
          offset[axis] = -position[axis]
          scroll[axis] = 0
        } else {
          offset[axis] = 0
          scroll[axis] = Math.max(position[axis], 0)
        }
      })
      this.spaceZoomOffset = offset
      // scroll after the scaled space renders, otherwise scrollTo clamps to the old space size
      await nextTick()
      window.scrollTo(scroll.x, scroll.y)
      // the browser rounds scroll to the pixel grid, so shift the space by the remainder to keep it exactly in place
      // otherwise slow zooming jitters by a pixel, and the rounding adds up into drift
      const remainder = {
        x: window.scrollX - scroll.x,
        y: window.scrollY - scroll.y
      }
      const isRounding = Math.abs(remainder.x) < 1 && Math.abs(remainder.y) < 1
      if (!isRounding) { return }
      this.spaceZoomOffset = {
        x: offset.x + remainder.x,
        y: offset.y + remainder.y
      }
    },
    // outside space shrinks as zoom nears the default, where there is none
    // otherwise zooming in past the default with outside space showing snaps the space to the page edge
    clampSpacePositionToOutsideSpace (position) {
      const minZoom = consts.spaceZoom.min
      const defaultZoom = consts.spaceZoom.default
      let ratio = (defaultZoom - this.spaceZoomPercent) / (defaultZoom - minZoom)
      ratio = Math.max(ratio, 0)
      return {
        x: Math.max(position.x, -this.viewportWidth * ratio),
        y: Math.max(position.y, -this.viewportHeight * ratio)
      }
    },
    // ios safari reverts scrollTo calls made while a finger is down, so touch gestures only move the space with its offset
    updateSpacePositionWhileTouching (position) {
      position = this.clampSpacePositionToOutsideSpace(position)
      this.spaceZoomOffset = {
        x: window.scrollX - position.x,
        y: window.scrollY - position.y
      }
    },
    // panning with the finger left over from a pinch
    panSpaceWhileTouching (delta) {
      const offset = this.spaceZoomOffset
      const position = {
        x: window.scrollX - offset.x + delta.x,
        y: window.scrollY - offset.y + delta.y
      }
      this.updateSpacePositionWhileTouching(position)
    },
    // after the touch, move the space from the offset back into page scroll
    updateSpacePositionAfterTouch () {
      const offset = this.spaceZoomOffset
      const position = {
        x: window.scrollX - offset.x,
        y: window.scrollY - offset.y
      }
      return this.updateSpacePosition(position)
    },
    // target: where the space point under origin should end up, for panning while pinching. defaults to origin
    async zoomSpaceTo ({ percent, origin, target }) {
      percent = Math.max(percent, consts.spaceZoom.min)
      percent = Math.min(percent, consts.spaceZoom.max)
      const prevZoom = this.getSpaceZoomDecimal
      const zoom = percent / 100
      const viewportCenter = { x: this.viewportWidth / 2, y: this.viewportHeight / 2 }
      origin = origin || viewportCenter
      target = target || origin
      const isPanning = target.x !== origin.x || target.y !== origin.y
      if (zoom === prevZoom && !isPanning) { return }
      const offset = this.spaceZoomOffset
      // space point currently under the origin
      const point = {
        x: (window.scrollX + origin.x - offset.x) / prevZoom,
        y: (window.scrollY + origin.y - offset.y) / prevZoom
      }
      let position = {
        x: (point.x * zoom) - target.x,
        y: (point.y * zoom) - target.y
      }
      this.spaceZoomPercent = percent
      if (this.isPinchZooming) {
        this.updateSpacePositionWhileTouching(position)
        return
      }
      position = this.clampSpacePositionToOutsideSpace(position)
      await this.updateSpacePosition(position)
    },
    zoomSpace ({ shouldZoomIn, shouldZoomOut, speed, origin }) {
      this.closeAllDialogs()
      let percent = this.spaceZoomPercent
      if (shouldZoomIn) {
        percent = percent + speed
      } else if (shouldZoomOut) {
        percent = percent - speed
      } else {
        return
      }
      return this.zoomSpaceTo({ percent, origin })
    },

    // toolbar mode

    updateCurrentUserToolbar (value) {
      const userStore = useUserStore()
      const canOnlyComment = userStore.getUserIsCommentOnly
      if (canOnlyComment) { return }
      this.currentUserToolbar = value
      this.drawingEraserIsActive = false
    },
    toggleCurrentUserToolbar (value) {
      const userStore = useUserStore()
      const canOnlyComment = userStore.getUserIsCommentOnly
      const prevValue = this.currentUserToolbar
      if (canOnlyComment) { return }
      if (value === prevValue) {
        this.currentUserToolbar = 'card'
      } else {
        this.currentUserToolbar = value
      }
      this.drawingEraserIsActive = false
    },
    toggleDrawingEraserIsActive () {
      const value = !this.drawingEraserIsActive
      this.drawingEraserIsActive = value
    },

    // card votes

    updateCardVote ({ cardId, shouldIncrement, shouldDecrement }) {
      const prevVote = this.cardVotes.get(cardId)
      if (!prevVote) {
        this.cardVotes.set(cardId, { shouldIncrement, shouldDecrement })
        return
      }
      const isUndoDecrementVote = prevVote.shouldIncrement && shouldDecrement
      const isUndoIncrementVote = prevVote.shouldDecrement && shouldIncrement
      if (isUndoDecrementVote) {
        this.cardVotes.set(cardId, { shouldDecrement: null })
      } else if (isUndoIncrementVote) {
        this.cardVotes.set(cardId, { shouldIncrement: null })
      } else {
        this.cardVotes.set(cardId, { shouldIncrement, shouldDecrement })
      }
    },
    getShouldPreventCardVote ({ cardId, shouldIncrement, shouldDecrement }) {
      const prevVote = this.cardVotes.get(cardId)
      if (!prevVote) { return }
      if (prevVote.shouldIncrement && shouldIncrement) { return true }
      if (prevVote.shouldDecrement && shouldDecrement) { return true }
    }
  }
})
