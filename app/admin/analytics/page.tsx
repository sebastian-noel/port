import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { collectionEntries } from "../../_content/entries";
import { isOwner, ownerConfig, ownerCookie } from "../../_lib/analytics-auth";
import { analyticsCollecting, analyticsRpc } from "../../_lib/analytics-server";
import type { AnalyticsEvent } from "../../_lib/analytics-contract";
import styles from "./dashboard.module.css";

export const metadata: Metadata = {
  title: "Private analytics",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

type Row = Omit<AnalyticsEvent, "id"> & { day: string; count: number };
type Group = { label: string; count: number };
const format = (n: number) => n.toLocaleString("en-US");
const percentage = (n: number, total: number) =>
  total ? Math.round((n * 100) / total) + "%" : "—";

function group(rows: Row[], label: (row: Row) => string): Group[] {
  const result = new Map<string, number>();
  for (const row of rows) {
    const key = label(row);
    result.set(key, (result.get(key) ?? 0) + Number(row.count));
  }
  return [...result]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

function dateKeys(days: number) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const today = ["year", "month", "day"]
    .map((type) => parts.find((part) => part.type === type)?.value)
    .join("-");
  const start = new Date(today + "T00:00:00Z");
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() - days + i + 1);
    return date.toISOString().slice(0, 10);
  });
}

