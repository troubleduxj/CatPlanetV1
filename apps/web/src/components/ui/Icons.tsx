import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;

const base = (props: P) => ({
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  width: 18,
  height: 18,
  ...props,
});

export const IconPaw = (props: P) => (
  <svg {...base(props)} fill="currentColor" stroke="none">
    <ellipse cx="12" cy="15.5" rx="4.6" ry="3.9" />
    <ellipse cx="6.4" cy="10.4" rx="1.9" ry="2.3" transform="rotate(-18 6.4 10.4)" />
    <ellipse cx="10" cy="7.6" rx="1.9" ry="2.3" transform="rotate(-6 10 7.6)" />
    <ellipse cx="14" cy="7.6" rx="1.9" ry="2.3" transform="rotate(6 14 7.6)" />
    <ellipse cx="17.6" cy="10.4" rx="1.9" ry="2.3" transform="rotate(18 17.6 10.4)" />
  </svg>
);

export const IconHome = (props: P) => (
  <svg {...base(props)}>
    <path d="M3.5 10.5 12 3.5l8.5 7" />
    <path d="M5.5 9.5V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5" />
    <path d="M10 21v-6h4v6" />
  </svg>
);

export const IconCompass = (props: P) => (
  <svg {...base(props)}>
    <circle cx="12" cy="12" r="9" />
    <path d="m15.5 8.5-2 5.5-5.5 2 2-5.5z" />
  </svg>
);

export const IconLayers = (props: P) => (
  <svg {...base(props)}>
    <path d="m12 3 9 5-9 5-9-5z" />
    <path d="m3 13 9 5 9-5" />
  </svg>
);

export const IconHeart = (props: P) => (
  <svg {...base(props)} fill={props.fill ?? 'none'}>
    <path d="M12 20.5s-7.5-4.6-9.5-9C1 8 3 4.5 6.5 4.5c2.2 0 3.7 1.2 4.5 2.6.8-1.4 2.3-2.6 4.5-2.6 3.5 0 5.5 3.5 4 7-2 4.4-7.5 9-7.5 9z" />
  </svg>
);

export const IconShare = (props: P) => (
  <svg {...base(props)}>
    <circle cx="6" cy="12" r="2.6" />
    <circle cx="17.5" cy="5.5" r="2.6" />
    <circle cx="17.5" cy="18.5" r="2.6" />
    <path d="m8.4 10.8 6.8-4M8.4 13.2l6.8 4" />
  </svg>
);

export const IconDownload = (props: P) => (
  <svg {...base(props)}>
    <path d="M12 3.5v11" />
    <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
    <path d="M4.5 19.5h15" />
  </svg>
);

export const IconEdit = (props: P) => (
  <svg {...base(props)}>
    <path d="M4 20h4L20.5 7.5a2.1 2.1 0 0 0-3-3L5 17z" />
    <path d="M14.5 6.5l3 3" />
  </svg>
);

export const IconMaximize = (props: P) => (
  <svg {...base(props)}>
    <path d="M8 3.5H5A1.5 1.5 0 0 0 3.5 5v3M16 3.5h3A1.5 1.5 0 0 1 20.5 5v3M8 20.5H5A1.5 1.5 0 0 1 3.5 19v-3M16 20.5h3a1.5 1.5 0 0 0 1.5-1.5v-3" />
  </svg>
);

export const IconMinimize = (props: P) => (
  <svg {...base(props)}>
    <path d="M3.5 8H7A1.5 1.5 0 0 0 8.5 6.5V3M20.5 8H17a1.5 1.5 0 0 1-1.5-1.5V3M3.5 16H7A1.5 1.5 0 0 1 8.5 17.5V21M20.5 16H17a1.5 1.5 0 0 0-1.5 1.5V21" />
  </svg>
);

export const IconRotate = (props: P) => (
  <svg {...base(props)}>
    <path d="M20 12a8 8 0 1 1-2.3-5.6" />
    <path d="M20 3.5V7h-3.5" />
  </svg>
);

export const IconReset = (props: P) => (
  <svg {...base(props)}>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <path d="M12 3.5V6M12 18v2.5M3.5 12H6M18 12h2.5" />
  </svg>
);

export const IconSparkles = (props: P) => (
  <svg {...base(props)} fill="currentColor" stroke="none">
    <path d="M12 3.5c.5 3.4 1.8 4.7 5.2 5.2-3.4.5-4.7 1.8-5.2 5.2-.5-3.4-1.8-4.7-5.2-5.2 3.4-.5 4.7-1.8 5.2-5.2z" />
    <path d="M18.5 14.5c.3 1.8 1 2.5 2.8 2.8-1.8.3-2.5 1-2.8 2.8-.3-1.8-1-2.5-2.8-2.8 1.8-.3 2.5-1 2.8-2.8z" />
    <path d="M6 15.5c.25 1.5.85 2.1 2.35 2.35-1.5.25-2.1.85-2.35 2.35-.25-1.5-.85-2.1-2.35-2.35 1.5-.25 2.1-.85 2.35-2.35z" />
  </svg>
);

