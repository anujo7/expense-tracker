import { UtensilsCrossed, Car, Receipt, Gamepad2, ShoppingBag, HeartPulse, Home, GraduationCap, Plane, Gift, Smartphone, Wifi, Coffee, Dumbbell, Music, Film, BookOpen, Scissors, Baby, Dog, Fuel, Briefcase, Banknote, Ellipsis, Tag, Flame } from 'lucide-react'

export const CATEGORY_COLORS = [
  '#ef4444', // red
  '#f59e0b', // amber
  '#10b981', // emerald
  '#3b82f6', // blue
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#6366f1', // indigo
  '#14b8a6', // teal
  '#f97316', // orange
  '#6b7280', // gray
] as const

export const categoryIcons = {
  'utensils-crossed': UtensilsCrossed,
  'car': Car,
  'receipt': Receipt,
  'gamepad-2': Gamepad2,
  'shopping-bag': ShoppingBag,
  'heart-pulse': HeartPulse,
  'home': Home,
  'graduation-cap': GraduationCap,
  'plane': Plane,
  'gift': Gift,
  'smartphone': Smartphone,
  'wifi': Wifi,
  'coffee': Coffee,
  'dumbbell': Dumbbell,
  'music': Music,
  'film': Film,
  'book-open': BookOpen,
  'scissors': Scissors,
  'baby': Baby,
  'dog': Dog,
  'fuel': Fuel,
  'briefcase': Briefcase,
  'banknote': Banknote,
  'ellipsis': Ellipsis,
  'tag': Tag,
  'flame': Flame,
}
export const CATEGORY_ICONS = Object.keys(categoryIcons)
