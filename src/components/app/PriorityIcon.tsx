import orbitaskLogo from "@/assets/sotas-logo.png";
import { cn } from "@/lib/utils";
import { getPriorityConfig } from "./priorityConfig";
import { useSyncExternalStore } from "react";

interface PriorityIconProps {
  className?: string;
  priority?: number;
}

const PRIORITY_GRADIENTS: Record<number, string> = {
  3: "linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)",
};

const HC_PRIORITY_GRADIENTS: Record<number, string> = {
  3: "linear-gradient(135deg, #b91c1c 0%, #7f1d1d 100%)",
};

/** Lightweight reactive check for `.high-contrast` on <html> */
function subscribeHC(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => obs.disconnect();
}
function getHC() {
  return document.documentElement.classList.contains("high-contrast");
}

export default function PriorityIcon({ className = "h-3.5 w-3.5", priority = 0 }: PriorityIconProps) {
  const hc = useSyncExternalStore(subscribeHC, getHC, () => false);
  const gradients = hc ? HC_PRIORITY_GRADIENTS : PRIORITY_GRADIENTS;
  const gradient = gradients[priority];
  const cfg = getPriorityConfig(priority);
  const color = hc ? cfg.hcHex : cfg.hex;

  return (
    <span
      aria-hidden="true"
      className={cn("inline-block shrink-0 transition-[background] duration-300 ease-out", className)}
      style={{
        WebkitMaskImage: `url(${orbitaskLogo})`,
        WebkitMaskSize: "contain",
        WebkitMaskRepeat: "no-repeat",
        WebkitMaskPosition: "center",
        maskImage: `url(${orbitaskLogo})`,
        maskSize: "contain",
        maskRepeat: "no-repeat",
        maskPosition: "center",
        background: gradient ?? color,
      }}
    />
  );
}
