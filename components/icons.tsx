// Egna, tunna linjeikoner (ärver färg via currentColor).
import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 22, children, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

/** Uppslagen bok – Recept */
export function BookIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 6.5C10.2 5.2 7.8 4.6 4.5 4.75v13.5c3.3-.15 5.7.45 7.5 1.75 1.8-1.3 4.2-1.9 7.5-1.75V4.75c-3.3-.15-5.7.45-7.5 1.75Z" />
      <path d="M12 6.5V20" />
    </Icon>
  );
}

/** Hjärta – Favoriter */
export function HeartIcon({ filled, ...props }: IconProps & { filled?: boolean }) {
  return (
    <Icon {...props}>
      <path
        fill={filled ? "currentColor" : "none"}
        d="M12 19.5s-7.25-4.35-7.25-9.6A4.15 4.15 0 0 1 12 7.35a4.15 4.15 0 0 1 7.25 2.55c0 5.25-7.25 9.6-7.25 9.6Z"
      />
    </Icon>
  );
}

/** Lista med bockar – Inköpslista */
export function ListIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m4.5 7 1.25 1.25L8 6" />
      <path d="m4.5 12.5 1.25 1.25L8 11.5" />
      <path d="M4.75 18h2.5" />
      <path d="M11 7.25h8.5M11 12.75h8.5M11 18h8.5" />
    </Icon>
  );
}

/** Penna – Admin */
export function PenIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M15.25 5.25 18.75 8.75 9 18.5l-4.25.75.75-4.25 9.75-9.75Z" />
      <path d="m13.5 7 3.5 3.5" />
    </Icon>
  );
}

/** Dörr med pil – Logga ut */
export function LogoutIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M10 4.75H6.25a1.5 1.5 0 0 0-1.5 1.5v11.5a1.5 1.5 0 0 0 1.5 1.5H10" />
      <path d="M14.5 8 18.5 12l-4 4" />
      <path d="M18.25 12H9.5" />
    </Icon>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="10.75" cy="10.75" r="5.75" />
      <path d="m15 15 4.25 4.25" />
    </Icon>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="7.75" />
      <path d="M12 7.75V12l2.75 1.75" />
    </Icon>
  );
}
