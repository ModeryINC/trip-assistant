import {
  Activity,
  BookOpen,
  ChartColumn,
  Compass,
  Map as MapIcon,
  Settings,
  ShieldCheck,
  User,
} from '@lucide/vue';
import type { Component } from 'vue';

/**
 * The one list of destinations (DESIGN.md §4). Each says where it shows:
 * - `bar`: the phone bottom bar (with “+ Entry” and “More” around them),
 * - `sidebar`: the desktop sidebar, `top` or `bottom` group,
 * - `more`: the phone “More” sheet.
 */
export interface Destination {
  name: string;
  to: string;
  labelKey: string;
  icon: Component;
  bar?: true;
  sidebar?: 'top' | 'bottom';
  more?: true;
  /** Open without signing in. */
  public?: true;
}

export const DESTINATIONS: Destination[] = [
  { name: 'trips', to: '/trips', labelKey: 'nav.trips', icon: BookOpen, bar: true, sidebar: 'top' },
  { name: 'map', to: '/map', labelKey: 'nav.map', icon: MapIcon, bar: true, sidebar: 'top' },
  {
    name: 'explore',
    to: '/explore',
    labelKey: 'nav.explore',
    icon: Compass,
    bar: true,
    sidebar: 'top',
    public: true,
  },
  {
    name: 'profile',
    to: '/profile',
    labelKey: 'nav.profile',
    icon: User,
    sidebar: 'bottom',
    more: true,
  },
  {
    name: 'analytics',
    to: '/analytics',
    labelKey: 'nav.analytics',
    icon: ChartColumn,
    sidebar: 'top',
    more: true,
  },
  {
    name: 'diagnostics',
    to: '/diagnostics',
    labelKey: 'nav.diagnostics',
    icon: Activity,
    sidebar: 'bottom',
    more: true,
  },
  {
    name: 'settings',
    to: '/settings',
    labelKey: 'nav.settings',
    icon: Settings,
    sidebar: 'bottom',
    more: true,
  },
  {
    name: 'privacy',
    to: '/privacy',
    labelKey: 'nav.privacy',
    icon: ShieldCheck,
    sidebar: 'bottom',
    more: true,
    public: true,
  },
];
