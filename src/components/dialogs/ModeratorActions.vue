<script setup>
import { reactive, computed, onMounted, onBeforeUnmount, watch, ref, nextTick } from 'vue'

import { useApiStore } from '@/stores/useApiStore'
import { useGlobalStore } from '@/stores/useGlobalStore'
import { useSpaceStore } from '@/stores/useSpaceStore'
import Loader from '@/components/Loader.vue'

import utils from '@/utils.js'

const globalStore = useGlobalStore()
const apiStore = useApiStore()
const spaceStore = useSpaceStore()

const dialogElement = ref(null)

onMounted(() => {
  window.addEventListener('resize', updateDialogHeight)
  showModal()
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', updateDialogHeight)
})

const emit = defineEmits(['close'])

const props = defineProps({
  visible: Boolean
})
const state = reactive({
  dialogHeight: null,
  studentDiscountUser: null,
  studentDiscountMessageIsCopied: false,
  userIsDelisted: false,
  loading: {
    studentDiscount: false,
    delistUser: false
  },
  error: {
    restartServer: {
      unknownServerError: false
    },
    studentDiscount: {
      unknownServerError: false,
      emailIsMissing: false,
      userNotFound: false,
      copyMessage: false
    },
    delistUser: {
      unknownServerError: false
    }
  }
})

watch(() => props.visible, (value, prevValue) => {
  if (value) {
    clearState()
    clearErrors()
    showModal()
  }
})

const updateDialogHeight = async () => {
  if (!props.visible) { return }
  await nextTick()
  const element = dialogElement.value
  state.dialogHeight = utils.elementHeight(element)
}
const clearErrors = () => {
  state.error.restartServer.unknownServerError = false
  state.error.studentDiscount.unknownServerError = false
  state.error.studentDiscount.emailIsMissing = false
  state.error.studentDiscount.userNotFound = false
  state.error.studentDiscount.copyMessage = false
  state.error.delistUser.unknownServerError = false
}
const clearState = () => {
  state.studentDiscountUser = null
  state.studentDiscountMessageIsCopied = false
  state.userIsDelisted = false
}

// modal

const showModal = async () => {
  if (!props.visible) { return }
  await nextTick()
  const element = dialogElement.value
  if (!element || element.open) { return }
  element.showModal()
  updateDialogHeight()
}
const closeDialog = () => {
  emit('close')
}
const isOutsideDialog = (event) => {
  const element = dialogElement.value
  if (event.target !== element) { return } // clicks on dialog content target its children
  const rect = element.getBoundingClientRect()
  const isOutsideX = event.clientX < rect.left || event.clientX > rect.right
  const isOutsideY = event.clientY < rect.top || event.clientY > rect.bottom
  return isOutsideX || isOutsideY
}
// only close if the click both starts and ends on the backdrop, so selecting text and releasing outside doesn't close
let pointerDownIsOutside = false
const handlePointerDown = (event) => {
  pointerDownIsOutside = isOutsideDialog(event)
}
const handleClick = (event) => {
  if (pointerDownIsOutside && isOutsideDialog(event)) {
    closeDialog()
  }
  pointerDownIsOutside = false
}
const handleCancel = (event) => {
  event.preventDefault() // let the parent own visibility
  closeDialog()
}

// restart

const moderatorIsLoadingRestartServer = computed(() => globalStore.moderatorIsLoadingRestartServer)
const restartServer = async () => {
  try {
    if (globalStore.moderatorIsLoadingRestartServer) { return }
    globalStore.moderatorIsLoadingRestartServer = true
    await apiStore.moderatorRestartServer()
  } catch (error) {
    console.error('🚒 restartServer', error)
    state.error.restartServer.unknownServerError = true
  }
}

// student discount

