# Design Guidelines: Friends-Only Betting Web App

## Design Approach

**System Selected:** Material Design with modern refinements
**Justification:** Ideal for data-dense applications requiring clear information hierarchy, real-time updates, and mobile responsiveness. The betting app demands clarity over flashiness—users need to quickly understand odds, place bets confidently, and track results.

## Core Design Elements

### A. Typography

**Font Family:** Inter (primary), Roboto Mono (numerical data)
- **Headings:** Inter Bold, 24px (H1), 20px (H2), 16px (H3)
- **Body Text:** Inter Regular, 14px
- **Odds & Numbers:** Roboto Mono Medium, 16-20px (emphasizes changing values)
- **Small Text/Labels:** Inter Regular, 12px
- **CTAs:** Inter SemiBold, 14-16px

### B. Layout System

**Spacing Units:** Tailwind classes using 2, 4, 6, 8, 12, 16, 20, 24 units
- **Component padding:** p-4 to p-6 (standard), p-8 (cards)
- **Section spacing:** py-12 to py-16
- **Element gaps:** gap-4 (standard), gap-6 (sections), gap-2 (tight groups)

**Grid Structure:**
- **Desktop:** max-w-7xl container with side margins
- **Betting interface:** 2-column layout (markets left, bet slip right)
- **Admin panels:** Full-width tables with fixed headers
- **Mobile:** Single column stack, sticky bet slip bottom sheet

### C. Component Library

#### Navigation
- **Public Header:** Logo, "Login/Register" CTA (prominent), minimal navigation
- **Authenticated Header:** Logo, Balance badge (prominent), User menu dropdown, Logout
- **Admin Header:** Additional "Admin Panel" link with subtle indicator badge

#### Match Display (Guest & User Views)
- **Match Card:** Elevated card (shadow-md) with clear team names, match time, countdown timer
- **Lock Status Badge:** Prominent indicator showing "Open for betting" / "Locked" / "Settled"
- **Teams:** Large bold text, vs. separator, datetime below in smaller text

#### Markets & Odds Display
- **Market Sections:** Accordion-style expandable panels, one per market type
- **Outcome Cards:** Grid layout (2-3 columns desktop, 1 column mobile)
  - Outcome label (bold)
  - Current odds (large Roboto Mono, animated on change)
  - Total stake indicator (small text)
  - "Place Bet" button (authenticated) or disabled state (guest)

**Live Odds Indicator:** Subtle pulse animation when odds update, brief highlight flash

#### Betting Interface
- **Bet Slip (Desktop):** Sticky right sidebar (w-80), fixed position
  - Selected outcomes list
  - Stake input with balance validation
  - Odds locked at placement (displayed clearly)
  - "Confirm Bet" primary button
  - Running total display

- **Bet Slip (Mobile):** Bottom sheet modal, slides up when outcome selected
  - Compact version with same information
  - Easy dismiss/close

#### Deposit Flow
- **Deposit Modal:** Centered modal (max-w-md)
  - Amount input (large, clear)
  - Disclaimer checkbox with full text visible
  - "Add Funds" primary button
  - Current balance reminder

#### User Dashboard
- **Balance Card:** Prominent display, icon, large number
- **My Bets Table:** 
  - Columns: Market, Outcome, Stake, Odds, Status, Potential Payout
  - Row states: Pending, Won (success state), Lost (muted state)
  - Mobile: Card-based layout instead of table

#### Admin Panel
- **Tab Navigation:** Horizontal tabs for Match Management, Market Configuration, Settlement, User Management
- **Match Edit Form:** Standard form layout with labeled inputs, datetime pickers
- **Market Configuration:** 
  - Market type selector
  - Dynamic outcome builder (add/remove outcomes)
  - Virtual seed inputs per outcome (with helper text)
  
- **Settlement Interface:**
  - Result input form (goals, cards, fight boolean)
  - Preview calculated winners before confirming
  - "Settle All Markets" primary action (with confirmation dialog)

- **User Management Table:**
  - Sortable columns: Username, Balance, Bets Placed, Admin Status
  - Quick actions: Withdraw funds (with amount input dialog)

### D. Interaction Patterns

**Form Validation:** Inline validation messages below inputs, red border on error
**Loading States:** Skeleton screens for odds loading, spinner for bet submission
**Success Feedback:** Toast notifications (top-right) for deposits, bets placed, settlements
**Confirmations:** Modal dialogs for destructive actions (settle markets, withdraw funds)
**Disabled States:** Reduced opacity, no-cursor pointer, clear messaging why disabled

**Error Handling:** Alert banners for authentication errors, inline for form errors

## Responsive Breakpoints

- **Mobile:** < 768px - Single column, bottom sheets, larger touch targets (min 44px)
- **Tablet:** 768px - 1024px - 2-column where appropriate, side-by-side forms
- **Desktop:** > 1024px - Full multi-column layouts, fixed sidebars

## Accessibility

- Minimum font size: 12px
- Touch targets: 44x44px minimum on mobile
- Focus indicators: 2px outline on interactive elements
- ARIA labels for icon buttons
- Keyboard navigation throughout
- Screen reader announcements for odds updates

## Images

**Hero Section:** Not required. The app opens directly to match/betting interface—functional over decorative. No large hero image.

**Supporting Images:** Team logos (small, 40x40px) next to team names if available, otherwise text-only works fine.