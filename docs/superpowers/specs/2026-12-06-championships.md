# Build a Complete Soccer Championship System With Live Matches

## Objective

Build a fully functional **Championships** feature inside my existing pickup soccer app.

The app already allows users to manage soccer teams, players, and friendly pickup matches.

The new feature must support everything from **2 teams competing against each other** to large championships with multiple groups, league tables, and knockout rounds.

The experience should be extremely easy for casual players and organizers.

**Important requirements:**
- Mobile-first, premium, modern UI.
- Integrate with existing teams, players, and authentication.
- Reuse existing database structures where possible.
- Real-time scores and match events.
- Automatic standings and player statistics.
- No manual calculations required.
- Support 2-team tournaments.
- Support automatic scheduling.
- Support public and private championships.
- All features must work end to end, not just visually.

Use the application's existing framework, design system, database, and authentication.

---

# 1. Championships Main Tab

Create a dedicated **Championships** tab.

Display:

- Create Championship button.
- Active championships.
- Upcoming championships.
- Completed championships.
- Draft championships.
- Championships the user participates in.
- Championships the user organizes.

Each championship card displays:

- Championship name.
- Championship logo.
- Number of teams.
- Tournament format.
- Start date.
- Status.
- Next scheduled match.
- Current leader or winner, when available.

Allow users to search, filter, and open championships.

# 2. Create Championship Wizard

Create a simple multistep process.

## Step 1: Basic Information

Fields:

- Championship name (required).
- Description (optional).
- Championship image/logo.
- Number of teams (minimum 2).
- Start date.
- End date (optional).
- Location/field.
- Championship privacy (public/private).
- Organizer.
- Entry fee (optional, informational).
- Prize description (optional).
- Time zone.

## Step 2: Championship Format

Available formats:

### A. League (Round Robin)

Every team plays every other team.

Options:
- Single round robin.
- Double round robin.
- Custom number of meetings.
- Points per win, draw, or loss.
- Automatic standings.
- Champion based on final standings.

Default points:
- Win: 3.
- Draw: 1.
- Loss: 0.

### B. Single Elimination

- Teams compete in knockout rounds.
- Winner advances.
- Loser is eliminated.
- Generate brackets automatically.
- Support byes.
- Optional third-place game.
- Finals determine the champion.

### C. Group Stage + Knockout

- Divide teams into groups.
- Automatically generate group matches.
- Calculate group standings.
- Select qualifying teams.
- Advance qualified teams to knockout rounds.
- Generate quarterfinals, semifinals, and finals when applicable.

### D. Head-to-Head Championship

**Automatically offer this format when exactly 2 teams are selected.**

See the complete 2-team requirements in Section 3.

### E. Custom Championship

Allow organizers to manually configure rounds, fixtures, and match order.

Validate each format against the selected number of teams.

## Step 3: Teams and Players

Allow organizers to:

- Select existing teams.
- Create new teams.
- Add existing players.
- Invite players.
- Assign players to teams.
- Automatically distribute individual players into teams.
- Assign captains.
- Edit team names and colors.
- Add team logos.
- Add substitutes.
- Confirm team participation.

Support:

- 5v5.
- 6v6.
- 7v7.
- 8v8.
- 9v9.
- 11v11.
- Custom team sizes.

Ensure a player cannot accidentally appear on two competing teams in the same championship.

Allow roster locking once the championship begins, with organizer-controlled exceptions.

## Step 4: Rules

Configurable settings:

- Match duration.
- Number of halves.
- Halftime duration.
- Draws allowed.
- Extra time.
- Penalty shootouts.
- Substitutions.
- Yellow/red cards.
- Player goal tracking.
- Assists.
- Clean sheets.
- Points system.
- Standings tiebreakers.
- Forfeit rules.

Default standings tiebreakers:

1. Points.
2. Goal difference.
3. Goals scored.
4. Head-to-head record.
5. Additional organizer-defined rule.

Handle multi-team ties correctly.

## Step 5: Schedule

Allow:

- Automatic fixture generation.
- Manual match scheduling.
- Match dates and times.
- Recurring match days.
- Field assignments.
- Multiple matches in one day.
- Minimum rest periods.
- Postponements.
- Rescheduling.
- Conflict warnings.
- Automatic knockout progression.

