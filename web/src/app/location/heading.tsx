import { useTranslations } from "next-intl";
import type { LatLon } from "@/domain/geo";
import { locate, type Located } from "../load-location";
import { loadTown } from "../load-town";

/** Without JavaScript, a page that loads in parts would stay empty. It is loaded again in one piece. */
export function ReloadWithoutScript({ href }: { href: string }) {
  return (
    <noscript>
      <meta httpEquiv="refresh" content={`0;url=${href}&complete`} />
    </noscript>
  );
}

/** Address or town of a point, and how exact it is. */
export async function LocationHeading({
  at,
  address,
}: {
  at: LatLon;
  address?: string;
}) {
  const located = await locate(at, address);
  const town = located.heading === null ? await loadTown(at) : null;
  return <HeadingText {...located} town={town?.name} />;
}

function HeadingText({
  heading,
  precision,
  missingNumber,
  town,
}: Located & { town?: string }) {
  const t = useTranslations("location");
  return (
    <>
      <h1>{heading ?? (town ? t("pointIn", { town }) : t("point"))}</h1>
      <p>
        {missingNumber && <>{t("missingNumber", { number: missingNumber })} </>}
        {t(`precision.${precision}`)}
      </p>
    </>
  );
}
