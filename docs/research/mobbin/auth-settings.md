# Sign-in, consent, settings and emails: Mobbin research

I ran 24 searches across iOS and web. Mobbin has no email designs: a search for transactional email sections returned only marketing pages. The direction for the two emails therefore comes from first principles.

## 1. SignInForm and CheckEmail

**Pattern**
- Linear has the cleanest sign-in, on web and in the iOS in-app browser:
  - One centred column, about 300 px wide.
  - The logo mark, then the question "What's your email address?".
  - One input, a full-width "Continue with email" button and a "Back to login" link.
  - Its check-email screen says "We've sent you a temporary login link… at {address}", with an outline "Enter code manually" button and no illustration.
- On iOS the action is pinned to the bottom of the screen:
  - Reddit has a full-width "Open Email App" pill, with "Resend in 00:29" in grey above it.
  - Wise shows "Resend email (29)" as a disabled button.
  - Timeleft shows "Resend available in 59s".
- For changing the address, Langdock shows a read-only "Email sent to" field with "Try a different email" at its right edge.
- Most of the other apps add a 3D or emoji envelope.

**Direction for us**
- SignInForm:
  - Parts: Root, Heading, EmailField, Submit, Footnote.
  - Variants: `page` (a 360 px column with a 26 serif heading) and `inline` (no heading; used inside course pages and on the ConsentScreen).
  - One ink primary, "Send sign-in link". Validate on blur, and keep what the learner typed when the server fails.
- CheckEmail:
  - Parts: Address (in bold, inside a sentence), OpenMail, Resend and ChangeEmail.
  - On iOS, OpenMail is the primary: 52 pt, pinned above the home indicator.
  - Write the countdown as words: "You can ask for another link in 24 seconds." Announce it to screen readers only once it ends.
  - Add "Or type the 6-character code from the email" for the other-device case; the TUI needs this path too.

