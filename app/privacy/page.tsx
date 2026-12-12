import { pageMetadata } from "../_lib/site";
import { AnalyticsPreference } from "./preferences";

export const metadata = pageMetadata(
  "Privacy",
  "How this portfolio measures site usage.",
  "/privacy",
);

export default function Privacy() {
  return (
    <article className="wrap prose">
      <header className="page-heading">
        <h1>Privacy</h1>
      </header>
      <p>
        In locations where analytics is enabled, this portfolio uses first-party
        aggregate statistics to understand which pages and links are useful and
        how visitors interact with the typing challenge. Analytics is optional
        and can be turned off below.
      </p>
      <p>
        Counts include public page views, button placement, case-study opens,
        typing starts and completions, and mobile-sized or desktop-sized
        layouts. Analytics does not store IP addresses, full referrers, search
        terms, typing input, names, emails, or tracking identifiers. A random
        event identifier prevents duplicate counting and is retained for at most
        two calendar days. Daily counts are retained for up to 13 months.
      </p>
      <p>
        The ranked typing game uses its own session and anti-abuse mechanisms to
        operate the competition. Analytics does not read or join that session.
        The hosting platform supplies a coarse country code to restrict
        collection to approved locations; analytics does not retain it. Hosting
        and database providers process requests to deliver this site; external
        links and embedded media have their own privacy practices.
      </p>
      <AnalyticsPreference />
      <p>
        Contact: <a href="mailto:sebastian@snoel.dev">sebastian@snoel.dev</a>.
      </p>
    </article>
  );
}
