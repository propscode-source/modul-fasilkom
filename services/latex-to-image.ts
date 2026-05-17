"use client";

import katex from "katex";

interface LatexImageResult {
  dataUrl: string;
  width: number;
  height: number;
}

// ── Unicode maps for simple inline math fallback ──────────────────────

const GREEK: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε",
  varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ",
  iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ",
  pi: "π", varpi: "ϖ", rho: "ρ", varrho: "ϱ", sigma: "σ",
  varsigma: "ς", tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ",
  chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ",
  Pi: "Π", Sigma: "Σ", Upsilon: "Υ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
};

const SYMBOL: Record<string, string> = {
  times: "×", div: "÷", pm: "±", mp: "∓", cdot: "·", circ: "∘",
  ast: "∗", star: "⋆",
  leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", ne: "≠",
  approx: "≈", equiv: "≡", sim: "∼", simeq: "≃", cong: "≅",
  propto: "∝", ll: "≪", gg: "≫",
  in: "∈", notin: "∉", ni: "∋", subset: "⊂", supset: "⊃",
  subseteq: "⊆", supseteq: "⊇", cup: "∪", cap: "∩",
  emptyset: "∅", varnothing: "∅",
  forall: "∀", exists: "∃", nexists: "∄", neg: "¬", land: "∧", lor: "∨",
  rightarrow: "→", to: "→", leftarrow: "←", leftrightarrow: "↔",
  Rightarrow: "⇒", Leftarrow: "⇐", Leftrightarrow: "⇔",
  mapsto: "↦", uparrow: "↑", downarrow: "↓",
  infty: "∞", partial: "∂", nabla: "∇",
  sum: "∑", prod: "∏", int: "∫", oint: "∮",
  angle: "∠", triangle: "△", perp: "⊥", parallel: "∥",
  dots: "…", cdots: "⋯", ldots: "…", vdots: "⋮", ddots: "⋱",
  prime: "′", hbar: "ℏ", ell: "ℓ", Re: "ℜ", Im: "ℑ", aleph: "ℵ",
  dagger: "†", ddagger: "‡", langle: "⟨", rangle: "⟩",
};

const SUPER: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴",
  "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
  "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾",
  n: "ⁿ", i: "ⁱ", x: "ˣ", T: "ᵀ", a: "ᵃ", b: "ᵇ",
  c: "ᶜ", d: "ᵈ", e: "ᵉ", f: "ᶠ", g: "ᵍ", h: "ʰ",
  k: "ᵏ", l: "ˡ", m: "ᵐ", o: "ᵒ", p: "ᵖ", r: "ʳ",
  s: "ˢ", t: "ᵗ", u: "ᵘ", v: "ᵛ", w: "ʷ", y: "ʸ", z: "ᶻ",
};

const SUB: Record<string, string> = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄",
  "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
  "+": "₊", "-": "₋", "=": "₌", "(": "₍", ")": "₎",
  a: "ₐ", e: "ₑ", i: "ᵢ", j: "ⱼ", n: "ₙ", o: "ₒ",
  r: "ᵣ", u: "ᵤ", x: "ₓ", k: "ₖ", p: "ₚ", s: "ₛ",
  t: "ₜ", h: "ₕ", l: "ₗ", m: "ₘ",
};

/**
 * Convert simple LaTeX to Unicode text for inline rendering.
 * Returns null if the formula is too complex.
 */
export function latexToUnicode(latex: string): string | null {
  let s = latex.trim();

  if (
    /\\(?:frac|begin|end|sqrt|matrix|binom|overline|underline|hat|bar|vec|dot|ddot|tilde|overbrace|underbrace|cancel|stackrel|overset|underset|atop|choose)|\\\\/.test(
      s,
    )
  ) {
    return null;
  }

  s = s.replace(/\\([a-zA-Z]+)/g, (_match, name: string) => {
    if (GREEK[name]) return GREEK[name];
    if (SYMBOL[name]) return SYMBOL[name];
    if (
      ["left", "right", "big", "Big", "bigg", "Bigg", "middle"].includes(name)
    )
      return "";
    if (
      [
        "text", "mathrm", "textrm", "textup", "operatorname",
        "mathbf", "textbf", "bf", "mathit", "textit", "it",
        "mathbb", "mathcal", "mathfrak", "mathsf", "mathtt",
      ].includes(name)
    )
      return "";
    if (name === "quad") return "  ";
    if (name === "qquad") return "    ";
    if (["space", "enspace", "thinspace", ","].includes(name)) return " ";
    if (name === "hspace" || name === "vspace") return " ";
    return `\x00${name}\x00`;
  });

  if (s.includes("\x00")) return null;

  // Superscripts: ^{...} then ^x
  s = s.replace(/\^{([^}]*)}/g, (_, content: string) => {
    const chars = Array.from(content);
    const mapped = chars.map((c) => SUPER[c]);
    return mapped.some((c) => c === undefined)
      ? "\x01"
      : mapped.join("");
  });
  if (s.includes("\x01")) return null;

  s = s.replace(/\^([a-zA-Z0-9+\-=()])/g, (_, c: string) => {
    return SUPER[c] ?? "\x01";
  });
  if (s.includes("\x01")) return null;

  // Subscripts: _{...} then _x
  s = s.replace(/_{([^}]*)}/g, (_, content: string) => {
    const chars = Array.from(content);
    const mapped = chars.map((c) => SUB[c]);
    return mapped.some((c) => c === undefined)
      ? "\x01"
      : mapped.join("");
  });
  if (s.includes("\x01")) return null;

  s = s.replace(/_([a-zA-Z0-9+\-=()])/g, (_, c: string) => {
    return SUB[c] ?? "\x01";
  });
  if (s.includes("\x01")) return null;

  s = s.replace(/[{}]/g, "");
  s = s.replace(/\s+/g, " ").trim();

  return s || null;
}

