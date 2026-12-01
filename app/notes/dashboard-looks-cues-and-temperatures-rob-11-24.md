## Dashboard: looks, cues and temperatures (Rob, 11/24)

- **By thing:** 130 px pictures of the looks that change what a thing does, with the game's own action drawings (`view/icons.ts`) before each line. **By feeling:** each thing is a small picture with a short name. **The room:** one label a thing, in rows that never meet, and each thing in the picture can be tapped.
- **Temperatures:** six can be set in edit mode (hot soup, chilled soup, the room's air, fountain water, the ice box, a fever), saved in `effects.json` as `Temperature|hotSoup` and so on, and read through `tempOf` (`core/overrides.ts`), so they reach saved critters. A fresh loaf and soup from a pot left alone follow the room's air. Nothing changes until one is set. A room's first soup, water and bread, and a newborn's body, still start at the middle.
- **Edit mode** is only in the game's own copy (`npm run dev`, then `/dashboard/`); elsewhere the page now says it is look-only.
