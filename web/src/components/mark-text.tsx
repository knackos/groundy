import { useTranslations } from "next-intl";
import type { Result } from "./results";

const SIGNS: Record<Result, string> = {
  favourable: "+",
  unfavourable: "−",
  neutral: "○",
  mixed: "±",
};

/** Sign and word of a mark. */
export function MarkText({ mark }: { mark: Result }) {
  const t = useTranslations("overview.marks");
  return (
    <span className="indication-mark">
      <span className={`indication-sign ${mark}`} aria-hidden="true">
        {SIGNS[mark]}
      </span>{" "}
      {t(mark)}
    </span>
  );
}
