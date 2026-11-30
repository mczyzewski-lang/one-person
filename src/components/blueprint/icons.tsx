import { BarChart3, Lightbulb, MessagesSquare, PenLine, Radar, Scissors, Send, Video, type LucideIcon } from "lucide-react";
import type { BlueprintIcon } from "@/lib/blueprint/types";

export const blueprintIcons: Record<BlueprintIcon, LucideIcon> = {
  radar: Radar, lightbulb: Lightbulb, pen: PenLine, video: Video,
  scissors: Scissors, send: Send, messages: MessagesSquare, chart: BarChart3,
};
