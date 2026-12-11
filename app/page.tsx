import { HomeShowcase } from "./_components/home-showcase";
import { NameIntro } from "./_components/name-intro";
import { TypingGame } from "./_components/typing-game";
import { pageMetadata } from "./_lib/site";

export const metadata = pageMetadata(
  "Sebastian Noel",
  "Sebastian Noel's projects, experience, and experiments in software and hardware.",
  "/",
);

export default function Home() {
  return (
    <>
      <div className="wrap home">
        <NameIntro />
      </div>
      <HomeShowcase />
      <TypingGame />
    </>
  );
}
