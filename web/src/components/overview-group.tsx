import Link from "next/link";
import { useId, type ReactNode } from "react";
import { Loading } from "./section";

/** Figures that belong together and the way to their details, which also name the sources. Closed until asked for. */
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
      <details className="overview-fold">
        <summary>
          <h2 id={id}>{title}</h2>
        </summary>
        {verdict}
        {children}
        {details && (
          <p className="overview-details">
            <Link href={details.href} prefetch={false}>
              {details.label}
            </Link>
          </p>
        )}
      </details>
    </section>
  );
}

/** Stands in for a group. It cannot be opened, because it would close again when the group arrives. */
export function LoadingGroup({ title }: { title: string }) {
  const id = useId();
  return (
    <section className="overview-group" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <Loading />
    </section>
  );
}
