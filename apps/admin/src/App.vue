<script setup lang="ts">
import ReauthDialog from '@/components/ReauthDialog.vue'
import Toaster from '@/components/ui/sonner.vue'
</script>

<template>
  <router-view></router-view>
  <ReauthDialog />
  <Toaster />
</template>
