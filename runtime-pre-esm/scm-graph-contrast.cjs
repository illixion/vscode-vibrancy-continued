// @ts-check

// VS Code's SCM Graph sets one foreground token
// (scmGraph.historyItemHoverLabelForeground) on every ref badge and hover pill
// regardless of its background, which is unreadable on some of the ref colors.
//
// Both the list badge (`div.label`) and the hover pill (`span`) carry inline
// `background-color: var(--vscode-<token>)`. CSS can't read an element's own
// background, so we key off that inline variable and derive the text color
// from the same variable with relative color syntax (Chromium 119+; VS Code
// 1.95 ships Chromium 128). Lightness 0.57 in OKLCH is the black/white
// crossover that matches the WCAG 2.1 contrast choice.

const REF_BACKGROUND_TOKENS = [
  'scmGraph-foreground1',
  'scmGraph-foreground2',
  'scmGraph-foreground3',
  'scmGraph-foreground4',
  'scmGraph-foreground5',
  'scmGraph-historyItemBaseRefColor',
  'charts-blue', // scmGraph.historyItemRefColor default
  'charts-purple', // scmGraph.historyItemRemoteRefColor default
];

const SCOPES = [
  '.scm-view .monaco-list-row .history-item > .label-container > .label',
  '.monaco-hover span',
];

/**
 * @returns {string}
 */
function scmGraphContrastCSS() {
  const rules = [];
  for (const token of REF_BACKGROUND_TOKENS) {
    const variable = `var(--vscode-${token})`;
    // The list badge is serialized by the DOM ("prop: value"); the hover pill
    // comes from Markdown HTML and may keep the compact "prop:value" form.
    const selectors = SCOPES.flatMap((scope) => [
      `${scope}[style*="background-color: ${variable}"]`,
      `${scope}[style*="background-color:${variable}"]`,
    ]);
    rules.push(
      `${selectors.join(',\n')} {\n` +
        `  color: oklch(from ${variable} clamp(0, (0.57 - l) * 1000, 1) 0 0) !important;\n` +
        `}`
    );
  }
  return rules.join('\n');
}

module.exports = { REF_BACKGROUND_TOKENS, SCOPES, scmGraphContrastCSS };
