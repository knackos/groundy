import type { Metadata } from "next";
import Link from "next/link";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import "./globals.css";

// Every page is rendered per request: the build needs no database, and scripts get the nonce
// of the Content Security Policy. This includes the page for unknown addresses.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("app");
  return { title: t("title"), description: t("description") };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const t = await getTranslations();
  return (
    <html lang="de">
      <body>
        <header className="site-header">
          <Link href="/">{t("app.title")}</Link>
        </header>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
        <footer className="site-footer">{t("disclaimer")}</footer>
      </body>
    </html>
  );
}
