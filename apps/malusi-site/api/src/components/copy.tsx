const PLACEHOLDER = /^(\[.+)( — to be supplied\])$/;

/** Content text. Quietens the "to be supplied" half of a placeholder without hiding it. */
export function Copy({ children }: { children: string }) {
  const [, what, suffix] = PLACEHOLDER.exec(children) ?? [];
  if (!what) return children;
  return (
    // One element, so a flex or grid parent cannot split the two halves apart.
    <span>
      {what}
      <span className="opacity-85">{suffix}</span>
    </span>
  );
}
