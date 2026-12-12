import { pageMetadata } from "../_lib/site";
import { AnalyticsPreference } from "./preferences";
import styles from "./privacy.module.css";

export const metadata = pageMetadata(
  "Privacy",
  "How this portfolio measures site usage.",
  "/privacy",
);

export default function Privacy() {
  return (
    <article className={styles.page}>
      <h1>Privacy</h1>
      <p>
        Where enabled, I count page views, link clicks and typing test activity
        by screen size to improve this site. Analytics uses no tracking cookies
        and stores no IP addresses or typed text.
      </p>
      <AnalyticsPreference />
      <details>
        <summary>How data is handled</summary>
        <p>
          Your country code determines whether analytics can run. I don’t save
          it. Random event IDs prevent double counting for up to two calendar
          days. Daily totals last up to 13 months.
        </p>
        <p>
          Opting out saves your choice in a cookie for one year. I also respect
          Global Privacy Control and Do Not Track.
        </p>
        <p>
          Ranked typing uses a separate session and checks input to verify
          scores. Hosting providers process site requests. External sites and
          embedded media have their own privacy policies.
        </p>
      </details>
      <a href="mailto:sebastian@snoel.dev">Contact me about privacy</a>
    </article>
  );
}