// ── KaTeX CSS caching ────────────────────────────────────────────────

let _katexCSSCache: string | null = null;

function getKatexCSS(): string {
  if (_katexCSSCache) return _katexCSSCache;

  // System font fallbacks so SVG foreignObject renders correctly
  // even if KaTeX web fonts cannot be loaded inside the SVG context.
  let css = [
    ".katex{font-family:KaTeX_Main,'Times New Roman','STIX Two Text',Cambria,serif}",
    ".katex .mathnormal{font-family:KaTeX_Math,'Times New Roman','STIX Two Math','Cambria Math',serif;font-style:italic}",
    ".katex .amsrm{font-family:KaTeX_AMS,'STIX Two Math',Symbol,serif}",
    ".katex .mathit{font-style:italic}",
    ".katex .mathbf{font-weight:bold}",
    ".katex .boldsymbol{font-weight:bold;font-style:italic}",
  ].join("\n");

  try {
    for (const sheet of document.styleSheets) {
      try {
        const baseUrl = sheet.href ?? window.location.href;
        for (const rule of sheet.cssRules) {
          const text = rule.cssText;

          if (rule instanceof CSSFontFaceRule) {
            const family = rule.style.getPropertyValue("font-family");
            if (family && family.toLowerCase().includes("katex")) {
              let fixed = text;
              const matches = [
                ...text.matchAll(/url\(["']?([^"')]+)["']?\)/g),
              ];
              for (const m of matches) {
                try {
                  const abs = new URL(m[1], baseUrl).href;
                  fixed = fixed.replace(m[0], `url("${abs}")`);
                } catch {
                  /* keep original */
                }
              }
              css += "\n" + fixed;
            }
          } else if (
            text.includes(".katex") ||
            text.includes(".mord") ||
            text.includes(".mbin") ||
            text.includes(".mrel") ||
            text.includes(".mop") ||
            text.includes(".minner") ||
            text.includes(".vlist") ||
            text.includes(".frac-line") ||
            text.includes(".sqrt") ||
            text.includes(".strut") ||
            text.includes(".base")
          ) {
            css += "\n" + text;
          }
        }
      } catch {
        // cross-origin stylesheet — skip
      }
    }
  } catch {
    // stylesheet API unavailable — use fallbacks only
  }

  _katexCSSCache = css;
  return css;
}

// ── Core rendering ───────────────────────────────────────────────────

/**
 * Render a LaTeX formula to a PNG data-URL using KaTeX + SVG foreignObject.
 */
