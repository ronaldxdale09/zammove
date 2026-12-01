import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & {
  size?: number | string;
  strokeWidth?: number;
};

function createIcon(name: string, artwork: ReactNode) {
  return function Icon({
    size = 24,
    strokeWidth = 2,
    className,
    children,
    "aria-label": label,
    ...props
  }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        role={label === undefined ? undefined : "img"}
        aria-label={label}
        aria-hidden={label === undefined ? true : undefined}
        {...props}
        className={`zi zi-${name} ${className ?? ""}`}
      >
        {artwork}
        {children}
      </svg>
    );
  };
}

export const HomeIcon = createIcon(
  "home",
  <>
    <path d="M5 10v10a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V10" />
    <path className="zi-motion zi-roof" d="m2.5 12 9.5-9 9.5 9" />
  </>,
);

export const RoutesIcon = createIcon(
  "routes",
  <>
    <path className="zi-route-segment" d="m6.2 17.2 4.1-2.9" pathLength={1} />
    <path
      className="zi-route-segment zi-second"
      d="M13.7 11.7 16 9.8l2.1-2.6"
      pathLength={1}
    />
    <circle className="zi-motion zi-route-node" cx="4.5" cy="18.5" r="2.1" />
    <circle className="zi-motion zi-route-node zi-second" cx="12" cy="13" r="2.1" />
    <circle className="zi-motion zi-route-node zi-third" cx="19.5" cy="5.5" r="2.1" />
  </>,
);

export const MapIcon = createIcon(
  "map",
  <>
    <path d="m9 3 6 3v15l-6-3z" />
    <path className="zi-motion zi-map-left" d="m9 3-6 3v15l6-3" />
    <path className="zi-motion zi-map-right" d="m15 6 6-3v15l-6 3" />
  </>,
);

export const DashboardIcon = createIcon(
  "dashboard",
  <>
    <rect className="zi-motion zi-bar" x="3" y="13" width="4" height="8" rx=".6" />
    <rect className="zi-motion zi-bar zi-second" x="10" y="8" width="4" height="13" rx=".6" />
    <rect className="zi-motion zi-bar zi-third" x="17" y="3" width="4" height="18" rx=".6" />
  </>,
);

export const AboutIcon = createIcon(
  "about",
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11.5v5" />
    <circle className="zi-motion zi-info-dot" cx="12" cy="8" r="1.1" fill="currentColor" stroke="none" />
  </>,
);

export const BellIcon = createIcon(
  "bell",
  <g className="zi-motion zi-bell-body">
    <path d="M6 9a6 6 0 0 1 12 0c0 3.5 1.1 5.6 2.5 7H3.5C4.9 14.6 6 12.5 6 9Z" />
    <path d="M10 19.5a2.25 2.25 0 0 0 4 0" />
  </g>,
);

export const UserIcon = createIcon(
  "user",
  <>
    <path d="M4 21v-1.5A4.5 4.5 0 0 1 8.5 15h7a4.5 4.5 0 0 1 4.5 4.5V21" />
    <circle className="zi-motion zi-user-head" cx="12" cy="7.5" r="4" />
  </>,
);

export const CommunityIcon = createIcon(
  "community",
  <>
    <g className="zi-motion zi-person">
      <circle cx="7.5" cy="7.5" r="3" />
      <path d="M2.5 20v-1.5a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4V20" />
    </g>
    <g className="zi-motion zi-person zi-second">
      <circle cx="17.5" cy="8.5" r="2.5" />
      <path d="M15 15.5h2.5a4 4 0 0 1 4 4v.5" />
    </g>
  </>,
);

export const PinIcon = createIcon(
  "pin",
  <g className="zi-motion zi-pin-head">
    <path d="M19 9.5c0 4.6-7 11.5-7 11.5S5 14.1 5 9.5a7 7 0 1 1 14 0Z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </g>,
);

export const SwapIcon = createIcon(
  "swap",
  <>
    <path className="zi-motion zi-swap-up" d="M7 20V4m-4 4 4-4 4 4" />
    <path className="zi-motion zi-swap-down" d="M17 4v16m-4-4 4 4 4-4" />
  </>,
);

export const SearchIcon = createIcon(
  "search",
  <g className="zi-motion zi-search-lens">
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="m15.1 15.1 4.9 4.9" />
  </g>,
);

