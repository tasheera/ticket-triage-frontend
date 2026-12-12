import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Inbox, LogIn } from "lucide-react";

export default function Home() {
  return (
    <div className="flex min-h-svh flex-col bg-[#f5f6fa] text-slate-900">
      <header className="border-b border-slate-200/70 bg-white/70">
        <nav aria-label="Main navigation" className="mx-auto flex min-h-20 max-w-6xl items-center justify-between gap-3 px-4 sm:px-8 lg:px-10">
          <Link href="/" className="flex min-w-0 items-center gap-2.5 rounded-lg text-sm font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Inbox aria-hidden="true" className="size-4.5" />
            </span>
            AI Ticket Triage
          </Link>
          <Link href="/login" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-2 text-xs font-medium text-slate-600 transition-colors hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:px-3 sm:text-sm">
            <LogIn aria-hidden="true" className="size-4" />
            Agent sign in
          </Link>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-10 sm:px-8 sm:py-14 lg:px-10">
        <div className="mx-auto grid w-full max-w-xl items-center gap-10 lg:max-w-none lg:grid-cols-2 lg:gap-12">
          <section aria-labelledby="home-heading" className="text-center lg:text-left">
            <p className="text-xs font-semibold tracking-[0.18em] text-indigo-600 uppercase">Customer support</p>
            <h1 id="home-heading" className="mt-4 text-5xl leading-[1.05] font-semibold tracking-tight sm:text-6xl xl:text-7xl">
              Support <span className="block text-indigo-600">starts here.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-md text-base leading-7 text-slate-500 lg:mx-0">Describe your issue and our team will review your request and follow up.</p>

            <div className="mt-8 flex flex-col items-center lg:items-start">
              <Link href="/submit" className="inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-medium text-white shadow-sm shadow-indigo-600/15 transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 sm:w-auto">
                Submit a ticket
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <p className="mt-3 text-xs leading-5 text-slate-500">No account needed to submit a request.</p>
            </div>
          </section>

          <div aria-hidden="true" className="pointer-events-none relative isolate overflow-hidden rounded-3xl border border-indigo-900/50 bg-indigo-950 px-2 py-8 shadow-xl shadow-indigo-950/10 sm:rounded-4xl sm:py-10">
            <div className="absolute -right-16 -bottom-24 size-80 rounded-full bg-indigo-500/20 blur-3xl" />
            <Image
              src="/images/login-illustration.jpeg"
              alt=""
              width={2496}
              height={1664}
              sizes="(min-width: 1280px) 496px, (min-width: 1024px) calc(50vw - 80px), (min-width: 640px) 558px, calc(100vw - 48px)"
              className="relative h-auto w-full object-contain mix-blend-lighten"
              style={{
                maskImage: "linear-gradient(to right, transparent, black 6%, black 94%, transparent), linear-gradient(to bottom, transparent, black 8%, black 92%, transparent)",
                maskComposite: "intersect",
              }}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
