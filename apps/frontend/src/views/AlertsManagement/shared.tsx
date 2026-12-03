"use client";
import { Badge } from "@/components/ui/badge";

export { ConfirmDelete } from "../../app/components/ConfirmDelete";

export const StatusChip = ({ status }: { status: number }) => (
  <Badge variant={status === 0 ? "success" : "neutral"}>
    {status === 0 ? "Enabled" : "Disabled"}
  </Badge>
);
