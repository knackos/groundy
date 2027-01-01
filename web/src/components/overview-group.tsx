import Link from "next/link";
import { useId, type ReactNode } from "react";

/** Figures that belong together and the way to their details, which also name the sources. */
export function OverviewGroup({
  title,
  verdict,
  details,
  children,
}: {
  title: string;
  verdict?: ReactNode;
  details?: { href: string; label: string };
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="overview-group" aria-labelledby={id}>
      <div className="overview-head">
        <h2 id={id}>{title}</h2>
        {verdict}
      </div>
      {children}
      {details && (
        <p className="overview-details">
          <Link href={details.href} prefetch={false}>
            {details.label}
          </Link>
        </p>
      )}
    </section>
  );
}
