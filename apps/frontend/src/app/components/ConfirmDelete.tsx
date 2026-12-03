"use client";

import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const ConfirmDelete = ({
  open,
  name,
  description,
  onConfirm,
  onClose,
}: {
  open: boolean;
  name: string;
  description?: ReactNode;
  onConfirm: () => void;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-xs">
        <DialogHeader>
          <DialogTitle>{t("confirmDelete.title", { name })}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-text-muted">
          {description ?? (
            <>
              {t("confirmDelete.description")} <strong className="text-text">{name}</strong>
            </>
          )}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("confirmDelete.cancel")}
          </Button>
          <Button variant="destructive" onClick={onConfirm}>
            {t("confirmDelete.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
