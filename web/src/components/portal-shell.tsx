import { roleLabel, type Profile } from "../lib/auth";
import { HighlightList } from "./highlight-list";
import { PortalNav } from "./portal-nav";
import { SignOutButton } from "./sign-out-button";
import { ChatbotWidget } from "./chatbot-widget";

type PortalShellProps = {
  profile: Profile;
  eyebrow: string;
  title: string;
  description: string;
  highlights: readonly string[];
  children: React.ReactNode;
};

export function PortalShell({
  profile,
  eyebrow,
  title,
  description,
  highlights,
  children,
}: PortalShellProps) {
  const initials = profile.full_name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  return (
    <main className="min-h-screen bg-[#f2f3ed] text-[#27312d]">
      <PortalNav profile={profile} />
      <div className="portal-content-with-glass min-h-screen">
        <div className="min-w-0 w-full max-w-[1680px] mx-auto px-4 py-6 sm:px-6 lg:px-8">
          <header className="topbar mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="crumb text-sm text-[#84908a]">
                Workspace / <b className="text-[#27312d]">{eyebrow}</b>
              </div>
            </div>
            <div className="top-actions flex items-center gap-2">
              <form action="/search" className="search flex h-10 items-center gap-2 rounded-[12px] bg-[#f2f3ed] px-3 shadow-[var(--inset)]" method="get">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="text-[#84908a]">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m16 16 4 4" />
                </svg>
                <input className="w-[200px] bg-transparent text-sm outline-none placeholder:text-[#84908a]" name="q" placeholder="Search anything?" aria-label="Search" />
                <button className="text-[#84908a]" type="submit" aria-label="Search submit">Go</button>
              </form>
              <button className="icon-btn grid h-10 w-10 place-items-center rounded-[12px] bg-[#f2f3ed] shadow-[var(--raised-sm)]" aria-label="Notifications">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4" />
                </svg>
              </button>
              <div className="profile flex items-center gap-2">
                <span className="avatar grid h-9 w-9 place-items-center rounded-full bg-[#baff48] text-xs font-bold text-[#263520]">{initials}</span>
                <div className="profile-copy hidden sm:block">
                  <b className="block text-sm">{profile.full_name}</b>
                  <small className="text-xs text-[#84908a]">{roleLabel(profile.role)}</small>
                </div>
              </div>
              <SignOutButton />
            </div>
          </header>
          <section className="heading mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="eyebrow text-[11px] font-bold uppercase tracking-[0.24em] text-[#6f8c3b]">{eyebrow}</div>
              <h1 className="mt-2 text-3xl font-semibold leading-none tracking-[-0.04em] sm:text-4xl">{title}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[#5d6b60]">{description}</p>
              <HighlightList items={highlights} />
            </div>
          </section>
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </div>
      </div>
      <ChatbotWidget />
    </main>
  );
}