export async function renderLatexToImage(
  latex: string,
  displayMode: boolean,
  baseFontSizePx = 16,
): Promise<LatexImageResult | null> {
  try {
    const html = katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      errorColor: "#ef4444",
      strict: "ignore",
      output: "html",
    });

    // Strip the MathML accessibility span (not needed for rasterisation
    // and its MathML namespace would break the XHTML inside SVG).
    const htmlClean = html.replace(
      /<span class="katex-mathml">[\s\S]*?<\/span>/,
      "",
    );

    // Measure in an off-screen element where KaTeX CSS is loaded
    const container = document.createElement("div");
    container.style.cssText = [
      "position:fixed",
      "left:-9999px",
      "top:0",
      `font-size:${baseFontSizePx}px`,
      "line-height:normal",
      "background:transparent",
      "color:black",
      "padding:2px 4px",
      displayMode ? "text-align:center" : "white-space:nowrap",
    ].join(";");
    container.innerHTML = html;
    document.body.appendChild(container);
    await document.fonts.ready;

    const rect = container.getBoundingClientRect();
    document.body.removeChild(container);

    if (rect.width < 1 || rect.height < 1) return null;

    const scale = 3;
    const w = Math.ceil(rect.width * scale);
    const h = Math.ceil(rect.height * scale);
    const katexCSS = getKatexCSS();

    // Convert the KaTeX HTML to well-formed XHTML via the DOM
    const tmpDoc = new DOMParser().parseFromString(
      `<div>${htmlClean}</div>`,
      "text/html",
    );
    const xhtml = new XMLSerializer()
      .serializeToString(tmpDoc.body.firstElementChild!)
      .replace(/\sxmlns="[^"]*"/g, "");

    const fs = baseFontSizePx * scale;
    const svgStr = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">`,
      `<foreignObject width="100%" height="100%">`,
      `<div xmlns="http://www.w3.org/1999/xhtml" style="font-size:${fs}px;line-height:normal;padding:${2 * scale}px ${4 * scale}px;color:black;${displayMode ? "text-align:center;" : "white-space:nowrap;"}">`,
      `<style type="text/css"><![CDATA[${katexCSS}]]></style>`,
      xhtml,
      `</div></foreignObject></svg>`,
    ].join("");

    const blob = new Blob([svgStr], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);

    const img = new window.Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("SVG image load failed"));
      img.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      URL.revokeObjectURL(url);
      return null;
    }
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);

    return {
      dataUrl: canvas.toDataURL("image/png"),
      width: rect.width,
      height: rect.height,
    };
  } catch (err) {
    console.warn("LaTeX render to image failed:", err);
    return null;
  }
}

// ── HTML preprocessor ────────────────────────────────────────────────

interface PreprocessOptions {
  /** For PDF: try Unicode text first so inline math stays in the text flow. */
  preferUnicodeForInline?: boolean;
}

/**
 * Replace `<span data-type="inline-math">` and `<div data-type="block-math">`
 * elements with rendered `<img>` (or `<em>` Unicode fallback) so the
 * downstream PDF / DOCX pipeline can handle them as normal content.
 */
export async function preprocessLatexInHtml(
  html: string,
  baseFontSizePx = 16,
  options?: PreprocessOptions,
): Promise<string> {
  if (!html) return html;
  if (
    !html.includes('data-type="inline-math"') &&
    !html.includes('data-type="block-math"') &&
    !html.includes("data-type='inline-math'") &&
    !html.includes("data-type='block-math'")
  ) {
    return html;
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  const allMath = doc.querySelectorAll(
    '[data-type="inline-math"], [data-type="block-math"]',
  );
  if (allMath.length === 0) return html;

  const results = await Promise.all(
    Array.from(allMath).map(async (el) => {
      const latex = el.getAttribute("data-latex");
      const isBlock = el.getAttribute("data-type") === "block-math";
      if (!latex) return { el, replacement: null as Node | null };

      // Inline + prefer Unicode → try text representation first
      if (!isBlock && options?.preferUnicodeForInline) {
        const unicode = latexToUnicode(latex);
        if (unicode !== null) {
          const em = doc.createElement("em");
          em.textContent = unicode;
          em.style.fontFamily = "serif";
          return { el, replacement: em as Node };
        }
      }

      // Render to image
      const result = await renderLatexToImage(latex, isBlock, baseFontSizePx);
      if (result) {
        if (isBlock) {
          const wrapper = doc.createElement("p");
          wrapper.style.textAlign = "center";
          wrapper.style.margin = "8px 0";
          const img = doc.createElement("img");
          img.src = result.dataUrl;
          img.width = Math.round(result.width);
          img.height = Math.round(result.height);
          img.style.maxWidth = "90%";
          img.alt = latex;
          wrapper.appendChild(img);
          return { el, replacement: wrapper as Node };
        } else {
          const img = doc.createElement("img");
          img.src = result.dataUrl;
          img.width = Math.round(result.width);
          img.height = Math.round(result.height);
          img.style.verticalAlign = "middle";
          img.style.display = "inline";
          img.alt = latex;
          return { el, replacement: img as Node };
        }
      }

      // Final fallback: styled text
      const em = doc.createElement("em");
      em.textContent = latexToUnicode(latex) ?? latex;
      em.style.fontFamily = "serif";
      return { el, replacement: em as Node };
    }),
  );

  let changed = false;
  for (const { el, replacement } of results) {
    if (replacement) {
      el.replaceWith(replacement);
      changed = true;
    }
  }

  return changed ? doc.body.innerHTML : html;
}
