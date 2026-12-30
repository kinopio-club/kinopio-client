<script setup>
import { reactive, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useCardStore } from '@/stores/useCardStore'
import { useConnectionStore } from '@/stores/useConnectionStore'
import { useBoxStore } from '@/stores/useBoxStore'
import { useListStore } from '@/stores/useListStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'
import { useThemeStore } from '@/stores/useThemeStore'
import { useUserNotificationStore } from '@/stores/useUserNotificationStore'

import TagPickerStyleActions from '@/components/dialogs/TagPickerStyleActions.vue'
import ColorPicker from '@/components/dialogs/ColorPicker.vue'
import FontPicker from '@/components/dialogs/FontPicker.vue'
import FramePicker from '@/components/dialogs/FramePicker.vue'
import AtMentionPicker from '@/components/dialogs/AtMentionPicker.vue'
import UrlPreviewOptions from '@/components/UrlPreviewOptions.vue'
import utils from '@/utils.js'
import consts from '@/consts.js'

import uniq from 'lodash-es/uniq'
import { nanoid } from 'nanoid'

const globalStore = useGlobalStore()
const cardStore = useCardStore()
const connectionStore = useConnectionStore()
const boxStore = useBoxStore()
const listStore = useListStore()
const userStore = useUserStore()
const spaceStore = useSpaceStore()
const themeStore = useThemeStore()
const userNotificationStore = useUserNotificationStore()

let unsubscribes

onMounted(() => {
  window.addEventListener('keydown', handleEscapeKeyDown, true)
  window.addEventListener('keyup', handleEscapeKeyUp, true)
  updateDefaultColor(utils.cssVariable('secondary-background'))

  const globalActionUnsubscribe = globalStore.$onAction(
    ({ name, args }) => {
      if (name === 'triggerCloseChildDialogs' && props.visible) {
        const shouldPreventEmit = true
        closeDialogs(shouldPreventEmit)
      } else if (name === 'triggerUpdateTheme') {
        updateDefaultColor(utils.cssVariable('secondary-background'))
      }
    }
  )
  unsubscribes = () => {
    globalActionUnsubscribe()
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleEscapeKeyDown, true)
  window.removeEventListener('keyup', handleEscapeKeyUp, true)
  unsubscribes()
})

const emit = defineEmits(['closeDialogs', 'action', 'escapeChildDialog'])

const props = defineProps({
  visible: Boolean,
  labelIsVisible: Boolean,
  tagsInCard: Array,
  backgroundColor: String,
  backgroundColorIsFromTheme: Boolean,
  parentIsCardDetails: Boolean,
  hiddenButtons: { // data-names
    type: Array,
    default () { return [] }
  },
  focusedButton: String, // data-name
  cards: {
    type: Array,
    default () { return [] }
  }
})

const state = reactive({
  tagPickerIsVisible: false,
  colorPickerIsVisible: false,
  fontPickerIsVisible: false,
  framePickerIsVisible: false,
  atMentionPickerIsVisible: false,
  urlPreviewOptionsIsVisible: false,
  defaultColor: '#e3e3e3'
})

const canEditSpace = computed(() => userStore.getUserCanEditSpace)
const canOnlyComment = computed(() => userStore.getUserIsCommentOnly)
const isSpaceMember = computed(() => userStore.getUserIsSpaceMember)

const canEditAll = computed(() => {
  if (isSpaceMember.value) { return true }
  const editableCards = props.cards.filter(card => userStore.getUserCanEditCard(card))
  return editableCards.length === props.cards.length
})

const isNotCollaborator = computed(() => {
  if (canOnlyComment.value) { return true }
  return !canEditAll.value
})

const updateDefaultColor = (color) => {
  state.defaultColor = color
}

const cardIds = computed(() => props.cards.map(card => card.id))
const isSingleCard = computed(() => props.cards.length === 1)
const isBoxDetails = computed(() => Boolean(globalStore.boxDetailsIsVisibleForBoxId))

// buttons

