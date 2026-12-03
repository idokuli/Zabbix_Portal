"use client";
import * as AvatarPrimitive from "@radix-ui/react-avatar";
import { cn } from "@/lib/utils";

export const Avatar = ({
  className,
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Root>) => (
  <AvatarPrimitive.Root
    className={cn(
      "relative flex size-9 shrink-0 overflow-hidden rounded-full border border-border",
      className,
    )}
    {...props}
  />
);

export const AvatarImage = AvatarPrimitive.Image;

export const AvatarFallback = ({
  className,
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Fallback>) => (
  <AvatarPrimitive.Fallback
    className={cn(
      "flex size-full items-center justify-center bg-accent-soft text-xs font-semibold text-accent",
      className,
    )}
    {...props}
  />
);
