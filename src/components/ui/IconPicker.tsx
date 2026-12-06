"use client";

import React from "react";
import {
  Award,
  Banknote,
  BookOpen,
  Briefcase,
  Car,
  Coffee,
  CreditCard,
  Croissant,
  Dumbbell,
  Fuel,
  Gift,
  Globe,
  HeartPulse,
  Home,
  KeyRound,
  Landmark,
  Laptop,
  MoreHorizontal,
  Navigation,
  PiggyBank,
  Pill,
  Plane,
  PlusCircle,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Tag,
  TrendingUp,
  Tv,
  Utensils,
  UtensilsCrossed,
  Wallet,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";

const ICON_MAP: Record<string, LucideIcon> = {
  Award,
  Banknote,
  BookOpen,
  Briefcase,
  Car,
  Coffee,
  CreditCard,
  Croissant,
  Dumbbell,
  Fuel,
  Gift,
  Globe,
  HeartPulse,
  Home,
  KeyRound,
  Landmark,
  Laptop,
  MoreHorizontal,
  Navigation,
  PiggyBank,
  Pill,
  Plane,
  PlusCircle,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Tag,
  TrendingUp,
  Tv,
  Utensils,
  UtensilsCrossed,
  Wallet,
  Wrench,
  Zap,
};

export const AVAILABLE_ICON_NAMES = Object.keys(ICON_MAP);

export function AppIcon({
  name,
  className = "w-4 h-4",
  style,
}: {
  name: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Icon = ICON_MAP[name] || Tag;
  return <Icon className={className} style={style} aria-hidden="true" />;
}
