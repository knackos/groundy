import { useTranslations } from "next-intl";
import { Suspense, useId, type ReactNode } from "react";

/** A titled part of a page that loads on its own. */
export function Section({
  title,
  main = false,
  complete = false,
  children,
}: {
  title: string;
  main?: boolean;
  /** Sent together with the rest of the page, for browsers without JavaScript. */
  complete?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const Heading = main ? "h1" : "h2";
  return (
    <section aria-labelledby={id}>
      <Heading id={id}>{title}</Heading>
      <Part complete={complete}>{children}</Part>
    </section>
  );
}

/** Appears as soon as it is ready, which takes a script in the browser, unless it is `complete`. */
export function Part({
  complete,
  fallback = <Loading />,
  children,
}: {
  complete: boolean;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  return complete ? (
    children
  ) : (
    <Suspense fallback={fallback}>{children}</Suspense>
  );
}

export function Loading() {
  return <p>{useTranslations()("loading")}</p>;
}

export function Unavailable() {
  return <p>{useTranslations()("unavailable")}</p>;
}
