<script setup>
import { reactive, computed, onMounted, onBeforeUnmount, watch, ref, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useCardStore } from '@/stores/useCardStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'
import { useApiStore } from '@/stores/useApiStore'

import Loader from '@/components/Loader.vue'
import utils from '@/utils.js'
import cache from '@/cache.js'
import consts from '@/consts.js'

import { nanoid } from 'nanoid'

const globalStore = useGlobalStore()
const cardStore = useCardStore()
const userStore = useUserStore()
const spaceStore = useSpaceStore()
const apiStore = useApiStore()

let unsubscribes

const startX = 60
const startY = 120

onMounted(() => {
  const globalActionUnsubscribe = globalStore.$onAction(
    ({ name, args }) => {
      if (name === 'triggerArenaAuthenticationError') {
        state.error.unknownServerError = true
      }
    }
  )
  unsubscribes = () => {
    globalActionUnsubscribe()
  }
})
onBeforeUnmount(() => {
  unsubscribes()
})

let arena = {}
// arena apps registered to hi@kinopio.club
if (consts.isDevelopment()) {
  arena = {
    clientId: '19f13b17093a5f1c9b227426cbb50571c18ffe50855a7e5f98dafb71f10d71f8',
    redirectUri: `${consts.kinopioDomain()}/update-arena-access-token` // must match the arena app and kinopio-server
  }
} else {
  arena = {
    clientId: 'adadc4aae0148aa84b14c18ce44392a33d1e564996bfcd1cf44d64ca6324c734',
    redirectUri: 'https://kinopio.club/update-arena-access-token'
  }
}

const dialogElement = ref(null)

const emit = defineEmits(['updateSpaces'])

const props = defineProps({
  visible: Boolean
})
const state = reactive({
  channelUrl: '',
  loading: false,
  error: {
    invalidUrl: false,
    channelNotFound: false,
    channelNotFoundName: '',
    unknownServerError: false,
    cardsCreatedIsOverLimit: false
  },
  dialogHeight: null
})

const updateDialogHeight = async () => {
  if (!props.visible) { return }
  await nextTick()
  const element = dialogElement.value
  state.dialogHeight = utils.elementHeight(element)
}

const arenaAccessToken = computed(() => userStore.arenaAccessToken)
const isAuthenticatingWithArena = computed(() => globalStore.isAuthenticatingWithArena)
const authorizeUrl = computed(() => {
  if (isAuthenticatingWithArena.value) { return }
  // https://www.are.na/developers/explore/authentication
  const params = new URLSearchParams({
    client_id: arena.clientId,
    redirect_uri: arena.redirectUri,
    response_type: 'code',
    scope: 'read'
  })
  return `https://www.are.na/oauth/authorize?${params}`
})

