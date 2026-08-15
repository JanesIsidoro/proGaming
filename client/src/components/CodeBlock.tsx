import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/esm/styles/prism";

export default function CodeBlock({ code, language }: { code: string; language: string | null }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-700 shadow-lg">
      <SyntaxHighlighter
        language={language ?? "text"}
        style={vscDarkPlus}
        customStyle={{ margin: 0, padding: "1.5rem", fontSize: "1.35rem", lineHeight: 1.6 }}
        wrapLongLines
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
}
