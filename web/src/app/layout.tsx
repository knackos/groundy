import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { parseTheme, THEME_COOKIE } from "@/components/theme";
import { ThemeSwitch } from "@/components/theme-switch";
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
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="de" data-theme={theme}>
      <body>
        <NextIntlClientProvider>
          <header className="site-header">
            <Link href="/">{t("app.title")}</Link>
            <ThemeSwitch initial={theme} />
          </header>
          {children}
          <footer className="site-footer">{t("disclaimer")}</footer>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
