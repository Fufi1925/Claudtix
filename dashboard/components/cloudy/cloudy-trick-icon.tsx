import {
  ArrowDownUp,
  Hand,
  Music,
  Orbit,
  Rainbow,
  RefreshCw,
  RotateCcw,
  UnfoldVertical,
  Wind,
} from "lucide-react";
import type { CloudyTrick } from "@/lib/cloudy-tricks";

const ICONS = {
  backflip: RotateCcw,
  orbit: Orbit,
  spin: RefreshCw,
  bounce: ArrowDownUp,
  dance: Music,
  rainbow: Rainbow,
  stretch: UnfoldVertical,
  sneeze: Wind,
  waving: Hand,
} satisfies Record<CloudyTrick, unknown>;
export function CloudyTrickIcon({ trick }: { trick: CloudyTrick }) {
  const Icon = ICONS[trick];
  return <Icon size={22} aria-hidden="true" />;
}
