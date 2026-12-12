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
        Where enabled, I count page views and link clicks by device type to see
        which parts of the site people use. These counts don’t use tracking
        cookies or store IP addresses.
      </p>
      <AnalyticsPreference />
      <details>
        <summary>How data is handled</summary>
        <p>
          I use your country code to check whether analytics can run, then
          discard it. Random event IDs prevent duplicate counts for up to two
          calendar days. I keep daily totals for up to 13 months.
        </p>
        <p>
          If you opt out, a cookie remembers your choice for one year. I also
          respect Global Privacy Control and Do Not Track.
        </p>
        <p>
          Hosting providers process site requests. External links and embedded
          media have their own privacy policies.
        </p>
      </details>
      <p>
        Contact me about privacy
        <br />
        <a href="mailto:sebastian@snoel.dev">sebastian@snoel.dev</a>
      </p>
    </article>
  );
}
