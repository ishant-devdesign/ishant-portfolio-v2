/**
 * Search and sharing copy describes the actual portfolio rather than
 * repurposing its expressive hero text. Page content and editable settings
 * remain unchanged. These are descriptions, not a meta-keyword list.
 */
type ProfileSettings = { siteName: string; roleLabel: string; location: string };

function clean(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function homeSearchCopy(settings: ProfileSettings) {
  const name = clean(settings.siteName) || "Ishant Kumar";
  const role = clean(settings.roleLabel) || "Frontend Developer and UI/UX Designer";
  const location = clean(settings.location);
  const locationPhrase = location && location.toLowerCase() !== "unset" ? ` in ${location}` : "";

  return {
    title: `${name} — ${role}`,
    description: `${name} — ${role}${locationPhrase}. React, Next.js and TypeScript portfolio with accessible UI and product case studies.`,
  };
}

export const BLOG_SEARCH_COPY = {
  title: "Frontend Engineering & UI/UX Blog",
  socialTitle: "Frontend Engineering & UI/UX Blog — Ishant Kumar",
  description:
    "Practical articles on React, Next.js, TypeScript, accessible UI, responsive CSS and design systems, with interactive code examples.",
};

export const PROJECT_SEARCH_COPY = {
  title: "Frontend Projects & UI/UX Portfolio",
  socialTitle: "Frontend Projects & UI/UX Portfolio — Ishant Kumar",
  description:
    "Explore Ishant Kumar’s frontend and UI/UX work, including the CtrlSec cybersecurity platform case study, interface design and reusable UI systems.",
};
