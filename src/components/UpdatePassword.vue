<script setup>
import { reactive, computed, onMounted, watch, ref, nextTick } from 'vue'

import { useGlobalStore } from '@/stores/useGlobalStore'
import { useUserStore } from '@/stores/useUserStore'
import { useSpaceStore } from '@/stores/useSpaceStore'
import { useApiStore } from '@/stores/useApiStore'

import Loader from '@/components/Loader.vue'

const globalStore = useGlobalStore()
const userStore = useUserStore()
const spaceStore = useSpaceStore()
const apiStore = useApiStore()

const state = reactive({
  password: '',
  error: {
    passwordMatch: false,
    unknownServerError: false,
    passwordIsExposed: false,
    tooManyAttempts: false,
    passwordTooShort: false
  },
  loading: false
})

const clearErrors = () => {
  for (const errorType in state.error) {
    state.error[errorType] = false
  }
}
const hasErrors = () => {
  let hasErrors
  for (const errorType in state.error) {
    if (state.error[errorType] === true) {
      hasErrors = true
    }
  }
  return hasErrors
}

// validate form

const isPasswordsMatch = (password, confirmPassword) => {
  if (password !== confirmPassword) {
    state.error.passwordMatch = true
  } else {
    return true
  }
}
const isPasswordTooShort = (password) => {
  if (password.length < 4) {
    state.error.passwordTooShort = true
  } else {
    return true
  }
}

// update password

const isSuccess = (response) => {
  const success = [200, 201, 202, 204]
  return Boolean(success.includes(response.status))
}
const handleErrors = async (response) => {
  state.loading = false
  state.error.tooManyAttempts = false
  state.error.unknownServerError = false
  state.error.passwordIsExposed = false
  console.info('🚑 UpdatePassword handleErrors', response)
  if (!response) {
    state.error.unknownServerError = true
    return
  }
  if (response.status === 429) {
    state.error.tooManyAttempts = true
  } else if (response.status === 400) {
    state.error.passwordIsExposed = true
  } else {
    state.error.unknownServerError = true
  }
}
const updatePassword = async (event) => {
  try {
    if (state.loading) { return }
    const password = event.target[0].value
    const confirmPassword = event.target[1].value
    if (!isPasswordTooShort(password)) { return }
    if (!isPasswordsMatch(password, confirmPassword)) { return }
    state.loading = true
    const passwordResetToken = globalStore.passwordResetToken // from reset password email
    let response
    if (passwordResetToken) {
      response = await apiStore.resetPassword({ password, passwordResetToken })
    } else {
      response = await apiStore.updatePassword({ password, apiKey: userStore.apiKey })
    }
    if (!isSuccess(response)) {
      await handleErrors(response)
      return
    }
    await userStore.signOut()
  } catch (error) {
    await handleErrors(error)
  }
}

</script>

<template lang="pug">
section
  form(@submit.prevent="updatePassword")
    input(name="password" type="password" placeholder="New Password" required @input="clearErrors" v-model="state.password")
    input(name="confirm password" type="password" placeholder="Confirm New Password" required @input="clearErrors")
    .row(v-if="state.error.passwordMatch")
      .badge.danger Passwords can't match
    .row(v-if="state.error.passwordTooShort")
      .badge.danger Password must be longer than 4 characters
    .row(v-if="state.error.tooManyAttempts")
      .badge.danger Too many attempts, try again in 10 minutes
    .row(v-if="state.error.unknownServerError")
      .badge.danger (シ_ _)シ Something went wrong, Please try again or contact support
    .row(v-if="state.error.passwordIsExposed")
      .badge.danger Password has been exposed in another company's data breach. For your security, use a new password
    .row
      button(type="submit" :class="{active : state.loading}")
        span Update Password
        Loader(:visible="state.loading")
    p Changing your password will sign you out on all devices.
</template>

<style lang="stylus">
// .component-name
</style>
