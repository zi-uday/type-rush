// One consistent icon set: 20px, 1.75 stroke, rounded joins.
const I = ({ children, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)
export const IconSound = () => <I><path d="M11 5 6 9H3v6h3l5 4V5z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></I>
export const IconMute = () => <I><path d="M11 5 6 9H3v6h3l5 4V5z" /><path d="m22 9-6 6M16 9l6 6" /></I>
export const IconShare = () => <I><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></I>
export const IconLink = () => <I><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></I>
export const IconUser = () => <I><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></I>
export const IconSettings = () => <I><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></I>
export const IconClose = () => <I><path d="M18 6 6 18M6 6l12 12" /></I>
export const IconChevron = ({ open }) => <I><path d={open ? 'm18 15-6-6-6 6' : 'm6 9 6 6 6-6'} /></I>
export const IconArrow = () => <I><path d="M5 12h14M13 6l6 6-6 6" /></I>
export const IconFlag = ({ size = 22 }) => <I size={size}><path d="M4 21V4h13l-2 4 2 4H4" /></I>
