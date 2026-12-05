import type { CSSProperties, MouseEvent } from "react";

// The round ✕ every pop-up, card, form and picker on the counter screen
// closes with (see README: "Pop-ups"). Finger-sized, top corner by default.
type Props = { label?: string; className?: string; style?: CSSProperties } & (
  | { onClose: () => void; href?: undefined; leave?: undefined }
  | { href: string; onClose?: (e: MouseEvent<HTMLAnchorElement>) => void; leave?: boolean }
);

const SHAPE = "flex h-12 w-12 shrink-0 items-center justify-center rounded-full border text-[22px] leading-none shadow-sm";

export function CloseX(props: Props) {
  const label = props.label ?? "Close";
  const className = `${SHAPE} ${props.className ?? "absolute right-3 top-3 z-20"}`;
  const style = { background: "#fff", borderColor: "#d8d1c2", color: "#24211c", ...props.style };
  if (props.href !== undefined) {
    return (
      <a href={props.href} aria-label={label} data-leave={props.leave ? "" : undefined} onClick={props.onClose} className={className} style={style}>
        ✕
      </a>
    );
  }
  const { onClose } = props;
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      className={className}
      style={style}
    >
      ✕
    </button>
  );
}
