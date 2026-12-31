"use client";

import React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface NativeSelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  /** Classes applied to the visible styled container */
  className?: string;
  /** Classes applied to the trailing ChevronDown icon */
  chevronClassName?: string;
  /** Classes applied to the visible selected-option label */
  labelClassName?: string;
  /** Stretch container to full parent width (default: false) */
  fullWidth?: boolean;
}

function collectOptionElements(
  nodes: React.ReactNode,
  acc: React.ReactElement<{ value?: string | number; children?: React.ReactNode }>[],
) {
  React.Children.forEach(nodes, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === React.Fragment) {
      collectOptionElements(
        (child.props as { children?: React.ReactNode }).children,
        acc,
      );
      return;
    }
    if (child.type === "option") {
      acc.push(
        child as React.ReactElement<{
          value?: string | number;
          children?: React.ReactNode;
        }>,
      );
    }
  });
}

function getSelectedLabel(
  children: React.ReactNode,
  value: string | number | readonly string[] | undefined,
): React.ReactNode {
  const options: React.ReactElement<{
    value?: string | number;
    children?: React.ReactNode;
  }>[] = [];
  collectOptionElements(children, options);
  if (options.length === 0) return "";

  const target = value !== undefined ? String(value) : undefined;
  if (target !== undefined) {
    const match = options.find((opt) => {
      const optVal =
        opt.props.value !== undefined
          ? String(opt.props.value)
          : String(opt.props.children ?? "");
      return optVal === target;
    });
    if (match) return match.props.children;
  }
  return options[0].props.children;
}

/**
 * Accessible select primitive that renders a perfectly centered visual pill
 * with a single Lucide ChevronDown, overlaid by a native `opacity-0` <select>.
 * Prevents double-chevron & top-alignment bugs across embedded webviews/OSes
 * while keeping native dropdown menus, keyboard nav, and .selectOption() intact.
 */
export function Select({
  className,
  chevronClassName,
  labelClassName,
  fullWidth = false,
  children,
  value,
  ...props
}: NativeSelectProps) {
  const selectedLabel = getSelectedLabel(children, value);

  return (
    <div
      className={cn(
        "relative min-w-0 cursor-pointer items-center justify-between gap-2 focus-within:ring-2 focus-within:ring-ring",
        fullWidth ? "flex w-full" : "inline-flex",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("truncate leading-none", labelClassName)}
      >
        {selectedLabel}
      </span>
      <ChevronDown
        aria-hidden="true"
        className={cn("h-3.5 w-3.5 shrink-0 text-slate-500", chevronClassName)}
      />
      <select
        value={value}
        {...props}
        className="absolute inset-0 h-full w-full cursor-pointer text-slate-900 opacity-0"
      >
        {children}
      </select>
    </div>
  );
}
