"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  CheckCheck,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { useDemoStore } from "@/lib/store/demo-store";
import { cn, formatDateTime } from "@/lib/utils";

export function NotificationsMenu() {
  const {
    role,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    clearAllNotifications,
  } = useDemoStore();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-white text-slate-700 transition-colors hover:bg-slate-50 hover:text-brand-navy",
          open && "border-brand-navy/40 bg-slate-50 text-brand-navy",
        )}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications"
        }
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="region"
          aria-label={
            role === "candidate"
              ? "Candidate notifications"
              : "Recruiter notifications"
          }
          className="absolute right-0 top-11 z-40 w-[min(23rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border bg-white shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-border bg-slate-50/80 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold text-slate-900">
                Notifications
              </p>
              {unreadCount > 0 ? (
                <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                  {unreadCount} new
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-2.5">
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-teal hover:underline"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              ) : null}
              {notifications.length > 0 ? (
                <button
                  type="button"
                  onClick={clearAllNotifications}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-rose-600 hover:underline"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear all
                </button>
              ) : null}
            </div>
          </div>

          <div className="max-h-[26rem] overflow-y-auto divide-y divide-slate-100">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Bell className="mx-auto h-6 w-6 text-slate-300" />
                <p className="mt-2 text-xs font-medium text-slate-600">
                  No updates yet
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {role === "candidate"
                    ? "Your job applications, stage updates, and interview alerts will appear right here."
                    : "When a candidate applies or a client reviews a shortlist, the summary will appear right here."}
                </p>
              </div>
            ) : (
              notifications.map((notif) => (
                <div
                  key={notif.id}
                  className={cn(
                    "p-3.5 transition-colors",
                    !notif.read ? "bg-teal-50/40" : "bg-white",
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      className={cn(
                        "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                        !notif.read ? "bg-rose-500" : "bg-slate-200",
                      )}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900">
                          {notif.title}
                        </p>
                        <span className="shrink-0 text-[10px] text-slate-400">
                          {formatDateTime(notif.at)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">
                        {notif.description}
                      </p>

                      {/* Inline candidate decisions & comments so recruiter doesn't need to open the job board */}
                      {notif.decisions && notif.decisions.length > 0 ? (
                        <ul className="space-y-1 pt-1">
                          {notif.decisions.map((d, idx) => (
                            <li
                              key={`${notif.id}-${d.candidateName}-${idx}`}
                              className="rounded-md border border-slate-100 bg-white px-2.5 py-1.5 text-[11px]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate font-medium text-slate-800">
                                  {d.candidateName}
                                </span>
                                <span
                                  className={cn(
                                    "inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold capitalize",
                                    d.decision === "accepted"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-rose-50 text-rose-700",
                                  )}
                                >
                                  {d.decision === "accepted" ? (
                                    <ThumbsUp className="h-2.5 w-2.5" />
                                  ) : (
                                    <ThumbsDown className="h-2.5 w-2.5" />
                                  )}
                                  {d.decision}
                                </span>
                              </div>
                              {d.comment ? (
                                <p className="mt-0.5 text-[10px] italic text-slate-500">
                                  &ldquo;{d.comment}&rdquo;
                                </p>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      ) : null}

                      <div className="flex items-center justify-between pt-1">
                        {!notif.read ? (
                          <button
                            type="button"
                            onClick={() => markNotificationRead(notif.id)}
                            className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                          >
                            Mark read
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400">
                            Read
                          </span>
                        )}
                        <Link
                          href={notif.href}
                          onClick={() => {
                            markNotificationRead(notif.id);
                            setOpen(false);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-teal hover:underline"
                        >
                          {role === "candidate" || notif.href.includes("tab=applied")
                            ? "View applied jobs"
                            : "Open job board"}
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
