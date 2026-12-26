/*
 * Montserrat, Inter and Rubik from our own files instead of next/font/google,
 * like Heebo (./heebo). The build used to download them from Google every
 * time, and when that download failed the whole deployment failed (Rubik on
 * 23.12.2026, Montserrat on 26.12.2026). The files are the ones Google serves
 * (Montserrat v31, Inter v21, Rubik v31, all SIL Open Font License 1.1), one
 * per character range, with the same weights as before. globals.css joins
 * them into --font-montserrat, --font-inter and --font-rubik.
 */
import localFont from "next/font/local";

const montserratLatin = localFont({
  variable: "--font-montserrat-latin",
  src: [{ path: "./fonts/montserrat-latin.woff2", weight: "400" }, { path: "./fonts/montserrat-latin.woff2", weight: "600" }, { path: "./fonts/montserrat-latin.woff2", weight: "700" }, { path: "./fonts/montserrat-latin.woff2", weight: "900" }],
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});

const montserratLatinExt = localFont({
  variable: "--font-montserrat-latin-ext", adjustFontFallback: false, preload: false,
  src: [{ path: "./fonts/montserrat-latin-ext.woff2", weight: "400" }, { path: "./fonts/montserrat-latin-ext.woff2", weight: "600" }, { path: "./fonts/montserrat-latin-ext.woff2", weight: "700" }, { path: "./fonts/montserrat-latin-ext.woff2", weight: "900" }],
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

const interLatin = localFont({
  variable: "--font-inter-latin",
  src: [{ path: "./fonts/inter-latin.woff2", weight: "400" }, { path: "./fonts/inter-latin.woff2", weight: "500" }, { path: "./fonts/inter-latin.woff2", weight: "600" }, { path: "./fonts/inter-latin.woff2", weight: "700" }],
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});

const interLatinExt = localFont({
  variable: "--font-inter-latin-ext", adjustFontFallback: false, preload: false,
  src: [{ path: "./fonts/inter-latin-ext.woff2", weight: "400" }, { path: "./fonts/inter-latin-ext.woff2", weight: "500" }, { path: "./fonts/inter-latin-ext.woff2", weight: "600" }, { path: "./fonts/inter-latin-ext.woff2", weight: "700" }],
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

const rubikHe = localFont({
  variable: "--font-rubik-he",
  src: [{ path: "./fonts/rubik-hebrew.woff2", weight: "600" }, { path: "./fonts/rubik-hebrew.woff2", weight: "700" }, { path: "./fonts/rubik-hebrew.woff2", weight: "800" }],
  declarations: [{ prop: "unicode-range", value: "U+0307-0308, U+0590-05FF, U+200C-2010, U+20AA, U+25CC, U+FB1D-FB4F" }],
});

const rubikLatin = localFont({
  variable: "--font-rubik-latin", adjustFontFallback: false, preload: false,
  src: [{ path: "./fonts/rubik-latin.woff2", weight: "600" }, { path: "./fonts/rubik-latin.woff2", weight: "700" }, { path: "./fonts/rubik-latin.woff2", weight: "800" }],
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" }],
});

const rubikLatinExt = localFont({
  variable: "--font-rubik-latin-ext", adjustFontFallback: false, preload: false,
  src: [{ path: "./fonts/rubik-latin-ext.woff2", weight: "600" }, { path: "./fonts/rubik-latin-ext.woff2", weight: "700" }, { path: "./fonts/rubik-latin-ext.woff2", weight: "800" }],
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

export const siteFontVariables = [montserratLatin, montserratLatinExt, interLatin, interLatinExt, rubikHe, rubikLatin, rubikLatinExt].map(f => f.variable).join(" ");
