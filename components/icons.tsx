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

/** Två personer – Portioner */
export function ServingsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.75 19c.4-3.1 2.5-5 5.25-5s4.85 1.9 5.25 5" />
      <path d="M15.25 5.75a3 3 0 0 1 0 5.5" />
      <path d="M17 14.25c1.85.55 3 2.2 3.25 4.75" />
    </Icon>
  );
}

/** Tre staplar – Svårighetsgrad */
export function LevelIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 18.5v-4M12 18.5v-8M18 18.5V6" />
    </Icon>
  );
}

export function MinusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6.5 12h11" />
    </Icon>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 6.5v11M6.5 12h11" />
    </Icon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m6.5 12.5 3.5 3.5 7.5-8" />
    </Icon>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 7h14M10 4.75h4M7 7l.75 11.25a1.5 1.5 0 0 0 1.5 1.25h5.5a1.5 1.5 0 0 0 1.5-1.25L17 7" />
      <path d="M10.25 10.5v5.5M13.75 10.5v5.5" />
    </Icon>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M19 12H5.5M10.5 6.5 5 12l5.5 5.5" />
    </Icon>
  );
}

export function ImageIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="4" y="5" width="16" height="14" rx="1.75" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m4.5 17 4.75-4.5 3.5 3.25 2.5-2.25L19.5 17" />
    </Icon>
  );
}

export function ArrowUpIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 18.5V5.5M6.5 11 12 5.5l5.5 5.5" />
    </Icon>
  );
}

export function ArrowDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 5.5v13M6.5 13l5.5 5.5 5.5-5.5" />
    </Icon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m7 7 10 10M17 7 7 17" />
    </Icon>
  );
}

/** Gaffel och kniv – kategori */
export function CutleryIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M7.5 4v5.5M5.25 4v4.25a2.25 2.25 0 0 0 4.5 0V4M7.5 10.5V20" />
      <path d="M16.75 20V4c-1.9 1.2-2.75 3.6-2.75 6.5V13h2.75" />
    </Icon>
  );
}

/** Pil åt höger – länkar som "Se receptet" */
export function ArrowRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </Icon>
  );
}