**Examples**
- [Linear: email step](https://mobbin.com/screens/1681f134-0c3a-4003-93bc-a6f158f0e100?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 1681f134-0c3a-4003-93bc-a6f158f0e100 screens`
- [Linear: check your email, code fallback](https://mobbin.com/screens/58e57f31-3ff5-4ca3-ac60-a8134e0a40ea?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 58e57f31-3ff5-4ca3-ac60-a8134e0a40ea screens`
- [Reddit iOS: pinned Open Email App, resend timer](https://mobbin.com/screens/955b0ef3-81be-4601-8a12-54cb7720544d?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 955b0ef3-81be-4601-8a12-54cb7720544d screens`
- [Langdock: sent-to field, Try a different email](https://mobbin.com/screens/1280a48c-b864-4c08-8bd7-c5d36dd86e4a?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 1280a48c-b864-4c08-8bd7-c5d36dd86e4a screens`

**Tension**
- Linear uses pills and a purple primary. We keep radius 6 and ink.
- Most apps use an envelope illustration. We use none.

## 2. MagicLinkLanding

**Pattern**
- The error pages are thin:
  - Jitter: "Invalid login link… or has been used already", with an emoji padlock.
  - NordVPN: "400 error / This link has expired", plus an attempt ID.
- None of them tells expired apart from used, and none offers a new link in one press.

**Direction for us**
- One component with `state: signing-in | expired | used | other-device`. Each state has one ink primary.
  - **Signing in:** "Signing you in…". Show nothing for the first 400 ms, then a thin ink progress line.
  - **Expired:** primary "Send a new link to {address}". The address comes from the token, so the learner types nothing.
  - **Used:** if a session exists, go straight in. Otherwise behave like expired.
  - **Other device:** show the 6-character code in mono with "Type this code where you asked to sign in". Secondary: "Sign in here instead".
- Keep error codes out of view. The support ID sits behind a "Details" disclosure.

**Examples**
- [Jitter: invalid or used link](https://mobbin.com/screens/afbfda33-219a-4d01-b1cd-d25b1289c6ca?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: afbfda33-219a-4d01-b1cd-d25b1289c6ca screens`
- [NordVPN: expired link](https://mobbin.com/screens/dfa9ee24-160c-445b-b605-623b2f588d2b?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: dfa9ee24-160c-445b-b605-623b2f588d2b screens`

**Tension:** none. The examples are weak; ours should do better.

## 3. AgeGate

**Pattern**
- Most iOS apps open a wheel already set to an adult date: Sesame on 1 January 2000, CapCut and Instagram on 1995.
- Instagram's field label computes the age live: "Birthday (30 years old)".
- Hinge uses three typed boxes, then a sheet saying "You're 31. Born February 18, 1995", with Edit and an ink Confirm.
- Sesame adds the line "Your age is always private."

**Direction for us**
- Three empty numeric fields (day, month, year) in the order the locale uses, on every surface. No wheel and no default, so nothing nudges the answer.
- Once the date is valid, a line says "You're 15." Continue is the only primary.
- One serif sentence explains why we ask.
- Blocked state:
  - A calm page saying "You can't use this yet", with one sentence explaining why.
  - No retry. Keep the block stored so that typing a new date doesn't reopen the gate.
  - Offer a guardian link where a guardian flow exists.
  - No vermillion: being blocked isn't an error.

**Examples**
- [Hinge: typed date, confirm sheet with age](https://mobbin.com/screens/93227993-16e9-498b-bf60-a2a8c65db09b?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 93227993-16e9-498b-bf60-a2a8c65db09b screens`
- [Instagram: live age in label](https://mobbin.com/screens/53db0761-bf57-49ac-989e-f0e6dff4604d?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 53db0761-bf57-49ac-989e-f0e6dff4604d screens`

**Tension:** pre-set wheels are faster but lead the answer. Pick typed, empty fields.

## 4. ConsentScreen (OAuth for agents)

**Pattern**
- Notion MCP is the closest match:
  - A 300 px card: "Grant chatgpt.com access to Notion", a workspace picker and "chatgpt.com will be able to:" with four ticked lines.
  - An amber box reads "You will be redirected to: https://chatgpt.com/connector/oauth/…", with a checkbox "I recognize and trust this URL".
  - Continue stays disabled until that box is ticked.
- Google uses two columns: "X wants access to your Google Account" with an account chip on the left, per-scope checkboxes on the right, then "Make sure you trust X". Cancel and Continue are equal outline buttons.
- Slack groups permissions under "Information X can view" and "Actions X can take" as disclosure rows, with an "App is approved by Slack" tick and a green Allow.

**Direction for us**
- Parts:
  - Client: name, icon and a verified line ("Claude Code, made by Anthropic").
  - Account: whose account it is, with "Not you?".
  - Scopes, grouped as "Can read" and "Can change", in plain sentences with a disclosure each and no checkboxes.
  - Redirect: a Facts row "Sends you back to" with the host in mono.
  - Actions: Approve (ink primary) and Deny.
- For unverified or dynamically registered clients, add Notion's trust checkbox, unticked.
- On re-consent, list only the new scopes, with "Already allowed: 3" in a disclosure.
- Layout: one 520 px column. On phones the actions are pinned to the bottom.
- After Deny, say "Nothing was shared."

**Examples**
- [Notion MCP: redirect trust gate](https://mobbin.com/screens/6a542fc1-91ac-44d1-ba25-23cfda9d0a8d?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 6a542fc1-91ac-44d1-ba25-23cfda9d0a8d screens`
- [Slack for Notion AI: view vs action groups](https://mobbin.com/screens/91532c16-c4c5-44e9-84d3-42a06ce34f47?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 91532c16-c4c5-44e9-84d3-42a06ce34f47 screens`
- [Rox via Google: scopes, trust section](https://mobbin.com/screens/414aa52c-0011-4d24-88dc-c67c8692b350?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 414aa52c-0011-4d24-88dc-c67c8692b350 screens`
- [HoneyBook via Google: already has some access](https://mobbin.com/screens/15716bb5-f666-4d7b-9dc2-d826e2d16125?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 15716bb5-f666-4d7b-9dc2-d826e2d16125 screens`

**Tension**
- Google weights Cancel and Continue equally to avoid pushing consent. We keep an ink Approve but never pre-tick trust.
- Every example uses an amber or blue warning fill. We use the Notice component instead (see changes).

## 5. DeviceCode

**Pattern**
- Paramount+ shows five 40 px digits on underlines with an "ACTIVATE" button.
- Surfshark shows six bold, widely spaced digits, then "Log in" and "Back".
- None of them shows what the code will grant before you submit.

**Direction for us**
- Terminal:
  - Show the URL, then the code `WDJB-MJHT` on its own line, then "Waiting for you to approve…".
  - When the code expires, say so and offer `[n] new code`.
- Web entry:
  - Eight boxes in two groups, 26 px mono, auto-uppercased.
  - The code alphabet leaves out 0/O and 1/I. Pasting fills every box.
  - If the URL already carries the code, prefill it and ask "Does this match your terminal?"
- Submitting opens ConsentScreen with the client "Terminal on {device}".
- A wrong code gets one plain line and no shake.

**Examples**
- [Surfshark: spaced login code](https://mobbin.com/screens/b3c9a733-4f6d-454a-b2df-b28580c36c95?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: b3c9a733-4f6d-454a-b2df-b28580c36c95 screens`
- [Paramount+: TV activation](https://mobbin.com/screens/6aad85b9-86a5-46b3-8015-dadfa1070500?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 6aad85b9-86a5-46b3-8015-dadfa1070500 screens`

## 6. StepUpPrompt

**Pattern**
- GitBook shows "Reauthenticate… to perform this sensitive action" with two outline choices, Password and Email link.
- Square says "To continue, first verify it's you", with an inline code, "Resend code" and "Use another method".

**Direction for us**
- A dialog that names the action, such as "Confirm it's you to delete your account".
- "Email me a code" opens the code input in place. On success the action resumes without a second press.
- The confirmation is valid for 10 minutes.

**Examples**
- [GitBook: reauthenticate](https://mobbin.com/screens/a25d1396-c170-4cfd-bb17-723a22803f68?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: a25d1396-c170-4cfd-bb17-723a22803f68 screens`
- [Square: verify it's you](https://mobbin.com/screens/155d2c32-7007-4c98-81ef-7ae61c72c8f3?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 155d2c32-7007-4c98-81ef-7ae61c72c8f3 screens`

## 7. Settings shell and Profile

**Pattern**
- Linear: left navigation and a 600 px column with an h1 "Profile".
  - One bordered group of rows, label on the left and control on the right: picture, email (read-only, with a pencil), name, username.
  - Edits save on blur, followed by a "Profile updated" toast.
- Vercel gives each field its own card, with a Save button in the footer that stays disabled until something changes.
- iOS: Quizlet and Meetup use rounded groups with the value and a chevron on the right.
  - TextNow and Redfin use tracked uppercase headers.
  - Twenty writes "System settings · May 16, 2026", which breaks our rule against joining values with separators.

**Direction for us**
- Parts: SettingsLayout, SettingsTab, SettingsGroup and SettingsRow (label, description, control).
  - Web: a 200 px tab list beside a 640 px column.
  - iOS: a native grouped list at radius 10, with each tab pushed as its own screen.
  - TUI: one screen per tab.
- Save on commit, shown as an inline "Saved" beside the row for 2 s rather than a toast.
- Profile:
  - Name.
  - Email, shown as text with Change, which runs StepUpPrompt and then a magic link.
  - Time zone: "Europe/London, guessed from this device", with Change. If the device's zone later differs, offer one line at the top: "This device is on New York time. Switch?"

**Examples**
- [Linear: profile as one group](https://mobbin.com/screens/a4e7fb71-dd94-4c1d-a5af-f032e03a10a9?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: a4e7fb71-dd94-4c1d-a5af-f032e03a10a9 screens`
- [Vercel: field card, dirty-state Save](https://mobbin.com/screens/aca51ce9-1c63-445b-92ad-9837a51890db?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: aca51ce9-1c63-445b-92ad-9837a51890db screens`
- [Quizlet iOS: grouped settings](https://mobbin.com/screens/1236ca30-9791-4951-a7fc-c4dc9f19df3b?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 1236ca30-9791-4951-a7fc-c4dc9f19df3b screens`

**Tension**
- A card per field means cards everywhere. Pick Linear's one group per topic.
- iOS headers are uppercase by convention. We keep sentence case at 15/500.

## 8. ConnectedAgents

**Pattern**
- Asana's "Authorized Apps" table has columns for app name, "Last activity" ("In the last day") and a "Deauthorize" link.
- ChatGPT's app detail page has a Disconnect button, "Connected on: Apr 16, 2026" and a list of actions.
- Base's empty state is a dashed box.

**Direction for us**
- Each row shows the client name with Facts: Can (the scope sentences), Last used and Connected. Revoke is a text button.
- Revoking takes effect at once, with an 8 s undo ("Claude Code can no longer reach your account. Undo").
- Empty state: a single sentence and a link to the setup docs. No dashed box, because dashed means "own" in our system.

**Examples**
- [Asana: authorized apps, last activity](https://mobbin.com/screens/46a31db6-c293-4a8e-9d66-eeba5b234c29?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 46a31db6-c293-4a8e-9d66-eeba5b234c29 screens`
- [ChatGPT: connected app detail](https://mobbin.com/screens/47bffc95-700e-43d4-bc86-2d42d53b2ac6?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 47bffc95-700e-43d4-bc86-2d42d53b2ac6 screens`

## 9. Tokens, CopyField and TutorKey

**Pattern**
- Ferndesk:
  - A "Save your API key" dialog with an amber line, "This key won't be shown again".
  - A mono field with a copy icon, then a full-width ink "Done".
- OpenAI shows a filled Copy button and the key's permissions. Gamma labels its close button "Close and hide forever".
- In lists:
  - Chatbase masks keys as `3fa5••••2bc9` with copy, reveal and delete.
  - ElevenLabs shows `••••d8af` with the creation date and an enabled toggle.

**Direction for us**
- CopyField:
  - Parts: Value (mono, with the middle truncated when narrow) and CopyButton.
  - Variants: `plain` and `secret` (masked, with Reveal).
  - Copy changes its label to "Copied" for 2 s and is announced to screen readers.
- Tokens:
  - Name the token, then a dialog says "You will only see this token once". Done enables after Copy or after ticking "I've saved it".
  - Each row shows Facts: Ends in, Created and Last used.
  - Revoke needs a confirmation that says scripts stop working at once. There is no undo.
- TutorKey:
  - A `secret` field and Save, which checks the key with a live call.
  - Once saved, the field is replaced by Facts: Key `•••• 4f2a`, Added and Last used, with Replace and Remove.
  - If the check fails, show the provider's reason in plain words.

**Examples**
- [Ferndesk: shown-once key](https://mobbin.com/screens/ebe079c2-7b78-47f8-9cb0-877693af69f5?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: ebe079c2-7b78-47f8-9cb0-877693af69f5 screens`
- [OpenAI Platform: save your key](https://mobbin.com/screens/cf614c48-5aa6-4429-a4fe-5ccda5aaff38?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: cf614c48-5aa6-4429-a4fe-5ccda5aaff38 screens`
- [Chatbase: masked key in list](https://mobbin.com/screens/e981633b-5d34-4862-9fde-b2f2bb1c6b8e?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: e981633b-5d34-4862-9fde-b2f2bb1c6b8e screens`

## 10. DataExport

**Pattern**
- Claude's "Export data" dialog says "A download link will be sent to your email. Link expires in 24 hours." It offers range chips and an ink Export button.
- Notion Mail says "These links will expire on Feb 26, 2026 3:02 PM."
- Slack shows the status "Ready for download (9KB)".

**Direction for us**
- One row that moves through states:
  - **Idle:** "Download everything: courses, answers, grades, reviews", with a Prepare button.
  - **Preparing:** "We'll email you when it's ready"; the learner can leave the page.
  - **Ready:** Facts for Size and Link works until, plus Download.
  - **Expired:** Prepare again.
- No range picker.

**Examples**
- [Claude: export with expiry up front](https://mobbin.com/screens/bbabc6b5-8534-45d8-bdca-a19c9aa6863c?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: bbabc6b5-8534-45d8-bdca-a19c9aa6863c screens`
- [Notion Mail: ready with expiry](https://mobbin.com/screens/d2166e3d-beab-4198-bf42-68b7811fb55c?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: d2166e3d-beab-4198-bf42-68b7811fb55c screens`

## 11. DeleteAccount

**Pattern**
- On the web, apps ask you to type something: ChatGPT wants your email and the word DELETE, above bullet-point consequences and a red full-width button.
- Duolingo iOS shows a full screen of consequences, including a 7-day grace period. Its "DELETE ACCOUNT (4)" button stays disabled for 4 s.
- Wolt ends on "Your account will be deleted soon. You can cancel within 30 days", with "29 days left".
- Tiimo and Airalo cancel the deletion if you sign in during the grace period.

**Direction for us**
- The flow runs consequences, StepUpPrompt, confirm, then scheduled.
  - **Consequences:** a serif list of what goes and what stays, ending with an offer to run DataExport.
  - **Confirm:** type your email address, with a single `danger` primary.
  - **Scheduled:** the tab shows "Your account will be deleted on 30 January 2027" with the primary "Keep my account". A banner on every page and an email say the same.

**Examples**
- [Wolt Delivery: delete with grace-period end state](https://mobbin.com/flows/7c0b42e3-7885-4bf9-a688-e6cdebb7ef58?tab=screens&utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 7c0b42e3-7885-4bf9-a688-e6cdebb7ef58 flows`
- [Duolingo: consequences, delayed button](https://mobbin.com/flows/4aee5b62-da7c-47df-9005-33e4ecca70fb?tab=screens&utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 4aee5b62-da7c-47df-9005-33e4ecca70fb flows`
- [ChatGPT: type email and DELETE](https://mobbin.com/screens/2552134e-d53a-4ef9-ac58-868a5cb09786?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 2552134e-d53a-4ef9-ac58-868a5cb09786 screens`

**Tension:** every example uses a red filled button. We need a `danger` variant (see changes).

## 12. Nudges

**Pattern**
- ABY Journal: each grouped row has a title, a time chip ("8:00 AM") and a switch, with a helper line underneath. Tapping the chip opens a compact wheel in place.
- Pillow has a "Notify me at 9.30 PM" row that opens a wheel sheet.

**Direction for us**
- A switch row, "Remind me when reviews are due". Turning it on reveals two controls:
  - **Time:** a native picker on iOS, a typed field on the web.
  - **Channel:** Email or Push, segmented. Push stays disabled, with a reason, until the operating system grants permission; pressing it triggers the OS prompt.
- A preview line: "One message at 8:00 on days you have reviews due." Days with nothing due send nothing.

**Examples**
- [ABY Journal: switch with inline time chip](https://mobbin.com/screens/16fa43c7-a79a-4174-b261-1ff646780a20?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 16fa43c7-a79a-4174-b261-1ff646780a20 screens`
- [Pillow: notify me at](https://mobbin.com/screens/5a373a22-9417-4bb4-9e31-7ca27e647be7?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 5a373a22-9417-4bb4-9e31-7ca27e647be7 screens`

## 13. Appearance

**Pattern**
- Cal.com and Motion offer three thumbnails of the app itself. The selected one gets a 2 px ink border, with its label underneath.
- Apple Books puts its settings in a sheet over live book text: size steps, a brightness slider and six serif "Aa" tiles. Customise adds a preview paragraph above sliders with values ("1.35").
- Speechify shows "1.1×" with − and + buttons and "220 words per minute" underneath.
- Medium uses a vertical slider with a "2.5×, 490 WPM" tooltip and named zones.

**Direction for us**
- **Theme:** three thumbnails (Light, Dark, System), each drawn from real tokens as a tiny stage with a caption.
  - The default is Light, per rule 4.
  - The selection is a 2 px ink ring.
- **Reading pace:** a slider from 150 to 400 wpm in steps of 10. The value is written as words ("250 words a minute").
  - Marks under the slider: Slower 150, Usual 250, Faster 400.
  - Below it, a live Caption preview plays one serif sentence at the chosen pace while the slider is focused.
  - Under reduced motion the preview shows the whole sentence and says why.
- **Reduced motion:** a row reading "Follows your device: on", linking to the operating-system setting. There is no override.

**Examples**
- [Apple Books: themes over live text](https://mobbin.com/screens/cc838afb-2032-48bf-abec-4ae15e284f0c?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: cc838afb-2032-48bf-abec-4ae15e284f0c screens`
- [Speechify: words per minute](https://mobbin.com/screens/02cb315d-e22d-48bd-a71a-71d7308485a6?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 02cb315d-e22d-48bd-a71a-71d7308485a6 screens`
- [Cal.com: theme thumbnails](https://mobbin.com/screens/f561880a-1845-4179-904d-3c3aa8941090?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: f561880a-1845-4179-904d-3c3aa8941090 screens`
- [Medium: named speed zones with WPM](https://mobbin.com/screens/684f86bd-d4ea-4067-878f-c64595c1c5cf?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) `id: 684f86bd-d4ea-4067-878f-c64595c1c5cf screens`

**Tension**
- Speed apps talk in multipliers. Learners can't know what 1× means for our captions, so we use words a minute.
- Apple Books' tiles use a radius of about 16. Ours use 6.

## 14. Emails (no Mobbin examples)

**MagicLinkEmail**
- Layout:
  - A 560 px panel in `#FCFCFD` on `#F4F5F7`, with ink text.
  - One 48 px ink button at radius 6, with the plain link underneath.
  - No images, and a plain-text part.
- Subject: "Your sign-in link".
- Copy:
  - "It works once and expires at 14:05 (in 15 minutes)."
  - The 6-character code in mono.
  - "If you didn't ask for this, ignore it."

**NudgeEmail**
- Subject: "3 reviews are due today".
- Body: one serif line per course ("Meno: 2 ideas to revisit, about 4 minutes") and an ink "Start reviewing" button.
- Footer: "You asked for a reminder at 8:00 on days reviews are due. Change the time or stop these emails."
  - Unsubscribe is one click, with the RFC 8058 header.

## Design system changes suggested

1. **Button `danger` variant.** A vermillion fill, used only as the single primary of a destructive confirm. Entry points to destructive actions stay vermillion text buttons.
2. **Notice component** for things like "shown once", redirect warnings and grace periods. It has ink text, a small glyph and a 1 px border at 20% ink.
   - No amber or yellow fill: amber is link2, and yellow means attention.
   - The glyph turns vermillion only when the action can't be undone.
3. **Countdowns as sentences** ("in 24 seconds"), never "(24)" or "00:24". This extends Decision 14.
4. **Codes, tokens, keys and redirect hosts count as code**, so they are set in mono.
5. **Sentence-case group labels on iOS**, overriding the platform's uppercase headers.
6. **Dashed borders are reserved for "own".** Empty states are a sentence.
7. **Settings save on commit with an inline "Saved".** Undo is offered only for destructive actions that can be reversed.

## Top 10 examples to save

1. `6a542fc1-91ac-44d1-ba25-23cfda9d0a8d` screens (Notion MCP consent)
2. `91532c16-c4c5-44e9-84d3-42a06ce34f47` screens (Slack permission groups)
3. `58e57f31-3ff5-4ca3-ac60-a8134e0a40ea` screens (Linear check email)
4. `955b0ef3-81be-4601-8a12-54cb7720544d` screens (Reddit iOS check inbox)
5. `ebe079c2-7b78-47f8-9cb0-877693af69f5` screens (Ferndesk key shown once)
6. `46a31db6-c293-4a8e-9d66-eeba5b234c29` screens (Asana authorized apps)
7. `a4e7fb71-dd94-4c1d-a5af-f032e03a10a9` screens (Linear profile)
8. `7c0b42e3-7885-4bf9-a688-e6cdebb7ef58` flows (Wolt delete with grace period)
9. `cc838afb-2032-48bf-abec-4ae15e284f0c` screens (Apple Books themes)
10. `02cb315d-e22d-48bd-a71a-71d7308485a6` screens (Speechify words per minute)
