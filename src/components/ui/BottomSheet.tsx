"use client";

import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

/**
 * Native <dialog> Bottom Sheet following Modern Web Guidance:
 * - Uses showModal() for top-layer, inert background, focus containment & Esc handling
 * - Uses closedby="any" + Safari pointerdown/pointerup fallback for light dismiss
 * - Prevents background scroll via CSS overscroll-behavior: contain (no body overflow lock)
 */
export function BottomSheet({ open, onClose, title, subtitle, children }: BottomSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Adapt sheet height & bottom offset when iOS Safari / PWA virtual keyboard opens
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog || typeof window === "undefined" || !window.visualViewport) return;

    const vv = window.visualViewport;
    const syncViewport = () => {
      const keyboardHeight = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      const maxH = Math.max(260, Math.floor(vv.height * 0.9));
      dialog.style.setProperty("--sheet-max-h", `${maxH}px`);
      dialog.style.setProperty("--keyboard-offset", `${keyboardHeight}px`);
    };

    syncViewport();
    vv.addEventListener("resize", syncViewport);
    vv.addEventListener("scroll", syncViewport);

    return () => {
      vv.removeEventListener("resize", syncViewport);
      vv.removeEventListener("scroll", syncViewport);
      dialog.style.removeProperty("--sheet-max-h");
      dialog.style.removeProperty("--keyboard-offset");
    };
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };

    dialog.addEventListener("close", handleClose);

    // Fallback for browsers without native closedby="any" (e.g. Safari)
    let cleanupFallback: (() => void) | undefined;
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const rect = dialog.getBoundingClientRect();
        return (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        );
      };
      const onDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener("pointerdown", onDown);
      dialog.addEventListener("pointerup", onUp);
      cleanupFallback = () => {
        dialog.removeEventListener("pointerdown", onDown);
        dialog.removeEventListener("pointerup", onUp);
      };
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      cleanupFallback?.();
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="bottom-sheet-dialog"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      {/* Grab handle */}
      <div className="flex justify-center pt-2.5 pb-1 shrink-0">
        <div
          className="w-10 h-1.5 rounded-full"
          style={{ backgroundColor: "var(--theme-border)" }}
        />
      </div>

      {/* Header */}
      <div
        className="flex items-center justify-between px-5 pb-3 pt-1 border-b shrink-0"
        style={{ borderColor: "var(--theme-border)" }}
      >
        <div className="min-w-0 pr-3">
          <h1 id={titleId} className="text-base font-bold truncate" style={{ color: "var(--theme-ink)" }}>
            {title}
          </h1>
          {subtitle ? (
            <p className="text-xs truncate mt-0.5" style={{ color: "var(--theme-muted)" }}>
              {subtitle}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Đóng"
          className="w-9 h-9 rounded-full flex items-center justify-center transition-colors shrink-0"
          style={{
            backgroundColor: "var(--theme-surface)",
            color: "var(--theme-ink)",
          }}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body (iOS PWA touch-scroll safe) */}
      <div className="sheet-scroll-body px-5 py-4 pb-sheet-safe">{children}</div>
    </dialog>
  );
}