Show a schedule preview.

## Step 6: Review and Publish

Display all selected settings.

Buttons:
- Save Draft.
- Publish Championship.
- Share Invitation.

Publishing should create the fixtures, activate appropriate invitations, and make the championship available to authorized participants.

---

# 3. Two-Team Championship System

When a championship contains exactly two teams, simplify the experience.

Do not force the organizer to create groups, league tables, or a knockout bracket.

Instead, display:

**Choose Championship Format**

### Option 1: Single Match Final

- Teams play one match.
- Winner is champion.
- If the match ends tied, apply configured extra time or penalties.

### Option 2: Two-Legged Final

- Two matches between the same teams.
- Each team hosts one match when applicable.
- The team with the higher combined score wins.
- If aggregate scores are equal, use extra time or penalties according to the selected rules.
- Do not use away goals unless explicitly enabled.

### Option 3: Best-of Series

Options:
- Best of 3.
- Best of 5.
- Best of 7.
- Custom odd number of games.

Examples:

Best of 3:
- First team to win 2 matches becomes champion.

Best of 5:
- First team to win 3 matches becomes champion.

Best of 7:
- First team to win 4 matches becomes champion.

Each game must produce a winner. Resolve draws through the configured tie-resolution rules.

Automatically stop the series when one team reaches the required number of wins.

Mark unnecessary remaining matches as "Not Needed" instead of completed or canceled.

### Option 4: Points-Based Rivalry League

Two teams play a configurable number of matches.

Examples:
- 5 matches.
- 10 matches.
- 20 matches.
- Every Sunday for 3 months.

Calculate:
- Games played.
- Wins.
- Draws.
- Losses.
- Goals scored.
- Goals conceded.
- Goal difference.
- Points.

The team with the most points at the end wins.

### Two-Team Championship Dashboard

Show:

- Team A vs. Team B.
- Team logos.
- Series score.
- Number of wins.
- Total goals.
- Matches played.
- Remaining matches.
- Next scheduled game.
- Recent results.
- Top scorers.
- Championship status.

Example:

**Sunday Rivals Championship**

Team A: 2 wins

Team B: 1 win

Best of 5

Next game: Sunday, 10:00 AM

First team to 3 wins becomes champion.

### Rivalry History

Maintain historical records between the same teams:

- Championships won.
- Total matches.
- Total wins.
- Total draws.
- Total goals.
- Previous championship winners.

Allow recurring weekly, monthly, or yearly championships between the same teams.

---

# 4. Live Match System

This is a major feature.

Every championship match must have a **Live Match** screen.

The goal is for one organizer or authorized captain to control the match while everyone else can follow the action in real time.

No cameras, video streaming, GPS tracking, or automatic goal detection are required.

All match events are entered manually.

## 4.1 Match Status

Support the following states:

- Scheduled.
- Live — First Half.
- Halftime.
- Live — Second Half.
- Extra Time.
- Penalties.
- Paused.
- Completed.
- Postponed.
- Canceled.
- Forfeit.
- Not Needed (for unnecessary series games).

The backend must validate all status transitions.

## 4.2 Start Match

Authorized organizers or captains can press:

**Start Match**

When pressed:

- Match status changes to Live.
- Timer starts.
- A LIVE indicator appears.
- Participants viewing the match receive the updated state.
- Championship dashboard shows the live match.
- Authorized scorekeeping controls become available.

## 4.3 Live Scoreboard

Display:

**LIVE — 32'**

Team A  3 – 2  Team B

Second Half

Under the scoreboard:

- Match timer.
- Match status.
- Goal scorers.
- Assists.
- Cards.
- Match timeline.

Use team colors and logos.

The scoreboard must update automatically for all connected users.

## 4.4 Match Timer

Controls for authorized users:

- Start.
- Pause.
- Resume.
- Halftime.
- Start Second Half.
- Extra Time.
- End Match.

Support configurable match lengths.

Examples:
- 20 minutes.
- 30 minutes.
- 40 minutes.
- 50 minutes.
- 60 minutes.
- 90 minutes.

The clock must not depend on the organizer keeping the app open.

