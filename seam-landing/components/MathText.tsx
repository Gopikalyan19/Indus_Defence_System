import type { ReactNode } from "react";

const SYMBOLS: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", epsilon: "ε", eta: "η", theta: "θ", lambda: "λ",
  mu: "μ", nu: "ν", pi: "π", rho: "ρ", sigma: "σ", Sigma: "Σ", tau: "τ", phi: "φ", Phi: "Φ", omega: "ω", Omega: "Ω",
  times: "×", cdot: "·", div: "÷", pm: "±", mp: "∓", approx: "≈", sim: "∼", neq: "≠", ne: "≠", le: "≤", leq: "≤",
  ge: "≥", geq: "≥", ll: "≪", gg: "≫", infty: "∞", propto: "∝", partial: "∂", nabla: "∇", sum: "∑", int: "∫",
  rightarrow: "→", to: "→", leftarrow: "←", Rightarrow: "⇒", degree: "°", circ: "°", ldots: "…", cdots: "⋯",
  quad: " ", qquad: "  ", log: "log", ln: "ln", sin: "sin", cos: "cos", tan: "tan", exp: "exp",
};

const IGNORED = new Set(["left", "right", "displaystyle", "big", "Big", ","]);
const TEXT_COMMANDS = new Set(["text", "mathrm", "textrm", "operatorname", "mathbf", "mathit"]);

class Parser {
  private index = 0;
  private key = 0;

  constructor(private readonly source: string) {}

  parse(stop?: string): ReactNode[] {
    const nodes: ReactNode[] = [];
    let buffer = "";
    const flush = () => {
      if (buffer) nodes.push(buffer);
      buffer = "";
    };

    while (this.index < this.source.length) {
      const char = this.source[this.index];
      if (stop && char === stop) {
        this.index++;
        break;
      }
      if (char === "{") {
        flush();
        this.index++;
        nodes.push(<span key={this.key++}>{this.parse("}")}</span>);
      } else if (char === "^" || char === "_") {
        flush();
        this.index++;
        const content = this.argument();
        nodes.push(
          char === "^" ? (
            <sup key={this.key++} className="text-[0.75em]">{content}</sup>
          ) : (
            <sub key={this.key++} className="text-[0.75em]">{content}</sub>
          ),
        );
      } else if (char === "\\") {
        flush();
        nodes.push(this.command());
      } else {
        buffer += char;
        this.index++;
      }
    }
    flush();
    return nodes;
  }

  private argument(): ReactNode {
    while (this.source[this.index] === " ") this.index++;
    const char = this.source[this.index];
    if (char === "{") {
      this.index++;
      return this.parse("}");
    }
    if (char === "\\") return this.command();
    this.index++;
    return char ?? "";
  }

  private rawArgument(): string {
    while (this.source[this.index] === " ") this.index++;
    if (this.source[this.index] !== "{") return "";
    let depth = 0;
    const start = this.index;
    for (; this.index < this.source.length; this.index++) {
      if (this.source[this.index] === "{") depth++;
      if (this.source[this.index] === "}") depth--;
      if (depth === 0) break;
    }
    this.index++;
    return this.source.slice(start + 1, this.index - 1);
  }

  private command(): ReactNode {
    this.index++;
    const match = this.source.slice(this.index).match(/^([a-zA-Z]+|.)/);
    const name = match ? match[1] : "";
    this.index += name.length;

    if (name === "frac" || name === "dfrac" || name === "tfrac") {
      const numerator = this.argument();
      const denominator = this.argument();
      return (
        <span key={this.key++} className="mx-0.5 inline-flex flex-col items-center align-middle text-[0.9em] leading-tight">
          <span className="border-b border-current px-0.5">{numerator}</span>
          <span className="px-0.5">{denominator}</span>
        </span>
      );
    }
    if (name === "sqrt") {
      const content = this.argument();
      return (
        <span key={this.key++} className="whitespace-nowrap">
          √<span className="border-t border-current pl-0.5">{content}</span>
        </span>
      );
    }
    if (TEXT_COMMANDS.has(name)) {
      return (
        <span key={this.key++} className="font-sans not-italic">
          {this.rawArgument()}
        </span>
      );
    }
    if (IGNORED.has(name)) return null;
    if (name === " " || name === ";" || name === ":") return " ";
    if (name === "%" || name === "$" || name === "{" || name === "}" || name === "\\") return name === "\\" ? " " : name;
    return SYMBOLS[name] ?? name;
  }
}

export function MathText({ source, display = false }: { source: string; display?: boolean }) {
  const content = new Parser(source.trim()).parse();
  const label = source.trim();
  if (display) {
    return (
      <div
        role="math"
        aria-label={label}
        className="overflow-x-auto rounded-lg bg-composer px-4 py-3 text-center font-serif text-[1.05em] italic text-ink"
      >
        {content}
      </div>
    );
  }
  return (
    <span role="math" aria-label={label} className="whitespace-nowrap font-serif italic text-ink">
      {content}
    </span>
  );
}
