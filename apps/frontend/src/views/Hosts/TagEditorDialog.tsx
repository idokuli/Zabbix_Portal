"use client";
import { Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Host, HostTag } from "../../app/api";
import { generateId } from "../../app/utils";

type EditTag = { _key: string; tag: string; value: string };

export const TagEditorDialog = ({
  tagHost,
  onClose,
  onSave,
}: {
  tagHost: Host | null;
  onClose: () => void;
  onSave: (tags: HostTag[]) => Promise<void>;
}) => {
  const [editTags, setEditTags] = useState<EditTag[]>([]);
  const [newTagName, setNewTagName] = useState("");
  const [newTagValue, setNewTagValue] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (tagHost) {
      setEditTags(
        (tagHost.tags ?? [])
          .filter((t) => t.tag !== "team")
          .map((t) => ({ _key: generateId(), ...t })),
      );
      setNewTagName("");
      setNewTagValue("");
    }
  }, [tagHost]);

  const addTag = () => {
    if (!newTagName.trim()) {
      return;
    }
    setEditTags((prev) => [
      ...prev,
      { _key: generateId(), tag: newTagName.trim(), value: newTagValue.trim() },
    ]);
    setNewTagName("");
    setNewTagValue("");
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const pending = newTagName.trim()
        ? [{ _key: "", tag: newTagName.trim(), value: newTagValue.trim() }]
        : [];
      const valid = [...editTags, ...pending]
        .filter((t) => t.tag.trim() !== "")
        .map(({ tag, value }) => ({ tag, value }));
      await onSave(valid);
    } finally {
      setSaving(false);
    }
  };

  const teamTag = tagHost?.tags?.find((t) => t.tag === "team");

  return (
    <Dialog open={!!tagHost} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Edit tags — <span className="font-mono font-semibold">{tagHost?.host}</span>
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-[var(--radius-sm)] border border-border bg-surface-raised p-3">
            {teamTag && <Badge variant="neutral">{`team: ${teamTag.value}`}</Badge>}
            {editTags.map((t, i) => (
              <Badge key={t._key} variant="accent" className="gap-1">
                {t.value ? `${t.tag}: ${t.value}` : t.tag}
                <button
                  type="button"
                  onClick={() => setEditTags((prev) => prev.filter((_, j) => j !== i))}
                  className="cursor-pointer rounded-full hover:text-danger"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            ))}
            {editTags.length === 0 && !teamTag && (
              <span className="text-xs text-text-faint">No tags yet</span>
            )}
          </div>

          <div className="h-px bg-border" />

          <div className="flex items-end gap-2">
            <div className="flex flex-1 flex-col gap-1.5">
              <Label>Tag name</Label>
              <Input
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") addTag();
                }}
              />
            </div>
            <div className="flex flex-1 flex-col gap-1.5">
              <Label>Value</Label>
              <Input
                value={newTagValue}
                onChange={(e) => setNewTagValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") addTag();
                }}
              />
            </div>
            <Button variant="outline" disabled={!newTagName.trim()} onClick={addTag}>
              <Plus className="size-4" />
              Add
            </Button>
          </div>
          <p className="text-xs text-text-faint">
            Press Enter or click Add — then Save tags to apply.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void handleSave()} disabled={saving}>
            {saving ? "Saving…" : "Save tags"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
