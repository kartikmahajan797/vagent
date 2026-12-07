import { Bot, LayoutDashboard, PhoneCall, Settings, Users } from 'lucide-react';

export const NAV = [
  ['Dashboard', LayoutDashboard],
  ['Voice Agents', Bot],
  ['Customers', Users],
  ['Call History', PhoneCall],
  ['Settings', Settings],
] as const;

export type Page = (typeof NAV)[number][0];
