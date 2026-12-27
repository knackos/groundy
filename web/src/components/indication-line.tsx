import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Indication } from "./indications";
import { MarkText } from "./mark-text";

/** One figure in short: its value, and what it means for a buyer with the reason, or why nothing can be said. */
export function IndicationLine({
  name,
  value,
  note,
  indication: { mark, reason },
}: {
  name: ReactNode;
  value?: ReactNode;
  /** What else is needed to read the value correctly. */
  note?: ReactNode;
  indication: Indication;
}) {
  const t = useTranslations("overview");
  return (
    <Line name={name} value={value}>
      {mark && <MarkText mark={mark} />}
      <span className="indication-reason">
        {note && <>{note} · </>}
        {t(`reasons.${reason}`)}
      </span>
    </Line>
  );
}

/** Stands in for a line until its data is there. */
export function LoadingLine({ name }: { name: string }) {
  return <Line name={name} value={useTranslations()("loading")} />;
}

function Line({
  name,
  value,
  children,
}: {
  name: ReactNode;
  value?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="indication">
      <strong className="indication-name">{name}</strong>{" "}
      <span className="indication-value">{value}</span> {children}
    </li>
  );
}