const buttonNames = {
  h1: 'Header h1',
  h2: 'Header h2',
  font: 'Font',
  tag: 'Tag',
  frame: 'Frame',
  color: 'Color',
  lock: 'Lock to Background',
  comment: 'Comment',
  atMention: '@User or @Date Mention',
  counter: 'Vote Counter',
  url: 'URL'
}
const buttonIsVisible = (name) => !props.hiddenButtons.includes(name)
const buttonClasses = (name, isActive) => {
  const isFocused = props.focusedButton === name
  return { active: isActive, hover: isFocused && !isActive }
}
const headerButtonsIsVisible = computed(() => buttonIsVisible(buttonNames.h1) || buttonIsVisible(buttonNames.h2))
const onlyOneHeaderButtonIsVisible = computed(() => buttonIsVisible(buttonNames.h1) !== buttonIsVisible(buttonNames.h2))
const fontButtonIsVisible = computed(() => isHeaderSelected.value && buttonIsVisible(buttonNames.font))
// emitted before the action is applied, so that the parent can update the card first
const emitAction = (name) => {
  emit('action', name)
}

// utils

const closeDialogs = (shouldPreventEmit) => {
  state.tagPickerIsVisible = false
  state.atMentionPickerIsVisible = false
  state.colorPickerIsVisible = false
  state.fontPickerIsVisible = false
  state.framePickerIsVisible = false
  globalStore.userDetailsIsVisible = false
  if (shouldPreventEmit === true) { return }
  emit('closeDialogs')
}

// escape only closes the child dialog, instead of all dialogs
// events are captured so that they don't reach the card name or KeyboardShortcutsHandler

let shouldPreventEscapeKeyUp

const childDialogIsVisible = computed(() => {
  return state.tagPickerIsVisible || state.atMentionPickerIsVisible || state.colorPickerIsVisible || state.fontPickerIsVisible || state.framePickerIsVisible
})
const handleEscapeKeyDown = (event) => {
  if (event.key !== 'Escape') { return }
  shouldPreventEscapeKeyUp = false
  if (!props.visible || !childDialogIsVisible.value) { return }
  if (utils.isCompositionKeyboardEvent(event)) { return }
  event.preventDefault()
  event.stopImmediatePropagation()
  shouldPreventEscapeKeyUp = true
  const shouldPreventEmit = true
  closeDialogs(shouldPreventEmit)
  emit('escapeChildDialog')
}
const handleEscapeKeyUp = (event) => {
  if (event.key !== 'Escape' || !shouldPreventEscapeKeyUp) { return }
  shouldPreventEscapeKeyUp = false
  event.stopImmediatePropagation()
}

// url preview

// same logic as cardUrlPreviewIsVisible in CardDetails, minus urlPreviewIsVisible so hidden previews can be shown again
const cardsWithUrlPreview = computed(() => {
  return props.cards.filter(card => {
    if (!card.urlPreviewUrl) { return }
    const isErrorUrl = card.urlPreviewErrorUrl && card.urlPreviewUrl === card.urlPreviewErrorUrl
    if (isErrorUrl) { return }
    const name = utils.removeMarkdownCodeblocksFromString(card.name) || ''
    const urls = utils.urlsFromString(name) || []
    return urls.some(url => url?.includes(card.urlPreviewUrl))
  })
})
const toggleUrlPreviewOptionsIsVisible = () => {
  emitAction(buttonNames.url)
  state.urlPreviewOptionsIsVisible = !state.urlPreviewOptionsIsVisible
}

// items (cards only)

const items = computed(() => {
  // read from the store because props are only updated after the parent re-renders
  return props.cards.map(card => ({ ...(cardStore.getCard(card.id) || card), isCard: true }))
})

const label = 'CARD'

// update name

