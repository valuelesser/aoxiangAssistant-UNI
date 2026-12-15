<template>
  <Workspace initial="grades" :visible="visible" :demo="demo" />
</template>

<script setup lang="ts">
import Workspace from '../workspace/Workspace.vue'
import { useWorkspacePage } from '../../model/dock'

const { visible, demo } = useWorkspacePage()
</script>
