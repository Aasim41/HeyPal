'use client';

import {
  Target,
  Car,
  Home,
  Smartphone,
  Plane,
  Laptop,
  GraduationCap,
  Gem,
  Dumbbell,
  Camera,
  Gamepad2,
  Bike,
  Music,
  Palette,
  Palmtree,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export const GOAL_ICON_OPTIONS: Array<{ id: string; label: string; Icon: LucideIcon }> = [
  { id: 'target', label: 'Target', Icon: Target },
  { id: 'car', label: 'Car', Icon: Car },
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'smartphone', label: 'Phone', Icon: Smartphone },
  { id: 'plane', label: 'Travel', Icon: Plane },
  { id: 'laptop', label: 'Laptop', Icon: Laptop },
  { id: 'graduation', label: 'Education', Icon: GraduationCap },
  { id: 'gem', label: 'Milestone', Icon: Gem },
  { id: 'dumbbell', label: 'Fitness', Icon: Dumbbell },
  { id: 'camera', label: 'Camera', Icon: Camera },
  { id: 'gamepad', label: 'Gaming', Icon: Gamepad2 },
  { id: 'bike', label: 'Bike', Icon: Bike },
  { id: 'music', label: 'Music', Icon: Music },
  { id: 'palette', label: 'Design', Icon: Palette },
  { id: 'palmtree', label: 'Vacation', Icon: Palmtree },
];

const ICON_MAP: Record<string, LucideIcon> = {
  target: Target,
  '🎯': Target,
  car: Car,
  '🚗': Car,
  home: Home,
  '🏠': Home,
  smartphone: Smartphone,
  '📱': Smartphone,
  plane: Plane,
  '✈️': Plane,
  laptop: Laptop,
  '💻': Laptop,
  graduation: GraduationCap,
  '🎓': GraduationCap,
  gem: Gem,
  '💍': Gem,
  dumbbell: Dumbbell,
  '🏋️': Dumbbell,
  camera: Camera,
  '📷': Camera,
  gamepad: Gamepad2,
  '🎮': Gamepad2,
  bike: Bike,
  '🏍️': Bike,
  music: Music,
  '🎸': Music,
  palette: Palette,
  '🎨': Palette,
  palmtree: Palmtree,
  '🏖️': Palmtree,
};

export function GoalIcon({ icon, className }: { icon?: string | null; className?: string }) {
  const Icon = (icon && ICON_MAP[icon]) || Target;
  return <Icon className={cn('w-5 h-5', className)} />;
}
