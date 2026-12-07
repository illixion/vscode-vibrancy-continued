const {
  REF_BACKGROUND_TOKENS,
  scmGraphContrastCSS,
} = require('../../runtime-pre-esm/scm-graph-contrast.cjs');

describe('scmGraphContrastCSS', () => {
  const css = scmGraphContrastCSS();

  it('emits one rule per ref background token, with a relative-color foreground', () => {
    for (const token of REF_BACKGROUND_TOKENS) {
      expect(css).toContain(`oklch(from var(--vscode-${token}) clamp(0, (0.57 - l) * 1000, 1) 0 0)`);
    }
  });

  it('matches both spaced and compact inline style serializations', () => {
    expect(css).toContain('[style*="background-color: var(--vscode-scmGraph-foreground1)"]');
    expect(css).toContain('[style*="background-color:var(--vscode-scmGraph-foreground1)"]');
  });

  it('scopes to the SCM view list and hover widgets only', () => {
    const selectorLines = css.split('\n').filter((l) => l.includes('[style*='));
    expect(selectorLines.length).toBeGreaterThan(0);
    expect(selectorLines.every((l) => l.startsWith('.scm-view ') || l.startsWith('.monaco-hover '))).toBe(true);
  });

  it('has balanced braces', () => {
    expect(css.split('{').length).toBe(css.split('}').length);
  });
});
