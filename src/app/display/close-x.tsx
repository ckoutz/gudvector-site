import type { CSSProperties, MouseEvent } from "react";
import type { BoardBox } from "@/lib/household";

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

// The small red ✕ that takes something off the Pinboard: a 28 px circle in a 44 px tap target.
export function RedX({ label, onClick, style, submit = false }: { label: string; onClick?: (e: MouseEvent<HTMLButtonElement>) => void; style?: CSSProperties; submit?: boolean }) {
  return (
    <button
      type={submit ? "submit" : "button"}
      aria-label={label}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onClick}
      className="pointer-events-auto absolute z-50 flex h-11 w-11 items-center justify-center"
      style={style}
    >
      <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-[16px] font-bold leading-none text-white shadow-lg" style={{ background: "#d0342c" }}>
        ✕
      </span>
    </button>
  );
}

// Where a picked-up Pinboard item's ✕ sits: out on its top-right corner, like a
// calendar sticker's. At the board's top or right edge it moves to the middle of
// the free side instead, clear of ⟳ (top-left) and ⤡ (bottom-right).
export function xCorner(box: BoardBox | undefined): CSSProperties {
  if (!box) return { right: -22, top: -22 };
  const [left, top, width] = box;
  const nearRight = left + width > 0.94;
  if (top >= 0.06 && !nearRight) return { right: -22, top: -22 };
  return { ...(nearRight ? { left: -22 } : { right: -22 }), top: "calc(50% - 22px)" };
}
