"use client";
import { UploadCloud } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export const BulkImportAccordion = ({
  uploadFile,
  uploading,
  dragActive,
  setDragActive,
  pickUploadFile,
  applyTeamTag,
  setApplyTeamTag,
  onBulkUpload,
}: {
  uploadFile: File | null;
  uploading: boolean;
  dragActive: boolean;
  setDragActive: (v: boolean) => void;
  pickUploadFile: (file: File | null) => void;
  applyTeamTag: boolean;
  setApplyTeamTag: (v: boolean) => void;
  onBulkUpload: () => void;
}) => (
  <Accordion type="single" collapsible>
    <AccordionItem value="bulk-import">
      <AccordionTrigger>
        <div className="flex items-center gap-2">
          <UploadCloud className="size-[18px] text-accent" />
          <span className="text-sm font-bold">Bulk import</span>
          <span className="text-xs text-text-faint">— upload .csv or .xlsx</span>
        </div>
      </AccordionTrigger>
      <AccordionContent>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-text-muted">
            Upload a file with columns: <code className="font-mono">hostname</code> (or{" "}
            <code className="font-mono">host</code>), <code className="font-mono">ip</code> (or{" "}
            <code className="font-mono">ip_address</code>), optional{" "}
            <code className="font-mono">template</code>.
          </p>
          <label
            htmlFor="bulk-upload-input"
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setDragActive(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              pickUploadFile(e.dataTransfer.files?.[0] ?? null);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-1 rounded-[var(--radius-md)] border-2 border-dashed p-6 text-center transition-colors",
              dragActive ? "border-accent bg-accent-soft" : "border-border bg-surface-raised",
            )}
          >
            <UploadCloud className="mb-1 size-7 text-text-faint" />
            <p className="text-sm text-text-muted">
              {uploadFile ? uploadFile.name : "Drag & drop or click to choose a file"}
            </p>
            <input
              id="bulk-upload-input"
              hidden
              type="file"
              accept=".csv,.xlsx"
              onChange={(e) => {
                pickUploadFile(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
          </label>

          <div className="flex items-center gap-2">
            <Switch
              id="bulk-import-team-tag"
              checked={applyTeamTag}
              onCheckedChange={setApplyTeamTag}
            />
            <Label
              htmlFor="bulk-import-team-tag"
              className="cursor-pointer text-sm font-normal text-text-muted"
            >
              Tag with my team
            </Label>
          </div>

          <div className="flex items-center gap-3">
            <Button variant="outline" asChild>
              <label htmlFor="bulk-upload-input" className="cursor-pointer">
                Choose file
              </label>
            </Button>
            <Button onClick={onBulkUpload} disabled={!uploadFile || uploading}>
              <UploadCloud className="size-4" />
              {uploading ? "Importing…" : "Import hosts"}
            </Button>
          </div>
        </div>
      </AccordionContent>
    </AccordionItem>
  </Accordion>
);