const forgetArenaAccessToken = () => {
  userStore.updateUser({ arenaAccessToken: '' })
  globalStore.addNotification({ message: 'Removed your Are.na access token from Kinopio', type: 'success' })
}
const importChannel = async () => {
  if (state.loading) { return }
  state.loading = true
  const channelPath = channelPathFromUrl()
  if (!channelPath) {
    state.error.invalidUrl = true
    state.loading = false
    return
  }
  const channel = await getChannel(channelPath)
  if (!channel) { return }
  await createSpace(channel)
  if (state.error.cardsCreatedIsOverLimit) {
    state.loading = false
    return
  }
  clearForm()
  state.loading = false
  emit('updateSpaces')
}
const clearErrors = () => {
  for (const errorType in state.error) {
    state.error[errorType] = false
  }
}
const clearForm = () => {
  state.channelUrl = ''
  clearErrors()
}
const channelPathFromUrl = () => {
  const urlPattern = new RegExp(/(http[s]?:\/\/)?[^\s(["<,>]*\.[^\s.[",><]+/igm)
  const urls = state.channelUrl.match(urlPattern)
  if (!urls) { return }
  const url = utils.clearTrailingSlash(urls[0])
  const index = url.lastIndexOf('/') + 1
  return url.slice(index, url.length)
}
const fetchArena = async (path) => {
  const headers = new Headers({ Authorization: `Bearer ${arenaAccessToken.value}` })
  const response = await fetch(`https://api.are.na/v3/${path}`, { method: 'GET', headers })
  if (response.status !== 200) {
    throw { response, status: response.status }
  }
  return response.json()
}
const getChannel = async (channel) => {
  try {
    const maxBlocks = 100
    const [{ title }, { data }] = await Promise.all([
      fetchArena(`channels/${channel}`),
      fetchArena(`channels/${channel}/contents?per=${maxBlocks}&sort=position_desc`)
    ])
    return { title, contents: data }
  } catch (error) {
    console.error('🚒', error)
    if (error.status === 404) {
      state.error.channelNotFoundName = channel
      state.error.channelNotFound = true
    } else {
      state.error.unknownServerError = true
    }
    state.loading = false
  }
}
const trimName = (name) => {
  return name.substring(0, consts.cardCharacterLimit)
}
const createSpace = async (channel) => {
  const space = utils.emptySpace(nanoid())
  const user = { id: userStore.id, color: userStore.color, name: userStore.name }
  space.userId = user.id
  space.users.push(user)
  space.cacheDate = new Date().toISOString()
  space.name = channel.title
  const metaCard = {
    id: nanoid(),
    x: startX,
    y: startY,
    z: channel.contents.length + 1,
    name: trimName(state.channelUrl)
  }
  space.cards.push(metaCard)
  channel.contents.forEach(block => {
    const currentIndex = space.cards.length
    const lastCard = space.cards[currentIndex - 1]
    const card = createCard(block, { currentIndex, lastCard })
    space.cards.push(card)
  })
  await importSpace(space)
}
const importSpace = async (space) => {
  console.info('🌳 importSpace', space)
  if (userStore.getUserCardsCreatedWillBeOverLimitFromNewSpace(space)) {
    state.error.cardsCreatedIsOverLimit = true
    return
  }
  try {
    cache.saveSpace(space)
    await apiStore.createSpace(space)
    spaceStore.changeSpace(space)
    globalStore.addNotification({ message: 'Are.na channel imported', type: 'success' })
    globalStore.closeAllDialogs()
  } catch (error) {
    console.error('🚒 importSpace', error)
  }
}
const triggerUpgradeUserIsVisible = () => {
  globalStore.closeAllDialogs()
  globalStore.triggerUpgradeUserIsVisible()
}
const createCard = (block, position) => {
  const card = { id: nanoid() }
  const type = block.type
  const title = block.title
  const imageUrl = block.image?.src || block.image?.large.src
  const sourceUrl = block.source?.url
  const joinName = (items, separator) => items.filter(Boolean).join(separator)
  console.info('**', block, type)
  if (type === 'Link') {
    card.name = joinName([imageUrl, sourceUrl], ' ')
  } else if (type === 'Text') {
    card.name = joinName([title, block.content.markdown], ' – ')
  } else if (type === 'Embed') {
    card.name = joinName([title, imageUrl || sourceUrl], ' – ')
  } else if (type === 'Attachment') {
    card.name = block.attachment.url
  } else if (type === 'Channel') {
    card.name = `${title} – https://www.are.na/${block.owner.slug}/${block.slug}`
  } else if (type === 'Image') {
    card.name = imageUrl
  } else {
    card.name = joinName([title, type], ' ')
  }
  card.name = trimName(card.name)
  const { x, y, z } = cardPositions(position)
  card.x = x
  card.y = y
  card.z = z
  return card
}
const cardPositions = ({ currentIndex, lastCard }) => {
  let x, y
  const cardWidth = 235
  const cardHeight = 235
  const cardMargin = 20
  const viewportWidth = globalStore.viewportWidth - (cardWidth + cardMargin)
  x = startX
  y = startY
  if (lastCard) {
    const currentRow = Math.floor((currentIndex * (cardWidth + cardMargin)) / viewportWidth)
    const lastCardRow = Math.floor(((currentIndex - 1) * (cardWidth + cardMargin)) / viewportWidth)
    x = lastCard.x + cardWidth + cardMargin + startX
    y = ((cardHeight + cardMargin) * currentRow) + startY
    if (lastCardRow !== currentRow) {
      x = startX
    }
  }
  const z = currentIndex
  return { x, y, z }
}
</script>

<template lang="pug">
dialog.import-arena-channel.narrow(v-if="visible" :open="visible" @click.left.stop ref="dialogElement")
  section.title-section
    p Import Are.na Channel

  template(v-if="!arenaAccessToken")
    section
      p To import channels you need to connect your Are.na account to Kinopio
      .button-wrap
        a(:href="authorizeUrl")
          button(:class="{active: isAuthenticatingWithArena}")
            img.icon.arena(src="@/assets/arena.svg")
            span Authorize Kinopio
            Loader(:visible="isAuthenticatingWithArena")
      .badge.danger(v-if="state.error.unknownServerError") (シ_ _)シ Something went wrong, Please try again or contact support

  template(v-if="arenaAccessToken")
    section
      p Make a moodboard from the newest 100 blocks in a channel
      form(@submit.prevent="importChannel")
        .input-wrap
          input(type="url" placeholder="Are.na channel url" required @input="clearErrors" v-model="state.channelUrl")
          button.borderless.clear-input-wrap(@mouseup.left="clearForm" @touchend="clearForm")
            img.cancel.icon(src="@/assets/add.svg")

        .badge.danger.badge-with-url(v-if="state.error.invalidUrl") Url should look like
          br
          span https://www.are.na/user/channel-name
        .badge.danger(v-if="state.error.channelNotFound") Could not find {{state.error.channelNotFoundName}} on Are.na
        .badge.danger(v-if="state.error.unknownServerError") Are.na authentication failed, Please try again or contact support
        template(v-if="state.error.cardsCreatedIsOverLimit")
          .badge.danger Out of cards, to import this channel you'll need to upgrade
          button(type="button" @click.left.stop="triggerUpgradeUserIsVisible") Upgrade for Unlimited

        button(:class="{active: state.loading}" type="submit")
          img.icon.arena(src="@/assets/arena.svg")
          span Import
          Loader(:visible="state.loading")

    section
      button(@click.left="forgetArenaAccessToken") Forget Me
</template>

<style lang="stylus">
.import-arena-channel
  .badge
    margin-bottom 10px
  .badge-with-url
    word-break break-all
  .input-wrap
    display flex
  form
    margin-top 10px
</style>
