import {
  Activity,
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  Bookmark,
  Box,
  Briefcase,
  Building2,
  Calendar,
  Cat,
  CheckCircle2,
  Clock,
  Cloud,
  Coffee,
  Container,
  Cpu,
  CreditCard,
  Crown,
  Database,
  Dog,
  DollarSign,
  Eye,
  Flag,
  Flame,
  Gamepad2,
  Ghost,
  Gift,
  GitBranch,
  Globe,
  HardDrive,
  Heart,
  Home,
  Info,
  KeyRound,
  Layers,
  Link2,
  ListOrdered,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  MousePointerClick,
  Network,
  PartyPopper,
  PieChart,
  Pizza,
  Rocket,
  Scale,
  Server,
  Settings,
  Share2,
  ShieldCheck,
  Smile,
  Sparkles,
  Star,
  Tag,
  Target,
  Terminal,
  ThumbsUp,
  TrendingUp,
  Truck,
  Users,
  Waypoints,
  Webhook,
  Wifi,
  Workflow,
  Zap,
} from "lucide-react";
import type { InfraIcon } from "../../../shared/schema.js";
import { SYMBOL_LIST, type SymbolCategory } from "../../../shared/symbols.js";
import { BRAND_LOGO_SPECS, BrandLogoBadge } from "./infraLogos.js";

const ICON_COMPONENTS: Record<string, typeof Box> = {
  // Infra (22)
  none: Box,
  docker: Container,
  k8s: Layers,
  nginx: Network,
  gateway: Waypoints,
  cloud: Cloud,
  server: Server,
  worker: Workflow,
  queue: ListOrdered,
  postgres: Database,
  sqlite: HardDrive,
  redis: Zap,
  shield: ShieldCheck,
  cpu: Cpu,
  webhook: Webhook,
  globe: Globe,
  terminal: Terminal,
  "git-branch": GitBranch,
  lock: Lock,
  key: KeyRound,
  activity: Activity,
  wifi: Wifi,

  // General (14)
  star: Star,
  flag: Flag,
  "check-circle": CheckCircle2,
  "alert-triangle": AlertTriangle,
  info: Info,
  clock: Clock,
  calendar: Calendar,
  bookmark: Bookmark,
  "map-pin": MapPin,
  link: Link2,
  settings: Settings,
  home: Home,
  mail: Mail,
  bell: Bell,

  // Business (12)
  briefcase: Briefcase,
  building: Building2,
  dollar: DollarSign,
  "credit-card": CreditCard,
  "bar-chart": BarChart3,
  "trending-up": TrendingUp,
  "pie-chart": PieChart,
  target: Target,
  award: Award,
  users: Users,
  scale: Scale,
  truck: Truck,

  // Marketing (10)
  megaphone: Megaphone,
  rocket: Rocket,
  sparkles: Sparkles,
  heart: Heart,
  "thumbs-up": ThumbsUp,
  share: Share2,
  "mouse-pointer": MousePointerClick,
  eye: Eye,
  gift: Gift,
  tag: Tag,

  // Fun (10)
  smile: Smile,
  "party-popper": PartyPopper,
  coffee: Coffee,
  pizza: Pizza,
  flame: Flame,
  ghost: Ghost,
  cat: Cat,
  dog: Dog,
  gamepad: Gamepad2,
  crown: Crown,
};

export interface SymbolOption {
  key: InfraIcon;
  label: string;
  category: SymbolCategory;
  Icon: typeof Box;
  isLogo?: boolean;
}

export const INFRA_ICON_OPTIONS: SymbolOption[] = SYMBOL_LIST.map((meta) => ({
  key: meta.key as InfraIcon,
  label: meta.label,
  category: meta.category,
  Icon: ICON_COMPONENTS[meta.key] ?? Box,
  isLogo: Boolean(BRAND_LOGO_SPECS[meta.key]),
}));

export function getInfraIconComponent(icon: InfraIcon | undefined, fallback: typeof Box) {
  if (!icon || icon === "none") return fallback;
  return ICON_COMPONENTS[icon] ?? fallback;
}

export function renderSymbolGlyph(
  icon: InfraIcon | undefined,
  fallback: typeof Box,
  size = 14,
) {
  if (icon && BRAND_LOGO_SPECS[icon]) {
    return <BrandLogoBadge logoKey={icon} size={size} />;
  }
  const Icon = getInfraIconComponent(icon, fallback);
  return <Icon size={size} />;
}
