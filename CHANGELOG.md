# 1.7.2

* Themes:
  * Fix the Paradise themes' sidebar styling after a Cursor update, and style the auxiliary bar when the Codex extension isn't installed (PR [#308](https://github.com/illixion/vscode-vibrancy-continued/pull/308))
* Contributors:
  * [@nickesc](https://github.com/nickesc)

# 1.7.1

* Core:
  * Fix settings cleanup failing when `settings.json` is saved with a UTF-8 byte order mark (BOM), which is common with some Windows editors (PR [#303](https://github.com/illixion/vscode-vibrancy-continued/pull/303))
  * Fix elevated file copying during restart and uninstall cleanup failing when your Windows account or home folder name contains non-English characters
* Contributors:
  * [@andretorresdg](https://github.com/andretorresdg)

# 1.7.0

* Core:
  * Fix the Source Control Graph's branch and tag badges and their hover pills becoming invisible with a transparent panel background. Vibrancy now sets `scmGraph.historyItemHoverLabelForeground` from the panel background (#246)
  * Make the text on Source Control Graph badges readable on every ref colour. The badge text is now black or white depending on the badge's background colour, with pure CSS and no injected script (PR [#301](https://github.com/illixion/vscode-vibrancy-continued/pull/301))
  * Remove the per-theme `scmGraph` workarounds from the bundled theme CSS files
* Contributors:
  * [@AkimioJR](https://github.com/AkimioJR)

# 1.6.6

* Core:
  * Fix uninstalling or disabling Vibrancy leaving blank, indented lines behind in a `settings.json` that uses Windows (CRLF) line endings, which is the default on Windows. Vibrancy's keys are now removed as whole lines, the same as in a file with LF endings (PR [#300](https://github.com/illixion/vscode-vibrancy-continued/pull/300))
  * Update `fs-extra` to 11.4.1
* Contributors:
  * [@andretorresdg](https://github.com/andretorresdg)

# 1.6.5

* i18n:
  * Add Brazilian Portuguese (`pt-br`) translation for Vibrancy's settings, commands and messages
* Contributors:
  * [@andretorresdg](https://github.com/andretorresdg)

# 1.6.4

* Core:
  * Fix the background override setting when the colour picker writes an alpha value. `#RRGGBBAA`, `#RGB` and `#RGBA` are now accepted, and the alpha is ignored because the effect's opacity comes from `vscode_vibrancy.opacity`. Before, Vibrancy wrote invalid colours such as `#1234568000` into `workbench.colorCustomizations`, and the window background ignored the override (PR [#290](https://github.com/illixion/vscode-vibrancy-continued/pull/290))
  * Ignore spaces around the override, and fall back to the theme background when it isn't a hex colour
  * Changing only the alpha of the override no longer asks you to reload, since it produces the same colours
* Contributors:
  * [@andretorresdg](https://github.com/andretorresdg)

# 1.6.3

* i18n:
  * Add a Traditional Chinese (Taiwan) translation for Vibrancy's settings, commands and messages (PR [#289](https://github.com/illixion/vscode-vibrancy-continued/pull/289))
* Contributors:
  * [@monarchsofchaos004-gif](https://github.com/monarchsofchaos004-gif)

# 1.6.2

* Core:
  * Fix the translation editor reporting a single backtick as a mistake. Some languages and keyboards use one as an apostrophe or quote, and it shows as typed, so only paired backticks (`` `word` ``) and `**` are flagged now

# 1.6.1

* Core:
  * Add a translation editor, so anyone can translate Vibrancy without git, Node or editing JSON. Open Settings, search for "Vibrancy translation" and click **Open the translation editor**. It lists every string with where it appears, shows a preview that updates as you type (the Settings entry, the Command Palette, notifications, dialogs and the Linux password terminal), and has buttons that show the real notification, dialog, Command Palette list or terminal in VS Code with your text. Pick the language from a list, work in drafts that are saved as you type and kept across updates, then send the finished file to us with one click or save a copy. It flags a missing `%1` or `{0}` placeholder, a lost link target, or Markdown typed where VS Code shows plain text
  * Add the `vscode_vibrancy.useTranslationDraft` setting, which makes Vibrancy's own notifications use your draft so you can check it where it appears. Changing it doesn't ask you to reload Vibrancy
  * A new language is now one file, `package.nls.<locale>.json`, with no code to edit. A regional code falls back to its language (`pt-br` to `pt`), then English, and a translation file that is broken is skipped instead of stopping the extension from loading
  * Fix backticks showing literally in four setting descriptions and two notifications; they are removed in every language

# 1.6.0

* Core:
  * Stop the editor warning that its installation "appears to be corrupt" and adding `[Unsupported]` to the title bar. Vibrancy now updates the stored checksum of the workbench HTML to match its own change, and puts it back when you disable it or uninstall. Foreign changes still warn: the checksum is only touched when it matches the file before or after Vibrancy's patch, so another patcher's edit isn't hidden. Cursor and Kiro, which can't dismiss the warning, benefit most. Turn it off with the new `vscode_vibrancy.fixChecksums` setting. **Run Reload Vibrancy after updating** (accept the update prompt) for this to apply
  * Warn before a restart the editor wouldn't survive. After Enable, Reload and Disable, and again when you click Restart, Vibrancy checks every file the editor loads before any extension can run (`main.js`, `mainImpl.js`, `product.json`, `package.json` and the workbench bundle). If one is broken, it names the file and the error instead of offering the restart, and says whether the restore script can fix it or another extension probably changed it. Restart Anyway is still available
  * Enable now says so when a file was already broken before Vibrancy touched it, instead of blaming its own change
  * Keep a backup of `product.json` next to the other originals, and have `restore.sh` and `restore.ps1` restore it. See [Restoring an editor that won't start](https://github.com/illixion/vscode-vibrancy-continued#restoring-an-editor-that-wont-start)
  * Restart prompts no longer tell you to click Don't Show Again on the corruption warning
  * macOS: stop the traffic-light hover check from running while the window isn't focused (PR [#286](https://github.com/illixion/vscode-vibrancy-continued/pull/286))
* Contributors:
  * [@gocasimiro](https://github.com/gocasimiro)

# 1.5.0

* Core:
  * Windows: add the `acrylic-classic` vibrancy type, the clear blur Windows 11 had before 1.1.80. Windows 11's `acrylic` can read milky at low opacity because the system picks its tint; `acrylic-classic` uses the same blur as Windows 10 instead. The default type is unchanged. Vibrancy also switches off Chromium's default Mica backdrop for it, which used to show a static dark tint in place of the blur (PR [#285](https://github.com/illixion/vscode-vibrancy-continued/pull/285), issue [#284](https://github.com/illixion/vscode-vibrancy-continued/issues/284))
  * Windows 10: fix the window and cursor trailing behind your hand when dragging or resizing with acrylic on (issue [#52](https://github.com/illixion/vscode-vibrancy-continued/issues/52)). Vibrancy now follows the drag itself, at most once per display frame, so acrylic stays on while you move the window instead of going black or see-through. Keyboard moves, Aero Snap and FancyZones still work as before
  * Windows: fix dragging on scaled displays. Windows are now placed in physical pixels, so a drag no longer freezes or grows the window by 100-120 px at 125% and 150% scaling, and moving between monitors with different scaling no longer shrinks it
  * Windows: keep the blur through the maximize, restore and minimize animations, which used to show the desktop unblurred for about 300 ms
  * Windows: add the `vscode_vibrancy.disableSmoothDragging` setting to leave moving and resizing to Windows again, for when the drag handling clashes with something such as a window manager
  * macOS: with `window.nativeFullScreen` off, show the traffic lights only on hover while VSCode's title bar is hidden (Zen Mode, a maximized panel), so they no longer draw over the first tab (PR [#281](https://github.com/illixion/vscode-vibrancy-continued/pull/281))
* Themes:
  * Fix Modern UI backgrounds for tabs, sidebars and panels on VSCode 1.141 and newer while preserving theme colours and transparency, native tab shapes and interaction feedback, and opaque regions in Only Subbar and Outer themes (PR [#278](https://github.com/illixion/vscode-vibrancy-continued/pull/278))
* i18n:
  * Correct the Japanese and Simplified Chinese translations: fix mistranslated and garbled setting descriptions, terminology and a few broken or missing strings
* Contributors:
  * [@dluffy121](https://github.com/dluffy121)
  * [@gocasimiro](https://github.com/gocasimiro)
  * [@wtalioy](https://github.com/wtalioy)

# 1.4.0

* Core:
  * macOS: keep the borderless, transparent window when `window.nativeFullScreen` is `false`. VSCode switches to its native title bar whenever that setting is off, whatever `window.titleBarStyle` says, so since 1.2.0 those windows got an opaque window with the standard frame. Vibrancy now keeps the window borderless and shows the traffic lights itself, and VSCode's own title bar still lets you drag the window. An explicit `titleBarStyle: native`, `nativeTabs: true` or `customTitleBarVisibility: never` keeps the framed window. After you change one of these settings and restart, Vibrancy offers to reload once (PR [#279](https://github.com/illixion/vscode-vibrancy-continued/pull/279))
  * The diagnostic script now shows which Vibrancy version applied the current changes and which versions are installed, so an install that predates the last update is easy to spot
* Contributors:
  * [@gocasimiro](https://github.com/gocasimiro)

# 1.3.1

* Core:
  * Vibrancy now checks that the editor can still load its files with Vibrancy's changes before applying them, and stops with an error instead of leaving an editor that won't start. That's what happened with Trae in issue [#201](https://github.com/illixion/vscode-vibrancy-continued/issues/201)
  * Vibrancy keeps the original of each file it changes, so an editor that won't start after enabling it can be fixed without reinstalling. See [Restoring an editor that won't start](https://github.com/illixion/vscode-vibrancy-continued#restoring-an-editor-that-wont-start) for the restore scripts
  * Editors that aren't on the supported list now get the effect when Vibrancy can tell exactly where its window change goes, with a warning that the editor is untested. Otherwise they're refused as before
  * Fix Disable leaving Vibrancy's runtime folder behind when it needed administrator rights

# 1.3.0

* Core:
  * Support Kiro (issue [#275](https://github.com/illixion/vscode-vibrancy-continued/issues/275))
* Themes:
  * Fix fuzzy minimap text. The minimap draws each character on a block of the editor background colour, which Vibrancy makes transparent, so every character sat in a dark box. The minimap now gets a background at 75% opacity, the same minimum as sticky scroll; Disable restores your own value. Themes that keep the editor opaque are unchanged

# 1.2.0

* Core:
  * Vibrancy now requires VSCode 1.95 or newer, and the same for editors built on it such as Cursor and VSCodium. On an older version you'll simply stay on the last Vibrancy release that supports it; updating your editor brings you back to the latest
  * Fix the window staying opaque, or keeping its native title bar and frame, on VSCode 1.140 and newer, including Insiders (issue [#277](https://github.com/illixion/vscode-vibrancy-continued/issues/277)). That release moved window creation out of `main.js` into a sibling `mainImpl.js`, so the frameless and transparent options were never applied and Reload Vibrancy reported success while changing nothing visible. Vibrancy now patches `mainImpl.js` for the window options and `main.js` for the runtime, and Disable and Uninstall revert both. Thanks to [@gocasimiro](https://github.com/gocasimiro) for finding the cause in [#276](https://github.com/illixion/vscode-vibrancy-continued/pull/276)
  * macOS: fix the window controls (traffic lights) disappearing when `window.titleBarStyle` is `native`. Vibrancy now makes the window frameless and transparent only with VSCode's custom title bar, the default. With the native title bar you get an opaque window with working controls, because macOS draws no title bar on a transparent window
  * Fix Vibrancy forgetting how to unpatch one editor when it's used in more than one, such as VSCode and VSCode Insiders. They shared a single record of what was patched, so disabling Vibrancy in one deleted the record the other's uninstall needed, which then left that editor patched. Each editor now keeps its own record, and uninstalling removes it once the files are restored
  * Disable and uninstall now remove the runtime folder Vibrancy installs inside VSCode, including any left by older versions. It used to stay behind, inert but taking up space
* Themes:
  * Fix Jupyter notebooks losing their colours in the "Only Subbar" themes and Tokyo Night Storm (Outer). These themes keep the editor opaque, but they still cleared the notebook, cell status bar and gutter backgrounds, so a custom `notebook.editorBackground` or `editorGutter.background` was replaced by the plain editor background (issue [#214](https://github.com/illixion/vscode-vibrancy-continued/issues/214))
  * Stop themes forcing a border around the current line, which also made `editor.lineHighlightBorder` impossible to change (issue [#212](https://github.com/illixion/vscode-vibrancy-continued/issues/212)). Themes now set it to transparent through Vibrancy's colour customizations instead of CSS, so it shows up in `settings.json`. To use your own border, copy Vibrancy's `workbench.colorCustomizations`, turn on `vscode_vibrancy.disableColorCustomizations`, and change any colour you like
* Contributors:
  * [@gocasimiro](https://github.com/gocasimiro)

# 1.1.93

* Core:
  * Themes can now set their own `workbench.colorCustomizations` from their JSON config — a per-key alpha, a literal colour, or `null` to leave the key to your colour theme. This is what lets a theme make a surface opaque again, which CSS alone couldn't do (see `themes/README.md`)
  * Fix several ways your own background colours could be lost. Vibrancy now checks what it actually wrote against `settings.json` on every run instead of trusting a backup taken once at install, so a colour you edited by hand — or that arrived from another machine via Settings Sync — is restored rather than deleted. Toggling `vscode_vibrancy.disableColorCustomizations` on and off again no longer leaves Vibrancy without a backup, and turning it on while Vibrancy is active no longer strands translucent colours in `settings.json`
  * Vibrancy now knows which VSCode profile enabled it. The effect comes from patching VSCode's shared files, but the colours it needs are stored per profile — so disabling from a different profile used to revert the effect for everyone while leaving translucent colours stranded behind it, which is what put an outline around every glyph in the terminal in issue [#183](https://github.com/illixion/vscode-vibrancy-continued/issues/183). Disable now stops and explains, with a "Disable anyway" override so a deleted profile can't leave you stuck, and enabling from a second profile warns that it's taking ownership. The right profile's `settings.json` is recorded too, instead of always the default profile's — and an install made before this release has its record corrected on startup, rather than waiting for you to reload Vibrancy
  * Explain the profile scope mismatch once, instead of leaving you to discover it — a second profile shows the effect without the colours and simply looks broken. If another profile is still holding Vibrancy's colours, Vibrancy names it and says where to disable it; if that profile doesn't have Vibrancy at all, it says so rather than sending you after a Disable command that isn't there
  * Fix a profile created with "Copy from profile" adopting Vibrancy's colours as if you'd chosen them. That option copies `settings.json` but not extension state, so the new profile started out holding all of Vibrancy's translucent colours with no record of what they replaced — and disabling later *restored* fully transparent backgrounds. Vibrancy now recognises its own colours by their translucency, so a copied profile is cleaned up correctly whatever theme it uses
  * Disabling Vibrancy no longer hands your colours back before it knows it can unpatch VSCode. Declining the administrator prompt, or a write that failed, used to leave the editor still translucent with the colours that made that look deliberate already gone — and no hint that running Disable again would put it right. The two halves now succeed or fail together
  * `settings.json` is now edited with a real JSONC parser instead of pattern matching. Comments next to a removed setting survive, a commented-out colour key is no longer mangled, restores no longer leave indentation debris, and a `settings.json` that doesn't parse is reported and left alone rather than edited into something worse
  * Uninstalling now cleans up the same colour keys on every platform. Windows kept its own copy of the list and had drifted — `terminalStickyScroll.background` was never removed from `settings.json` — and keys a theme introduces are cleaned up too
  * Note: the theme fixes below, and the colour values a theme now contributes, only apply once Vibrancy re-patches VSCode — run **Reload Vibrancy** to pick them up now, or they'll land the next time VSCode updates
* Themes:
  * Fix the "Only Subbar" themes not looking like "only subbar" any more: the editor, tabs, panel and terminal had gone translucent along with the chrome, so the whole window went see-through instead of just the title bar, activity bar and side bar (issue [#273](https://github.com/illixion/vscode-vibrancy-continued/issues/273))
  * Tokyo Night Storm (Outer): same fix, so "outer" once again means only the chrome around the editor is translucent
  * Fix the side bar's header sitting darker than the side bar itself in the "Only Subbar" and Tokyo Night Storm (Outer) themes, where it showed up as a distinctly darker band above the file tree

# 1.1.92

* Themes:
  * Full screen no longer forces an opaque background. Every theme carried a `.monaco-workbench.fullscreen` rule dating back to 2021 that painted a solid colour in full screen; testing on VSCode 1.133 showed the selector no longer matches anything, so the rule had quietly stopped doing its job. It's now removed rather than left to rot. Where the platform allows it, full screen simply keeps the vibrancy: on Windows and Linux the desktop is still behind the window, so the effect works. On macOS full screen moves the window to its own Space with nothing rendered behind it, so the effect can't work there regardless — use `"zenMode.fullScreen": false` if you want Zen Mode with vibrancy intact (issues [#47](https://github.com/illixion/vscode-vibrancy-continued/issues/47), [#67](https://github.com/illixion/vscode-vibrancy-continued/issues/67))
  * Anyone who worked around this with a `.monaco-workbench.fullscreen { background-color: transparent }` override in `vscode_vibrancy.imports` can now drop it

# 1.1.91

* Core:
  * Fix sticky scroll being unreadable over the vibrancy. The editor, explorer and panel sticky scroll backgrounds were written at the same opacity as the surfaces around them, but sticky scroll floats on top of the content it pins — so at the macOS default opacity of `0.3` the pinned lines and the code scrolling past behind them were legible on top of each other. Sticky scroll now gets its own opacity floor of `max(opacity, 0.75)`, so it always has enough body to hide what's behind it; if you already run a more opaque vibrancy, your own value is kept (issues [#14](https://github.com/illixion/vscode-vibrancy-continued/issues/14), [#132](https://github.com/illixion/vscode-vibrancy-continued/issues/132), [#152](https://github.com/illixion/vscode-vibrancy-continued/issues/152), [#204](https://github.com/illixion/vscode-vibrancy-continued/issues/204))
  * Fix the terminal's sticky scroll being invisible: it has no colour of its own and inherited `terminal.background`, which Vibrancy sets to fully transparent
  * Note: run **Reload Vibrancy** once after updating so the new colour values are written to your settings
* Themes:
  * Atom One Dark: drop its hardcoded sticky scroll surface so the widget follows the same opacity floor as every other theme
* Documentation:
  * Explain when the effect can't work in full screen. It's a macOS-only limitation — a full-screen window moves to its own Space with no desktop rendered behind it, so there's nothing for the vibrancy to sample. Windows is unaffected. Zen Mode is only caught by this because it enables full screen by default, so `"zenMode.fullScreen": false` keeps the effect on macOS (issues [#47](https://github.com/illixion/vscode-vibrancy-continued/issues/47), [#67](https://github.com/illixion/vscode-vibrancy-continued/issues/67))

# 1.1.90

* Core:
  * macOS: fix a rare case where the "Restart Visual Studio Code" flow could leave `window.titleBarStyle` stuck on `native`, making the window controls (traffic lights) disappear. The restart prompt works by briefly toggling `window.titleBarStyle`, and a restart, reload, or failed settings write in that moment could persist the wrong value. The toggle now records the original value first, restores it on failure, and any interrupted toggle is automatically repaired on the next launch — one more restart brings the controls back, no manual settings edit needed

# 1.1.89

* Core:
  * Fix vibrancy turning opaque under VSCode 1.133's experimental Modern UI (`workbench.experimental.modernUI`, server-side A/B tested). Modern UI repaints the sidebar, panel, auxiliary bar and every pane with higher-specificity `!important` backgrounds; all bundled themes now re-assert their vibrancy backgrounds to match, so editor, sidebar, panel and shell stay translucent whether or not you're in the experiment (issues [#269](https://github.com/illixion/vscode-vibrancy-continued/issues/269), [#270](https://github.com/illixion/vscode-vibrancy-continued/issues/270), [#271](https://github.com/illixion/vscode-vibrancy-continued/issues/271))
  * Fix floating (tear-out) editor windows never getting vibrancy — they're opened as `about:blank` popups that didn't match the runtime's injection gate, and VSCode also blocks `document.createElement` in these windows in a way that would have broken injection anyway (issue [#115](https://github.com/illixion/vscode-vibrancy-continued/issues/115))

# 1.1.88

* Core:
  * Fix `windowMode` changes not taking effect on a plain "Enable Vibrancy" (only "Reload Vibrancy" cleared old window options before): switching to `framed` could leave the window borderless and transparent, and switching between frameless modes could inject conflicting options
  * Linux: warn at install time when `windowMode` is `framed` (or the deprecated `disableFramelessWindow` is set), since Linux vibrancy is produced entirely by window transparency and a framed window installs successfully but shows no effect (issue [#268](https://github.com/illixion/vscode-vibrancy-continued/issues/268))

# 1.1.87

* Core:
  * Add `windowControlsStyle` setting (`auto` / `custom` / `hidden` / `native`) to control window control visibility for tiling window manager users on Linux and Windows
  * Add a Linux fallback to a terminal sudo prompt when pkexec can't prompt
  * Fix window options potentially being reset when installing with an elevated writer

# 1.1.86

* Core:
  * NixOS support: VSCode installed from nixpkgs lives in the read-only `/nix/store`, where Vibrancy previously failed since its files can't be patched even with elevated privileges. Enabling Vibrancy now automatically creates a writable copy of the VSCode package under `~/.local/share/vscode-vibrancy/`, patches the copy, and adds a **"Visual Studio Code (Vibrancy)"** entry to the application menu that launches it — the original Nix store installation is never modified. Works with both nixpkgs `vscode` and `vscodium`. See the new "NixOS notes" section in the README for details
  * After a `nixos-rebuild` that updates VSCode, the next launch of the Vibrancy copy detects the change and offers a one-click "Rebuild and re-enable" that recreates the copy from the new version
  * A stable path `~/.local/share/vscode-vibrancy/current/bin/code` always points at the active copy, for use in shell aliases or your Nix config (the hashed copy directory changes on every system update)
  * Disabling Vibrancy or uninstalling the extension removes the copy, the menu entry, and all related settings
  * Other read-only installations (e.g. distros with an immutable `/usr`) now abort with a clear "unsupported" message instead of crashing mid-install

# 1.1.85

* Core:
  * Fix quadratic regex backtracking on large bundles that caused ~20 second parsing delays, now reduced to ~200ms
  * Add support for the rebranded "Antigravity IDE" editor

# 1.1.84

* Core:
  * macOS defaults to a **frameless + transparent** window (the classic vibrancy look), which fixes the file-browser hover flash (issues [#200](https://github.com/illixion/vscode-vibrancy-continued/issues/200), [#206](https://github.com/illixion/vscode-vibrancy-continued/issues/206), [#207](https://github.com/illixion/vscode-vibrancy-continued/issues/207)). An interim build had switched macOS to an *opaque* window to cut "WindowServer GPU usage" — but that was a measurement mistake: the metric was GPU **utilization %** (occupancy), not power. Measured properly with `powermetrics` on both Apple Silicon (M2 Max) and Intel (2019, Iris Plus 655), the real power difference between transparent and opaque is negligible — the GPU sits ~98% idle when static. Worse, the opaque window introduced a separate bug: stale "ghost" pixels in the file tree on some layouts, which no repaint/invalidate/resize workaround reliably clears (it's the native opaque-window backing). So macOS stays on a transparent window. Vibrancy itself is unchanged.
  * New `vscode_vibrancy.windowMode` setting (`auto` / `framed` / `frameless` / `frameless-transparent`) replaces the `forceFramelessWindow` and `disableFramelessWindow` booleans, which are now deprecated. Existing configs are migrated automatically: `disableFramelessWindow` → `framed`, and `forceFramelessWindow` → the frameless mode appropriate for the platform (`frameless-transparent` on macOS and Linux, opaque `frameless` on Windows and with Windows 11 Mica/Acrylic materials). The migration is platform/material-aware so it never produces a broken combination, and `auto` picks the right combination per platform.
  * On VSCode 1.101+ (Electron 35), Windows now defaults to an **opaque** window so Aero Snap, maximize, and resize work out of the box (previously a transparent/layered window blocked snapping). The trade-off is a thin 1px border on Windows 10 (none on Windows 11). Older VSCode builds keep the previous transparent (non-snappable) window, since opaque vibrancy sheared editor text there (issue [#122](https://github.com/illixion/vscode-vibrancy-continued/issues/122), fixed in Electron 35). For a fully borderless look, set `windowMode` to `frameless-transparent` and pair it with a third-party snapping utility — see the Windows notes in the README.
  * Fix Windows breaking VSCode's install when a pending update is applied during a Vibrancy relaunch — the restart now waits for VSCode's updater to finish (and skips relaunching if the editor is already back up) instead of racing it and leaving a half-extracted install that wouldn't start.
  * Fix `opacity` and `refreshInterval` showing a blank value with a "value must be a number" warning on fresh installs or after resetting to default — their schema defaults were quoted strings instead of numbers.
  * Fix the misspelled `preferedDarkTheme` / `preferedLightTheme` settings, renamed to `preferredDarkTheme` / `preferredLightTheme`. Previous settings are migrated automatically.
  * Activate via `onStartupFinished` instead of `*`, avoiding the startup-performance impact vsce warns about while still showing the first-run notification.

# 1.1.83

* Core:
  * Revert the macOS frameless-window default introduced in 1.1.81. It fixed occasional file-browser hover flashing, but on recent macOS (observed on Tahoe 26.5) a frameless + transparent window causes elevated WindowServer GPU and power usage that scales with window size. macOS now uses a framed window by default again; opt in with `vscode_vibrancy.forceFramelessWindow` if you want the flashing gone and accept the higher power draw (not guaranteed to fix it) (issue [#207](https://github.com/illixion/vscode-vibrancy-continued/issues/207))
  * Add support for the Devin editor (the rebranded Windsurf), which broke after the 1.1.80 supported-editor check (PR [#261](https://github.com/illixion/vscode-vibrancy-continued/pull/261))
* Contributors:
  * [@asj8000](https://github.com/asj8000)

# 1.1.82

* Core:
  * Fix misleading "unsupported editor" error on editors outside the known list: when `forceFramelessWindow` is the only reason a frameless window was attempted, installation now shows an actionable message telling you which setting to disable instead of failing with no recovery path

# 1.1.81

* Core:
  * Fix Windows 10 window drag lag when acrylic is enabled — the blur is now dropped while moving/resizing the window and restored once it goes idle (issue [#52](https://github.com/illixion/vscode-vibrancy-continued/issues/52))
  * Add Windows 11 Mica and Mica Alt ("Tabbed") support via the modern DWM backdrop API, selectable as new `mica` and `tabbed` types; Windows 11 acrylic now uses this lag-free path too (issue [#19](https://github.com/illixion/vscode-vibrancy-continued/issues/19))
  * Enable frameless window by default on macOS to fix UI rendering glitches on Apple Silicon (opt out via `vscode_vibrancy.disableFramelessWindow`)

# 1.1.80 (prerelease)

* Core:
  * Fix Windows 10 window drag lag when acrylic is enabled — the blur is now dropped while moving/resizing the window and restored once it goes idle (issue [#52](https://github.com/illixion/vscode-vibrancy-continued/issues/52))
  * Add Windows 11 Mica and Mica Alt ("Tabbed") support via the modern DWM backdrop API, selectable as new `mica` and `tabbed` types; Windows 11 acrylic now uses this lag-free path too (issue [#19](https://github.com/illixion/vscode-vibrancy-continued/issues/19))
  * Enable frameless window by default on macOS to fix UI rendering glitches on Apple Silicon (opt out via `vscode_vibrancy.disableFramelessWindow`)

# 1.1.79

* Themes:
  * Make Cursor's "Agents Window" button less prominent in Paradise themes (PR [#256](https://github.com/illixion/vscode-vibrancy-continued/pull/256))
* Contributors:
  * [@nickesc](https://github.com/nickesc)

# 1.1.78

* Core:
  * Fix macOS inactive-window vibrancy not applying in Cursor (issue [#253](https://github.com/illixion/vscode-vibrancy-continued/issues/253), PR [#254](https://github.com/illixion/vscode-vibrancy-continued/pull/254))
* Contributors:
  * [@alexcarv318](https://github.com/alexcarv318)

# 1.1.77

* Core:
  * Stop poisoning the user-color backup when reinstalling vibrancy (issue [#247](https://github.com/illixion/vscode-vibrancy-continued/issues/247))
* Docs:
  * Add nightly CI results badge to readme

# 1.1.76

* Themes:
  * Add Atom One Dark theme (PR [#248](https://github.com/illixion/vscode-vibrancy-continued/pull/248))
  * Make floating menus and tooltips semi-opaque (PR [#249](https://github.com/illixion/vscode-vibrancy-continued/pull/249))
* Contributors:
  * [@Zushah](https://github.com/Zushah)
  * [@nickesc](https://github.com/nickesc)

# 1.1.75

* Themes:
  * Fix invisible text in Git Graph labels across all themes (issue [#246](https://github.com/illixion/vscode-vibrancy-continued/issues/246))
* Build & Release:
  * Fix branch divergence in release workflow by syncing development after squash merge

# 1.1.74

* Core:
  * Fix Simplified Chinese i18n loading on case-sensitive file systems
* Build & Release:
  * Add /release slash command for automated release workflow
  * Update publish workflow to use draft release pattern
  * Rename changelog.md to CHANGELOG.md
* Contributors:
  * [@AkimioJR](https://github.com/AkimioJR)

# 1.1.73

* Core:
  * Fix multi-window conflicts by scoping per-window state in runtime modules (PR [#241](https://github.com/illixion/vscode-vibrancy-continued/pull/241))
  * Make overwrite install() idempotent to prevent nested wrappers (PR [#241](https://github.com/illixion/vscode-vibrancy-continued/pull/241))
  * Guard against corrupt config.json in uninstall hook (PR [#240](https://github.com/illixion/vscode-vibrancy-continued/pull/240))
* Contributors:
  * @lawrence3699

# 1.1.72

* Core:
  * Add `disableColorCustomizations` setting to prevent Vibrancy from modifying `workbench.colorCustomizations`, for users who manage color customizations independently
* Tests:
  * Extract VSCode settings logic into a separate module with dependency injection for testability
  * Add settings verification to E2E test pipeline (checks settings.json after install and uninstall)
  * Add 23 unit tests for settings apply/restore logic, including full round-trip and mid-session toggle scenarios

# 1.1.71

* Themes:
  * Refine Paradise theme for VSCode and Cursor (PR [#238](https://github.com/illixion/vscode-vibrancy-continued/pull/238))
  * Fix inline chat appearing transparent in all themes
* Contributors:
  * [@nickesc](https://github.com/nickesc)

# 1.1.70

* Themes:
  * Restores Paradise themes editor background and optimizes Paradise theme performance
* Contributors:
  * [@nickesc](https://github.com/nickesc)

# 1.1.69

* Core:
  * Respect user's `workbench.colorCustomizations` settings for background colors instead of overriding them, allowing users to customize the Vibrancy theme further

# 1.1.68

* Themes:
  * Fix Jupyter notebook backgrounds having a dark rectangle behind them
  * Fix hover text popups using a transparent background that makes them unreadable

# 1.1.67

* Core:
  * Update checkColorTheme function to accept testMode parameter, fixes error on enabling

# 1.1.66

* Core:
  * Background override now recolors all theme element backgrounds (sidebar, tabs, lists, etc.), not just the base HTML background
  * Set transparent `workbench.colorCustomizations` backgrounds so extension webviews (e.g. Claude Code, Jupyter) inherit vibrancy
  * Fix bug affecting restoration of settings in IDEs that are not VSCode when uninstalling
  * Fix modal editor losing opaque background due to theme CSS overrides (e.g.  VSCode settings editor)
  * Fix uninstall hook losing user's original background colors
  * Fix runtime folder not copying correctly on Windows leading to crash
  * Implement deferred settings restoration for Windows during uninstallation
  * Sanitize user-provided JS/CSS to prevent script/style tag escaping
* Testing:
  * Add automated test infrastructure with unit, integration, and E2E tests

# 1.1.65

* Core:
  * Add `backgroundOverride` setting to override the theme's background color for the vibrancy effect
  * Fix current theme check to work with new names of default dark and light VSCode themes

# 1.1.64

* Themes
  * Fix Antigravity theme fixes not loading correctly

# 1.1.63

* Core:
  * Add Linux support (transparency only, blur requires a compositor such as KWin, Hyprland, or Picom) (resolves [#27](https://github.com/illixion/vscode-vibrancy-continued/issues/27))
  * Add support for Code - OSS and Antimatter (resolves [#228](https://github.com/illixion/vscode-vibrancy-continued/issues/228))
  * Add sudo/elevation support for all platforms to account for system installs or permission issues (resolves [#15](https://github.com/illixion/vscode-vibrancy-continued/issues/15))
  * Fix CSP header modifications blocking installation with third-party extensions that overwrite the default workbench.html (e.g. Apc, Customize UI) (resolves [#117](https://github.com/illixion/vscode-vibrancy-continued/issues/117))
  * Ensure compatibility with VSCode 1.86
  * Improve Electron JS file path handling on Windows
  * Ensure `undefined` is never written to settings.json during uninstall hook settings restoration
* Themes:
  * Improve Paradise for Cursor theme with fixes for tab colors, bottom panel, and agents view
* Contributors:
  * Thanks to [@DreamOneX](https://github.com/DreamOneX) for Linux support and Antigravity support
  * [@nickesc](https://github.com/nickesc)

# 1.1.62

* Core:
  * Fix blurry graphics in Cursor by enabling frameless windows by default (resolves [#219](https://github.com/illixion/vscode-vibrancy-continued/issues/219))
* Themes:
  * Add minimap in GitHub Dark theme (resolves [#218](https://github.com/illixion/vscode-vibrancy-continued/issues/218))

# 1.1.61

* Themes:
  * Fix opaque terminal background in Paradise Cursor theme
* Contributors:
  * [@nickesc](https://github.com/nickesc)

# 1.1.60

* Themes:
  * Add Paradise theme Cursor support
* Contributors:
  * [@nickesc](https://github.com/nickesc)

# 1.1.59

* Core:
  * Update `window.controlsStyle` on Windows (resolves [#49](https://github.com/illixion/vscode-vibrancy-continued/issues/49))
* Docs:
  * Added a page with screenshots of various [Vibrancy Continued types](https://github.com/illixion/vscode-vibrancy-continued/blob/main/docs/vibrancy-types.md) (`vscode_vibrancy.type`)

# 1.1.58

* Themes:
  * Fix for Paradise Smoked Glass aux-bar tabs and status-bar color
* Contributors:
  * [@nickesc](https://github.com/nickesc)

# 1.1.57

* Core:
  * Added setting to force frameless VSCode window to fix rendering issues in some macOS environments (`vscode_vibrancy.forceFramelessWindow`)

# 1.1.56

* Core:
  * Fixed startup crash when used on Trae.ai IDE (resolves [#201](https://github.com/illixion/vscode-vibrancy-continued/issues/201))
* Themes:
  * Added Paradise dark and light themes by [@nickesc](https://github.com/nickesc)
* Contributors:
  * [@nickesc](https://github.com/nickesc)

# 1.1.55

* Added Cursor themes by [@RobbieMinderhoud](https://github.com/RobbieMinderhoud) and [@cncn123](https://github.com/cncn123) (resolves [#176](https://github.com/illixion/vscode-vibrancy-continued/issues/176))
  * These themes apply on top of Default Dark and Default Light
  * They can be disabled via `vscode_vibrancy.disableThemeFixes`, and otherwise load before custom imports

# 1.1.54

* Added new workbench HTML location for VSCode 1.102.0-insider

# 1.1.53

* Added link to known errors and solutions in all error messages.

# 1.1.52

* Updated uninstall hook to also attempt to restore VSCode config settings

# 1.1.51

* Reduced package size to ~1 MB by not bundling dev dependencies
* Allow frameless window mitigation to be disabled, which when combined with `--disable-gpu-compositing` on Windows resolves the issue with blurry text on VSCode 1.86 and newer

# 1.1.50

* Vibrancy will now attempt to automatically remove itself when uninstalled without running "Disable Vibrancy"
  * This doesn't cover VSCode config changes for now
* Reduced package size by not bundling node-gyp
* Fixed a regression that caused activation errors on VSCode 1.85.2

# 1.1.49

* Updated uninstall hook message
* Updated readme

# 1.1.48

* Fix activation bug related to Vibrancy installation and VSCode settings update

# 1.1.47

* Vibrancy will now update `window.systemColorTheme` and `window.autoDetectColorScheme` to fix issues related to dark/light mode auto detection, and restore them on uninstall (resolves [#165](https://github.com/illixion/vscode-vibrancy-continued/issues/165))

# 1.1.46

* Reduced package size by excluding unnecessary files
* Added an alert when uninstalling without performing the "Disable Vibrancy" action

# 1.1.45

* Windows on ARM is now supported (resolves [#9](https://github.com/illixion/vscode-vibrancy-continued/issues/9))

# 1.1.44

* Updated the code responsible for updating terminal-related settings to restore original settings on uninstallation
* Ensure terminal color changes are only applied only to the current profile ([#183](https://github.com/illixion/vscode-vibrancy-continued/issues/183))

# 1.1.43

* Update install blocking code to check Electron version directly in preparation for a future fix ([#178](https://github.com/illixion/vscode-vibrancy-continued/issues/178))

# 1.1.42

* Prevent installation on macOS and VSC 1.96.x ([#178](https://github.com/illixion/vscode-vibrancy-continued/issues/178))

# 1.1.41

* Fix incorrect syntax in non-ESM runtime, leading to crashing on Windows VSCode with certain versions

# 1.1.40

* Fix for VSCode 1.94 on Windows
  * Refactored ESM code to account for different `import` behavior on Windows compared to macOS ([#166](https://github.com/illixion/vscode-vibrancy-continued/issues/166))
* Fix for VSCode 1.95-insiders
  * VSCode 1.95-insiders seems to have reverted the recent change to make workbench.html use ESM. This also restores support for older VSCode versions.

# 1.1.39

* Add VSCode 1.94 fixes from pre-release version

# 1.1.38 (pre-release)

* Added support for VSCode 1.94 (Insiders)
* Refactored code to support the ESM version of workbench.html

# 1.1.37

* Fixed bug that prevented auto dark/light mode from detecting changes when VSCode is closed

# 1.1.36

* Automatically set terminal transparency (fix for VSCode 1.92, see [#155](https://github.com/illixion/vscode-vibrancy-continued/issues/155))

# 1.1.35

* Updated readme to enhance Windows warning visibility
* No code changes

# 1.1.34

* Add changes from 1.1.33
* Fix GitHub Actions workflow syntax that made previous version pre-release by accident

# 1.1.33 (pre-release)

* Fixed bug where minimap was not visible in the catppuccin mocha theme (PR [#134](https://github.com/illixion/vscode-vibrancy-continued/pull/134))

# 1.1.32

* Pre-releases now available
* Main branch renamed
* No code changes

# 1.1.31

* Fix automatic dark/light mode switch not working
* Allow toggling auto dark/light mode setting

# 1.1.30

* Add automatic dark/light mode switch (PR [#146](https://github.com/illixion/vscode-vibrancy-continued/pull/146))

# 1.1.29

* Implement workaround for VSCode 1.86.x on Windows (bug [#122](https://github.com/illixion/vscode-vibrancy-continued/issues/122))

# 1.1.28

* Update readme with a notice for Windows users (bug [#122](https://github.com/illixion/vscode-vibrancy-continued/issues/122))
* No code changes

# 1.1.27

* Clarified that light mode works as expected with new vibrancy types
* Updated default type for light themes
* Updated localization files

# 1.1.26

* Added all currently available BrowserWindow Electron types
* Added deprecation notice for old themes
* Updated themes to use the new types (since they're already available in VSCode 1.85)
* Updated localization files

# 1.1.25

* Added `fullscreen-ui` and `under-window` types to fix Vibrancy on VSC 1.86 ([#116](https://github.com/illixion/vscode-vibrancy-continued/issues/116))

# 1.1.24

* Updated first load check to ignore extension patch updates ([#34](https://github.com/illixion/vscode-vibrancy-continued/issues/34))
* Added a custom message for updates vs first time installation
* Prevent installation on ARM Windows due to VSCode crashes ([#9](https://github.com/illixion/vscode-vibrancy-continued/issues/9))
* Added GitHub Dark Default theme ([#102](https://github.com/illixion/vscode-vibrancy-continued/issues/102))

# 1.1.23

* Added "Custom theme" option to simplify development of new themes ([#106](https://github.com/illixion/vscode-vibrancy-continued/issues/106))

# 1.1.22

* Added Catppuccin Mocha theme ([#92](https://github.com/illixion/vscode-vibrancy-continued/issues/92))

# 1.1.21

* Updated Tokyo Night Storm theme to fix a few visual issues ([#81](https://github.com/illixion/vscode-vibrancy-continued/issues/81))
* Fixed extension not working on Windows (VSCode 1.82.0) ([#95](https://github.com/illixion/vscode-vibrancy-continued/issues/95))

# 1.1.20

* Fix implementation bug of background window transparency on macOS

# 1.1.19

* Set visualEffectState of the VSCode window to enable transparency while not in focus on macOS

# 1.1.18

* Added support for Jupyter notebook files (by @dike-okayama)

# 1.1.17

* Added a more descriptive error when workbench.html is different from what is expected (fixes `ReferenceError: newHTML is not defined`)

# 1.1.16

* Added input validation to the opacity setting
* Updated the description to clarify that -1 means use theme-specified opacity.

# 1.1.15

* Updated the install/uninstall function to work with VSCode v1.78.0

# 1.1.14

* No code changes, re-deploying a failed build due to a broken badge URL in README.

# 1.1.13

* Added new method to prevent window flashing when it's being resized. Enabled by default, but can be disabled in settings if it causes issues. Thanks [@arily](https://github.com/arily)!
* Disable native window controls when enabling Vibrancy (Windows only)
* Added a workaround for .node files being locked by VSCode as "in use", enabling/reloading Vibrancy now doesn't require manually deleting the `runtime` folder.
* Code improvements

# 1.1.12

* Fix rimraf not working correctly on Windows by reimplementing a recursive delete ourselves

# 1.1.11

* Hotfix for extension not working due to an incorrect dependency being installed

# 1.1.10

* Switch to rimraf to clean the runtime folder before updating it (fixes EEXIST error on Windows)
* Update Windows 10 fix to no longer cause issues with snapping

# 1.1.9

* Changed background transparency refresh interval to 10, which makes brief flashes when changing window size less noticeable

* Added config option to control the background transparency refresh interval

# 1.1.8

* Moved custom imports loading to extension code, as it was broken before due to CSP

# 1.1.7

* Added new theme: Solarized Dark+

# 1.1.6

* Force extension to be local-only

# 1.1.5

* Added Tokyo Night Storm theme

# 1.1.4

* Fix disable action not fully restoring files
* Fix inconsistent behavior when re-enabling
* Change activation events to *

# 1.1.3

* Extension is no longer in preview

# 1.1.2

* Update readme

# 1.1.1

* Add Noir et blanc theme (by [pryter](https://github.com/pryter))

# 1.1.0

* Fix extension not working in VS Code 1.70.0 (by [slanterns](https://github.com/slanterns))
* Update activation events
* Extension is now maintained by [Illixion](https://github.com/illixion)

# 1.0.16

* fix: turn off gpuAcceleration
* fix: vscode 1.57.0

# 1.0.14

* fix: not work with Customize UI

# 1.0.13

* fix: not working in vscode 1.53.0-insider

# 1.0.12

* feat: Add "Light (Only Subbar)" theme

# 1.0.11

* fix: Optimize the fullscreen style fixed #82

# 1.0.10

* New runtime implementation.
* fix: win10 dragging lay
* Remove win7 support

# 1.0.9

* fix: Disable auto restart
* i18n: Add Japanese translations
* fix: Support vscode 1.41.1

# 1.0.8

* fix: Support vscode 1.41.0

# 1.0.7

* fix: multiple pop-ups when color theme is changed
* fix: opacity in win10
* docs: Add macOS theme screenshots
* docs: Add solution to removing [Unsupported] on VS Code's titlebar

# 1.0.6

* fix: Delete the wrong ',' in the generated html
* feat: The opacity option is now also available for macos.
By default, Macos has a background with opacity of 0.3.

* feat: new light theme
* fix: support import file path begin with 'file://'
* feat: i18n zh-cn
* feat: macos effect type
You can change the effect type of macos, but generally 'auto' is the best.

* fix: multiple pop-ups when config is changed


# 1.0.5

* fix: support v1.37.0
* feat: auto config terminal renderer type
If there is no "terminal.integrated.rendererType" in the global configuration, it will be set to "dom".

* feat: auto restart vscode

# 1.0.4

* feat: theme system
* feat: custom import css/js file
* fix: Auto reload error when config is changed

# 1.0.3

* No longer dependent on the Visual C++ 2015
* docs: update README

# 1.0.2

* feat: Windows7 support
* feat: Configurable opacity
* feat: User-friendly installation prompt dialog

> Windows users please make sure you have [Visual C++ Redistributable Packages for Visual Studio 2015 x86](https://www.microsoft.com/en-us/download/details.aspx?id=48145) installed!
