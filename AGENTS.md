# Portfolio development

- Ship semantic HTML, plain CSS, and small progressive enhancements in vanilla JavaScript. GitHub Pages serves the repository’s static pages. Keep Node packages and scripts scoped to local QA and pull request checks.
- Use shared tokens in `styles.css` for paper, ink, moss, sage, and rust. Use Literata for display text, Inter for body text and controls, and IBM Plex Mono for selective metadata. Preserve the project-first editorial layout on desktop and mobile.
- Use visible keyboard focus, accessible names and touch targets, labeled figures with text or data alternatives, and reduced-motion styles. Essential content and navigation should work with JavaScript disabled. Keep existing case studies usable when optional third-party content fails.
- Preserve `/`, `/ultratrain.html`, `/celtics.html`, the compatibility redirects, home section IDs, `/assets/Jack-Noble-Resume.pdf`, and the `CNAME` for `jacknoble.org`. Production deploy settings and publication require separate approval.
- Publish only approved content. Keep employer artifacts, raw activity exports and GPS tracks, keys, and private data out of Git and browser assets. For new copied code or assets, record their source, version, license, attribution, and modifications.
- Develop on a scoped `codex/` branch and use a pull request for review. Push, merge, or deploy with explicit approval.
- Preview from the root with `python -B -m http.server 8000 --bind 127.0.0.1`. A change is ready when `npm test` and `npm run test:python` pass, the affected routes match the approved design across desktop and mobile, and keyboard behavior and real project claims have been checked. See the README for setup and Lighthouse commands.
