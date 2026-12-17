<script setup lang="ts">
import { computed } from 'vue';

/**
 * Amounts by name as horizontal bars (dataviz skill): one series in the chart colour, bars
 * at most 24px high with a 4px rounded end, square at the baseline, each value at its tip.
 * A list, so a screen reader reads name and value together; no chart library.
 */
const { items, label } = defineProps<{
  items: { key: string; name: string; value: number; text: string; to?: string }[];
  label: string;
}>();

const max = computed(() => Math.max(...items.map((item) => item.value), 0));
const share = (value: number) => (max.value ? (value / max.value) * 100 : 0);
</script>

<template>
  <ul class="bars" :aria-label="label">
    <li v-for="item in items" :key="item.key" class="bars__row">
      <RouterLink v-if="item.to" :to="item.to" class="bars__name">{{ item.name }}</RouterLink>
      <span v-else class="bars__name">{{ item.name }}</span>
      <span class="bars__track">
        <span
          class="bars__bar"
          :style="{ inlineSize: `calc((100% - 5rem) * ${share(item.value) / 100})` }"
        />
        <span class="bars__value">{{ item.text }}</span>
      </span>
    </li>
  </ul>
</template>

<style scoped>
.bars {
  container-type: inline-size;
  display: grid;
  gap: var(--space-3);
  padding: 0;
  margin: 0;
  list-style: none;
}

.bars__row {
  display: grid;
  gap: var(--space-1);

  /* name beside the bar where there is room; above it on a phone */
  @container (width >= 28rem) {
    grid-template-columns: minmax(6rem, 12rem) 1fr;
    gap: var(--space-3);
    align-items: center;
  }
}

.bars__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bars__track {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  min-inline-size: 0;
}

.bars__bar {
  flex: none; /* scaled to the track less 5rem, so the value always fits after it */
  block-size: 16px;
  min-inline-size: 4px;
  background: var(--color-chart);
  border-start-end-radius: var(--radius-sm);
  border-end-end-radius: var(--radius-sm);
  transition: opacity var(--duration-fade);
}

.bars__value {
  font-size: var(--text-sm);
  line-height: var(--text-sm--line-height);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* the hovered row stays, the others step back */
.bars:has(.bars__row:hover) .bars__row:not(:hover) .bars__bar {
  opacity: 0.55;
}
</style>
