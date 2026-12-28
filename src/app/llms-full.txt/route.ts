import { GUIDES, plainText, type Guide } from "@/lib/guides";
import { GET as llmsGET } from "../llms.txt/route";

const SITE = "https://skisharebook.com";

// The long version of llms.txt: the same site facts and live prices (it reuses
// the llms.txt text itself) followed by the full text of every Hebrew guide,
// built from the same data as the guide pages, so it never drifts from them.
export const revalidate = 3600;

function guideText(g: Guide): string {
  const out: string[] = [];
  out.push(`# ${g.title}`);
  out.push(`URL: ${SITE}/guide/${encodeURIComponent(g.slug)}`);
  out.push(`Updated: ${g.updated}`);
  out.push("");
  out.push(plainText(g.intro));
  for (const s of g.sections) {
    out.push("", `## ${s.heading}`);
    for (const p of s.paragraphs ?? []) out.push("", plainText(p));
    if (s.list) out.push("", ...s.list.map((l, i) => `${s.ordered ? `${i + 1}.` : "-"} ${plainText(l)}`));
    if (s.table) {
      const t = s.table;
      if (t.caption) out.push("", plainText(t.caption));
      out.push("", t.head.map(plainText).join(" | "), ...t.rows.map(r => r.map(plainText).join(" | ")));
    }
    if (s.liveWeeks) out.push("", `(A live table of open weeks and prices is on the page: ${SITE}/guide/${encodeURIComponent(g.slug)})`);
    if (s.packageTable) out.push("", `(The price table of this section is live. Today's package prices per person, week by week, with and without a flight, are at the top of this file and on ${SITE}/packages)`);
    for (const p of s.after ?? []) out.push("", plainText(p));
  }
  if (g.faqs.length) {
    out.push("", "## שאלות ותשובות");
    for (const f of g.faqs) out.push("", `Q: ${plainText(f.q)}`, `A: ${plainText(f.a)}`);
  }
  if (g.sources?.length) {
    out.push("", "## מקורות");
    for (const s of g.sources) out.push(`- ${s.title}: ${s.url}`);
  }
  return out.join("\n");
}

export async function GET() {
  const base = await (await llmsGET()).text();
  const body = `${base}
# FULL TEXT OF THE HEBREW GUIDES (${GUIDES.length} guides)
Each guide below is the text of the page at the URL given. Links inside the text point to ${SITE}.

${GUIDES.map(guideText).join("\n\n---\n\n")}
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
