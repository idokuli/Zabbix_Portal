"use client";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { cn } from "@/lib/utils";

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverAnchor = PopoverPrimitive.Anchor;

export const PopoverContent = ({
  className,
  align = "center",
  sideOffset = 6,
  onClick,
  onWheel,
  onTouchMove,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      align={align}
      sideOffset={sideOffset}
      className={cn(
        "z-50 w-72 rounded-[var(--radius-md)] border border-border bg-surface p-4 text-text shadow-xl outline-none",
        className,
      )}
      // See DropdownMenuContent's comment — a Portal still bubbles
      // synthetic events up the React tree, not the DOM tree.
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      // A Popover opened from inside a Dialog is portalled outside the dialog's DOM, so the
      // dialog's scroll lock (react-remove-scroll) treats wheel/touch scrolling on it as
      // scrolling the page behind and cancels it — long lists (host groups, templates) then
      // can't be scrolled. Stopping the native event here keeps it from reaching that lock.
      onWheel={(e) => {
        e.stopPropagation();
        onWheel?.(e);
      }}
      onTouchMove={(e) => {
        e.stopPropagation();
        onTouchMove?.(e);
      }}
      {...props}
    />
  </PopoverPrimitive.Portal>
);
