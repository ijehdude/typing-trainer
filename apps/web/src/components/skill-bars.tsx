import type { SkillProfile } from "@typing-trainer/engine";

/** The Skill Profile display (PRD §8.1): the shape of ability, not one number. */
export function SkillBars({ profile }: { profile: SkillProfile }) {
  // A null score means we have not measured that dimension yet — say so
  // rather than drawing a bar, and never imply a perfect result (PRD §2.4:
  // if we lack the data to make a claim, we say so).
  const rows: Array<[string, string, number | null]> = [
    ["Speed", `${Math.round(profile.raw.wpmNet)} WPM`, profile.speed],
    ["Accuracy", `${(profile.raw.firstAttemptAccuracy * 100).toFixed(1)}%`, profile.accuracy],
    ["Consistency", `${Math.round(profile.consistency)}%`, profile.consistency],
    ["Rhythm", `${Math.round(profile.rhythm)}%`, profile.rhythm],
    [
      "Weak-key control",
      profile.raw.weakKeyRatio !== null && profile.raw.weakKeyRatio > 0
        ? `${(1 / profile.raw.weakKeyRatio).toFixed(2)}× gap`
        : "",
      profile.weakKeyControl,
    ],
    ["Punctuation", "", profile.punctuation],
  ];
  return (
    <div data-testid="skill-bars">
      <table className="w-full">
        <caption className="sr-only">Skill profile, each out of 100</caption>
        <tbody>
          {rows.map(([label, raw, score]) => (
            <tr key={label}>
              <th scope="row" className="py-1.5 pr-4 text-left font-medium">{label}</th>
              <td className="num whitespace-nowrap py-1.5 pr-5 text-dim">{raw}</td>
              {score === null ? (
                <td colSpan={2} className="w-1/2 py-1.5 text-dim">not measured yet</td>
              ) : (
                <>
                  <td className="w-1/2 py-1.5"><div className="meter" aria-hidden><i style={{ transform: `scaleX(${score / 100})` }} /></div></td>
                  <td className="num py-1.5 pl-4 text-right">{Math.round(score)}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
        <span className="font-medium">Overall typing skill</span>
        <span className="num text-lg font-semibold">{Math.round(profile.overall)} of 100</span>
      </p>
    </div>
  );
}
