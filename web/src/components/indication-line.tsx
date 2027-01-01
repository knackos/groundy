import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Indication } from "./indications";
import { MarkText } from "./mark-text";

/** One figure in short: its value and what it means for a buyer. The reason unfolds on demand. */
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
  const text = t(`reasons.${reason}`);
  // Without a value, the reason is all there is to say, so it is not hidden.
  if (!value) return <Line name={name} value={text} help={note} />;
  return (
    <Line
      name={name}
      value={value}
      mark={mark ? <MarkText mark={mark} /> : t("noResult")}
      help={
        <>
          {note && <>{note} · </>}
          {text}
        </>
      }
    />
  );
}

/** Stands in for a line until its data is there. */
export function LoadingLine({ name }: { name: string }) {
  return <Line name={name} value={useTranslations()("loading")} />;
}

/** The whole line opens the help, which is easier to hit on a phone than the icon alone. */
export function Line({
  name,
  value,
  mark,
  help,
}: {
  name?: ReactNode;
  value: ReactNode;
  mark?: ReactNode;
  help?: ReactNode;
}) {
  const row = (
    <>
      {name && <strong className="indication-name">{name}</strong>}{" "}
      <span className="indication-value">{value}</span>{" "}
      {mark && <span className="indication-mark">{mark}</span>}
    </>
  );
  return (
    <li className="indication">
      {help ? (
        <details>
          <summary className="indication-row">
            {row}
            <HelpIcon />
          </summary>
          <p className="indication-reason">{help}</p>
        </details>
      ) : (
        <div className="indication-row">{row}</div>
      )}
    </li>
  );
}

/** Only a sign for the eye: the element around it is what opens the help. */
export function HelpIcon() {
  return (
    <span className="help-icon" aria-hidden="true">
      ?
    </span>
  );
}
