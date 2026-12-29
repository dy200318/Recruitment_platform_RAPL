"use client";

import Link from "next/link";
import { ArrowRight, CalendarClock, Share2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useDemoStore } from "@/lib/store/demo-store";
import type { DashboardSummary } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

interface TodayListProps {
  upcomingInterviews: DashboardSummary["upcomingInterviews"];
  pendingShortlists: DashboardSummary["pendingShortlists"];
}

export function TodayList({
  upcomingInterviews,
  pendingShortlists,
}: TodayListProps) {
  const { isLiveSupabase, setActiveShortlistToken } = useDemoStore();

  return (
    <Card className="h-fit">
      <CardHeader className="border-b border-border pb-4">
        <CardTitle className="flex items-center gap-2 text-base">
          Today &amp; awaiting action
        </CardTitle>
        <CardDescription>
          Scheduled interviews and client shortlists waiting for feedback.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5 p-5">
        {/* Pending shortlists */}
        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Share2 className="h-3.5 w-3.5 text-violet-600" />
              Shortlists awaiting client ({pendingShortlists.length})
            </h4>
          </div>

          {pendingShortlists.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 p-3 text-xs text-muted-foreground">
              No shortlists waiting for review.
            </p>
          ) : (
            <div className="space-y-2.5">
              {pendingShortlists.map(({ shortlist, job, client, pendingCount, totalCount }) => (
                <Link
                  key={shortlist.id}
                  href={
                    isLiveSupabase
                      ? `/s/${shortlist.token}`
                      : "/s/demo-shortlist-01"
                  }
                  onClick={() => setActiveShortlistToken(shortlist.token)}
                  className="group block rounded-lg border border-violet-200/80 bg-violet-50/40 p-3 transition-colors hover:border-violet-300 hover:bg-violet-50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {job.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-600">
                        {client.name} • {client.contactName}
                      </p>
                    </div>
                    <Badge variant="warning" className="shrink-0">
                      {pendingCount}/{totalCount} pending
                    </Badge>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs font-medium text-violet-700">
                    <span className="truncate font-mono text-[11px]">
                      /s/{shortlist.token}
                    </span>
                    <span className="inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                      Open link <ArrowRight className="h-3 w-3" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming interviews */}
        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <CalendarClock className="h-3.5 w-3.5 text-amber-600" />
              Interviews this week ({upcomingInterviews.length})
            </h4>
          </div>

          {upcomingInterviews.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 p-3 text-xs text-muted-foreground">
              No interviews scheduled this week.
            </p>
          ) : (
            <div className="space-y-2">
              {upcomingInterviews.map(({ application, candidate, job, client }) => (
                <Link
                  key={application.id}
                  href={`/candidates/${candidate.id}`}
                  className="group flex items-start justify-between gap-3 rounded-lg border border-border bg-white p-3 transition-colors hover:border-slate-300 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {candidate.fullName}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {job.title} • {client.name}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs font-semibold text-amber-800">
                      {application.interviewAt
                        ? formatDateTime(application.interviewAt)
                        : "TBD"}
                    </p>
                    <p className="text-[11px] text-muted-foreground group-hover:text-brand-sky">
                      View profile →
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