Use server-recorded timestamps to calculate elapsed time consistently across devices.

Support a running clock, paused time, and manual clock correction by organizers.

If the organizer closes the app, the match state must remain saved.

## 4.5 Add Goal

Display buttons:

**+ Goal Team A**

**+ Goal Team B**

When pressed:

1. Increase the selected team's score.
2. Ask for the goal scorer (optional).
3. Ask for assist provider (optional).
4. Save the goal event.
5. Add the event to the timeline.
6. Update the scoreboard for everyone.
7. Update the player's goal statistics.

Allow goals without selecting a player, since casual games may not track every scorer.

Support own goals and manual score corrections.

Prevent double submissions caused by repeated taps or network retries.

## 4.6 Match Events

Supported events:

- Goal.
- Own goal.
- Assist.
- Yellow card.
- Red card.
- Substitution (optional).
- Penalty awarded (optional).
- Penalty scored.
- Penalty missed.
- Match started.
- Halftime.
- Match resumed.
- Match paused.
- Match completed.

Display events in chronological order.

Example:

32' — Lucas scores — Team A

25' — Pedro scores — Team B

18' — Rafael receives yellow card

Allow authorized users to edit or delete incorrect events.

Correcting events must also correct the score and applicable player statistics.

## 4.7 Finish Match

When the organizer presses **End Match**:

- Display the final score.
- Require confirmation.
- Validate whether a winner is needed.
- Offer extra time or penalties if necessary.
- Save the official result.
- Mark the game Completed.
- Update team standings.
- Update player statistics.
- Update series results.
- Advance knockout winners.
- Notify relevant participants.

Do not finalize an unresolved tied match if the rules require a winner.

---

# 5. Real-Time Updates

Use the application's existing real-time infrastructure.

If the backend uses Supabase, implement this with Supabase Realtime and secure database operations.

When an organizer changes a score:

1. The backend validates permissions.
2. The event is saved.
3. The authoritative score is updated.
4. The change is broadcast to connected users.
5. All match screens update immediately.
6. Championship dashboards and standings refresh as appropriate.

Users must never need to manually refresh the page to receive live match updates.

### Connection Handling

- Show a connection indicator when appropriate.
- Recover automatically after disconnecting.
- Reload authoritative match data on reconnect.
- Avoid duplicate match events.
- Handle simultaneous scorekeeper actions.
- Never silently overwrite newer results with older local data.
- Do not permanently lose scores if the organizer temporarily loses internet access.

If offline score entry is supported, queue pending operations safely and reconcile them on reconnect. Otherwise, clearly show that a score has not been saved.

---

# 6. Live Championship Dashboard

When a championship has ongoing games, show a prominent **Live Now** section.

Each live match card shows:

- Team names and logos.
- Current score.
- Match minute.
- Half or game period.
- LIVE indicator.
- Open Match button.

For two-team championships, also show the series score.

Example:

**Championship — Best of 5**

Team A leads series 2–1

Game 4 LIVE

Team A 2 – 3 Team B

32' — Second Half

If Team B wins, the series becomes 2–2 and Game 5 remains scheduled.

If Team A wins, Team A becomes champion and Game 5 is marked Not Needed.

---

# 7. Automatic Standings

League and group standings must calculate automatically from official completed match results.

Track:

- Position.
- Team.
- Played.
- Won.
- Drawn.
- Lost.
- Goals for.
- Goals against.
- Goal difference.
- Points.

For live games, optionally display provisional standings, clearly labeled **Live / Provisional**.

Do not permanently apply live results to official standings until the match is completed.

Handle:
- Tied points.
- Head-to-head rules.
- Forfeits.
- Withdrawals.
- Edited results.
- Unplayed fixtures.

---

# 8. Knockout Bracket

Build an interactive bracket.

Support:

- Round of 16.
- Quarterfinals.
- Semifinals.
- Final.
- Third-place match.
- Custom bracket sizes.
- Byes.

Show team names, logos, and scores.

Automatically advance winners when results become official.

If an organizer edits an earlier result after later rounds have begun, warn them and handle downstream bracket changes safely.

Never silently erase completed later-round matches.

---

# 9. Player Statistics

Track statistics per championship:

