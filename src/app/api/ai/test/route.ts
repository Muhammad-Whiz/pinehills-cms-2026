import ZAI from "z-ai-web-dev-sdk";
import { sessionFrom, json } from "@/lib/auth";

interface GenMcq { q: string; options: string[]; answer: number }

export async function POST(req: Request) {
  const user = sessionFrom(req);
  if (!user || !["SUPREME_MD", "TEACHER"].includes(user.role)) return json({ error: "Forbidden" }, 403);
  const { topic, count, difficulty, program } = await req.json().catch(() => ({}));
  if (!topic) return json({ error: "topic is required" }, 400);
  const n = Math.min(20, Math.max(3, Number(count) || 8));
  const diff = ["easy", "moderate", "hard"].includes(difficulty) ? difficulty : "moderate";

  try {
    const zai = await ZAI.create();
    const completion = await zai.chat.completions.create({
      messages: [
        {
          role: "system",
          content: `You are an expert nursing & allied-health-sciences exam paper setter for Pine Hills Institute of Nursing and Allied Health Sciences, Abbottabad. You write ${diff}-difficulty multiple-choice questions for ${program || "undergraduate nursing"} students. Respond ONLY with valid JSON — no markdown fences, no commentary.`,
        },
        {
          role: "user",
          content: `Generate exactly ${n} multiple-choice questions on the topic: "${topic}". Each question must have exactly 4 options and one clearly correct answer. Vary the position of the correct answer across questions. JSON shape: {"questions":[{"q":"...","options":["a","b","c","d"],"answer":0}]}. All options must be plausible and medically accurate for Pakistan (PK) clinical education context.`,
        },
      ],
      temperature: 0.7,
      max_tokens: 3000,
    });
    const raw = completion.choices[0]?.message?.content || "";
    const cleaned = raw.replace(/```json|```/g, "").trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as { questions: GenMcq[] };
    const questions = (parsed.questions || []).filter(q => q.q && Array.isArray(q.options) && q.options.length >= 2).map(q => ({
      q: String(q.q),
      options: q.options.map(String),
      answer: Math.max(0, Math.min(q.options.length - 1, Number(q.answer) || 0)),
    }));
    if (!questions.length) return json({ error: "AI returned no usable questions — try again" }, 502);
    return json({ questions });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "AI generation failed" }, 502);
  }
}