const itemsWithPattern = (pattern) => {
  return items.value.filter(item => {
    const name = normalizedName(item.name)
    return Boolean(utils.markdown()[pattern].exec(name))
  })
}
const normalizedName = (name) => {
  name = utils.removeMarkdownCodeblocksFromString(name) || ''
  const urls = utils.urlsFromString(name) || []
  urls.forEach(url => { name = name.replace(url, '') })
  const tags = utils.tagsFromString(name) || []
  tags.forEach(tag => { name = name.replace(tag, '') })
  const checkbox = utils.checkboxFromString(name) || ''
  name = name.replace(checkbox, '')
  return name.trim()
}
const markdown = (pattern) => {
  if (pattern === 'h1Pattern') return '# '
  if (pattern === 'h2Pattern') return '## '
}
const prependToName = ({ pattern, item, nameSegment }) => {
  const md = markdown(pattern)
  let index = item.name.indexOf(nameSegment)
  if (index < 0) { index = 0 }
  const newName = utils.insertStringAtIndex(item.name, md, index)
  updateName(item, newName)
}
const prependToItemNames = (pattern) => {
  items.value.forEach(item => {
    const name = normalizedName(item.name) || ''
    if (utils.markdown()[pattern].exec(name)) { return }
    prependToName({ pattern, item, nameSegment: name })
  })
}
const updateName = (item, newName) => {
  const card = cardStore.getCard(item.id)
  cardStore.updateCard({ id: card.id, name: newName })
}

// tag

const tagNamesInCard = computed(() => {
  if (!props.tagsInCard) { return }
  return props.tagsInCard.map(tag => tag.name)
})
const toggleTagPickerIsVisible = () => {
  emitAction(buttonNames.tag)
  const isVisible = state.tagPickerIsVisible
  closeDialogs()
  state.tagPickerIsVisible = !isVisible
}

// color

const color = computed(() => {
  const colors = items.value.map(item => item.backgroundColor).filter(Boolean)
  const itemsHaveColors = colors.length === items.value.length
  const colorsAreEqual = uniq(colors).length === 1
  if (itemsHaveColors && colorsAreEqual) return colors[0]
  return state.defaultColor
})
const background = computed(() => props.backgroundColor || color.value)
const itemColors = computed(() => spaceStore.getSpaceItemColors.card)
const updateColor = (color) => {
  items.value.forEach(item => {
    if (item.backgroundColor === color) { return }
    updateCard(item, { backgroundColor: color })
  })
}
const removeColor = () => {
  items.value.forEach(item => updateCard(item, { backgroundColor: null }))
}
const toggleColorPickerIsVisible = () => {
  emitAction(buttonNames.color)
  const isVisible = state.colorPickerIsVisible
  closeDialogs()
  state.colorPickerIsVisible = !isVisible
}
const colorClasses = computed(() => {
  if (props.backgroundColorIsFromTheme) {
    return utils.colorClasses({ backgroundColorIsDark: themeStore.getIsThemeDark })
  }
  return utils.colorClasses({ backgroundColor: background.value })
})

// frames

const isFrames = computed(() => {
  const cards = props.cards.filter(card => card.frameId)
  return cards.length === props.cards.length
})
const toggleFramePickerIsVisible = () => {
  emitAction(buttonNames.frame)
  const isVisible = state.framePickerIsVisible
  closeDialogs()
  state.framePickerIsVisible = !isVisible
}

// header h1 h2

const isH1 = computed(() => Boolean(itemsWithPattern('h1Pattern').length))
const isH2 = computed(() => Boolean(itemsWithPattern('h2Pattern').length))
const isH3 = computed(() => Boolean(itemsWithPattern('h3Pattern').length))
const isHeaderSelected = computed(() => isH1.value || isH2.value || isH3.value)