const applyStudentDiscount = async (event) => {
  try {
    clearErrors()
    clearState()
    state.loading.studentDiscount = true
    const email = event.target.elements[0].value
    if (!email) {
      state.error.studentDiscount.emailIsMissing = true
    }
    const data = await apiStore.applyStudentDiscount(email)
    state.studentDiscountUser = data.user
  } catch (error) {
    const body = await error.response.json()
    console.error('🚒 applyStudentDiscount', error, body.message)
    if (body.message === 'user not found') {
      state.error.studentDiscount.userNotFound = true
    } else {
      state.error.studentDiscount.unknownServerError = true
    }
  } finally {
    state.loading.studentDiscount = false
  }
}
const studentDiscountMessage = computed(() => {
  return `Hey ${state.studentDiscountUser.name},\n\nI just updated your account to use the student discount. Thanks for using Kinopio!`
})
// copy status is shown inline because notifications render underneath modals
const copyStudentDiscountMessage = async () => {
  state.studentDiscountMessageIsCopied = false
  state.error.studentDiscount.copyMessage = false
  try {
    await navigator.clipboard.writeText(studentDiscountMessage.value)
    state.studentDiscountMessageIsCopied = true
  } catch (error) {
    console.warn('🚑 copyText', error)
    state.error.studentDiscount.copyMessage = true
  }
}

// delist spammers

const delistUser = async () => {
  if (state.loading.delistUser) { return }
  try {
    clearErrors()
    clearState()
    state.loading.delistUser = true
    const userId = spaceStore.getSpaceAllState.userId // not exposed as spaceStore.userId
    if (!userId) { throw new Error('space is missing userId') }
    await apiStore.delistUser(userId)
    state.userIsDelisted = true
  } catch (error) {
    console.error('🚒 delistUser', error)
    state.error.delistUser.unknownServerError = true
  }
  state.loading.delistUser = false
}
</script>

<template lang="pug">
dialog.modal-dialog.moderator-actions(
  v-if="props.visible"
  ref="dialogElement"
  @pointerdown="handlePointerDown"
  @click.left.stop="handleClick"
  @cancel="handleCancel"
  :style="{'max-height': state.dialogHeight + 'px'}"
)
  section.title-section
    .row.title-row
      span Moderator Actions
      span.badge.secondary-on-dark-background Logged

  //- student discount
  section
    p Apply Student Discount
    form(@submit.prevent="applyStudentDiscount")
      input(placeholder="User Email" type="email")
      button(type="submit" :class="{active : state.loading.studentDiscount}")
        span Submit
        Loader(:visible="state.loading.studentDiscount")
    //- error
    template(v-if="state.error.studentDiscount.userNotFound")
      p
        span.badge.danger User account not found
    //- success
    template(v-if="state.studentDiscountUser")
      p
        span.badge.success success
      section.subsection
        p {{studentDiscountMessage}}
        p
          button(@click.left="copyStudentDiscountMessage")
            img.icon.copy(src="@/assets/copy.svg")
            span Copy Message
        p(v-if="state.studentDiscountMessageIsCopied")
          span.badge.success Copied
        p(v-if="state.error.studentDiscount.copyMessage")
          span.badge.danger Copy Error

  //- delist spammers
  section
    .row
      p Spam
    .row
      button.danger(@click.left="delistUser" :class="{active: state.loading.delistUser}")
        span Delist Current Space User
        Loader(:visible="state.loading.delistUser")
    .row
      p Prevents user spaces from being listed on Explore, Everyone, Live
    //- success
    .row(v-if="state.userIsDelisted")
      .badge.success User delisted
    //- error
    .row(v-if="state.error.delistUser.unknownServerError")
      .badge.danger Server Error

  //- restart server
  section
    .row
      button.danger(@click="restartServer" :disabled="moderatorIsLoadingRestartServer")
        span 🚒 Restart Server
        Loader(:visible="moderatorIsLoadingRestartServer")
    //- error
    .row(v-if="moderatorIsLoadingRestartServer && !state.error.restartServer.unknownServerError")
      .badge.info
        span Server is Restarting. Refresh and try again in ~5 minutes.
    .row(v-if="state.error.restartServer.unknownServerError")
      .badge.danger
        span (シ_ _)シ Something went wrong, Please try again or contact support

</template>

<style lang="stylus">
dialog.moderator-actions
  form,
  section.subsection
    margin-top 10px
</style>
