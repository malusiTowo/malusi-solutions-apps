"use client";

import { useEffect, useState } from "react";

/** Smaller dots on small screens, so words keep enough of them to be read. */
export const usePitch = (narrow: number, wide: number) => {
  const [pitch, setPitch] = useState(wide);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const update = () => setPitch(query.matches ? wide : narrow);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [narrow, wide]);
  return pitch;
};
