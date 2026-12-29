import type { Profile } from "@malusi-site/core/content";
import { ExternalLink } from "./external-link";

/** The profile's links as a plain list; each direction styles it from the outside. */
export function SocialLinks({ profile, className }: { profile: Profile; className?: string }) {
  return (
    <ul className={className}>
      {profile.socialLinks.map((link) => (
        <li key={link.label}>
          <ExternalLink link={link} />
        </li>
      ))}
    </ul>
  );
}