export const IconX = (props: P) => (
  <svg {...base(props)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

export const IconVolume = (props: P) => (
  <svg {...base(props)}>
    <path d="M11 5 6 9H3v6h3l5 4V5z" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    <path d="M18.5 6a8.5 8.5 0 0 1 0 12" />
  </svg>
);

export const IconVolumeOff = (props: P) => (
  <svg {...base(props)}>
    <path d="M11 5 6 9H3v6h3l5 4V5z" />
    <path d="m22 9-6 6M16 9l6 6" />
  </svg>
);

export const IconEye = (props: P) => (
  <svg {...base(props)}>
    <path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z" />
    <circle cx="12" cy="12" r="2.8" />
  </svg>
);

export const IconEyeOff = (props: P) => (
  <svg {...base(props)}>
    <path d="M3 3l18 18" />
    <path d="M10.6 10.6a2.5 2.5 0 0 0 3.5 3.5" />
    <path d="M9.5 5.6A10.7 10.7 0 0 1 12 5.5c6.2 0 10 6.5 10 6.5a18 18 0 0 1-3.3 4" />
    <path d="M6.4 6.7A17.7 17.7 0 0 0 2 12s3.8 6.5 10 6.5c1.3 0 2.6-.3 3.7-.7" />
  </svg>
);

export const IconPostcard = (props: P) => (
  <svg {...base(props)}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <circle cx="8.5" cy="10" r="1.5" />
    <path d="m3 16 4.5-4 3.5 3 2.5-2 7.5 6" />
  </svg>
);

export const IconBox = (props: P) => (
  <svg {...base(props)}>
    <path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3z" />
    <path d="M12 12 4 7.5M12 12l8-4.5M12 12v9" />
  </svg>
);

export const IconCheck = (props: P) => (
  <svg {...base(props)}>
    <path d="m4.5 12.5 5 5 10-11" />
  </svg>
);

export const IconChevronLeft = (props: P) => (
  <svg {...base(props)}>
    <path d="m14.5 5.5-6.5 6.5 6.5 6.5" />
  </svg>
);

export const IconChevronRight = (props: P) => (
  <svg {...base(props)}>
    <path d="m9.5 5.5 6.5 6.5-6.5 6.5" />
  </svg>
);

export const IconChevronDown = (props: P) => (
  <svg {...base(props)}>
    <path d="m5.5 9.5 6.5 6.5 6.5-6.5" />
  </svg>
);

export const IconUpload = (props: P) => (
  <svg {...base(props)}>
    <path d="M12 15.5v-11" />
    <path d="m7.5 8.5 4.5-4.5 4.5 4.5" />
    <path d="M4.5 19.5h15" />
  </svg>
);

export const IconTrash = (props: P) => (
  <svg {...base(props)}>
    <path d="M4.5 6.5h15M9.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v1.5M6.5 6.5 7.3 19a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12.5" />
    <path d="M10 10.5v6M14 10.5v6" />
  </svg>
);

export const IconGlobe = (props: P) => (
  <svg {...base(props)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.2-3.6-8.5S9.6 5.8 12 3.5z" />
  </svg>
);

export const IconCamera = (props: P) => (
  <svg {...base(props)}>
    <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2.5h6L16.5 7h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" />
    <circle cx="12" cy="12.5" r="3.4" />
  </svg>
);

export const IconPlus = (props: P) => (
  <svg {...base(props)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconMinus = (props: P) => (
  <svg {...base(props)}>
    <path d="M5 12h14" />
  </svg>
);

export const IconUser = (props: P) => (
  <svg {...base(props)}>
    <circle cx="12" cy="8.5" r="3.8" />
    <path d="M4.5 20.5c1.4-3.6 4.1-5.4 7.5-5.4s6.1 1.8 7.5 5.4" />
  </svg>
);

export const IconMenu = (props: P) => (
  <svg {...base(props)}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);

export const IconPlay = (props: P) => (
  <svg {...base(props)} fill="currentColor" stroke="none">
    <path d="M8 5.5v13l10-6.5z" />
  </svg>
);

export const IconPause = (props: P) => (
  <svg {...base(props)} fill="currentColor" stroke="none">
    <rect x="6.5" y="5" width="3.6" height="14" rx="1.2" />
    <rect x="13.9" y="5" width="3.6" height="14" rx="1.2" />
  </svg>
);

export const IconLink = (props: P) => (
  <svg {...base(props)}>
    <path d="M9.5 14.5 14.5 9.5" />
    <path d="M11 6.5 12.8 4.7a4 4 0 0 1 5.7 5.7L16.6 12.3" />
    <path d="M13 17.5 11.2 19.3a4 4 0 0 1-5.7-5.7L7.4 11.7" />
  </svg>
);
