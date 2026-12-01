import { Skeleton } from "@stariva/ui";

export default function Loading() {
  return (
    <div className="space-y-6 px-4 pb-10 lg:px-6">
      <div className="space-y-2 pt-2">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-full max-w-2xl" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          "spend",
          "revenue",
          "roi",
          "profit",
          "buyers",
          "cac",
          "clicks",
          "conversions",
        ].map((key) => (
          <Skeleton key={key} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-[360px] rounded-xl" />
    </div>
  );
}
