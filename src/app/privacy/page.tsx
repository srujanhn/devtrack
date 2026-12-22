import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy" };

const SECTIONS: { title: string; items: string[] }[] = [
  {
    title: "What DevTrack stores",
    items: [
      "Your name and email address.",
      "Your password, if you set one, only as a one-way hash that can't be turned back into the password.",
      "If you sign in with Google or GitHub, the account number they give us. We read only your name and email from them, and we don't keep their access keys.",
      "If you use the demo, a sample team with made-up people. It stops working after a day and is then deleted.",
      "What you and your team add: projects, tasks, comments, logged time and invites.",
    ],
  },
  {
    title: "What it's used for",
    items: [
      "Signing you in and running the task tracker. Nothing else.",
      "Your data isn't sold, used for ads, or used to train AI. There are no analytics or tracking tools.",
      "DevTrack sets one cookie to keep you signed in, for up to seven days, and a short-lived one while you sign in with Google or GitHub.",
    ],
  },
  {
    title: "Who can see it",
    items: [
      "People in your team see your name, your email and the work you add to that team.",
      "The person who runs this site, and the companies that host its server and database, can technically access what is stored.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-14">
      <h1 className="text-3xl font-semibold tracking-tight">Privacy</h1>
      <p className="mt-3 text-muted">DevTrack is a task tracker for development teams. This is what it does with your data.</p>
      {SECTIONS.map(({ title, items }) => (
        <section key={title} className="mt-10">
          <h2 className="text-lg font-semibold">{title}</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed">
            {items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
      <section className="mt-10">
        <h2 className="text-lg font-semibold">Deleting your data</h2>
        <p className="mt-3 leading-relaxed">
          To have your account deleted, or to ask a question, open an issue on the{" "}
          <a
            href="https://github.com/srujanhn/devtrack/issues"
            className="font-medium text-accent underline underline-offset-4"
          >
            project&apos;s GitHub page
          </a>
          . Issues are public, so don&apos;t put your email address or other private details in one.
        </p>
      </section>
      <Link href="/login" className="mt-12 inline-block font-medium text-accent underline underline-offset-4">
        Go to DevTrack
      </Link>
    </main>
  );
}
