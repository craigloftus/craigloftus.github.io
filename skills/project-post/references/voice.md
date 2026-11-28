# Voice

The post is a show-and-tell by one person about one thing they made. The
reader is a friend, a future employer skimming, or Craig in ten years. All
three want the same thing. What is it, what does it look like, why does it
exist, did it work. In that order, quickly.

This is distilled from pstack's `unslop` and `technical-writing` skills for
this one genre. Where they disagree with the site's own voice, the site wins.

## Show, don't sell

- The value leads. The first sentence says what itch the thing scratches, not what technologies it uses.
- The pictures carry it. If a sentence describes what a figure already shows, cut the sentence and improve the caption.
- Numbers over adjectives. "Took 4 seconds instead of 40", not "much faster". "Three people use it", not "well received".
- Technical detail only where it is the point. A post about a parser can talk about the parser. A post about a bus sign names the board in one clause and moves on.
- Say what happened, including nothing. "It ran for a winter and the display died" is a better ending than "future work includes".
- No self-praise and no false modesty. Not "I'm proud of", not "excited to share", not "just a little thing". The thing speaks; the picture shows.

## Brag words to cut

Replace each with a fact or delete it: powerful, robust, seamless, blazing, elegant, beautiful, clean, simple yet, effortless, comprehensive, cutting-edge, state of the art, production-ready, scalable, performant, intuitive, delightful, game-changing, revolutionary, innovative, supercharge, streamline, unlock, empower.

## AI tells to cut (from unslop)

- Puffery and abstraction: pivotal, testament to, landscape, tapestry, showcase, underscore, delve, crucial, enhance, foster, leverage, utilize, facilitate, seamlessly. Use the plain word.
- Fancy "is": "serves as", "stands as", "boasts", "features". Write "is" or "has".
- "Not just X, but Y." State Y.
- Rule of three. Use the real number of things.
- Superficial -ing tails: "...ensuring reliability", "...highlighting the importance of". Delete.
- Vague attribution: "users found", "people say". Name them or cut.
- Hedging stacks: "could potentially possibly". One hedge or none.
- Generic endings: "the future looks bright", "the possibilities are endless". State the plan or stop.
- Chatbot phrases and cheer: "I hope you enjoy", "let me know". Never.
- Bold labels that restate the line ("**Speed:** it is fast"). Write prose.
- Title Case Headings and decorative emoji. Sentence case, no emoji.
- Curly quotes in source. Type straight ones; the site renders them.
- Em dashes. None, anywhere in the post, captions and alt text included. Right now an em dash reads as machine-written on sight, whatever the sentence. Full stops and commas do the job; if a thought needs separating, end the sentence. Don't swap in an en dash, a spaced hyphen, or parentheses as the joint either.

## Sentences (from technical-writing)

- Cut every word that does no work. "In order to" is "to". "It's worth noting that" is nothing.
- The short everyday word. Use, help, do, make, show.
- One thought per sentence. Split the one carrying two.
- Name who does what. "The script pulls the timetable at 5am", not "the timetable is pulled".
- Cut adverbs, or use the number. "Updates quickly" becomes "updates every 30 seconds".
- Real names. The actual library, board, file or command, not a description of it. `curl` not "a command-line HTTP tool".
- Keep "only" next to the word it changes. Make every "it" and "this" point at one thing.
- One name per thing across the post. Not "the sign", "the display" and "the panel" for one object.
- Mixed rhythm. Short sentence. Then one that takes its time because it carries a condition or a consequence. A post where every sentence is eight words long reads machine-made.
- Have a view where there is one. "Worth it" or "not worth it" beats a balanced list of pros and cons.
- Say what it does, not how it feels. "The database stays close" names a feeling. "Reads are one file open" names a mechanism.
- First person is fine. "I" is the author. It is not unprofessional.

## Mode

This is explanation with pictures, not a how-to and not reference. No install
steps, no feature matrix, no API listing. If a reader wants to run it, link
the README. If there is a decision worth explaining (why e-ink, why not a
phone), explain it in two sentences and stop.

## Shape and size

- Title: the thing's name. Plain noun phrase, at most five words. Not a pun, not a tagline.
- Summary: one lowercase line, what it does for whom, at most about twelve words. It appears on the card under the title, so it must not repeat the title.
- Body: 120 to 350 words. Shorter is fine if the pictures do the work.
- Headings optional. If used, sentence case and carrying the point ("It ran for a winter", not "Results").
- Captions: one or two sentences. What the reader is looking at, then what it shows or proves. Every image has alt text that would make sense read aloud.
- Links: say where they go. "the timetable API" linked, not "here".

## Checklist before check.sh

1. Does the first sentence say why the thing exists, in Craig's voice, from the brief?
2. Would the post still make sense with the text removed and only the pictures and captions left? If the pictures are decoration, go back to step 2 of the skill.
3. Any word from the brag list or the AI-tells list still in?
4. Any sentence that could appear unchanged in another project's post? Cut it. It says nothing about this one.
5. Any stack list, "built with", or code block that isn't the point?
6. Does it say what happened, honestly, at the end?
7. Word count in range, title at most five words, summary one lowercase line?
8. Every image named by content, under 300 KB, with alt text and a caption?
9. Zero em dashes? Search for the character, not your memory of it.
