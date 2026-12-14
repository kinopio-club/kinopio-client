<template lang="pug">
span.name-match
  template(v-for="segment in nameSegments")
    span(:class="{ match: segment.isMatch }") {{ segment.character }}
</template>

<script>
export default {
  name: 'NameMatch',
  props: {
    name: String,
    indexes: Array
  },
  computed: {
    nameSegments () {
      // indexes [0, 1, 4] = highlight characters at 0, 1, and 4
      const indexes = new Set(this.indexes || [])
      return (this.name || '').split('').map((character, index) => {
        return { character, isMatch: indexes.has(index) }
      })
    }
  }
}
</script>

<style lang="stylus">
.name-match
  .match
    background-color var(--search-background)
</style>
