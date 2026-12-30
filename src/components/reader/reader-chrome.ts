import {cn} from "@/lib/utils";

/** Same glass pill chrome as the original article reader and media controls. */
export const readerPillClass=cn(
  "relative flex items-center",
  "rounded-full border border-white/10",
  "bg-black/55 text-white",
  "shadow-[0_8px_28px_rgba(0,0,0,0.4)]",
  "backdrop-blur-xl backdrop-saturate-150",
  "transition-colors",
);
