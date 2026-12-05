// Items from "Load samples" (made up, on this screen only) all have ids starting "sample-".
export const isSample = (id: string) => id.startsWith("sample-");

export function SampleTag() {
  return (
    <span className="ml-1.5 inline-block rounded px-1 align-middle text-[10px] font-bold uppercase leading-[1.5] tracking-wide not-italic" style={{ background: "#fde68a", color: "#6b4f00", textDecoration: "none" }}>
      Sample
    </span>
  );
}