- Matches played.
- Goals.
- Assists.
- Yellow cards.
- Red cards.
- Clean sheets, when recorded.
- Wins and losses.

Display leaderboards:

- Top Scorers.
- Most Assists.
- Most Appearances.
- Most Clean Sheets.

Player statistics must be calculated from saved match records rather than maintained as unrelated manual totals.

Allow players to view their championship history from their profiles.

---

# 10. Championship Winners and Awards

Automatically detect when the championship is finished.

Examples:

- League: all required games completed and tiebreakers resolved.
- Knockout: final completed.
- Best of 5: a team earns its third series win.
- Two-legged final: aggregate score and required tiebreaker resolved.

When a winner is determined:

- Mark the championship Completed.
- Display a winner celebration screen.
- Show team logo and players.
- Display a trophy.
- Record the title in team history.
- Record participant achievements.
- Create a shareable champion graphic.

Optional awards:
- Champion.
- Runner-up.
- Third Place.
- Golden Boot.
- Top Assists.
- Best Goalkeeper.
- MVP.

---

# 11. Invitations and Sharing

Allow organizers to:

- Invite teams.
- Invite individual players.
- Share a championship link.
- Share a join code.
- Send invitations through WhatsApp or other installed sharing apps.
- Share fixtures.
- Share live scores.
- Share standings.
- Share brackets.
- Share championship winners.

Private championships require authorized access.

Public championships may allow spectators to view matches and standings without editing anything.

---

# 12. Notifications

Implement the following notification types:

- Championship invitation.
- Team participation confirmed.
- Upcoming match reminder.
- Match rescheduled.
- Match started.
- Final result available.
- Knockout advancement.
- Championship completed.
- Champion announced.

Avoid sending unnecessary notifications for every minor match event.

Allow users to configure notification preferences.

---

# 13. Roles and Permissions

### Organizer

Can:
- Create championships.
- Edit championship settings.
- Add/remove teams.
- Manage players.
- Generate schedules.
- Start matches.
- Enter scores.
- Manage live match events.
- Correct match results.
- Assign scorekeepers.
- End championships.
- Transfer ownership.

### Captain

Can:
- Manage their team's roster when allowed.
- Confirm participation.
- View all matches.
- Enter scores if authorized.
- Manage live matches if granted permission.

### Player

Can:
- View schedules.
- Follow live matches.
- View standings.
- View statistics.
- View team information.

### Spectator

Can:
- View public championship information.
- Follow live scores.
- View brackets and standings.

Spectators cannot change any data.

Validate all permissions on the backend.

---

# 14. Database and Architecture

Use existing application tables whenever possible.

Add the necessary entities for:

- Championships.
- Championship settings and rules.
- Championship teams.
- Championship participants.
- Championship rosters.
- Championship groups.
- Championship rounds.
- Championship matches.
- Match events.
- Match timers and status.
- Results.
- Standings.
- Invitations.
- Awards.
- Activity/audit history.

### Critical Backend Requirements

1. Use unique IDs for championships, matches, teams, and events.
2. Preserve historical championship rosters.
3. Store all match events persistently.
4. Calculate official scores from authoritative data.
5. Prevent duplicate score submissions.
6. Make score and match-state updates transactional.
7. Use secure authorization and database access policies.
8. Support automatic standings recalculation.
9. Support knockout advancement.
10. Handle two-team series termination.
11. Preserve historical results after championships end.
12. Support safe recovery from interrupted connections.
13. Prevent conflicting simultaneous updates.
14. Store UTC timestamps and display times in the user's local time zone.

Do not allow direct client-side writes to sensitive match results without backend authorization.

Ensure real-time subscriptions follow championship privacy rules.

---

# 15. UI/UX Design

Create a premium soccer-app experience.

The design should feel like a modern sports application, not an administrative spreadsheet.

Use:

- Clean scoreboards.
- Team logos.
- Player avatars.
- Modern cards.
- Clear typography.
- Live status indicators.
- Interactive standings.
- Swipeable match schedules.
- Horizontal knockout brackets.
- Subtle animations.
- Light and dark modes.
- Skeleton loading states.
- Helpful empty states.
- Responsive layouts.

### Design Principles

