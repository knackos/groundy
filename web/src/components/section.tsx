import { useTranslations } from "next-intl";
import { Suspense, useId, type ReactNode } from "react";

/** A titled part of a page that loads on its own. */
export function Section({
  title,
  main = false,
  children,
}: {
  title: string;
  main?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const Heading = main ? "h1" : "h2";
  return (
    <section aria-labelledby={id}>
      <Heading id={id}>{title}</Heading>
      <Suspense fallback={<Loading />}>{children}</Suspense>
    </section>
  );
}

export function Loading() {
  return <p>{useTranslations()("loading")}</p>;
}

export function Unavailable() {
  return <p>{useTranslations()("unavailable")}</p>;
}
