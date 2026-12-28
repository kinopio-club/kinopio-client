import { nextTick } from 'vue'
import { defineStore } from 'pinia'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useConnectionStore } from '@/stores/useConnectionStore'
import { useSpaceStore } from '@/stores/useSpaceStore'
import { useApiStore } from '@/stores/useApiStore'
import { useUserNotificationStore } from '@/stores/useUserNotificationStore'
import { useGroupStore } from '@/stores/useGroupStore'
import { useBroadcastStore } from '@/stores/useBroadcastStore'
import { useThemeStore } from '@/stores/useThemeStore'

import utils from '@/utils.js'
import consts from '@/consts.js'
import cache from '@/cache.js'
import postMessage from '@/postMessage.js'

import randomColor from 'randomcolor'
import { nanoid } from 'nanoid'
import uniqBy from 'lodash-es/uniqBy'
import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
dayjs.extend(timezone)

export const useUserStore = defineStore('user', {
  state: () => ({
    id: nanoid(),
    lastSpaceId: '',
    color: randomColor({ luminosity: 'light' }),
    name: undefined,
    description: undefined,
    website: undefined,
    apiKey: '',
    arenaAccessToken: '',
    favoriteUsers: [],
    favoriteSpaces: [],
    favoriteColors: [],
    hiddenSpaces: [],
    cardsCreatedCount: 0,
    cardsCreatedCountRaw: 0,
    isUpgraded: false,
    isModerator: false,
    filterShowUsers: false,
    filterShowDateUpdated: false,
    filterShowAbsoluteDates: false,
    filterUnchecked: false,
    filterComments: false,
    shouldHideDateCards: false,
    shouldEmailNotifications: true,
    shouldEmailBulletin: true,
    shouldEmailWeeklyReview: true,
    shouldShowMoreAlignOptions: false,
    shouldUseLastConnectionColor: true,
    shouldShowItemActions: false,
    shouldShowMultipleSelectedLineActions: false,
    shouldShowMultipleSelectedBoxActions: false,
    shouldShowMultipleSelectedListActions: false,
    shouldShowCurrentSpaceTags: false,
    showInExploreUpdatedAt: null, // date
    defaultSpaceBackground: undefined,
    defaultSpaceBackgroundGradient: undefined,
    defaultSpaceBackgroundTint: undefined,
    newCardColor: undefined,
    defaultConnectionControlPoint: consts.straightLineConnectionPathControlPoint,
    shouldUseStickyCards: true,
    shouldIncreaseUIContrast: false,
    shouldPauseConnectionDirections: false,
    shouldInvertZoom: false,
    lastUsedImagePickerService: '',
    theme: null,
    themeIsSystem: false,
    outsideSpaceBackgroundIsStatic: false,
    shouldDisableHapticFeedback: false,
    isDebugMode: false,
    studentDiscountIsAvailable: false,
    lastSidebarSection: '',
    prevInviteEmails: '',
    prevHeaderFontId: 0,
    cardSettingsShiftEnterShouldAddChildCard: true,
    cardSettingsCardWrapWidth: consts.normalCardWrapWidth,
    prevSettingsSection: null,
    disabledKeyboardShortcuts: ['newSpace'],
    cardDetailsResizeWidth: null,
    cardDetailsIsBelowCard: false,
    shouldShowMinimap: true,
    shouldPreventJiggle: false,
    affiliatePromoCode: null,

    // billing

    downgradeAt: null,
    appleAppAccountToken: null,
    appleSubscriptionIsActive: null,
    stripePlanIsPurchased: null,
    stripeSubscriptionId: null,

    // space filters

    dialogSpaceFilterByGroup: {},
    dialogSpaceFilterByUser: {},
    dialogSpaceFilterShowHidden: false,
    dialogSpaceFilterSortBy: null, // null, updatedAt, createdAt, alphabetical
    dialogSpaceFilterByTemplates: false,

    // user tags

    tags: [],

    // drawing

    drawingBrushSize: 'm',
    drawingColor: undefined
  }),

  getters: {
    getUserAllState () {
      return { ...this.$state }
    },
    getUserPublicMeta () {
      const spaceStore = useSpaceStore()
      return utils.userMeta(this.getUserAllState, spaceStore.getSpaceAllState)
    },
    getUserIsSignedIn () {
      return Boolean(this.apiKey)
    },
    getUserCredentials () {
      const spaceStore = useSpaceStore()
      const space = spaceStore.getSpaceAllState
      const apiKey = this.apiKey
      const collaboratorKey = space.collaboratorKey
      const readOnlyKey = spaceStore.getSpaceReadOnlyKey(space)
      const userId = this.id
      return { apiKey, collaboratorKey, readOnlyKey, userId }
    },
    getUserCardsCreatedIsOverLimit () {
      const freeCardsCreatedLimit = consts.freeCardsCreatedLimit
      if (this.isUpgraded) { return }
      if (this.cardsCreatedCount >= freeCardsCreatedLimit) { return true }
    },
    getShouldPreventCardsCreatedCountUpdate () {
      const spaceStore = useSpaceStore()
      const spaceCreatorIsUpgraded = spaceStore.getSpaceCreatorIsUpgraded
      const userIsCreator = spaceStore.getSpaceCreatorIsCurrentUser
      return (spaceCreatorIsUpgraded && !userIsCreator)
    },
    getUserTotalItemFadingFiltersActive () {
      const globalStore = useGlobalStore()
      let userFilters = 0
      if (this.filterUnchecked) {
        userFilters += 1
      }
      const tagNames = globalStore.filteredTagNames
      const connections = globalStore.filteredConnectionColors
      const frames = globalStore.filteredFrameIds
      const boxes = globalStore.filteredBoxIds
      return userFilters + tagNames.length + connections.length + frames.length + boxes.length
    },
    getUserIsUnableToEditUnlessSignedIn () {
      const spaceStore = useSpaceStore()
      const spaceIsOpen = spaceStore.privacy === 'open'
      const isSignedIn = Boolean(this.apiKey)
      return !isSignedIn && spaceIsOpen
    },
    getUserIsSpaceCreator () {
      const spaceStore = useSpaceStore()
      return spaceStore.getSpaceCreator?.id === this.id
    },
    getUserIsSpaceUser () {
      const spaceStore = useSpaceStore()
      const space = spaceStore.getSpaceAllState
      let userIsInSpace = Boolean(space.users?.find(user => {
        return user.id === this.id
      }))
      userIsInSpace = userIsInSpace || space.userId === this.id
      return userIsInSpace
    },
    getUserIsSpaceCollaborator () {
      const spaceStore = useSpaceStore()
      if (spaceStore.collaborators) {
        return Boolean(spaceStore.collaborators.find(collaborator => {
          return collaborator.id === this.id
        }))
      }
      return false
    },
    getUserDrawingColor () {
      return this.drawingColor || this.color
    },
    getUserIsSpaceMember () {
      const groupStore = useGroupStore()
      const isSpaceUser = this.getUserIsSpaceUser
      const isSpaceCollaborator = this.getUserIsSpaceCollaborator
      const isGroupMember = groupStore.getIsCurrentSpaceGroupUser
      return Boolean(isSpaceUser || isSpaceCollaborator || isGroupMember)
    },
    getUserCanEditSpace () {
      const globalStore = useGlobalStore()
      const spaceStore = useSpaceStore()
      if (globalStore.isEmbedMode) { return }
      const spaceIsOpen = spaceStore.privacy === 'open'
      const currentUserIsSignedIn = this.getUserIsSignedIn
      const canEditOpenSpace = spaceIsOpen && currentUserIsSignedIn
      const isSpaceMember = this.getUserIsSpaceMember
      return canEditOpenSpace || isSpaceMember
    },
    getUserSpacePermission () {
      const spaceStore = useSpaceStore()
      const isSpaceUser = this.getUserIsSpaceUser
      const isSpaceCollaborator = this.getUserIsSpaceCollaborator
      const spaceHasNoUsers = !spaceStore.users?.length
      if (isSpaceUser || spaceHasNoUsers) {
        return 'user'
      } else if (isSpaceCollaborator) {
        return 'collaborator'
      } else {
        return 'spectator'
      }
    },
    getUserIsCommentOnly () {
      const canEditSpace = this.getUserCanEditSpace
      const isSpaceMember = this.getUserIsSpaceMember
      return canEditSpace && !isSpaceMember
    }
  },

  actions: {

    getUserIsCurrentUser (user) {
      return Boolean(this.id === user?.id)
    },
    getUserTagByName (name) {
      return this.tags.find(tag => tag.name === name)
    },
    getUserIsOtherSpaceMember (space) {
      const spaceStore = useSpaceStore()
      const groupStore = useGroupStore()
      space = space || spaceStore.getSpaceAllState
      const isSpaceUser = this.getUserIsSpaceUser
      const isSpaceCollaborator = this.getUserIsSpaceCollaborator
      const isGroupMember = groupStore.getIsCurrentSpaceGroupUser
      return Boolean(isSpaceUser || isSpaceCollaborator || isGroupMember)
    },
    getUserCanEditBox (box) {
      const isSpaceMember = this.getUserIsSpaceMember
      if (isSpaceMember) { return true }
      const canEditSpace = this.getUserCanEditSpace
      const createdBox = this.getUserIsBoxCreator(box)
      if (canEditSpace && createdBox) { return true }
      return false
    },
    getUserIsBoxCreator (box) {
      const isCreatedByUser = this.id === box.userId
      const isNoUser = !box.userId
      return isCreatedByUser || isNoUser
    },
    getUserIsCardCreator (card) {
      if (!card) { return }
      const isCreatedByUser = this.id === card.userId
      const isNoUser = !card.userId && !card.nameUpdatedByUserId
      return isCreatedByUser || isNoUser
    },
    getUserCanEditCard (card) {
      const isSpaceMember = this.getUserIsSpaceMember
      if (isSpaceMember) { return true }
      const canEditSpace = this.getUserCanEditSpace
      const getUserIsCardCreator = this.getUserIsCardCreator(card)
      if (canEditSpace && getUserIsCardCreator) { return true }
      return false
    },
    getUserTotalFiltersActive () {
      let userFilters = this.getUserTotalItemFadingFiltersActive
      if (this.filterShowUsers) {
        userFilters += 1
      }
      if (this.filterShowDateUpdated) {
        userFilters += 1
      }
      if (this.filterComments) {
        userFilters += 1
      }
      return userFilters
    },
    getUserIsReadOnlyInvitedToSpace (space) {
      const globalStore = useGlobalStore()
      return globalStore.spaceReadOnlyKey.spaceId === space.id
    },
    getItemIsCreatedByUser (item) {
      return this.id === item.userId
    },
    getUserIsSpaceUserByUser (user) {
      const spaceStore = useSpaceStore()
      const isUser = spaceStore.users.find(spaceUser => spaceUser.id === user.id)
      return isUser
    },
    getUsersByCardAtUserMentions (card) {
      const isAtUserMentions = utils.arrayHasItems(card.atUserMentions)
      if (!isAtUserMentions) { return [] }
      let users = card.atUserMentions.map(mention => this.getAtUserMentionById(mention.userId))
      users = users.filter(user => Boolean(user))
      users = uniqBy(users, 'id')
      return users
    },
    getAtUserMentionById (userId) {
      const globalStore = useGlobalStore()
      const spaceStore = useSpaceStore()
      return spaceStore.getSpaceUserById(userId) || globalStore.getOtherUserById(userId)
    },

    // init

    async initializeUserState (user) {
      if (utils.userIsUpgraded(user)) {
        user.isUpgraded = true
      } else {
        user.isUpgraded = false
      }
      if (user.apiKey) {
        postMessage.send({ name: 'setApiKey', value: user.apiKey })
      }
      this.$state = user
      await cache.saveUser(user)
    },
    updateUserDefaultTimezone () {
      if (this.timezone) { return }
      const timezone = dayjs.tz.guess()
      this.updateUser({ timezone })
    },

    // create

    async createNewUser () {
      console.info('🌸 Create new user')
      this.themeIsSystem = true
      this.appleAppAccountToken = self.crypto.randomUUID()
      if (utils.isMobile()) {
        this.shouldShowMinimap = false
      }
      const allState = { ...this.$state }
      cache.saveUser(allState)
    },
    async restoreRemoteUser () {
      try {
        const apiStore = useApiStore()
        const themeStore = useThemeStore()
        if (!this.getUserIsSignedIn) { return }
        const user = await apiStore.getUser()
        if (!user) { return }
        user.updatedAt = utils.unixTime(user.updatedAt)
        console.info('🌸 Initialize user from remote', user)
        this.initializeUserState(user)
        themeStore.restoreTheme()
      } catch (error) {
        console.error('🚒 restoreRemoteUser', error)
        if (error.status === 401) {
          this.signOut()
        }
      }
    },
    async restoreUserAssociatedData () {
      const globalStore = useGlobalStore()
      const apiStore = useApiStore()
      const groupStore = useGroupStore()
      try {
        globalStore.isLoadingFavorites = true
        if (!this.getUserIsSignedIn) {
          globalStore.isLoadingFavorites = false
          return
        }
        const [favoriteSpaces, favoriteUsers, favoriteColors, hiddenSpaces, tags, groups] = await Promise.all([
          apiStore.getUserFavoriteSpaces(),
          apiStore.getUserFavoriteUsers(),
          apiStore.getUserFavoriteColors(),
          apiStore.getUserHiddenSpaces(),
          apiStore.getUserTags(),
          apiStore.getUserGroups()
        ])
        if (favoriteUsers) {
          this.favoriteUsers = favoriteUsers
        }
        if (favoriteSpaces) {
          this.favoriteSpaces = favoriteSpaces
        }
        if (favoriteColors) {
          this.favoriteColors = favoriteColors
        }
        if (hiddenSpaces) {
          this.hiddenSpaces = hiddenSpaces
        }
        if (tags) {
          const newTags = uniqBy(tags, 'name')
          this.tags = newTags
        }
        if (groups) {
          groupStore.restoreGroups(groups)
        }
        globalStore.isLoadingFavorites = false
      } catch (error) {
        console.error('🚒 restoreUserAssociatedData', error)
      }
    },
    checkIfShouldJoinGroup () {
      const globalStore = useGlobalStore()
      const groupStore = useGroupStore()
      if (!globalStore.groupToJoinOnLoad) { return }
      if (this.getUserIsSignedIn) {
        groupStore.joinGroup()
      } else {
        globalStore.shouldNotifyIsJoiningGroup = false
        globalStore.notifySignUpToJoinGroup = true
      }
    },
    checkIfShouldApplyAffiliatePromo () {
      const globalStore = useGlobalStore()
      if (!globalStore.currentUserAffiliatePromoCode) { return }
      this.updateUser({
        affiliatePromoCode: globalStore.currentUserAffiliatePromoCode
      })
    },
    async initializeUser () {
      const globalStore = useGlobalStore()
      const themeStore = useThemeStore()
      const cachedUser = await cache.user()
      if (utils.objectHasKeys(cachedUser)) {
        console.info('🌸 Initialize user from cache', cachedUser.id)
        this.updateUserState(cachedUser)
        themeStore.restoreTheme()
        this.restoreRemoteUser()
        this.restoreUserAssociatedData()
      } else {
        this.createNewUser()
        themeStore.restoreTheme()
      }
      globalStore.triggerUserIsLoaded()
      this.checkIfShouldJoinGroup()
      this.updateUserDefaultTimezone()
      console.log('🍍 initializeUser', this.getUserAllState)
    },

    // update

    updateUserState (update) {
      const keys = Object.keys(update)
      for (const key of keys) {
        this[key] = update[key]
      }
    },
    broadcastUpdateUser (update) {
      const spaceStore = useSpaceStore()
      const broadcastStore = useBroadcastStore()
      const permission = utils.capitalizeFirstLetter(this.getUserSpacePermission) // User, Collaborator, Spectator
      const action = `update${permission}`
      broadcastStore.update({ updates: update, store: 'spaceStore', action })
      const user = { ...this.$state }
      user.userId = user.id
      spaceStore.updateUser(user)
      spaceStore.updateCollaborator(user)
    },
    async updateUser (update) {
      const apiStore = useApiStore()
      this.updateUserState(update)
      await cache.updateUser(update)
      this.broadcastUpdateUser(update)
      await apiStore.addToQueue({ name: 'updateUser', body: update })
    },

    // favorites

    async updateUserFavoriteSpace (space, shouldAdd) {
      const apiStore = useApiStore()
      const userNotificationStore = useUserNotificationStore()
      if (shouldAdd) {
        this.favoriteSpaces.push(space)
        userNotificationStore.addFavoriteSpace(space)
      } else {
        this.favoriteSpaces = this.favoriteSpaces.filter(favoriteSpace => {
          return favoriteSpace.id !== space.id
        })
        userNotificationStore.removeFavoriteSpace(space)
      }
      const body = { spaceId: space.id, value: shouldAdd }
      await apiStore.addToQueue({ name: 'updateFavoriteSpace', body, spaceId: space.id })
    },
    async updateUserFavoriteUser (user, shouldAdd) {
      const apiStore = useApiStore()
      const userNotificationStore = useUserNotificationStore()
      if (shouldAdd) {
        this.favoriteUsers.push(user)
        userNotificationStore.addFavoriteUser(user)
      } else {
        this.favoriteUsers = this.favoriteUsers.filter(favoriteUser => {
          return favoriteUser.id !== user.id
        })
        userNotificationStore.removeFavoriteUser(user)
      }
      const body = { favoriteUserId: user.id, value: shouldAdd }
      await apiStore.addToQueue({ name: 'updateFavoriteUser', body })
    },
    async updateUserFavoriteColor (color, shouldAdd) {
      const apiStore = useApiStore()
      color = color.color
      if (shouldAdd) {
        this.favoriteColors.push(color)
      } else {
        this.favoriteColors = this.favoriteColors.filter(favoriteColor => {
          return favoriteColor !== color
        })
      }
      const body = { color, value: shouldAdd }
      await apiStore.addToQueue({ name: 'updateFavoriteColor', body })
    },

    async updateUserFavoriteSpaceIsEdited (space) {
      this.favoriteSpaces = this.favoriteSpaces.map(favoriteSpace => {
        if (favoriteSpace.id === space.id) {
          favoriteSpace.isEdited = false
        }
        return space
      })
      await cache.updateUser({
        favoriteSpaces: this.favoriteSpaces
      })
    },

    // keyboard shortcuts

    async addToDisabledKeyboardShortcuts (value) {
      this.disabledKeyboardShortcuts.push(value)
      const disabled = utils.clone(this.disabledKeyboardShortcuts)
      await cache.updateUser({
        disabledKeyboardShortcuts: disabled
      })
    },
    async removeFromDisabledKeyboardShortcuts (value) {
      this.disabledKeyboardShortcuts = this.disabledKeyboardShortcuts.filter(shortcutName => value !== shortcutName)
      const disabled = utils.clone(this.disabledKeyboardShortcuts)
      await cache.updateUser({
        disabledKeyboardShortcuts: disabled
      })
    },

    // last space id

    async clearUserLastSpaceId () {
      const spaces = await cache.getAllSpaces()
      const lastSpace = spaces[1]
      if (lastSpace) {
        this.updateUser({ lastSpace: lastSpace.id })
      } else {
        this.updateUser({ lastSpace: '' })
      }
    },

    // card limit

    async updateUserCardsCreatedCount (cards, shouldDecrement) {
      const apiStore = useApiStore()
      cards = cards.filter(card => Boolean(card))
      cards = cards.filter(card => !card.isCreatedBySystem)
      cards = cards.filter(card => this.getUserIsCurrentUser({ id: card.userId }))
      let delta = cards.length
      if (!delta) { return }
      if (shouldDecrement) {
        delta = -delta
      }
      const count = this.cardsCreatedCount + delta
      const shouldUpdate = !this.getShouldPreventCardsCreatedCountUpdate
      this.cardsCreatedCountRaw = count
      if (shouldUpdate) {
        this.cardsCreatedCount = count
        cache.updateUser({ cardsCreatedCount: count, cardsCreatedCountRaw: count })
        this.checkIfShouldNotifyCardsCreatedIsOverLimit()
      }
    },
    checkIfShouldNotifyCardsCreatedIsOverLimit () {
      const globalStore = useGlobalStore()
      const spaceStore = useSpaceStore()
      if (!globalStore.notifyCardsCreatedIsOverLimit) { return }
      if (spaceStore.getShouldPreventAddFreeCard) { return }
      globalStore.updateNotifyCardsCreatedIsOverLimit(false)
    },
    getUserCardsCreatedWillBeOverLimit (count) {
      if (this.isUpgraded) { return }
      if (this.cardsCreatedCount + count > consts.freeCardsCreatedLimit) { return true }
    },
    getUserCardsCreatedWillBeOverLimitFromNewSpace (space) {
      if (space.name === 'Hello Kinopio') { return }
      const cards = space.cards || []
      const count = cards.filter(card => !card.isCreatedBySystem && !card.isRemoved).length
      if (!count) { return }
      return this.getUserCardsCreatedWillBeOverLimit(count)
    },

    // created spaces

    async getUserHasCreatedSpace () {
      const defaultSpaceNames = ['Hello Kinopio', 'Inbox']
      const spaces = await cache.getAllSpaces() // only checks cached spaces, for speed
      return spaces.some(space => {
        if (defaultSpaceNames.includes(space.name)) { return false }
        return space.userId === this.id
      })
    },

    // inbox

    async getInboxSpace () {
      const apiStore = useApiStore()
      let space = await cache.getInboxSpace()
      if (!space) {
        try {
          space = await apiStore.getUserInboxSpace()
        } catch (error) {
          console.warn('🚑 inboxSpace', error)
        }
      }
      return space
    },

    // are.na

    async updateUserArenaAccessToken (arenaReturnedCode) {
      const globalStore = useGlobalStore()
      const apiStore = useApiStore()
      console.info('updateArenaAccessToken')
      globalStore.importArenaChannelIsVisible = true
      globalStore.isAuthenticatingWithArena = true
      const { arenaAccessToken } = await apiStore.updateArenaAccessToken(arenaReturnedCode)
      this.arenaAccessToken = arenaAccessToken
      globalStore.importArenaChannelIsVisible = true
      globalStore.isAuthenticatingWithArena = false
      await apiStore.addToQueue({
        name: 'updateUser',
        body: { arenaAccessToken }
      })
    },

    // drawing

    cycleDrawingBrushSize () {
      const prevValue = this.drawingBrushSize
      const sizes = Object.keys(consts.drawingBrushSizeDiameter)
      const currentIndex = sizes.indexOf(prevValue)
      let value
      if (currentIndex === -1 || currentIndex === sizes.length - 1) {
        value = sizes[0]
      } else {
        value = sizes[currentIndex + 1]
      }
      this.drawingBrushSize = value
    },

    // notify

    notifyReadOnly (position) {
      const globalStore = useGlobalStore()
      const canEditSpace = this.getUserCanEditSpace
      if (canEditSpace) { return }
      const cannotEdit = this.getUserIsUnableToEditUnlessSignedIn
      const notificationWithPosition = document.querySelector('.notifications-with-position .item')
      if (cannotEdit) {
        globalStore.addNotificationWithPosition({ message: 'Sign in to Edit', position, type: 'info', layer: 'space', icon: 'cancel' })
      } else {
        globalStore.addNotificationWithPosition({ message: 'Space is Read Only', position, type: 'info', layer: 'space', icon: 'cancel' })
      }
    },
    notifyUpgrade (position) {
      const globalStore = useGlobalStore()
      const spaceStore = useSpaceStore()
      const cannotAdd = spaceStore.getShouldPreventAddFreeCard
      if (cannotAdd) {
        globalStore.addNotificationWithPosition({ message: 'Upgrade to Add', position, type: 'danger', layer: 'app', icon: 'cancel' })
      }
    },

    // hidden spaces

    async updateUserHiddenSpace (spaceId, isHidden) {
      const apiStore = useApiStore()
      const space = { id: spaceId }
      if (isHidden) {
        this.hiddenSpaces.push(space)
      } else {
        this.hiddenSpaces = this.hiddenSpaces.filter(space => {
          return space?.id !== spaceId
        })
      }
      await apiStore.addToQueue({
        name: 'updateSpaceIsHidden',
        body: {
          spaceId,
          isHidden
        }
      })
    },

    // filters

    clearUserFilters () {
      this.updateUser({
        filterShowUsers: false,
        filterShowDateUpdated: false,
        filterShowAbsoluteDates: false,
        filterUnchecked: false,
        filterComments: false
      })
    },

    // sign out

    async signOut () {
      postMessage.send({ name: 'onLogout' })
      this.clearUserLastSpaceId()
      await cache.removeAll()
      // clear history wipe state from vue-router
      window.history.replaceState({}, 'Kinopio', '/')
      location.reload()
    }
  }
})
