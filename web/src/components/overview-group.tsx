import Link from "next/link";
import { useId, type ReactNode } from "react";

/** Figures that belong together, where they come from, and the way to their details. */
export function OverviewGroup({
  title,
  verdict,
  details,
  sources,
  children,
}: {
  title: string;
  verdict?: ReactNode;
  details?: { href: string; label: string };
  sources?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="overview-group" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {verdict}
      {children}
      {details && (
        <p>
          <Link href={details.href} prefetch={false}>
            {details.label}
          </Link>
        </p>
      )}
      {sources}
    </section>
  );
}
