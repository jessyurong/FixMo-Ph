import { Package, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";

type ItemKind = "product" | "service";

function fallbackIcon(kind: ItemKind) {
  return kind === "service" ? Wrench : Package;
}

interface ItemThumbProps {
  src?: string | null;
  kind?: ItemKind;
  alt?: string;
  className?: string;
}

/** Small square thumbnail for catalog tables. */
export function ItemThumb({ src, kind = "product", alt = "", className }: ItemThumbProps) {
  const Icon = fallbackIcon(kind);
  return (
    <div
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/40",
        className,
      )}
    >
      {src ? (
        <img src={src} alt={alt} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <Icon className="h-4 w-4 text-muted-foreground" />
      )}
    </div>
  );
}

interface ItemCoverProps {
  src?: string | null;
  kind?: ItemKind;
  alt?: string;
  className?: string;
}

/** Banner image used on POS item cards. */
export function ItemCover({ src, kind = "product", alt = "", className }: ItemCoverProps) {
  const Icon = fallbackIcon(kind);
  return (
    <div
      className={cn(
        "flex h-28 w-full items-center justify-center overflow-hidden rounded-lg border bg-muted/40",
        className,
      )}
    >
      {src ? (
        <img src={src} alt={alt} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <Icon className="h-7 w-7 text-muted-foreground" />
      )}
    </div>
  );
}
