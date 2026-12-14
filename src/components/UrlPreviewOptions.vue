<script setup>
import { computed, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useCardStore } from '@/stores/useCardStore'

const globalStore = useGlobalStore()
const cardStore = useCardStore()

const props = defineProps({
  visible: Boolean,
  cards: {
    type: Array,
    default () { return [] }
  },
  isAlignedLeft: Boolean
})

const hasImage = (card) => Boolean(card.urlPreviewImage)
const hasInfo = (card) => Boolean(card.urlPreviewTitle || card.urlPreviewDescription)

const previewHasImage = computed(() => props.cards.some(hasImage))
const previewHasInfo = computed(() => props.cards.some(hasInfo))

const updateCardsDimensions = async (cards) => {
  const ids = cards.map(card => card.id)
  await nextTick()
  cardStore.updateCardsDimensions(ids)
}

// show url

const urlIsVisible = computed(() => props.cards.every(card => card.urlIsVisible))
const toggleUrlIsVisible = () => {
  const value = !urlIsVisible.value
  const updates = props.cards.map(card => ({ id: card.id, urlIsVisible: value }))
  cardStore.updateCards(updates)
  updateCardsDimensions(props.cards)
}

// all, image, text, none

const isShowNone = (card) => !card.urlPreviewIsVisible
const isShowAll = (card) => !isShowNone(card) && !card.shouldHideUrlPreviewImage && !card.shouldHideUrlPreviewInfo
const isShowImage = (card) => !isShowNone(card) && card.shouldHideUrlPreviewInfo && !card.shouldHideUrlPreviewImage
const isShowInfo = (card) => !isShowNone(card) && card.shouldHideUrlPreviewImage && !card.shouldHideUrlPreviewInfo

// image and text options only apply to cards whose preview has an image or text
const cardsWithImage = computed(() => props.cards.filter(hasImage))
const cardsWithInfo = computed(() => props.cards.filter(hasInfo))
const everyCard = (cards, isMatch) => Boolean(cards.length) && cards.every(isMatch)

const showAllIsActive = computed(() => everyCard(props.cards, isShowAll))
const showImageIsActive = computed(() => everyCard(cardsWithImage.value, isShowImage))
const showInfoIsActive = computed(() => everyCard(cardsWithInfo.value, isShowInfo))
const showNoneIsActive = computed(() => everyCard(props.cards, isShowNone))

const updateCards = (cards, update) => {
  const updates = cards.map(card => ({ id: card.id, ...update }))
  cardStore.updateCards(updates)
  updateCardsDimensions(cards)
}
const showAll = () => {
  updateCards(props.cards, {
    urlPreviewIsVisible: true,
    shouldHideUrlPreviewInfo: false,
    shouldHideUrlPreviewImage: false
  })
}
const showImage = () => {
  updateCards(cardsWithImage.value, {
    urlPreviewIsVisible: true,
    shouldHideUrlPreviewInfo: true,
    shouldHideUrlPreviewImage: false
  })
}
const showInfo = () => {
  updateCards(cardsWithInfo.value, {
    urlPreviewIsVisible: true,
    shouldHideUrlPreviewInfo: false,
    shouldHideUrlPreviewImage: true
  })
}
const showNone = () => {
  updateCards(props.cards, {
    urlPreviewIsVisible: false,
    shouldHideUrlPreviewInfo: false,
    shouldHideUrlPreviewImage: false
  })
  props.cards.forEach(card => globalStore.removeUrlPreviewLoadingForCardIds(card.id))
}
</script>

<template lang="pug">
.url-preview-options
  .row
    slot(v-if="isAlignedLeft")
    //- show url
    .button-wrap(v-if="visible")
      button.small-button(@click="toggleUrlIsVisible" :class="{active: urlIsVisible}")
        img.icon(src="@/assets/view.svg")
        span Show URL
    slot(v-if="!isAlignedLeft")
  //- all, image, text, none
  .row(v-if="visible")
    .segmented-buttons(v-if="previewHasInfo")
      button(v-if="previewHasImage" @click="showAll" :class="{active: showAllIsActive}")
        span All
      button(v-if="previewHasImage" @click="showImage" :class="{active: showImageIsActive}")
        span Image
      button(@click="showInfo" :class="{active: showInfoIsActive}")
        span Text
      button(@click="showNone" :class="{active: showNoneIsActive}")
        span None
    .segmented-buttons(v-else)
      button(@click="showAll" :class="{active: showAllIsActive}")
        span All
      button(@click="showNone" :class="{active: showNoneIsActive}")
        span None
</template>

<style lang="stylus">
.url-preview-options
  .row
    margin-bottom 8px
</style>
