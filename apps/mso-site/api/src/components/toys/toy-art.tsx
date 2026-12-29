import type { ReactNode } from "react";
import type { Toy } from "./toys";

/** Each toy drawn from the corner of its box, 100 units to one of the pit's. */
const art: Readonly<Record<string, ReactNode>> = {
  arch: <path d="M0 115V85a85 85 0 0 1 170 0v30h-50V85a35 35 0 0 0-70 0v30z" fill="var(--green)" />,
  ball: (
    <>
      <circle cx="60" cy="60" r="60" fill="var(--orange)" />
      <path d="M60 0a60 60 0 0 1 0 120z" fill="var(--ink)" />
    </>
  ),
  switch: (
    <>
      <rect width="200" height="72" rx="36" fill="var(--violet)" />
      <circle cx="164" cy="36" r="24" fill="var(--yellow)" />
    </>
  ),
  tile: (
    <>
      <rect width="105" height="105" rx="16" fill="var(--yellow)" />
      <circle cx="52.5" cy="52.5" r="26" fill="var(--green)" />
    </>
  ),
  dome: <path d="M0 80a80 80 0 0 1 160 0z" fill="var(--ink)" />,
  plus: (
    <path
      d="M40 8a8 8 0 0 1 8-8h24a8 8 0 0 1 8 8v32h32a8 8 0 0 1 8 8v24a8 8 0 0 1-8 8H80v32a8 8 0 0 1-8 8H48a8 8 0 0 1-8-8V80H8a8 8 0 0 1-8-8V48a8 8 0 0 1 8-8h32z"
      fill="var(--white)"
    />
  ),
  roof: <path d="M65 0 130 112H0z" fill="var(--orange)" />,
  ring: <circle cx="55" cy="55" r="40" fill="none" stroke="var(--violet)" strokeWidth="30" />,
  capsule: (
    <>
      <rect width="150" height="55" rx="27.5" fill="var(--green)" />
      <path d="M75 0h47.500a27.500 27.500 0 0 1 0 55H75z" fill="var(--white)" />
    </>
  ),
};

export const ToyArt = ({ toy }: { toy: Toy }) => art[toy.id];
