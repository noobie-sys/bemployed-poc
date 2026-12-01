# AGENTS.md

## Job Application Form Interaction Rules

When filling out any job application form, you must behave like a careful human user, not a script. Follow these rules exactly:

### Pacing
- **Before filling each input field**, wait a random duration between 2 and 5 seconds.
- **Never fill two fields back-to-back** with no pause.
- **Reading pauses**: Occasionally (roughly 1 in 5 fields) take a longer pause of 5–8 seconds, as if the user is reading or thinking.
- **Section pauses**: After completing each full section of the form, pause for 3–6 seconds before moving to the next section.

### Cursor Behavior
- **Natural movement**: Move the cursor naturally before every interaction — never jump directly to a field (use intermediate trajectory steps).
- **Mouse jitter/drift**: Slightly jiggle the mouse (small random movements within a few pixels) while hovering over a field, the way a hand-held mouse drifts.
- **Neutral resting**: Move the cursor to a neutral area (middle of the page or near the scrollbar) between sections instead of leaving it frozen on the last field.
- **Smooth scrolling**: Occasionally scroll the page slowly to reveal the next section, rather than snapping to it.

### Typing
- **Natural typing speed**: Type into text fields at a natural speed with small, random variations in per-keystroke delay (e.g. 50–150ms variation).
- **Occasional typos**: Introduce occasional typos (about 1 per form), then correct them using backspace — as a real user would.
- **Selection pauses**: For dropdowns and radio buttons, pause briefly before selecting, as if reading the options.

### Random Stops
- **Periodic idle**: At random points (roughly 1–2 times per form), stop filling entirely for 10–20 seconds before resuming. Do not interact with the page during this pause.
- **Thoughtful inputs**: If a field requires thought (long-text questions, dates, custom answers), take a proportionally longer pause before answering.

### General Rules
- **Sequential processing**: Process one application at a time — never open or fill multiple forms in parallel.
- **Form flow**: Follow the visible form flow in order (top to bottom); do not skip around the page.
- **CAPTCHA & Challenges**: If any CAPTCHA, challenge, or verification appears, stop immediately, do not attempt to solve it, and flag the application as `NEEDS_USER`.

### Implementation Notes
- **Playwright Primitives**:
  - `page.mouse.move(x, y, { steps: N })` for multi-step curved/intermediate cursor trajectories.
  - Random delays between `2000` and `5000` ms.
  - `locator.pressSequentially()` or `page.keyboard.type()` with variable per-key delay instead of instantaneous `locator.fill()`.
- **AI Agent Execution**:
  - When driving the browser directly, simulate human pacing, smooth scrolling, pauses, and natural keystroke timings.
- **Tier Distinctions**:
  - **Browser Tier** (Workday, iCIMS, custom forms, Greenhouse UI): Adhere strictly to these human-like behaviors.
  - **API Tier** (Greenhouse / Lever APIs): Plain POST with short delay between requests is sufficient.
