# Radar Display SC

This is a limited character set for the headings in Global Flow Radar. The two WOFF2 files use a static weight of 670, with the common characters in the core file. The original [Noto Serif SC](https://github.com/google/fonts/tree/main/ofl/notoserifsc) is distributed under the [SIL Open Font License 1.1](OFL.txt). Copyright 2012 Google Inc. All Rights Reserved. The source font also credits Adobe (2017–2024).

The subsets are renamed, omit hinting and optional layout features, and include the license in their name tables. The browser uses local system fonts for any missing characters. The offline build embeds both files.

To regenerate, use Python with fonttools 4.69.1 and Brotli, then run `python scripts/subset_display_font.py /path/to/NotoSerifSC[wght].ttf` from the project root. The script checks the upstream file digest. Keep the core unicode-range in docs/styles.css in sync with the core character set.

The river illustration is an original SVG for this project and uses the repository license.

The portfolio header uses `valley.webp`, an original AI-generated panoramic landscape (2172 × 724). It contains no text, financial data or logos. Both web and standalone builds use this same image.
