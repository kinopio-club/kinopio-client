<script setup>
import { reactive, computed, onMounted, onUnmounted, watch, ref, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useCardStore } from '@/stores/useCardStore'
import { useListStore } from '@/stores/useListStore'

import Card from '@/components/Card.vue'
import ItemSnapGuide from '@/components/ItemSnapGuide.vue'

const globalStore = useGlobalStore()
const cardStore = useCardStore()
const listStore = useListStore()

const cards = computed(() => {
  // exclude if unlocked
  const cards = cardStore.getCardsIsNotLocked
  // exclude if in collapsed list
  const lists = listStore.getCollapsedLists
  const listIds = lists.map(list => list.id)
  return cards.filter(card => !listIds.includes(card.listId))
})
const lockedCards = computed(() => cardStore.getAllCards.filter(card => card.isLocked))

// snap guides are only mounted for the cards being snapped to, instead of one for every card (memory).
// cardSnapGuides is replaced on every drag move, so compare ids as a string to only update when the targets change
const snapGuideCardIdsKey = computed(() => cardStore.cardSnapGuides.map(guide => guide.target.id).join(','))
const snapGuideCards = computed(() => {
  const ids = snapGuideCardIdsKey.value.split(',')
  return cards.value.filter(card => ids.includes(card.id))
})

const classes = computed(() => {
  return {
    'is-resizing': globalStore.currentUserIsResizingCard,
    'is-tilting': globalStore.currentUserIsTiltingCard
  }
})
</script>

<template lang="pug">
.cards(:class="classes")
  template(v-for="card in cards" :key="card.id")
    Card(:card="card")
  template(v-for="card in snapGuideCards" :key="card.id")
    ItemSnapGuide(:card="card")
  //- locked cards rendered in ItemsLocked
  template(v-for="card in lockedCards" :key="card.id")
    teleport(to="#locked-cards")
      Card(:card="card")
</template>

<style lang="stylus">
.cards
  &.is-resizing,
  &.is-tilting
    .card-wrap .card
      outline none
</style>
