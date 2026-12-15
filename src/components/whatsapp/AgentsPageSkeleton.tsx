import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type AgentsSkeletonVariant =
  | "overview"
  | "leads"
  | "webinars"
  | "knowledge"
  | "lead-detail"
  | "webinar-detail";

function Shell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn("animate-fade-up space-y-6", className)}
      role="status"
      aria-busy="true"
      aria-label="Loading content"
    >
      {children}
      <span className="sr-only">Loading…</span>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <Shell>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Skeleton className="h-4 w-10" />
            <Skeleton className="h-6 w-36 rounded-full" />
          </div>
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="space-y-2 sm:items-end">
          <Skeleton className="h-16 w-40 rounded-xl" />
          <Skeleton className="h-8 w-24 rounded-xl" />
        </div>
      </div>

      <div className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <Skeleton className="size-9 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-72 max-w-full" />
            </div>
          </div>
          <Skeleton className="h-6 w-36 rounded-full" />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="space-y-2">
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-8 w-28 rounded-xl" />
            <Skeleton className="h-8 w-32 rounded-xl" />
            <Skeleton className="h-8 w-28 rounded-xl" />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <div
              key={i}
              className="glass-panel space-y-2 rounded-2xl p-4 ring-1 ring-white/8"
            >
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-7 w-12" />
              <Skeleton className="h-3 w-24" />
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-4 w-40" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        </div>
        <div className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-4 w-full" />
          <div className="flex gap-2">
            <Skeleton className="h-8 w-28 rounded-xl" />
            <Skeleton className="h-8 w-20 rounded-xl" />
          </div>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8"
          >
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-48" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3 w-32" />
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full rounded-xl" />
          ))}
        </div>
        <div className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3 w-28" />
          <div className="jm-scroll max-h-[19.5rem] space-y-3 overflow-hidden">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex gap-3 p-2">
                <Skeleton className="size-9 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <Skeleton className="h-5 w-52" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
          <Skeleton className="h-8 w-24 rounded-xl" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="space-y-3 rounded-xl bg-white/4 p-4 ring-1 ring-white/8"
            >
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-5 w-28 rounded-full" />
              </div>
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-3 w-28" />
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

function LeadsSkeleton() {
  return (
    <Shell>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="glass-panel space-y-2 rounded-2xl p-4 ring-1 ring-white/8"
          >
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-7 w-10" />
            <Skeleton className="h-3 w-20" />
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-24 rounded-xl" />
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Skeleton className="h-9 w-full max-w-md rounded-xl" />
        <Skeleton className="h-9 w-full sm:w-36 rounded-xl" />
        <Skeleton className="h-9 w-full sm:w-36 rounded-xl" />
        <Skeleton className="h-9 w-full sm:w-40 rounded-xl" />
      </div>

      <ul className="space-y-3">
        {Array.from({ length: 7 }).map((_, i) => (
          <li
            key={i}
            className="glass-panel flex flex-col gap-3 rounded-2xl p-4 ring-1 ring-white/8 sm:flex-row sm:items-start sm:justify-between"
          >
            <div className="flex min-w-0 flex-1 gap-3">
              <Skeleton className="size-10 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-5 w-28 rounded-full" />
                </div>
                <Skeleton className="h-3 w-64 max-w-full" />
                <Skeleton className="h-4 w-full max-w-md" />
              </div>
            </div>
            <div className="space-y-2 sm:text-right">
              <Skeleton className="ml-auto h-3 w-28" />
              <Skeleton className="ml-auto h-3 w-24" />
              <Skeleton className="ml-auto h-3 w-32" />
            </div>
          </li>
        ))}
      </ul>
      <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Skeleton className="h-4 w-52" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-24 rounded-xl" />
          <Skeleton className="h-8 w-20 rounded-xl" />
        </div>
      </div>
    </Shell>
  );
}

