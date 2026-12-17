import { defineComponent, h, type PropType } from 'vue';

import type { MapPoint } from '@/services/map/cluster';

/** Leaflet needs layout jsdom lacks: a stand-in with one button per point, and the picker's centre. */
export default defineComponent({
  props: {
    points: { type: Array as PropType<MapPoint[]>, default: () => [] },
    label: { type: String, required: true },
    pick: Boolean,
    center: { type: Object as PropType<{ lat: number; lng: number } | null>, default: null },
  },
  emits: ['update:selected', 'update:center'],
  setup(props, { emit, expose }) {
    expose({ focusPlace: () => {} });
    return () =>
      h('div', { role: 'region', 'aria-label': props.label }, [
        ...props.points.map((point) =>
          h(
            'button',
            { type: 'button', onClick: () => emit('update:selected', point.id) },
            point.label,
          ),
        ),
        props.pick &&
          h(
            'button',
            { type: 'button', onClick: () => emit('update:center', { lat: 50, lng: 20 }) },
            'move the map',
          ),
      ]);
  },
});
