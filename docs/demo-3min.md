# RetailZero - 3 Minute Demo Talk Track

> Told as a buyer's journey. The presenter speaks as the end user (a runner shopping for a new tempo trainer) and steps out of character at each beat to surface the business value.

## 1. Opening - Meet the buyer (~30 seconds)

**On screen:** RetailZero storefront. Chat agent visible. Profile pill shows the user is anonymous. Event rail is open and clean.

> "Let me tell you a story. I'm a runner, my training shoes are wearing thin, and I've landed on RetailZero looking for a tempo trainer for my next block. I'm not signed in and I've never been to this store before. What I'm about to show you is what happens next, because this is the journey where most retailers quietly lose the relationship before it ever begins."

## 2. The Purchase - Buyer lands, buyer buys (~50 seconds)

**Demo flow:**

1. Click the *Built for tempo work* suggestion (or type *"recommend a pair based on my recent runs"*). Agent returns the product carousel.
2. Pick a pair, add to cart through the agent.
3. Type *"checkout"*. The inline checkout form renders directly in the conversation, fields pre-filled.
4. Click **Place order**. Order confirmation appears. Profile pill is still anonymous.

> "I ask the agent for a tempo trainer, it returns a carousel, I pick a pair and add it to my cart, then check out. The transaction completes without a sign-in screen, an auth wall, or a redirect to Universal Login. The buyer's intent moves directly to conversion without identity getting in the way. This matters commercially because every step you place between purchase intent and conversion costs you a percentage of buyers. RetailZero removes that step entirely. My order is placed and I'm still completely anonymous."

## 3. The Save-Order Moment - The Native Passkeys API in action (~60 seconds)

**Demo flow:**

1. Save-order prompt appears in the conversation: *"Want to keep this order in your profile? Sign up with a passkey."*
2. Click **Sign up with passkey**. The system biometric prompt fires (TouchID, FaceID, or Windows Hello).
3. After verification, the agent confirms the account and the claimed order. Profile pill in the header switches to the signed-in state.
4. Side rail logs the passkey enrollment events as they fire.

> "Here's the moment retailers historically lose. The order ships, the buyer never comes back, and the storefront has no profile, no history, no way to reach them again. RetailZero handles it differently. The agent asks, 'Want to keep this order in your profile? Sign up with a passkey.' I touch my fingerprint sensor, the account is created, and the order is now linked to me. There's no password to choose, no confirmation email required, and no second factor to set up later. This is the Native Passkeys API at work. It's commercially powerful because the post-purchase moment is the most receptive moment in the entire journey, and the only thing that has historically prevented signup is the friction of enrollment. RetailZero removes that friction."

## 4. The Return Visit - The My Account API in action (~45 seconds)

**Demo flow:**

1. Open the profile menu and navigate to **Account / Authentication methods**.
2. The passkey enrolled at checkout is listed with its label and creation date.
3. Rename it inline. Add a second passkey for the phone (optional, if time).
4. Call attention to the URL bar throughout. The user remains on the RetailZero domain. No redirect to an Auth0-hosted screen.
5. Side rail surfaces the My Account API events as each action fires.

> "A week later, I return to RetailZero to add a passkey for my phone and rename the one I enrolled at checkout. I open my account, make the changes, and never leave the storefront. Throughout the flow, the page, the design, and even the URL all stay inside RetailZero, with no handoff to an Auth0-hosted screen. This is the My Account API in action. It lets the brand own every account interaction that follows the first sign-up, which means brand continuity at the highest-trust moments of the customer relationship."

## 5. The Thesis - Why it matters (~30 seconds)

**On screen:** Return to the storefront homepage with the signed-in profile and the claimed order visible in history. Optionally finish on `/values` so the three-pillar layout reinforces the closing thesis.

> "That is the thesis. Two product surfaces, one continuous customer journey. Identity stops being a tradeoff between conversion and retention and becomes the connective tissue that turns a one-time anonymous buyer into a returning customer. You ship faster because the integrations are direct, you spend less because the auth surfaces are already built, and you grow revenue because the relationship now starts at the moment of purchase intent, not at a sign-in screen that breaks it."