function WebinarsSkeleton() {
  return (
    <Shell>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Skeleton className="h-9 w-full max-w-md rounded-xl" />
        <Skeleton className="h-9 w-full sm:w-40 rounded-xl" />
        <Skeleton className="h-9 w-full sm:w-40 rounded-xl" />
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <li
            key={i}
            className="glass-panel flex h-full flex-col gap-3 rounded-2xl p-5 ring-1 ring-white/8"
          >
            <div className="flex items-start justify-between gap-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="mt-auto h-10 w-full rounded-xl" />
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-3 w-10" />
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-3 w-24" />
            </div>
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Skeleton className="h-4 w-48" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-24 rounded-xl" />
          <Skeleton className="h-8 w-20 rounded-xl" />
        </div>
      </div>
    </Shell>
  );
}

function KnowledgeSkeleton() {
  return (
    <Shell className="space-y-4">
      {Array.from({ length: 3 }).map((_, i) => (
        <div
          key={i}
          className="glass-panel flex items-center justify-between gap-3 rounded-2xl p-4 ring-1 ring-white/8"
        >
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-56 max-w-full" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="h-8 w-20 rounded-xl" />
        </div>
      ))}
    </Shell>
  );
}

function LeadDetailSkeleton() {
  return (
    <Shell>
      <Skeleton className="h-3 w-40" />
      <div className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
        <div className="flex flex-wrap items-start gap-3">
          <Skeleton className="size-12 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-7 w-40" />
              <Skeleton className="h-5 w-28 rounded-full" />
              <Skeleton className="h-6 w-36 rounded-full" />
            </div>
            <Skeleton className="h-4 w-full max-w-xl" />
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-6 w-16 rounded-lg" />
              <Skeleton className="h-6 w-20 rounded-lg" />
              <Skeleton className="h-6 w-24 rounded-lg" />
            </div>
          </div>
          <Skeleton className="h-9 w-40 rounded-xl" />
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-4 w-28" />
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-7">
          <div className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
            <div className="flex justify-between">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-7 w-12" />
            </div>
            <Skeleton className="h-2 w-full rounded-full" />
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-16 rounded-xl" />
              ))}
            </div>
          </div>
          <div className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
            <Skeleton className="h-4 w-40" />
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded-xl" />
            ))}
          </div>
        </div>
        <div className="space-y-4 xl:col-span-5">
          <div className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-9 w-full rounded-xl" />
          </div>
          <div className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        </div>
      </div>
    </Shell>
  );
}

function WebinarDetailSkeleton() {
  return (
    <Shell>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-8 w-64 max-w-full" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-6 w-36 rounded-full" />
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-8 w-28 rounded-xl" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="glass-panel space-y-2 rounded-2xl p-4 ring-1 ring-white/8"
          >
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-7 w-14" />
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
        <div className="glass-panel space-y-4 rounded-2xl p-5 ring-1 ring-white/8">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-9 w-full rounded-xl" />
          <Skeleton className="h-9 w-40 rounded-xl" />
        </div>
      </div>

      <div className="glass-panel space-y-3 rounded-2xl p-5 ring-1 ring-white/8">
        <Skeleton className="h-4 w-40" />
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full rounded-xl" />
        ))}
      </div>
    </Shell>
  );
}

export function AgentsPageSkeleton({
  variant,
  className,
}: {
  variant: AgentsSkeletonVariant;
  className?: string;
}) {
  if (variant === "overview") return <OverviewSkeleton />;
  if (variant === "leads") return <LeadsSkeleton />;
  if (variant === "webinars") return <WebinarsSkeleton />;
  if (variant === "knowledge") {
    return className ? (
      <div className={className}>
        <KnowledgeSkeleton />
      </div>
    ) : (
      <KnowledgeSkeleton />
    );
  }
  if (variant === "lead-detail") return <LeadDetailSkeleton />;
  return <WebinarDetailSkeleton />;
}
