import { Icon } from "../../_components/icons";
import Link from "next/link";
import { StudyClip } from "../../_components/study-clip";
import { StudyPhoto } from "../../_components/study-photo";
import { ProjectDiagram } from "../../_components/project-diagrams";
import { StudyNavigation } from "../../_components/study-navigation";
import { notFound } from "next/navigation";
import { Cover } from "../../_components/entries";
import { entries } from "../../_content/entries";
import { pageMetadata } from "../../_lib/site";

function Emphasis({ text }: { text: string }) {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .map((part, index) =>
      part.startsWith("**") ? (
        <strong key={index}>{part.slice(2, -2)}</strong>
      ) : (
        part
      ),
    );
}

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;

export function generateStaticParams() {
  return entries
    .filter((entry) => entry.collection === "projects")
    .map(({ slug }) => ({ slug }));
}

async function getEntry(params: Props["params"]) {
  const { slug } = await params;
  const entry = entries.find(
    (entry) => entry.collection === "projects" && entry.slug === slug,
  );
  if (!entry) notFound();
  return entry;
}

export async function generateMetadata({ params }: Props) {
  const entry = await getEntry(params);
  return pageMetadata(
    entry.title,
    entry.summary,
    `/${entry.collection}/${entry.slug}`,
  );
}

export default async function Detail({ params }: Props) {
  const entry = await getEntry(params);
  return (
    <article
      className={`wrap detail${entry.visualStudy ? " visual-study" : ""}`}
    >
      <Link className="back-link" href={`/${entry.collection}`}>
        <Icon name="left" /> All {entry.collection}
      </Link>
      <div className={entry.visualStudy ? "study-intro" : undefined}>
        <header className="page-heading">
          <h1>{entry.title}</h1>
          <p>{entry.summary}</p>
          {entry.award && <p className="award">{entry.award}</p>}
          {entry.visualStudy && (
            <nav
              className="detail-links study-top-links"
              aria-label="Project links"
            >
              {entry.links.map((link, index) => (
                <a
                  data-analytics="study-top"
                  data-analytics-target={String(index)}
                  className="text-link"
                  href={link.href}
                  key={link.href}
                >
                  {link.label} <Icon name="external" />
                </a>
              ))}
            </nav>
          )}
        </header>
        {entry.visualStudy ? (
          !entry.cover.placeholder && (
            <StudyPhoto
              {...entry.cover}
              caption={entry.heroCaption ?? ""}
              hero
            />
          )
        ) : (
          <Cover entry={entry} />
        )}
      </div>
      <div className={entry.visualStudy ? "study-layout" : undefined}>
        {entry.visualStudy && (
          <StudyNavigation
            sections={[
              ...(entry.demoVideoId
                ? [{ id: "demo-heading", label: "Demo" }]
                : []),
              ...entry.sections.map((section) => ({
                id: section.id ?? section.heading,
                label: section.navLabel ?? section.heading,
              })),
            ]}
          />
        )}
        <div className="detail-body">
          <dl className="project-facts">
            {entry.event && (
              <div>
                <dt>Event</dt>
                <dd>{entry.event}</dd>
              </div>
            )}
            {entry.role && (
              <div>
                <dt>My role</dt>
                <dd>{entry.role}</dd>
              </div>
            )}
            {!!entry.team?.length && (
              <div>
                <dt>Team</dt>
                <dd>
                  {entry.team.map((name, index) => {
                    const profile = entry.teamProfiles?.find(
                      (person) => person.name === name,
                    );
                    return (
                      <span key={name}>
                        {index > 0 ? ", " : ""}
                        {profile ? (
                          <a
                            data-analytics="study-team"
                            data-analytics-target={String(index)}
                            href={profile.href}
                            aria-label={`${name} on LinkedIn`}
                          >
                            {name}
                          </a>
                        ) : (
                          name
                        )}
                      </span>
                    );
                  })}
                </dd>
              </div>
            )}
            {!!entry.technologies?.length && (
              <div>
                <dt>Built with</dt>
                <dd>{entry.technologies.join(" · ")}</dd>
              </div>
            )}
          </dl>
          {entry.demoVideoId && entry.visualStudy && (
            <section
              className="project-demo study-demo-frame"
              aria-labelledby="demo-heading"
              id="demo"
            >
              <h2 id="demo-heading">Watch the demo</h2>
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${entry.demoVideoId}`}
                title={`${entry.title} demo`}
                width="560"
                height="315"
                loading="lazy"
                allow="encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </section>
          )}
          {entry.placeholder && (
            <p>Placeholder. Details will be added later.</p>
          )}
          {!!entry.bullets?.length && (
            <ul>
              {entry.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          )}
          {entry.sections.map((section) => (
            <section key={section.heading} id={section.id}>
              <h2>{section.heading}</h2>
              <p>
                <Emphasis text={section.text} />
              </p>
              {section.paragraphs?.map((text) => (
                <p key={text}>
                  <Emphasis text={text} />
                </p>
              ))}
              {section.diagram && <ProjectDiagram kind={section.diagram} />}
              {section.clip && <StudyClip {...section.clip} />}
              {section.images?.length === 1 && (
                <StudyPhoto {...section.images[0]} />
              )}
              {section.images && section.images.length > 1 && (
                <div className="study-photo-pair">
                  {section.images.map((photo) => (
                    <StudyPhoto key={photo.src} {...photo} />
                  ))}
                </div>
              )}
            </section>
          ))}
          {entry.demoVideoId && !entry.visualStudy && (
            <section className="project-demo" aria-labelledby="demo-heading">
              <h2 id="demo-heading">Watch the demo</h2>
              {!entry.visualStudy && <p>{entry.demoBrief}</p>}
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${entry.demoVideoId}`}
                title={`${entry.title} demo`}
                width="560"
                height="315"
                loading="lazy"
                allow="encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
              {!entry.visualStudy && (
                <a
                  className="text-link"
                  href={`https://www.youtube.com/watch?v=${entry.demoVideoId}`}
                >
                  Watch {entry.title} on YouTube
                </a>
              )}
            </section>
          )}
          {entry.collection === "projects" &&
            !entry.visualStudy &&
            entry.links.length > 0 && (
              <nav className="detail-links" aria-label="Project links">
                {entry.links.map((link, index) => (
                  <a
                    data-analytics="study-bottom"
                    data-analytics-target={String(index)}
                    className="text-link"
                    href={link.href}
                    key={link.href}
                  >
                    {link.label} <Icon name="external" />
                  </a>
                ))}
              </nav>
            )}
        </div>
      </div>
    </article>
  );
}
