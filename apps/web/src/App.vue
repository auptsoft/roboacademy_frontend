<script setup lang="ts">
import ReauthDialog from '@/components/auth/ReauthDialog.vue'
</script>

<template>
  <router-view></router-view>
  <ReauthDialog />
</template>
