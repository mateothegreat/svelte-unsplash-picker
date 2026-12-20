# Theming

The picker reads nine CSS custom properties, called tokens on this page. Each
has a fallback, so the picker renders a light theme with none of them set.
There are no style props and no built-in dark mode.

## When to use tokens

- Set tokens to change colors, the font, and the size of the search controls.
- Set them on `:root` or `body`. The picker is mounted on `document.body`, so
  a wrapper element in your page is not its ancestor.
- Do not expect tokens to change layout, radii, shadows, or the backdrop.
  Those are fixed. See [What is not a token](#what-is-not-a-token).
- Do not skip the Tailwind setup. Tokens only feed values into Tailwind
  classes that your build must generate. See
  [Getting started, step 5](../getting-started.md#5-tell-tailwind-to-scan-the-package).

## Minimal example

```css
:root {
  --unsplash-picker-ring-color: #db2777;
}
```

Focus rings, the selected-photo ring, and the "Use this photo" button turn
pink. Everything else keeps its default.

## Tokens

| Name | Type | Default | Applies to |
| --- | --- | --- | --- |
| `--unsplash-picker-bg` | Color | `#ffffff` | Dialog, search box, orientation filter and its dropdown, "Try again" and "Load more photos" buttons, the gap between a selected photo and its ring. |
| `--unsplash-picker-text-color` | Color | `#111827` | All text except the title. Secondary text is this color at 75-80% opacity. Placeholder tiles and the dropdown highlight are this color at 10%. |
| `--unsplash-picker-title-color` | Color | `#111827` | The "Choose a photo" heading. |
| `--unsplash-picker-close-color` | Color | `currentColor` | The close icon. Its hover background is this color at 10%. |
| `--unsplash-picker-ring-color` | Color | `#1d4ed8` | Focus rings, focused control borders, the selected-photo ring, the hover border of secondary buttons, and the background of "Use this photo". |
| `--unsplash-picker-control-border` | Color | `#d1d5db` on controls, `#e5e7eb` on dividers | Borders of the search box, filter, dropdown, and secondary buttons. Also the header and preview dividers. |
| `--unsplash-picker-font-family` | Font family | `system-ui, sans-serif` | The picker and the orientation dropdown. |
| `--unsplash-picker-control-height` | Length | `2.75rem` | Height of the search box and the orientation filter. Buttons keep a fixed minimum height of 2.75rem. |
| `--unsplash-picker-control-font-size` | Length | `0.9375rem` | Text in the search box, filter, dropdown items, and buttons. |

`--unsplash-picker-control-border` has two fallbacks in the code. Once you set
it, controls and dividers share your value.

## Variations

### Where to set tokens

| Where | Code | Result |
| --- | --- | --- |
| Nowhere | No CSS | Light theme from the defaults above. |
| `:root` | `:root { --unsplash-picker-bg: #0f131b; }` | Applies to the dialog and the orientation dropdown. |
| The dialog class | `.unsplash-picker-dialog { --unsplash-picker-bg: #0f131b; }` | Applies to the dialog. The orientation dropdown is rendered on `body`, outside the dialog, and keeps the `:root` value or the default. |
| A wrapper in your page | `.editor { --unsplash-picker-bg: #0f131b; }` | No effect. The picker is not inside `.editor`. |
| `:root` and the dialog class | Both of the above | The dialog class wins inside the dialog, by normal inheritance. The dropdown uses `:root`. |

### A full theme

Set all nine to avoid mixing your values with light-theme defaults.

```css
:root {
  --unsplash-picker-bg: #0f131b;
  --unsplash-picker-text-color: #e2e8f0;
  --unsplash-picker-title-color: #f8fafc;
  --unsplash-picker-close-color: #94a3b8;
  --unsplash-picker-ring-color: #3b82f6;
  --unsplash-picker-control-border: #334155;
  --unsplash-picker-font-family: "Inter", system-ui, sans-serif;
  --unsplash-picker-control-height: 2.5rem;
  --unsplash-picker-control-font-size: 0.875rem;
}
```

The picker renders dark with light text, blue rings, and slightly smaller
controls. These are the demo's dark colors.

### Light and dark

The picker does not react to `prefers-color-scheme` or to a `dark` class. You
switch the token values.

```css
:root {
  --unsplash-picker-bg: #ffffff;
  --unsplash-picker-text-color: #1e293b;
  --unsplash-picker-control-border: #cbd5e1;
}

@media (prefers-color-scheme: dark) {
  :root {
    --unsplash-picker-bg: #0f131b;
    --unsplash-picker-text-color: #e2e8f0;
    --unsplash-picker-title-color: #f8fafc;
    --unsplash-picker-control-border: #334155;
  }
}
```

The picker follows the operating system setting. An open picker updates
immediately, because custom properties are live.

To follow a theme switch in your app instead, key the same blocks on an
attribute. The demo does this with `data-theme` on `<html>`:

```css
:root[data-theme="dark"] {
  --unsplash-picker-bg: #0f131b;
  --unsplash-picker-text-color: #e2e8f0;
  --unsplash-picker-title-color: #f8fafc;
  --unsplash-picker-control-border: #334155;
}
```

```ts
document.documentElement.dataset.theme = "dark";
// The picker, open or not, uses the dark values from now on.
```

### One picker styled differently

`pickUnsplashImage()` gives every picker the same classes. To style one
picker on its own, open the component yourself and add a class of yours to
`dialog.class`. See
[UnsplashPicker](unsplash-picker.md#a-picker-the-user-must-answer).

```css
.editor-photo-picker {
  --unsplash-picker-ring-color: #16a34a;
}
```

With `dialog.class` set to
`"unsplash-picker-dialog editor-photo-picker flex h-dvh w-screen overflow-hidden"`,
that picker gets green rings. Other pickers keep the `:root` value.

### Partial and wrong values

| Situation | Code | Result |
| --- | --- | --- |
| Background set, text not set | `:root { --unsplash-picker-bg: #0f131b; }` | Dark background with the default `#111827` text. Nothing warns you. |
| Light ring color | `:root { --unsplash-picker-ring-color: #fde047; }` | "Use this photo" shows white text on yellow. The button text is always white. |
| A value that is not a color | `:root { --unsplash-picker-bg: banana; }` | The declaration is invalid at computed-value time. The background becomes transparent. The fallback is not used, because the property is set. No error is logged. |
| Tailwind does not scan the package | No `@source` line | Tokens have no effect. The picker has no layout or colors. |

## What is not a token

| Part | Fixed value | How to change it |
| --- | --- | --- |
| Backdrop | `rgba(0, 0, 0, 0.5)` with a 4px blur, `z-index: 9999` | Inline styles from the modal manager. Override with `.modal-backdrop { ... !important }`, which affects every modal the manager opens. |
| Orientation dropdown layer | `z-index: 10000` | Not configurable. |
| Dialog size | Full screen below 640 px. Above: up to 72rem wide and 48rem tall, with a 1rem margin. | Open the component yourself with your own `dialog.class`. |
| Dialog shadow and radii | `0 24px 48px rgb(0 0 0 / 0.25)`, `rounded-xl` dialog, `rounded-lg` controls | Same. Control radii are not configurable. |
| "Use this photo" text | White | Not configurable. |
| Base text size | `0.9375rem` | Not configurable. |
| Result tile background while loading | The photo's `color` | Comes from Unsplash. |
| Text and labels | English | Not configurable. |

The 640 px and 768 px switch points are Tailwind's `sm` and `md` breakpoints.
If your Tailwind theme redefines them, the picker follows your values.

## Gotchas

**The picker opens as unstyled text on a dimmed page.** Tailwind did not
generate the picker's classes. Add the `@source` line from
[Getting started](../getting-started.md#5-tell-tailwind-to-scan-the-package).
The dim layer still shows because the modal manager sets it with inline
styles.

**The search box ignores `--unsplash-picker-bg` in dark mode.** Your Tailwind
theme defines shadcn-svelte colors. The search box and filter are vendored
shadcn-svelte components. Their base classes include
`dark:bg-input/30`, `placeholder:text-muted-foreground`, and similar. Without
a `--color-input` or `--color-muted-foreground` in your theme, Tailwind
generates nothing for them. With those colors defined, it does, and
`dark:bg-input/30` comes later in the stylesheet than the picker's background
class. Checked by compiling the library's classes with Tailwind 4.3.5 with and
without those theme colors.

**Your sticky header covers the picker.** An element of yours has a
`z-index` above 9999. Lower it.

## See also

- [UnsplashPicker](unsplash-picker.md): the parts these tokens color.
- [Getting started](../getting-started.md): the Tailwind `@source` line the
  tokens depend on.
- [Troubleshooting](../troubleshooting.md): other reasons the picker looks
  wrong.