- Make championship creation extremely simple.
- Show advanced options only when needed.
- Minimize the number of taps required to record a goal.
- Make live match controls large and easy to use outdoors.
- Provide clear confirmation when results are saved.
- Keep player and spectator interfaces read-only where appropriate.

---

# 16. Important Edge Cases

Handle all of the following:

- Only 2 participating teams.
- Odd numbers of teams.
- Team withdrawal.
- Forfeits.
- Matches postponed.
- Matches canceled.
- Matches ending in draws.
- Penalty shootouts.
- Extra time.
- Duplicate events.
- Incorrectly recorded goals.
- Score corrections after completion.
- Network interruptions.
- Organizer disconnects.
- Multiple scorekeepers.
- Organizer leaving a championship.
- Player changing teams.
- Missing player information.
- Unconfirmed invitations.
- Championship canceled.
- No available fixtures.
- Best-of series ending early.
- Two teams tied on league points.
- Knockout results edited after advancement.

---

# 17. Required Acceptance Tests

Verify the following workflows actually function:

### Test 1: Two-Team Best of 3

1. Create a championship with 2 teams.
2. Select Best of 3.
3. Generate matches.
4. Team A wins Game 1.
5. Team B wins Game 2.
6. Team A wins Game 3.
7. Automatically declare Team A champion.
8. Save the championship history.

### Test 2: Two-Team Best of 5

1. Create a Best of 5.
2. Team A wins the first 3 games.
3. Automatically declare Team A champion.
4. Mark Games 4 and 5 as Not Needed.
5. Prevent unnecessary games from changing the result.

### Test 3: Live Match

1. Organizer starts a match.
2. Timer starts.
3. Organizer records a goal.
4. All connected viewers immediately see the new score.
5. Organizer pauses the match.
6. The timer pauses for everyone.
7. Organizer resumes the match.
8. Organizer closes and reopens the app.
9. Match state and timer remain correct.
10. Organizer finishes the match.
11. Official result and statistics update.

### Test 4: League Championship

1. Create a 6-team round robin.
2. Generate all required fixtures.
3. Enter results.
4. Verify automatic standings.
5. Verify tiebreakers.
6. Declare champion when complete.

### Test 5: Knockout Tournament

1. Create an 8-team knockout.
2. Generate quarterfinals.
3. Enter results.
4. Automatically advance winners.
5. Complete semifinals and final.
6. Declare champion.

### Test 6: Score Correction

1. Complete a match.
2. Edit its score.
3. Verify standings and statistics are recalculated.
4. Verify dependent bracket updates are handled safely.
5. Verify the change appears in the activity log.

### Test 7: Security and Connection Recovery

1. Verify an unauthorized user cannot edit scores.
2. Verify private championship data cannot be accessed publicly.
3. Verify duplicate goal submissions are rejected.
4. Verify disconnected viewers recover the correct match state.
5. Verify simultaneous authorized scorekeepers cannot corrupt results.

---

# 18. Implementation Priorities

Develop in this order:

**Phase 1 — Core Championships**
- Create championships.
- Add teams and players.
- Tournament formats.
- Two-team championships.
- Match scheduling.
- Official scores.
- League standings.

**Phase 2 — Live Matches**
- Start/end match.
- Live timer.
- Goal buttons.
- Match events.
- Real-time updates.
- Connection recovery.
- Live scoreboard.

**Phase 3 — Tournament Automation**
- Knockout brackets.
- Group qualification.
- Automatic advancement.
- Best-of series calculations.
- Champion determination.

**Phase 4 — Engagement**
- Player statistics.
- Leaderboards.
- Notifications.
- Invitations.
- Championship history.
- Awards.
- Shareable results.

## Final Instructions

Before implementation, inspect the existing app structure and determine which tables, components, navigation patterns, and services can be reused.

Do not duplicate existing teams or players.

Do not break the existing pickup match functionality.

Do not replace working features unnecessarily.

Implement actual backend logic rather than static mockups.

Keep the creation workflow straightforward enough for someone organizing a casual Sunday game with friends.

**The ultimate goal:** A user should be able to create a championship between two or more teams, schedule games, track matches live, automatically determine winners, and maintain a complete record of every championship—all from their phone.