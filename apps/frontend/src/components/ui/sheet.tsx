"use client";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

const SheetOverlay = ({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) => (
  <DialogPrimitive.Overlay className={cn("fixed inset-0 z-50 bg-black/50", className)} {...props} />
);

const sheetVariants = cva("fixed z-50 flex flex-col gap-4 bg-surface p-5 text-text shadow-2xl", {
  variants: {
    side: {
      left: "inset-y-0 left-0 h-full w-72 border-r border-border",
      right: "inset-y-0 right-0 h-full w-72 border-l border-border",
      top: "inset-x-0 top-0 border-b border-border",
      bottom: "inset-x-0 bottom-0 border-t border-border",
    },
  },
  defaultVariants: { side: "left" },
});

export const SheetContent = ({
  className,
  children,
  side = "left",
  hideClose = false,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> &
  VariantProps<typeof sheetVariants> & {
    /** Set when the content renders its own close button (e.g. DetailDrawerHeader). */
    hideClose?: boolean;
  }) => (
  <DialogPrimitive.Portal>
    <SheetOverlay />
    <DialogPrimitive.Content className={cn(sheetVariants({ side }), className)} {...props}>
      {children}
      {!hideClose && (
        <DialogPrimitive.Close className="absolute right-4 top-4 cursor-pointer text-text-faint transition-colors hover:text-text">
          <X className="size-4" />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      )}
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
);

export const SheetTitle = DialogPrimitive.Title;
export const SheetDescription = DialogPrimitive.Description;
