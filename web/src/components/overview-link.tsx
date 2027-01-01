"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useSyncExternalStore } from "react";

const KEY = "groundy.overview";

/**
 * Keeps which overview was seen last, so that the details lead back to it. Only until the tab is
 * closed, because it can contain an address.
 */
export function RememberOverview({ href }: { href: string }) {
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, href);
    } catch {
      // Without storage, the details lead back to their own overview.
    }
  }, [href]);
  return null;
}

/** Leads to the overview the visitor came from. `href`: the one these details belong to. */
export function OverviewLink({ href }: { href: string }) {
  const t = useTranslations("overview");
  const last = useSyncExternalStore(
    () => () => undefined,
    readLast,
    () => null,
  );
  // The market belongs to every overview, a town only to its own and to those of addresses.
  const fits = last?.startsWith("/location?") || href === "/";
  return (
    <p>
      <Link href={last && fits ? last : href} prefetch={false}>
        {t("back")}
      </Link>
    </p>
  );
}

/** Only addresses of overviews, whatever else is stored. */
function readLast(): string | null {
  try {
    const last = sessionStorage.getItem(KEY) ?? "";
    return /^\/($|places\/\d{8}$|location\?)/.test(last) ? last : null;
  } catch {
    return null;
  }
}