const removeHeaderFromItemNames = () => {
  const headerPattern = new RegExp(/^(?:\[x?\])?[# ]+/gm)
  items.value.forEach(item => {
    let match = item.name.match(headerPattern)
    if (!match) { return }
    match = match[0].replace('[] ', '').replace('[x] ', '')
    const newName = item.name.replace(match, '')
    if (newName !== item.name) { updateName(item, newName) }
  })
}
const toggleHeader = async (pattern) => {
  emitAction(pattern === 'h1Pattern' ? buttonNames.h1 : buttonNames.h2)
  await updateCardDimensions()
  const matches = itemsWithPattern(pattern)
  const shouldPrepend = matches.length < items.value.length
  removeHeaderFromItemNames()
  if (shouldPrepend) {
    await nextTick()
    prependToItemNames(pattern)
  }
}
const toggleFontPickerIsVisible = () => {
  emitAction(buttonNames.font)
  const isVisible = state.fontPickerIsVisible
  closeDialogs()
  state.fontPickerIsVisible = !isVisible
}
const updateHeaderFont = async (font) => {
  props.cards.forEach(card => updateCard(card, { headerFontId: font.id }))
  userStore.updateUser({ prevHeaderFontId: font.id })
  await nextTick()
  connectionStore.updateConnectionPathsByItemIds(cardIds.value)
}
const udpateHeaderFontSize = async (size) => {
  props.cards.forEach(card => updateCard(card, { headerFontSize: size }))
  await nextTick()
  connectionStore.updateConnectionPathsByItemIds(cardIds.value)
}

// lock

const isLocked = computed(() => {
  return items.value.every(item => item.isLocked)
})
const lockedIsDisabled = computed(() => {
  return items.value.every(item => item.listId)
})
const toggleIsLocked = () => {
  emitAction(buttonNames.lock)
  const value = !isLocked.value
  items.value.filter(item => !item.listId).forEach(item => {
    const updates = { isLocked: value }
    if (value) {
      updates.z = 0
    }
    updateCard(item, updates)
  })
}

// comment

const isComment = computed(() => {
  return props.cards.every(card => card.isComment)
})
const toggleIsComment = async () => {
  if (isNotCollaborator.value) { return }
  emitAction(buttonNames.comment)
  const value = !isComment.value
  items.value.forEach(card => {
    const update = {
      id: card.id,
      name: utils.nameWithoutCommentPattern(card.name),
      isComment: value
    }
    if (!card.name) { delete update.name }
    cardStore.updateCard(update)
  })
  await nextTick()
  await updateCardDimensions()
  connectionStore.updateConnectionPathsByItemIds(cardIds.value)
}

// vote counter

const countersIsVisible = computed(() => {
  return props.cards.every(card => card.counterIsVisible)
})
const toggleCounterIsVisible = () => {
  emitAction(buttonNames.counter)
  const counterIsVisible = !countersIsVisible.value
  props.cards.forEach(card => {
    cardStore.updateCard({
      id: card.id,
      counterIsVisible,
      counterValue: card.counterValue || 1
    })
    // update list card positions below
    if (card.listId) {
      const list = listStore.getList(card.listStore)
      cardStore.updateCardDimensions(card.id)
    }
  })
}

// @ mention

const toggleAtMentionPickerIsVisible = async () => {
  emitAction(buttonNames.atMention)
  const isVisible = state.atMentionPickerIsVisible
  closeDialogs()
  state.atMentionPickerIsVisible = !isVisible
}
const replaceAtTextWithUserMention = async (user) => {
  closeDialogs()
  if (!user) { return }
  for (const card of props.cards) {
    let newName = card.name
    const userString = utils.cardUserAtMentionString(user)
    const shouldRemove = newName.includes(userString)
    // remove
    if (shouldRemove) {
      newName = newName.replaceAll(`${userString}`, '')
      cardStore.updateCard({
        id: card.id,
        name: newName
      })
      cardStore.removeAtUserMentions(card, userString)
    // add
    } else {
      newName = `${newName} ${userString}`
      cardStore.updateCard({
        id: card.id,
        name: newName
      })
      await nextTick()
      cardStore.addAtUserMention(card, user, userString)
    }
  }
}
const replaceAtTextWithDateMention = async (date) => {
  closeDialogs()
  if (!date) { return }
  for (const card of props.cards) {
    let newName = card.name
    const dateString = utils.cardDateAtMentionString(date)
    const shouldRemove = newName.includes(dateString)
    // remove
    if (shouldRemove) {
      newName = newName.replaceAll(`${dateString}`, '')
      cardStore.updateCard({
        id: card.id,
        name: newName
      })
      cardStore.removeAtDateMentions(card, dateString)
    // add
    } else {
      newName = `${newName} ${dateString}`
      cardStore.updateCard({
        id: card.id,
        name: newName
      })
      await nextTick()
      cardStore.addAtDateMention(card, date, dateString)
    }
  }
}

// card

const updateCardDimensions = async () => {
  await nextTick()
  setTimeout(async () => {
    cardStore.updateCardsDimensions(cardIds.value)
    await nextTick()
    await nextTick()
  }, 10)
}
const updateCard = async (card, updates) => {
  const update = { id: card.id, ...updates }
  cardStore.updateCard(update)
  await updateCardDimensions()
  connectionStore.updateConnectionPathByItemId(card.id)
}
</script>

<template lang="pug">
section.subsection.style-actions(
  v-if="props.visible"
  @click.left.stop="closeDialogs"
  :class="colorClasses"
)
  p.subsection-vertical-label(v-if="labelIsVisible" :style="{ background: background }")
    span {{ label }}
  .row
    //- h1/h2
    .button-wrap.header-buttons-wrap(
      v-show="headerButtonsIsVisible || fontButtonIsVisible"
      :class="{ 'header-is-active': headerButtonsIsVisible && fontButtonIsVisible, 'is-box-details': isBoxDetails, 'only-font-button': !headerButtonsIsVisible }"
    )
      .segmented-buttons(v-show="headerButtonsIsVisible" :class="{ 'only-one-button': onlyOneHeaderButtonIsVisible }")
        button(v-show="buttonIsVisible(buttonNames.h1)" :disabled="!canEditAll" @click="toggleHeader('h1Pattern')" :class="buttonClasses(buttonNames.h1, isH1)" :title="buttonNames.h1" :data-name="buttonNames.h1")
          span h1
        button(v-show="buttonIsVisible(buttonNames.h2)" :disabled="!canEditAll" @click="toggleHeader('h2Pattern')" :class="buttonClasses(buttonNames.h2, isH2)" :title="buttonNames.h2" :data-name="buttonNames.h2")
          span h2
      //- Fonts
      button.toggle-fonts-button.small-button(:disabled="!canEditAll" v-if="isHeaderSelected" v-show="fontButtonIsVisible" @click.stop="toggleFontPickerIsVisible" :class="buttonClasses(buttonNames.font, state.fontPickerIsVisible)" :data-name="buttonNames.font")
        span Aa
      FontPicker(:visible="state.fontPickerIsVisible" :cards="props.cards" @selectFont="updateHeaderFont" @selectFontSize="udpateHeaderFontSize")
    //- Tag
    .button-wrap(v-show="buttonIsVisible(buttonNames.tag)")
      button(:disabled="!canEditAll" @click.left.stop="toggleTagPickerIsVisible" :class="buttonClasses(buttonNames.tag, state.tagPickerIsVisible)" :data-name="buttonNames.tag")
        span Tag
      TagPickerStyleActions(:visible="state.tagPickerIsVisible" :cards="props.cards" :tagNamesInCard="tagNamesInCard")
    //- Frame
    .button-wrap(v-show="buttonIsVisible(buttonNames.frame)")
      button(:disabled="!canEditAll" @click.left.stop="toggleFramePickerIsVisible" :class="buttonClasses(buttonNames.frame, state.framePickerIsVisible || isFrames)" :data-name="buttonNames.frame")
        span Frame
      FramePicker(:visible="state.framePickerIsVisible" :cards="props.cards")
    //- Color
    .button-wrap(v-show="buttonIsVisible(buttonNames.color)" @click.left.stop="toggleColorPickerIsVisible")
      button.change-color(:disabled="!canEditAll" :class="buttonClasses(buttonNames.color, state.colorPickerIsVisible)" :title="buttonNames.color" :data-name="buttonNames.color")
        .current-color(:style="{ background: color }")
      ColorPicker(
        :currentColor="color"
        :visible="state.colorPickerIsVisible"
        :removeIsVisible="true"
        :recentColors="itemColors"
        @selectedColor="updateColor"
        @removeColor="removeColor"
      )
    //- Lock
    .button-wrap(v-show="buttonIsVisible(buttonNames.lock)")
      button(:disabled="!canEditAll || lockedIsDisabled" @click="toggleIsLocked" :class="buttonClasses(buttonNames.lock, isLocked)" :title="buttonNames.lock" :data-name="buttonNames.lock")
        img.icon(src="@/assets/lock.svg")
    //- Comment
    .button-wrap(v-show="buttonIsVisible(buttonNames.comment)" :title="buttonNames.comment")
      button(:disabled="isNotCollaborator" @click="toggleIsComment" :class="buttonClasses(buttonNames.comment, isComment)" :data-name="buttonNames.comment")
        img.icon.comment(src="@/assets/comment.svg")
    .button-wrap(v-show="buttonIsVisible(buttonNames.atMention)")
      button(:title="buttonNames.atMention" :data-name="buttonNames.atMention" @click.stop="toggleAtMentionPickerIsVisible" :class="buttonClasses(buttonNames.atMention, state.atMentionPickerIsVisible)")
        span @
      AtMentionPicker(
        :visible="state.atMentionPickerIsVisible"
        :cards="props.cards"
        @closeDialog="closeDialogs"
        :searchIsDisabled="true"
        @selectUser="replaceAtTextWithUserMention"
        @selectDate="replaceAtTextWithDateMention"
      )

    //- Counter
    .button-wrap(v-show="buttonIsVisible(buttonNames.counter)")
      button(:class="buttonClasses(buttonNames.counter, countersIsVisible)" :disabled="!canEditSpace" @click="toggleCounterIsVisible" :title="buttonNames.counter" :data-name="buttonNames.counter")
        span Vote
    //- Url Preview
    template(v-if="!props.parentIsCardDetails && cardsWithUrlPreview.length")
      .button-wrap(v-show="buttonIsVisible(buttonNames.url)")
        button.small-button.toggle-url-preview-options(:disabled="!canEditAll" @click.stop="toggleUrlPreviewOptionsIsVisible" :class="buttonClasses(buttonNames.url, state.urlPreviewOptionsIsVisible)" :data-name="buttonNames.url")
          img.icon.down-arrow(src="@/assets/down-arrow.svg")
          span URL
        UrlPreviewOptions(v-if="state.urlPreviewOptionsIsVisible" :visible="state.urlPreviewOptionsIsVisible" :cards="cardsWithUrlPreview" :isAlignedLeft="true")
</template>

<style lang="stylus" scoped>
.style-actions
  position relative
  padding var(--subsection-padding)
  background-color transparent
  border 1px solid var(--primary-border)
  &.is-background-light
    border-color var(--primary-border-on-light-background)
  &.is-background-dark
    border-color var(--primary-border-on-dark-background)

  .row
    max-width 203px
    display block
    margin-bottom -6px
    margin-top 0
  .button-wrap,
  .segmented-buttons
    margin-left 0
    margin-right 4px
    vertical-align top
    margin-bottom var(--subsection-padding)
  .segmented-buttons
    display inline-flex
    &.only-one-button
      button
        margin-left 0
        border-radius var(--entity-radius)
  button.hover
    box-shadow var(--button-hover-shadow)
    background-color var(--secondary-hover-background)
  .url-preview-options
    .icon.down-arrow
      padding-right 3px
      vertical-align 2px
  .header-buttons-wrap
    margin 0
    &.header-is-active
      margin-bottom 12px
      &.is-box-details
        margin-bottom 20px
      .segmented-buttons
        button
          border-bottom-left-radius 0
          border-bottom-right-radius 0
  .toggle-fonts-button
    position absolute
    bottom -9px
    left 0
    border-top-left-radius 0
    border-top-right-radius 0
    width calc(100% - 4px)
    text-align center
    span
      font-size 15px
      vertical-align initial
  .only-font-button
    .toggle-fonts-button
      position static
      width initial
      margin-right 4px
      margin-bottom var(--subsection-padding)
      border-radius var(--small-entity-radius)
  .toggle-url-preview-options
    img.icon.down-arrow
      vertical-align 2px
  .url-preview-options
    margin-top 6px
</style>
