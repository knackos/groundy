"use client";

import { useTranslations } from "next-intl";
import { Suspense, use, useId, type ReactNode } from "react";
import { HelpIcon } from "./indication-line";
import { MarkText } from "./mark-text";
import { useRange } from "./range-control";
import { groupResult, tally, type Figure, type Result } from "./results";

/** `later`: figures of a slow source. Until they are there, the result goes without them and says so. */
type Late = { later?: Promise<Figure[]> };

/** What the figures of a group say together. */
export function GroupVerdict({ figures, later }: Late & { figures: Figure[] }) {
  if (!later) return <ShownGroup figures={figures} />;
  return (
    <Suspense fallback={<ShownGroup figures={figures} loading />}>
      <GroupWithAll figures={figures} later={later} />
    </Suspense>
  );
}

function GroupWithAll({
  figures,
  later,
}: Required<Late> & { figures: Figure[] }) {
  return <ShownGroup figures={[...figures, ...use(later)]} />;
}

function ShownGroup({
  figures,
  loading = false,
}: {
  figures: Figure[];
  loading?: boolean;
}) {
  const t = useTranslations("overview");
  const { result, missing } = groupResult(figures, useRange());
  return (
    <div className="verdict">
      <p>
        {t("result")} <ResultText result={result} />
      </p>
      {missing.length > 0 && (
        <p className="source-note">
          {t("notCounted", { names: missing.join(", ") })}
        </p>
      )}
      {loading && <p className="source-note">{t("noiseLoading")}</p>}
    </div>
  );
}

function ResultText({ result }: { result: Result | null }) {
  const t = useTranslations("overview");
  return result ? <MarkText mark={result} /> : <span>{t("noResult")}</span>;
}

/** `figures` is `null` if the group still needs an input. */
export type VerdictGroup = { title: string; figures: Figure[] | null };

/** What all groups say together, each one counting the same. `later` belongs to the last group. */
export function OverallVerdict({
  groups,
  later,
}: Late & { groups: VerdictGroup[] }) {
  if (!later) return <ShownOverall groups={groups} />;
  return (
    <Suspense fallback={<ShownOverall groups={groups} loading />}>
      <OverallWithAll groups={groups} later={later} />
    </Suspense>
  );
}

function OverallWithAll({
  groups,
  later,
}: Required<Late> & { groups: VerdictGroup[] }) {
  const more = use(later);
  return (
    <ShownOverall
      groups={groups.map((group, index) =>
        index === groups.length - 1 && group.figures
          ? { ...group, figures: [...group.figures, ...more] }
          : group,
      )}
    />
  );
}

function ShownOverall({
  groups,
  loading = false,
}: {
  groups: VerdictGroup[];
  loading?: boolean;
}) {
  const t = useTranslations("overview");
  const range = useRange();
  const results = groups.map(({ title, figures }) => ({
    title,
    asked: figures !== null,
    ...groupResult(figures ?? [], range),
  }));
  return (
    <>
      <p className="overall-result">
        <ResultText result={tally(results.map(({ result }) => result))} />
      </p>
      <ul className="overall-groups">
        {results.map(({ title, asked, result }) => (
          <li key={title}>
            <span>{title}</span>{" "}
            {asked ? (
              <ResultText result={result} />
            ) : (
              <span>{t("noInput")}</span>
            )}
          </li>
        ))}
      </ul>
      {results.some(({ missing }) => missing.length > 0) && (
        <p className="source-note">{t("incomplete")}</p>
      )}
      {loading && <p className="source-note">{t("noiseLoading")}</p>}
    </>
  );
}

/** Frame of the overall indication, also while it is loading. */
export function OverallSection({ children }: { children: ReactNode }) {
  const t = useTranslations("overview");
  const id = useId();
  return (
    <section className="overview-group overall" aria-labelledby={id}>
      <h2 id={id}>{t("overall")}</h2>
      {children}
      <details className="overall-help source-note">
        <summary>
          <span>{t("disclaimer")}</span>
          <HelpIcon />
        </summary>
        <p>
          <strong>{t("methodTitle")}</strong> {t("method")} {t("rangeNote")}
        </p>
      </details>
    </section>
  );
}
