Issue: https://github.com/microsoft/TypeScript/issues/66032
```ts
const foo = {
	fn: () => 'hello' as const,
	prop: { a: 1 },
};

declare function bar(): void;

foo.
bar();
```

trigger `Ctrl+Space` at `foo.`

```
=== TypeScript 6.0.3 (tsjs) ===
fn => (property) fn: () => "hello"
prop => (property) prop: {
    a: number;
}

=== typescript 7.1.2 (tsgo --lsp) ===
fn => (property) fn: () => any
prop => (property) prop: () => any

=== typescript-next 7.2.0-dev.20261217.1 (tsgo --lsp) ===
fn => (property) fn: () => any
prop => (property) prop: () => any

=== typescript-patched 7.2.0-dev (tsgo --lsp) ===
fn => (property) fn: () => 'hello'
prop => (property) prop: {
    a: number;
}
```

Also, TS Playground Link:
https://www.typescriptlang.org/play/v2/?ts=7.2.0-dev.20261217.1&ssl=8&ssc=5&pln=8&pc=5#code/MYewdgzgLgBAZiEMC8MDeAoAkHMAuGACgEoUA+GAcgAsBTAG3pEpgEMIZRIoAabABwBOIfgTRsCARhgBfPjIDcGDABNaweq0G14AVzDAoAS3AwARlpIEAbiCMqlGBCAB0GC4JJKgA

```bash
pnpm install
pnpm run patch:ts # optional: builds patched tsc in typescript-patched/ (requires Go)
pnpm run repro
```