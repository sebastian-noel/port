"use client";
import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

export function SiteFrame({
  children,
  before,
  after,
}: {
  children: ReactNode;
  before: ReactNode;
  after: ReactNode;
}) {
  const admin = useSelectedLayoutSegment() === "admin";
  return (
    <>
      {!admin && before}
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      {!admin && after}
    </>
  );
}