export const JeepneyIcon = createIcon(
  "jeepney",
  <>
    <path d="M5 18.5V21h3v-2.5m8 0V21h3v-2.5" />
    <g className="zi-motion zi-jeepney-body">
      <path d="M7 5V3h10v2M4.5 12H3m16.5 0H21" />
      <path d="m4 12 1.7-5.1A2 2 0 0 1 7.6 5h8.8a2 2 0 0 1 1.9 1.9L20 12v5.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z" />
      <path d="M5.4 8h13.2M4 12h16m-8-4v4m-1.5 3.5h3" />
      <g className="zi-headlights" fill="currentColor" fillOpacity={0}>
        <circle cx="7.5" cy="15.25" r="1.1" />
        <circle cx="16.5" cy="15.25" r="1.1" />
      </g>
    </g>
  </>,
);

export const ChatIcon = createIcon(
  "chat",
  <>
    <path d="M21 11a8.8 8.8 0 0 1-9 8.5 10 10 0 0 1-3.2-.5L4 21l1.2-4.3A8.1 8.1 0 0 1 3 11a9 9 0 0 1 18 0Z" />
    <g fill="currentColor" stroke="none">
      <circle className="zi-motion zi-chat-dot" cx="8" cy="11" r="1.1" />
      <circle className="zi-motion zi-chat-dot zi-second" cx="12" cy="11" r="1.1" />
      <circle className="zi-motion zi-chat-dot zi-third" cx="16" cy="11" r="1.1" />
    </g>
  </>,
);

export const ClockIcon = createIcon(
  "clock",
  <>
    <circle cx="12" cy="12" r="9" />
    <path className="zi-clock-hour" d="m12 12 3 2" />
    <path className="zi-clock-minute" d="M12 12V6" />
  </>,
);

export const FareIcon = createIcon(
  "fare",
  <>
    <path d="M4 10v8c0 1.7 3.6 3 8 3s8-1.3 8-3v-8M4 14c0 1.7 3.6 3 8 3s8-1.3 8-3" />
    <g className="zi-motion zi-top-coin">
      <path d="M4 6v4c0 1.7 3.6 3 8 3s8-1.3 8-3V6" />
      <ellipse cx="12" cy="6" rx="8" ry="3" />
    </g>
  </>,
);

export const DistanceIcon = createIcon(
  "distance",
  <>
    <circle cx="4.5" cy="17.5" r="2" />
    <path
      className="zi-distance-path"
      d="M6.5 17.5H10a3 3 0 1 0 0-6h-.5a2.5 2.5 0 0 1 0-5h8"
      pathLength={1}
    />
    <circle cx="19.5" cy="6.5" r="2" />
  </>,
);

export const LayersIcon = createIcon(
  "layers",
  <>
    <path className="zi-motion zi-layer-top" d="m12 3 9 5-9 5-9-5z" />
    <path d="m3 12 9 5 9-5" />
    <path className="zi-motion zi-layer-bottom" d="m3 16 9 5 9-5" />
  </>,
);

export const LocateIcon = createIcon(
  "locate",
  <>
    <circle className="zi-motion zi-locate-ring" cx="12" cy="12" r="6.5" />
    <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
    <path className="zi-motion zi-locate-ticks" d="M12 2v3m0 14v3M2 12h3m14 0h3" />
  </>,
);

export const ChevronRightIcon = createIcon(
  "chevron-right",
  <path className="zi-motion zi-chevron" d="m9 5 7 7-7 7" />,
);

export const PlusIcon = createIcon(
  "plus",
  <path className="zi-motion zi-plus-mark" d="M5 12h14m-7-7v14" />,
);

export const MinusIcon = createIcon(
  "minus",
  <path className="zi-motion zi-minus-mark" d="M5 12h14" />,
);

export const SunIcon = createIcon(
  "sun",
  <>
    <circle cx="12" cy="12" r="4" />
    <path
      className="zi-motion zi-sun-rays"
      d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"
    />
  </>,
);

export const MoonIcon = createIcon(
  "moon",
  <path
    className="zi-motion zi-moon-shape"
    d="M20.6 15.4A8.9 8.9 0 0 1 8.6 3.4a9.1 9.1 0 1 0 12 12Z"
  />,
);

export const LogOutIcon = createIcon(
  "log-out",
  <>
    <path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5" />
    <path className="zi-motion zi-exit-arrow" d="M10 12h10m-4-4 4 4-4 4" />
  </>,
);

export const SparkIcon = createIcon(
  "spark",
  <>
    <path
      className="zi-motion zi-spark-large"
      d="m9.5 4 1.9 5.6 5.6 1.9-5.6 1.9L9.5 19l-1.9-5.6L2 11.5l5.6-1.9Z"
    />
    <path className="zi-motion zi-spark-small" d="M19 2v6m-3-3h6m-3 12v4m-2-2h4" />
  </>,
);

export const ArrowRightIcon = createIcon(
  "arrow-right",
  <path className="zi-motion zi-arrow" d="M4 12h15m-6-6 6 6-6 6" />,
);