function Ranking({
  title,
  caption,
  data,
}: {
  title: string;
  caption?: string;
  data: Group[];
}) {
  const max = Math.max(1, ...data.map((row) => row.count));
  return (
    <section className={styles.panel}>
      <h2>{title}</h2>
      {caption && <p className={styles.muted}>{caption}</p>}
      {data.length ? (
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Count</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row.label}>
                <th scope="row">
                  <span>{row.label}</span>
                  <div className={styles.track}>
                    <div
                      className={styles.fill}
                      style={{ width: (row.count / max) * 100 + "%" }}
                    />
                  </div>
                </th>
                <td>{format(row.count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={styles.empty}>No activity recorded for this period.</p>
      )}
    </section>
  );
}

function displayPath(path: string) {
  if (path === "/") return "Home";
  const project = collectionEntries("projects").find(
    (entry) => path === "/projects/" + entry.slug,
  );
  return (
    project?.title ?? path.slice(1).replace(/^./, (char) => char.toUpperCase())
  );
}

function placement(row: Row) {
  const named: Record<string, string> = {
    header: "Header",
    footer: "Footer",
    "mobile-menu": "Mobile menu",
    about: "About profiles",
    "resume-page": "Resume page",
    featured: "Featured project",
    catalog: "Projects catalog",
    "study-top": "Case study · top links",
    "study-bottom": "Case study · bottom links",
    "study-team": "Case study · team",
    "experience-resource": "Experience resource",
  };
  let target = row.target;
  if (["study-top", "study-bottom", "study-team"].includes(row.placement)) {
    const entry = collectionEntries("projects").find(
      (entry) => row.path === "/projects/" + entry.slug,
    );
    target =
      row.placement === "study-team"
        ? (entry?.team?.[Number(target)] ?? target)
        : (entry?.links[Number(target)]?.label ?? target);
  }
  if (row.placement === "experience-resource") {
    const [slug, index] = target.split(":");
    const entry = collectionEntries("experiences").find(
      (entry) => entry.slug === slug,
    );
    target = entry
      ? entry.title + " · " + (entry.links[Number(index)]?.label ?? index)
      : target;
  }
  return (
    (named[row.placement] ?? row.placement) +
    " · " +
    displayPath(row.path) +
    " · " +
    target
  );
}

function Dashboard({
  rows,
  days,
  device,
  detail,
}: {
  rows: Row[];
  days: number;
  device: string;
  detail: boolean;
}) {
  const selected =
    device === "all" ? rows : rows.filter((row) => row.device === device);
  const events = (kind: Row["kind"]) =>
    selected.filter((row) => row.kind === kind);
  const total = (kind: Row["kind"]) =>
    events(kind).reduce((sum, row) => sum + Number(row.count), 0);
  const views = total("page_view"),
    starts = total("typing_start"),
    participants = total("typing_participant"),
    completed = total("typing_complete");
  const trendMap = new Map(
    group(events("page_view"), (row) => row.day).map((row) => [
      row.label,
      row.count,
    ]),
  );
  const trend = dateKeys(days).map((day) => ({
    day,
    count: trendMap.get(day) ?? 0,
  }));
  const max = Math.max(1, ...trend.map((row) => row.count));
  const cards = [
    ["Page views", views, "Includes repeat views"],
    ["Resume clicks", total("resume_click"), "PDF button activations"],
    ["GitHub clicks", total("github_click"), "Profiles and repositories"],
    ["LinkedIn clicks", total("linkedin_click"), "Profiles and project posts"],
    ["Typing participants", participants, "Distinct loaded page sessions"],
    [
      "Case-study opens",
      total("case_study_click"),
      "Featured and catalog clicks",
    ],
  ] as const;
  const url = (nextDays: number, nextDevice: string, nextDetail: boolean) =>
    `?days=${nextDays}&device=${nextDevice}&view=${nextDetail ? "details" : "overview"}`;
  const projectLabel = (slug: string) =>
    collectionEntries("projects").find((entry) => entry.slug === slug)?.title ??
    slug;
  return (
    <div className={styles.dashboard}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>PORT / OWNER ONLY</span>
          <h1>Portfolio analytics</h1>
          <p className={styles.muted}>
            Understand what visitors explore, without following individual
            people.
          </p>
        </div>
        <form method="post" action="/api/analytics/auth/logout">
          <button className={styles.secondary}>Sign out</button>
        </form>
      </header>
      <div className={styles.controls}>
        <nav aria-label="Report view" className={styles.tabs}>
          <a
            aria-current={!detail ? "page" : undefined}
            href={url(days, device, false)}
          >
            Overview
          </a>
          <a
            aria-current={detail ? "page" : undefined}
            href={url(days, device, true)}
          >
            Details
          </a>
        </nav>
        <div className={styles.filters}>
          <nav aria-label="Date range" className={styles.tabs}>
            {[7, 30, 90].map((n) => (
              <a
                key={n}
                aria-current={days === n ? "page" : undefined}
                href={url(n, device, detail)}
              >
                {n} days
              </a>
            ))}
          </nav>
          <nav aria-label="Device filter" className={styles.tabs}>
            {["all", "mobile", "desktop"].map((d) => (
              <a
                key={d}
                aria-current={device === d ? "page" : undefined}
                href={url(days, d, detail)}
              >
                {d === "all" ? "All devices" : d[0].toUpperCase() + d.slice(1)}
              </a>
            ))}
          </nav>
        </div>
      </div>
      {!analyticsCollecting() && (
        <p className={styles.notice}>
          Collection is off. Existing reports remain readable; no new events are
          accepted.
        </p>
      )}
      <div className={styles.metrics}>
        {cards.map(([label, value, note]) => (
          <section key={label} className={styles.metric}>
            <span>{label}</span>
            <strong>{format(value)}</strong>
            <small>{note}</small>
          </section>
        ))}
      </div>
      {!detail ? (
        <>
          <section className={styles.panel}>
            <div className={styles.chartHeader}>
              <div>
                <h2>Traffic over time</h2>
                <p className={styles.muted}>Daily page views · Eastern time</p>
              </div>
              <strong>{format(views)} views</strong>
            </div>
            <div
              className={styles.chart}
              role="img"
              aria-label={trend
                .map((row) => row.day + ": " + row.count)
                .join("; ")}
            >
              {trend.map((row) => (
                <div
                  key={row.day}
                  className={styles.barSlot}
                  title={row.day + ": " + format(row.count) + " views"}
                >
                  <div
                    className={styles.bar}
                    style={{
                      height: row.count
                        ? Math.max(2, (row.count / max) * 100) + "%"
                        : "2px",
                      opacity: row.count ? 1 : 0.25,
                    }}
                  />
                </div>
              ))}
            </div>
            <div className={styles.axis}>
              <span>{trend[0]?.day}</span>
              <span>{trend.at(-1)?.day}</span>
            </div>
          </section>
          <div className={styles.columns}>
            <Ranking
              title="Most visited pages"
              data={group(events("page_view"), (row) =>
                displayPath(row.path),
              ).slice(0, 7)}
            />
            <Ranking
              title="Most opened case studies"
              caption="Clicks from Home and Projects."
              data={group(events("case_study_click"), (row) =>
                projectLabel(row.target),
              ).slice(0, 7)}
            />
            <Ranking
              title="Device breakdown"
              caption="Based on layout width, not device fingerprinting."
              data={group(events("page_view"), (row) =>
                row.device === "mobile" ? "Mobile-sized" : "Desktop-sized",
              )}
            />
            <section className={styles.panel}>
              <h2>Typing challenge</h2>
              <p className={styles.muted}>
                Best-effort engagement; not ranked game results.
              </p>
              <dl className={styles.funnel}>
                <div>
                  <dt>Participating page sessions</dt>
                  <dd>{format(participants)}</dd>
                </div>
                <div>
                  <dt>Attempts started</dt>
                  <dd>{format(starts)}</dd>
                </div>
                <div>
                  <dt>Passages completed</dt>
                  <dd>{format(completed)}</dd>
                </div>
                <div>
                  <dt>Completion / starts</dt>
                  <dd>{percentage(completed, starts)}</dd>
                </div>
              </dl>
            </section>
          </div>
        </>
      ) : (
        <div className={styles.columns}>
          <Ranking
            title="Page views by route"
            data={group(events("page_view"), (row) => displayPath(row.path))}
          />
          <Ranking
            title="Case-study clicks by placement"
            data={group(
              events("case_study_click"),
              (row) =>
                (row.placement === "featured" ? "Home" : "Catalog") +
                " · " +
                projectLabel(row.target),
            )}
          />
          <Ranking
            title="Resume buttons"
            data={group(events("resume_click"), placement)}
          />
          <Ranking
            title="GitHub buttons"
            data={group(events("github_click"), placement)}
          />
          <Ranking
            title="LinkedIn buttons"
            data={group(events("linkedin_click"), placement)}
          />
          <Ranking
            title="Typing engagement by layout"
            data={group(
              selected.filter((row) => row.kind.startsWith("typing_")),
              (row) =>
                row.device +
                " · " +
                ({
                  typing_start: "Attempts",
                  typing_participant: "Participating page sessions",
                  typing_complete: "Completions",
                }[
                  row.kind as
                    "typing_start" | "typing_participant" | "typing_complete"
                ] ?? row.kind),
            )}
          />
        </div>
      )}
      <footer className={styles.note}>
        All counts are aggregated. A participating page session is counted once
        per loaded document, and may represent the same person on another visit.
        Blocked analytics, privacy choices, bots and failed delivery affect
        coverage. Clicks do not prove that an external destination was read.
      </footer>
    </div>
  );
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; device?: string; view?: string }>;
}) {
  const config = ownerConfig();
  const host = (await headers()).get("host");
  if (
    !config ||
    host !== new URL(config.origin).host ||
    !isOwner((await cookies()).get(ownerCookie)?.value)
  ) {
    return (
      <section className={styles.login}>
        <span className={styles.eyebrow}>PORT / PRIVATE</span>
        <h1>Owner analytics</h1>
        <p>Only the portfolio owner can access these reports.</p>
        {config && host === new URL(config.origin).host ? (
          <form method="get" action="/api/analytics/auth/login">
            <button className={styles.primary}>Sign in with GitHub</button>
          </form>
        ) : (
          <p className={styles.muted}>
            Owner access has not been configured for this deployment.
          </p>
        )}
      </section>
    );
  }
  const params = await searchParams;
  const days = [7, 30, 90].includes(Number(params.days))
    ? Number(params.days)
    : 30;
  const device =
    params.device === "mobile" || params.device === "desktop"
      ? params.device
      : "all";
  const rows = await analyticsRpc<Row[]>("port_analytics_report", {
    days,
  }).catch(() => null);
  if (rows === null) {
    return (
      <section className={styles.login}>
        <h1>Analytics unavailable</h1>
        <p>
          The private analytics database could not be reached. Try again
          shortly.
        </p>
        <form method="get" action="/admin/analytics">
          <button className={styles.primary}>Retry</button>
        </form>
        <form method="post" action="/api/analytics/auth/logout">
          <button className={styles.secondary}>Sign out</button>
        </form>
      </section>
    );
  }
  return (
    <Dashboard
      rows={rows}
      days={days}
      device={device}
      detail={params.view === "details"}
    />
  );
}
